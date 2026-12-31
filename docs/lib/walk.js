/* Walk to pickup: a street corner a little way along, and once the rider gets there, the next.
   They lead to the chariot, or, with no chariot out, all the way to where the rider is going.
   Only along real streets, and never across the interstate or water. Rail tracks only at the two
   street crossings in walks.js, and no spot is within RAILS metres of them.
   Everything is worked out on the phone. */
'use strict';
const RAILS = 45, pieces = l => l.split('|').slice(1).flatMap(l => { const p = l.split(',').map(x => { const [a, b] = x.split(' '); return { lat: 29.9 + a / 1e4, lng: -90 - b / 1e4 }; }); return p.slice(1).map((q, i) => [p[i], q]); }), WALLS = BARRIERS.split('\n').flatMap(pieces), RAIL = BARRIERS.split('\n').filter(l => l.startsWith('rail|')).flatMap(pieces);
const NEXT = CORNERS.map(() => []);
for (const l of LINKS.split(';')) { const [a, ...on] = l.split(' ').map(Number); for (const b of on) { const d = metres(CORNERS[a], CORNERS[a + b]); NEXT[a].push([a + b, d]); NEXT[a + b].push([a, d]); } }
for (const p of CROSSINGS) { const [a, b] = p.map(n => CORNERS.findIndex(c => c.name === n)), d = metres(CORNERS[a], CORNERS[b]); NEXT[a].push([b, d]); NEXT[b].push([a, d]); }
/* Next to the tracks: within RAILS metres of a line. */
const by_rail = p => RAIL.some(([a, b]) => { const x = (b.lng - a.lng) * 96400, y = (b.lat - a.lat) * 111320, u = (p.lng - a.lng) * 96400, v = (p.lat - a.lat) * 111320, l = x * x + y * y, t = l ? Math.max(0, Math.min(1, (u * x + v * y) / l)) : 0; return Math.hypot(u - t * x, v - t * y) < RAILS; });
const turn = (a, b, c) => Math.sign((b.lng - a.lng) * (c.lat - a.lat) - (b.lat - a.lat) * (c.lng - a.lng));
const walled = (a, b) => WALLS.some(([c, d]) => Math.max(a.lat, b.lat) >= Math.min(c.lat, d.lat) && Math.max(c.lat, d.lat) >= Math.min(a.lat, b.lat) && Math.max(a.lng, b.lng) >= Math.min(c.lng, d.lng) && Math.max(c.lng, d.lng) >= Math.min(a.lng, b.lng) && turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0);
const BLOCK = 230;                                            // metres to the first corner, at most: about a long block
const nearby = p => CORNERS.map((c, i) => [i, metres(p, c)]).filter(([i, d]) => d < BLOCK && NEXT[i].length).sort((a, b) => a[1] - b[1]).slice(0, 8).filter(([i]) => !walled(p, CORNERS[i]));
/* The streets, and what lies across them, are known from the Quarter to the canal only. Anywhere else
   there is no walk, however short, because nobody knows what is in between. */
const known = p => nearby(p).length > 0;
/* The shortest safe walk: { dist, path }, the corners in order, or null when there is none. */
function route(a, b) {
  if (metres(a, b) < 120 && known(a) && known(b) && !walled(a, b)) return { dist: metres(a, b), path: [] };
  const last = new Map(nearby(b)), best = new Map(), from = new Map(), open = nearby(a).map(([i, d]) => (best.set(i, d), i));
  let end = null, dist = Infinity;
  while (open.length) {
    let k = 0; for (let i = 1; i < open.length; i++) if (best.get(open[i]) < best.get(open[k])) k = i;
    const i = open.splice(k, 1)[0], d = best.get(i); if (d >= dist) break;
    if (last.has(i) && d + last.get(i) < dist) { dist = d + last.get(i); end = i; }
    for (const [j, l] of NEXT[i]) if (!(best.get(j) <= d + l)) { if (!best.has(j) || !open.includes(j)) open.push(j); best.set(j, d + l); from.set(j, i); }
  }
  if (end === null) return null;
  const path = []; for (let i = end; i !== undefined; i = from.get(i)) path.unshift(CORNERS[i]);
  return { dist, path };
}
/* The same, anywhere on earth, on a page with streets.js: first the corners above, and where they have
   no way, the open map's. later: that is still being fetched, so ask again in a moment. */
function on_foot(a, b) {
  const r = route(a, b); if (r || typeof streets === 'undefined') return r;
  if (streets.busy(a, b)) return { later: true }; return streets.way(a, b);
}
/* A dot that walks by itself, where there is no walk: straight on. The page draws no way there. */
function straight(a, b, on) { const k = Math.min(1, on / Math.max(1, metres(a, b))); return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k }; }
/* Where the made up chariot goes when it has no streets: some place around the rider, near to far
   metres away. From where it is, on the same side, so it never comes past them. */
