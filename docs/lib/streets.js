/* The streets and house numbers around a spot, anywhere, out of OpenStreetMap's own vector map: the
   same map as the picture on the page. It is asked for a square of the map about two kilometres wide,
   which says less about where somebody is than the picture does. Everything else is worked out here.
     streets.at(spot)          a promise: true once that square is read, false when it can't be had
     streets.wide(spots)       fetches the squares that these are in, eight at most. Without spots it's the
                               two kilometres around the last at(). A promise, or null: nothing to fetch
     streets.lists()           what places.js reads: { corners, lines, home }, of every square read so far
     streets.town(spot, far)   a promise: the nearest town, { name, lat, lng }, or null
     streets.way(a, b)         the way on foot, { dist, path, short }, or null. path is spots in order,
                               and those with stop are street corners. short: b is past the squares
                               that are read, so it leads as near to it as they go
     streets.busy(a, b)        whether a square on that way is still being fetched. It fetches them. One
                               that couldn't be had is asked for again, but nobody waits for it
   On foot: never on a motorway or a trunk road, never where the map says no walking, over no long
   bridge that is meant for cars, and no stop within RAIL_GAP metres of rails.
   With no signal, or no such server, all of it says nothing, and the page goes on without. */
'use strict';
const streets = (() => {
  const URL_OF = (z, x, y) => `https://vector.openstreetmap.org/shortbread_v1/${z}/${x}/${y}.mvt`;
  const Z = 14, SIDE = 4096, WORLD = SIDE * 2 ** Z, RAIL_GAP = 45, LONG = 150;
  const X = p => (p.lng + 180) / 360 * WORLD, Y = p => (1 - Math.asinh(Math.tan(p.lat * Math.PI / 180)) / Math.PI) / 2 * WORLD;
  const spot = (x, y) => ({ lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y / WORLD))) * 180 / Math.PI, lng: x / WORLD * 360 - 180 });
  const unit = lat => 40075017 * Math.cos(lat * Math.PI / 180) / WORLD;      // metres in one step of the map's grid, about half a metre

  /* ---------- reading a square ---------- */
  function read(b, want) {
    const number = o => { let r = 0, s = 1, c; do { c = o.b[o.i++]; r += (c & 127) * s; s *= 128; } while (c & 128); return r; };
    const fields = (b, f) => { const o = { b, i: 0 }; while (o.i < b.length) { const k = number(o), w = k & 7; if (w === 0) f(k >> 3, number(o)); else { const n = w === 2 ? number(o) : w === 1 ? 8 : 4; f(k >> 3, b.subarray(o.i, o.i += n)); } } };
    const all = b => { const o = { b, i: 0 }, l = []; while (o.i < b.length) l.push(number(o)); return l; }, text = new TextDecoder(), out = {};
    fields(b, (n, l) => {
      if (n !== 3) return; let name = '', size = SIDE; const keys = [], values = [], list = [];
      fields(l, (n, v) => { if (n === 1) name = text.decode(v); }); if (!want.includes(name)) return;
      fields(l, (n, v) => {
        if (n === 5) size = v; else if (n === 3) keys.push(text.decode(v)); else if (n === 2) list.push(v);
        else if (n === 4) fields(v, (n, x) => values.push(n === 1 ? text.decode(x) : n === 7 ? !!x : typeof x === 'number' ? x : null));
      });
      out[name] = list.map(v => {
        const f = { is: {}, at: [] }; fields(v, (n, x) => { if (n === 2) { const t = all(x); for (let i = 0; i < t.length; i += 2) if (values[t[i + 1]] !== null) f.is[keys[t[i]]] = values[t[i + 1]]; } else if (n === 4) f.at = all(x); });
        const lines = []; let x = 0, y = 0, on = null; for (let i = 0; i < f.at.length;) { const c = f.at[i++]; for (let n = c >> 3; n && (c & 7) < 3; n--) { const a = f.at[i++], d = f.at[i++]; x += a % 2 ? -(a + 1) / 2 : a / 2; y += d % 2 ? -(d + 1) / 2 : d / 2; if ((c & 7) === 1) lines.push(on = []); on.push([x * SIDE / size, y * SIDE / size]); } }
        return { is: f.is, lines };
      });
    });
    return out;
  }
  const SHORT = { street: 'St', avenue: 'Ave', boulevard: 'Blvd', drive: 'Dr', road: 'Rd', place: 'Pl', court: 'Ct', lane: 'Ln', highway: 'Hwy', parkway: 'Pkwy', circle: 'Cir', terrace: 'Ter', alley: 'Aly' }, WAY = { north: 'N', south: 'S', east: 'E', west: 'W' };
  function short(name) { const w = name.split(' '), l = w.length - 1; if (l && w[0] === 'Saint') w[0] = 'St'; if (l && SHORT[w[l].toLowerCase()]) w[l] = SHORT[w[l].toLowerCase()]; if (l > 1 && WAY[w[0].toLowerCase()]) w[0] = WAY[w[0].toLowerCase()]; return w.join(' '); }
  const ROADS = /^(primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)$/, NAMES = /^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)$/, PATHS = /^(footway|path|steps|cycleway|service)$/;
  const HARD = { primary: 1.3, secondary: 1.15, service: 1.25, cycleway: 1.05, steps: 1.1 };
  const gap = (px, py, ax, ay, bx, by) => { const x = bx - ax, y = by - ay, d = x * x + y * y, t = d ? Math.max(0, Math.min(1, ((px - ax) * x + (py - ay) * y) / d)) : 0; return [Math.hypot(px - ax - t * x, py - ay - t * y), t]; };
  /* One square: its houses, its named streets, and the ways that somebody may walk. */
  function square(tx, ty, got) {
    const ox = tx * SIDE, oy = ty * SIDE, m = unit(spot(ox, oy).lat), inside = ([x, y]) => x >= 0 && y >= 0 && x < SIDE && y < SIDE, houses = [], named = [], ways = [], rails = [];
    for (const f of [...got.addresses || [], ...got.pois || []]) { const n = String(f.is.housenumber || '').match(/^\d+/), p = f.lines[0] && f.lines[0][0]; if (n && p && inside(p)) houses.push({ n: +n[0], x: p[0], y: p[1] }); }
    for (const f of got.street_labels || []) if (f.is.name && NAMES.test(f.is.kind)) for (const l of f.lines) named.push({ name: short(f.is.name), l });
    for (const f of got.streets || []) {
      const k = f.is.kind; if (f.is.rail) { if (!/^(tram|subway|monorail)$/.test(k)) rails.push(...f.lines); continue; }
      if (!(ROADS.test(k) || PATHS.test(k)) || /^(no|private)$/.test(f.is.foot || '') || f.is.service === 'driveway' || f.is.service === 'drive-through' || (f.is.link && ROADS.test(k) && f.is.bridge)) continue;
      for (const l of f.lines) { if (f.is.bridge && ROADS.test(k) && k !== 'pedestrian' && l.reduce((d, p, i) => d + (i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0) * m > LONG) continue; ways.push({ l, over: f.is.bridge ? 1 : f.is.tunnel ? -1 : 0, hard: HARD[k] || 1 }); }
    }
    return { ox, oy, m, houses, named, ways, rails, towns: got.place_labels || [] };
  }
  /* The street a house is on: the nearest one, unless its neighbours with numbers like its own are on another. A corner house has two streets beside it. */
  function sides(q) {
    const cell = 200, grid = new Map(), put = (x, y, v) => { const k = x * 1000 + y, l = grid.get(k); if (l) { if (l[l.length - 1] !== v) l.push(v); } else grid.set(k, [v]); };
    for (const s of q.named) for (let i = 1; i < s.l.length; i++) { const g = [s.name, ...s.l[i - 1], ...s.l[i]], [, a, b, c, d] = g; for (let x = Math.floor(Math.min(a, c) / cell) - 1; x <= Math.floor(Math.max(a, c) / cell) + 1; x++) for (let y = Math.floor(Math.min(b, d) / cell) - 1; y <= Math.floor(Math.max(b, d) / cell) + 1; y++) put(x, y, g); }
    const homes = new Map(); for (const h of q.houses) {
      const best = new Map(); for (const [name, a, b, c, d] of grid.get(Math.floor(h.x / cell) * 1000 + Math.floor(h.y / cell)) || []) { const [m] = gap(h.x, h.y, a, b, c, d); if (m < (best.get(name) ?? 1e9)) best.set(name, m); }
      h.by = [...best].sort((a, b) => a[1] - b[1]).slice(0, 4); const k = Math.floor(h.x / 100) * 1000 + Math.floor(h.y / 100); if (homes.has(k)) homes.get(k).push(h); else homes.set(k, [h]);
    }
    for (const h of q.houses) {
      if (!h.by.length || h.by[0][1] * q.m > 90) { h.on = ''; continue; } const votes = {}, cx = Math.floor(h.x / 100), cy = Math.floor(h.y / 100);
      for (let x = cx - 1; x < cx + 2; x++) for (let y = cy - 1; y < cy + 2; y++) for (const o of homes.get(x * 1000 + y) || []) if (o !== h && o.by.length && Math.abs(o.n - h.n) < 13) votes[o.by[0][0]] = (votes[o.by[0][0]] || 0) + 1;
      h.on = h.by.filter(([, d]) => (d - h.by[0][1]) * q.m < 40).map(([name, d]) => [name, d * q.m - 9 * Math.min(4, votes[name] || 0)]).sort((a, b) => a[1] - b[1])[0][0];
    }
    /* Where two of them meet: a point that both lines have. */
    const at = new Map(), corners = new Map();
    for (const s of q.named) for (const [x, y] of s.l) { if (x < 0 || y < 0 || x >= SIDE || y >= SIDE) continue; const k = x * 1e4 + y, l = at.get(k) || at.set(k, new Set()).get(k); for (const o of l) if (o !== s.name) { const n = [o, s.name].sort().join(' & '); if (!corners.has(n)) corners.set(n, { name: n, ...spot(q.ox + x, q.oy + y) }); } l.add(s.name); }
    q.corners = [...corners.values()];
  }

  /* ---------- fetching ---------- */
  const squares = new Map(), missed = new Map(); let count = 0;
  const LAYERS = ['addresses', 'pois', 'street_labels', 'streets', 'place_labels'];
  async function get(z, x, y, want) { const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000); try { const r = await fetch(URL_OF(z, x, y), { signal: stop.signal, credentials: 'omit' }); if (!r.ok) throw new Error(r.status); return read(new Uint8Array(await r.arrayBuffer()), want); } finally { clearTimeout(t); } }
  function fetch_square(tx, ty) {
    const k = tx + ' ' + ty, had = squares.get(k); if (had) return had.done; if (Date.now() - (missed.get(k) || -1e9) < 20000) return Promise.resolve(false);
    const s = { q: null, done: null }; squares.set(k, s);
    return s.done = get(Z, tx, ty, LAYERS).then(got => { const q = square(tx, ty, got); sides(q); s.q = q; count++; graph = made = null; missed.delete(k); return true; }).catch(() => { squares.delete(k); missed.set(k, Date.now()); return false; });
  }
  /* The squares within r metres of a spot. */
  function round(p, r) { const x = X(p), y = Y(p), d = r / unit(p.lat), l = []; for (let a = Math.floor((x - d) / SIDE); a <= Math.floor((x + d) / SIDE); a++) for (let b = Math.floor((y - d) / SIDE); b <= Math.floor((y + d) / SIDE); b++) l.push([a, b]); return l; }
  let last_at = null; const at = p => (last_at = p) && Promise.all(round(p, 120).map(([a, b]) => fetch_square(a, b))).then(l => l.some(Boolean));
  const ready = () => [...squares.values()].filter(s => s.q).map(s => s.q);
  function wide(spots) {
    const l = new Map(); for (const p of spots || []) for (const q of round(p, 60)) l.set(q.join(' '), q); if (!spots && last_at) for (const q of round(last_at, 2000)) l.set(q.join(' '), q);
    const go = [...l].filter(([k]) => !(squares.get(k) || {}).q && !missed.has(k)).slice(0, 8); return go.length ? Promise.all(go.map(([, [x, y]]) => fetch_square(x, y))) : null;
  }
  let made = null;
  function lists() {
    if (made) return made; const by = new Map(), corners = new Map(), l = ready(); if (!l.length) return null;
    for (const q of l) { for (const h of q.houses) if (h.on) { const s = by.get(h.on) || by.set(h.on, []).get(h.on); s.push({ n: h.n, ...spot(q.ox + h.x, q.oy + h.y) }); } for (const c of q.corners) if (!corners.has(c.name)) corners.set(c.name, c); }
    return made = { home: spot(l[0].ox + SIDE / 2, l[0].oy + SIDE / 2), corners: [...corners.values()], lines: [...by].map(([street, at]) => ({ street, at: at.sort((a, b) => a.n - b.n) })) };
  }
  let towns = null;
  async function town(p, far) {
    const n = 2 ** 8, x = Math.floor(X(p) / WORLD * n), y = Math.floor(Y(p) / WORLD * n), k = x + ' ' + y;
    try { if (!towns || towns.k !== k) { const got = await get(8, x, y, ['place_labels']), size = WORLD / n / SIDE; towns = { k, l: (got.place_labels || []).filter(f => /^(city|town|capital|state_capital)$/.test(f.is.kind) && f.lines[0]).map(f => ({ name: f.is.name_en || f.is.name, ...spot((x * SIDE + f.lines[0][0][0]) * size, (y * SIDE + f.lines[0][0][1]) * size) })) }; } } catch { return null; }
    return towns.l.map(t => [metres(t, p), t]).filter(([d]) => d < far).sort((a, b) => a[0] - b[0]).map(([, t]) => t)[0] || null;
  }

  /* ---------- on foot ---------- */
  let graph = null; const CELL = 256;
  /* Every point of every way, joined to the next one. Two ways meet where they share a point, or where
     one ends on the other, or, at the ground, where they cross. */
  function build() {
    if (graph) return graph; const nodes = [], keys = new Map(), grid = new Map(), segs = [], rails = [], l = ready();
    const node = (x, y) => { x = Math.round(x); y = Math.round(y); const k = x + ' ' + y; let i = keys.get(k); if (i === undefined) { keys.set(k, i = nodes.length); nodes.push({ x, y, to: [] }); } return i; };
    const cells = (a, b, c, d, f) => { for (let x = Math.floor(Math.min(a, c) / CELL); x <= Math.floor(Math.max(a, c) / CELL); x++) for (let y = Math.floor(Math.min(b, d) / CELL); y <= Math.floor(Math.max(b, d) / CELL); y++) f(x + ' ' + y); };
    for (const q of l) {
      for (const w of q.ways) for (let i = 1; i < w.l.length; i++) {
        let [a, b] = w.l[i - 1], [c, d] = w.l[i], s = 0, e = 1; const dx = c - a, dy = d - b;      // cut at the edge of the square, so the next one's piece begins where this one ends
        for (const [p, r] of [[-dx, a], [dx, SIDE - a], [-dy, b], [dy, SIDE - b]]) { if (!p) { if (r < 0) s = 2; } else if (p < 0) s = Math.max(s, r / p); else e = Math.min(e, r / p); } if (s >= e) continue;
        segs.push({ a: a + dx * s + q.ox, b: b + dy * s + q.oy, c: a + dx * e + q.ox, d: b + dy * e + q.oy, first: i === 1, last: i === w.l.length - 1, over: w.over, hard: w.hard, m: q.m, cut: [] });
      }
      for (const r of q.rails) for (let i = 1; i < r.length; i++) rails.push([r[i - 1][0] + q.ox, r[i - 1][1] + q.oy, r[i][0] + q.ox, r[i][1] + q.oy]);
    }
    segs.forEach((s, i) => cells(s.a, s.b, s.c, s.d, k => { const l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); }));
    for (const list of grid.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const s = segs[list[i]], t = segs[list[j]]; if (Math.min(s.a, s.c) > Math.max(t.a, t.c) + 3 || Math.min(t.a, t.c) > Math.max(s.a, s.c) + 3 || Math.min(s.b, s.d) > Math.max(t.b, t.d) + 3 || Math.min(t.b, t.d) > Math.max(s.b, s.d) + 3) continue;
      for (const [u, v] of [[s, t], [t, s]]) for (const [x, y] of [[u.a, u.b], [u.c, u.d]]) { const [g, k] = gap(x, y, v.a, v.b, v.c, v.d); if (g < 1.6 && k > 0 && k < 1) v.cut.push([k, x, y]); }
      if (s.over || t.over) continue; const dx = s.c - s.a, dy = s.d - s.b, du = t.c - t.a, dv = t.d - t.b, D = dx * dv - dy * du; if (!D) continue;
      const p = ((t.a - s.a) * dv - (t.b - s.b) * du) / D, r = ((t.a - s.a) * dy - (t.b - s.b) * dx) / D; if (p > 0 && p < 1 && r > 0 && r < 1) { const x = s.a + dx * p, y = s.b + dy * p; s.cut.push([p, x, y]); t.cut.push([r, x, y]); }
    }
    const edges = new Map(), edge = [];
    for (const s of segs) {
      const p = [[0, s.a, s.b], ...s.cut.sort((a, b) => a[0] - b[0]), [1, s.c, s.d]];
      for (let i = 1; i < p.length; i++) { const a = node(p[i - 1][1], p[i - 1][2]), b = node(p[i][1], p[i][2]); if (a === b) continue; const k = a < b ? a * 1e7 + b : b * 1e7 + a, len = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y) * s.m; if (edges.has(k)) continue; edges.set(k, 1); nodes[a].to.push([b, len, len * s.hard]); nodes[b].to.push([a, len, len * s.hard]); edge.push([a, b, s.m]); }
    }
    /* Pieces that lead nowhere, like the paths of a courtyard: where a walk starts it starts on a part that goes on. */
    let part = 0; const size = []; for (const n of nodes) if (n.part === undefined) { let c = 0; const open = [n]; n.part = part; while (open.length) { const o = open.pop(); c++; for (const [j] of o.to) if (nodes[j].part === undefined) { nodes[j].part = part; open.push(nodes[j]); } } size[part++] = c; }
    const near = new Map(); edge.forEach((e, i) => { const a = nodes[e[0]], b = nodes[e[1]]; cells(a.x, a.y, b.x, b.y, k => { const l = near.get(k); if (l) l.push(i); else near.set(k, [i]); }); });
    return graph = { nodes, size, edge, near, rails };
  }
  /* The ways beside a spot, the nearest first, on parts that are big enough: [node, metres to it]. */
  function beside(g, p, m, far) {
    const x = X(p), y = Y(p), seen = new Set(), out = [], r = Math.ceil(far / m / CELL), cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let a = cx - r; a <= cx + r; a++) for (let b = cy - r; b <= cy + r; b++) for (const i of g.near.get(a + ' ' + b) || []) { if (seen.has(i)) continue; seen.add(i); const [u, v] = g.edge[i], A = g.nodes[u], B = g.nodes[v]; if (g.size[A.part] < 40) continue; const [d, t] = gap(x, y, A.x, A.y, B.x, B.y); if (d * m < far) out.push({ d: d * m, t, u, v, x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t }); }
    return out.sort((a, b) => a.d - b.d);
  }
  function way(a, b) {
    if (!ready().length) return null; const g = build(), m = unit(a.lat), from = beside(g, a, m, 150)[0]; if (!from) return null;
    const N = g.nodes, part = N[from.u].part, bx = X(b), by = Y(b), to = beside(g, b, m, 150).find(e => N[e.u].part === part), left = n => Math.hypot(n.x - bx, n.y - by) * m;
    const best = new Map(), back = new Map(), open = [], put = (i, d, h) => { let k = open.length; open.push([h, i, d]); while (k) { const p = k - 1 >> 1; if (open[p][0] <= open[k][0]) break; [open[p], open[k]] = [open[k], open[p]]; k = p; } };
    const pull = () => { const top = open[0], l = open.pop(); if (open.length) { open[0] = l; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1][0] < open[c][0]) c++; if (open[k][0] <= open[c][0]) break; [open[c], open[k]] = [open[k], open[c]]; k = c; } } return top; };
    for (const i of [from.u, from.v]) { const d = Math.hypot(N[i].x - from.x, N[i].y - from.y) * m; best.set(i, d); put(i, d, d + (to ? left(N[i]) : 0)); }
    let end = null, last = Infinity, close = null, closest = Infinity;
    if (to && ((to.u === from.u && to.v === from.v))) { end = -1; last = Math.hypot(to.x - from.x, to.y - from.y) * m; }
    while (open.length) {
      const [h, i, d] = pull(); if (d > best.get(i)) continue; if (to && h >= last) break; const n = N[i];
      if (to) { if (i === to.u || i === to.v) { const e = d + Math.hypot(n.x - to.x, n.y - to.y) * m; if (e < last) { last = e; end = i; } } } else { const e = left(n) + d * .15; if (e < closest) { closest = e; close = i; } }
      for (const [j, , w] of n.to) if (!(best.get(j) <= d + w)) { best.set(j, d + w); back.set(j, i); put(j, d + w, d + w + (to ? left(N[j]) : 0)); }
    }
    if (end === null && close === null) return null; if (!to && Math.hypot(X(a) - bx, Y(a) - by) * m - left(N[close]) < 100) return null;      // nothing here leads there
    const ids = []; for (let i = to ? end : close; i !== undefined && i !== -1; i = back.get(i)) ids.unshift(i);
    /* The stops: corners at least a short block apart, away from rails. */
    const railed = n => g.rails.some(([p, q, r, s]) => Math.max(p, r) > n.x - 200 && Math.min(p, r) < n.x + 200 && Math.max(q, s) > n.y - 200 && Math.min(q, s) < n.y + 200 && gap(n.x, n.y, p, q, r, s)[0] * m < RAIL_GAP);
    const path = [{ ...spot(from.x, from.y) }]; let since = 0, dist = from.d; const step = (x, y) => { const l = path[path.length - 1], d = Math.hypot(X(l) - x, Y(l) - y) * m; since += d; dist += d; path.push(spot(x, y)); };
    for (const i of ids) { const n = N[i]; step(n.x, n.y); if (since > 90 && n.to.length > 2 && !railed(n)) { const p = path[path.length - 1]; p.stop = true; p.name = p.lat.toFixed(5) + ' ' + p.lng.toFixed(5); since = 0; } }
    if (to) { step(to.x, to.y); dist += to.d; } return { dist, path, map: true, short: !to };
  }
  /* The squares that a walk needs next: around where it starts, and on toward the end, three squares far at most. */
  function busy(a, b) {
    const d = metres(a, b), need = new Map(), add = (p, r) => { for (const q of round(p, r)) need.set(q.join(' '), q); }; add(a, 400); if (d < 5000) add(b, 200);
    for (let k = 0; k <= Math.min(d, 5000); k += 700) add({ lat: a.lat + (b.lat - a.lat) * k / (d || 1), lng: a.lng + (b.lng - a.lng) * k / (d || 1) }, 200);
    let wait = false; for (const [k, [x, y]] of need) { if (!(squares.get(k) || {}).q) { const again = missed.has(k); fetch_square(x, y); if (squares.has(k) && !again) wait = true; } } return wait;
  }
  return { at, wide, lists, town, way, busy, get count() { return count; }, test: { read, square, sides, build, ready } };
})();