function around(me, near, far, car) {
  const E = 111320 * Math.cos(me.lat * Math.PI / 180), a = car ? Math.atan2((car.lat - me.lat) * 111320, (car.lng - me.lng) * E) + (Math.random() - .5) * 2 : Math.random() * 6.2832, d = near + Math.random() * (far - near);
  return { lat: me.lat + Math.sin(a) * d / 111320, lng: me.lng + Math.cos(a) * d / E };
}
/* One rider's walk. W holds the numbers. goal: where it leads, and it may move. W.total: how far
   in all, or none. W.pace: with it there is a clock for each spot, which runs only while the goal
   is a chariot that moves. step() is called as often as the page likes, and answers the spot, its
   way there as a line, and how long is left. null: there is no safe way, or with later not yet. */
function walking(W, kept) {
  const s = { left: W.total || Infinity, spot: null, ms: 0, ...kept }; if (s.left === null) s.left = Infinity;
  let at = 0, seen = [], way = null, later = false, from = null;      // from: where the rider was at the last plan
  /* Somebody who takes another street: further than this many metres from the line, and a new way is planned from where they are. */
  const OFF = 60, astray = me => !!from && !!way && metres(me, from) > OFF && [...way].every((p, i) => { const a = i ? way[i - 1] : from, x = (p.lng - a.lng) * 96400, y = (p.lat - a.lat) * 111320, u = (me.lng - a.lng) * 96400, v = (me.lat - a.lat) * 111320, l = x * x + y * y, t = l ? Math.max(0, Math.min(1, (u * x + v * y) / l)) : 0; return Math.hypot(u - t * x, v - t * y) > OFF; });
  const plan = (me, goal) => {
    if (s.spot && !s.spot.end) s.left += metres(me, s.spot);      // the bit of the last leg that wasn't walked
    const r = on_foot(me, goal); s.spot = way = null; from = { ...me }; later = !!(r && r.later); if (!r || later || r.dist > s.left + W.near * 2) return;      // getting near a spot isn't getting to it, so a little is always left over
    if (r.map) {                  // by the open map: to a street corner about a block or two along, or the end, or as near to it as the map goes
      let d = 0, k = -1; r.path.some((p, i, l) => { d += metres(i ? l[i - 1] : me, p); if (p.stop && d > 120 && metres(me, p) > W.near * 1.5 && r.dist > 200) k = i; return k >= 0; });
      if (k < 0 && r.short) k = r.path.length - 1; const c = r.path[k];
      s.spot = c ? { lat: c.lat, lng: c.lng, name: c.name || c.lat.toFixed(5) + ' ' + c.lng.toFixed(5) } : { lat: goal.lat, lng: goal.lng, end: true }; way = [...r.path.slice(0, c ? k : undefined).map(({ lat, lng }) => ({ lat, lng })), s.spot];
      s.left -= way.reduce((d, p, i) => d + metres(i ? way[i - 1] : me, p), 0); s.ms = W.pace ? (W.grace + metres(me, s.spot) * 1.4 / W.pace) * 1000 : 0; return;
    }
    const on = r.path.filter((c, i, l) => i || metres(me, c) > W.near * 1.5 || walled(me, l[1] || goal)), i = on.length > 2 && r.dist > 200 ? on.findIndex((c, i) => i && !by_rail(c)) : -1, k = on[i];    // two corners along, or the end
    s.spot = k ? { lat: k.lat, lng: k.lng, name: k.name } : { lat: goal.lat, lng: goal.lng, end: true };
    way = [...(k ? on.slice(0, i) : on), s.spot]; s.left -= way.reduce((d, p, i) => d + metres(i ? way[i - 1] : me, p), 0);
    s.ms = W.pace ? (W.grace + metres(me, s.spot) * 1.4 / W.pace) * 1000 : 0;
  };
  return {
    get later() { return later; },
    get state() { return { left: s.left === Infinity ? null : Math.round(s.left), spot: s.spot, ms: Math.round(s.ms) }; },
    step(me, goal, now) {
      const gone = at ? Math.min(10000, now - at) : 0; at = now; let there = false;
      if (W.pace) { seen.push([now, goal]); while (seen.length > 1 && now - seen[1][0] > 120000) seen.shift(); }
      if (s.spot && s.spot.end) { const d = metres(s.spot, goal); s.spot.lat = goal.lat; s.spot.lng = goal.lng; if (way) way[way.length - 1] = s.spot; if (d && metres(me, goal) > 300) s.spot = null; }
      if (metres(me, goal) <= W.near && !walled(me, goal)) there = true;
      else if (!s.spot || (!s.spot.end && metres(me, s.spot) <= W.near && !walled(me, s.spot))) plan(me, goal);      // close to a spot over the tracks, but still on them: walk on
      else if (!way) { const keep = { ...s }; plan(me, goal); if (later) { Object.assign(s, keep); return null; } if (s.spot && !(s.spot.name === keep.spot.name)) way = [keep.spot]; Object.assign(s, keep); way = way || [s.spot]; }      // after a reload
      else if (!W.pace && astray(me)) plan(me, goal);
      else if (W.pace && !s.spot.end && metres(me, goal) + W.near < metres(s.spot, goal) - 60) plan(me, goal);    // the chariot went another way
      else if (W.pace && !s.spot.end && seen.some(([, p]) => metres(p, goal) >= W.moving)) s.ms -= gone;
      if (there) return { ...goal, there, way: [], ms: s.ms };
      return s.spot && { ...s.spot, way, ms: s.ms, late: !!W.pace && !s.spot.end && s.ms <= 0 };
    },
  };
}
