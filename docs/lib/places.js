/* Finds a corner, a street address or a well-known place in the words someone typed. It looks
   only in the lists in corners.js, addresses.js and city.js, so nothing typed here goes to any
   service. The driver's page loads the corners alone.
   around.js has Jefferson, St. Bernard and the numbers that city.js hasn't got. It is fetched
   only when find() gets a second argument and an address or a corner isn't surely in the city's
   lists. Until it's here find() says null, and then calls that argument to be asked again.
   farther() fetches it at once: a promise while something typed is waiting for it, or for the open
   map, or null.
     find('chartres & frenchmen')  ->  { name, lat, lng }
     find('2405 port st')          ->  { name, lat, lng }, worked out between known house numbers
     find('canal and carrollton')  ->  { name, lat, lng }, where the two lines of houses cross
     find('cafe du monde')         ->  { name, lat, lng }
     find('royal st')              ->  { name, line: [spots along it] }
     find('30.4515, -91.1871')     ->  { name, lat, lng }, anywhere at all
     find('the blue house')        ->  null
   nearest(spot) is the name of the corner within 150 metres of it, or nothing.
   place_near(spot, sharp, fine) is what the pickup box says there: { name, lat, lng, sharp }, or null
   when no list has it. fine: the position is good enough for a house number. If not, it's a corner
   or a block. sharp: it is good enough to be the rider's own spot, or else lat and lng are that place's.
   On a page with streets.js, a third set of lists is what that has read around the phone, anywhere
   on earth. The city's own lists go first, and near the phone in another city that one's. */
'use strict';
function nearest(p) {
  let best = null, gap = 150;
  for (const c of CORNERS) { const m = metres(p, c); if (m < gap) { gap = m; best = c; } }
  return best ? best.name : '';
}
/* The lists are read at the first word typed, so opening the page doesn't wait for them. */
let finder = null, far_lists = null, far_fetch = null, far_soon = 0, far_missed = 0; const far_asks = new Set();
const numbers = ({ lat, lng }) => ({ name: lat.toFixed(5) + ', ' + lng.toFixed(5), lat, lng });
function spot_in(text) { const m = text.match(/^\s*(-?\d{1,2}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)\s*$/); return m && Math.abs(m[1]) <= 85 && Math.abs(m[2]) <= 180 ? numbers({ lat: +m[1], lng: +m[2] }) : null; }
/* The lists that streets.js has made of the map around the phone, or null. */
let local = null, local_at = 0; function local_lists() { if (typeof streets === 'undefined' || !streets.count) return null; if (local_at !== streets.count) { local_at = streets.count; const l = streets.lists(); local = l && read_lists(l); if (local) local.away = metres(l.home, { lat: 29.965, lng: -90.055 }) > 40000; } return local; }
const place_near = (p, sharp, fine = sharp) => (finder ??= read_lists()).near(p, sharp, fine) || local_lists()?.near(p, sharp, fine) || null;
/* The towns around the city: a middle, how far from it a place may be, in metres, and zip codes. */
const TOWNS = `Metairie 30.000 -90.178 9 70001 70002 70003 70004 70005 70006|Kenner 29.994 -90.242 8 70062 70063 70065|River Ridge 29.960 -90.216 5|Harahan 29.940 -90.203 5 70123|Elmwood 29.955 -90.189 5|Jefferson 29.966 -90.155 6 70121|Gretna 29.905 -90.050 8 70053 70056|Terrytown 29.902 -90.030 5|Harvey 29.885 -90.070 8 70058|Marrero 29.875 -90.110 9 70072|Estelle 29.845 -90.105 7|Westwego 29.905 -90.142 7 70094|Bridge City 29.930 -90.170 5|Avondale 29.908 -90.200 7|Waggaman 29.920 -90.225 7|Lafitte 29.690 -90.100 12 70067 70036|Arabi 29.955 -90.000 4 70032|Chalmette 29.943 -89.965 6 70043|Meraux 29.930 -89.925 6 70075|Violet 29.898 -89.895 6 70092|Poydras 29.870 -89.888 7|St Bernard 29.850 -89.800 18 70085`
  .split('|').map(l => { const [, name, lat, lng, r, zips] = l.match(/^(.+?) (\S+) (\S+) (\d+)(.*)$/); return { name, lat: +lat, lng: +lng, r: r * 1000, zips: zips.trim().split(' ') }; });
/* The town that some words end with, and the words without it. "Metairie Rd" and "Royal & Kenner" name streets. */
function town_in(text) {
  const t = text.replace(/[,\s]+(usa|united states)\s*$/i, ''), zip = (t.match(/\b(70\d\d\d)(-\d{4})?\s*$/) || [])[1], bare = t.replace(/[,\s]+70\d\d\d(-\d{4})?\s*$/, '').replace(/[,\s]+(la|louisiana)\.?\s*$/i, '');
  for (const x of TOWNS) {
    const m = bare.match(new RegExp('^(.*[^,\\s])(\\s*,\\s*|\\s+)(?:old\\s+|jean\\s+)?' + x.name.replace(/^St /, '(?:st\\.?|saint) ').replace(' ', '\\s+') + '$', 'i'));
    if (m && !/(^\d+|&|\+|\/|@|\band|\bat)$/i.test(m[1]) && (m[2].includes(',') || (/\d+\s+\S|&|\band\b/i.test(m[1]) && !/^St /.test(x.name)))) return { town: x, rest: m[1] };
  }
  const x = zip && TOWNS.find(x => x.zips.includes(zip)); return x ? { town: x, rest: bare } : null;
}
function find(text, again) {
  const xy = spot_in(text); if (xy) return xy;
  const f = finder ??= read_lists(), l = local_lists(); if (l && l.away && (l.sure(text) || !f(text))) { const b = l(text); if (b) return b; }
  const o = in_town(text, again, f); if (far_asks.has(again) || (o && !(o.line && f.exact(text)))) return o;
  /* No list has it, or only its street without that number. The open map may: around the phone, or along that street. */
  const b = l && l(text); if (b && !b.line && (!o || l.sure(text))) return b;
  if (again && typeof streets !== 'undefined' && !wider && f.exact(text) && (o || l)) { const w = streets.wide(o && o.line); if (w) (wider = w.then(() => { wider = null; })).then(again); } return o || b;
}
let wider = null;
function in_town(text, again, f) {
  const a = f(text); if (!again) return a; const t = town_in(text); if (!t && (f.sure(text) || !f.exact(text))) return a;
  if (far_lists) { const b = far_lists(t ? t.rest : text, t && t.town); if (t) return b && !b.line ? b : null; return b && !b.line && (!a || a.line || far_lists.sure(text)) ? b : a; }
  if (Date.now() - far_missed < 10000) return a;      // no signal for it just now
  far_asks.add(again); if (!far_fetch) { clearTimeout(far_soon); far_soon = setTimeout(farther, 700); } return null;
}
const PLACES_AT = typeof document === 'object' && document.currentScript ? document.currentScript.src : '';
function farther() {
  if (far_fetch || !far_asks.size) return far_fetch || wider;
  clearTimeout(far_soon);
  return far_fetch = new Promise(done => {
    const s = document.createElement('script'), end = () => { clearTimeout(slow); if (far_fetch === null) return; if (typeof AROUND === 'object') far_lists = read_lists(AROUND); else far_missed = Date.now(); far_fetch = null; const l = [...far_asks]; far_asks.clear(); done(); for (const f of l) f(); };
    const slow = setTimeout(end, 12000); s.onload = s.onerror = end; s.src = new URL('around.js?1', PLACES_AT).href; document.head.append(s);
  });
}
function read_lists(more) {
  /* A line of houses: a street's name and the spots of some of its house numbers. */
  const LINES = more && more.lines ? more.lines : [], CROSS = more ? more.corners || [] : CORNERS, HOME = (more && more.home) || { lat: 29.965, lng: -90.055 };
  if (!more && typeof ADDRESS_LIST === 'string') for (const l of ADDRESS_LIST.split('\n')) {
    const [street, ...rest] = l.split('|');
    LINES.push({ street, at: rest.map(p => { const [n, a, b] = p.split(' '); return { n: +n, lat: 29.9 + a / 1e5, lng: -90 - b / 1e5 }; }) });
  }
  const NAMED = [];
  const D = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', two = (p, i) => D.indexOf(p[i]) * 62 + D.indexOf(p[i + 1]), spot = (p, s = 29.86, w = -90.15) => ({ lat: s + two(p, 0) / 1e4, lng: w + two(p, 2) / 1e4 });
  const add = (list, s, w) => { for (const l of list.split('\n')) { const [street, at] = l.split('|'); LINES.push({ street, at: at.split(' ').map(p => ({ n: parseInt(p.slice(4), 36), ...spot(p, s, w) })) }); } };
  if (more) { if (!more.lines) for (const l of more) add(l.list, l.s, l.w); }
  else if (typeof CITY_LIST === 'string') {
    add(CITY_LIST);
    for (const l of NAME_LIST.split('\n')) { const [name, at] = l.split('|'); NAMED.push({ name, ...spot(at) }); }
  }
  const TYPE = /^(st|str|street|ave?|avenue|blvd|boulevard|pl|place|dr|drive|rd|road|aly|alley|ct|court|ln|lane|way|walk|hwy|highway|pkwy|parkway|cir|circle|ter|terrace)$/;
  const TYPED = { str: 'st', street: 'st', av: 'ave', avenue: 'ave', boulevard: 'blvd', place: 'pl', drive: 'dr', road: 'rd', alley: 'aly', court: 'ct', lane: 'ln', highway: 'hwy', parkway: 'pkwy', circle: 'cir', terrace: 'ter' };
  const SAY = { saint: 'st', north: 'n', south: 's', east: 'e', west: 'w', no: 'n', so: 's', gov: 'governor', govenor: 'governor', '1st': 'first', '2nd': 'second', '3rd': 'third', '4th': 'fourth', '5th': 'fifth', '6th': 'sixth', '7th': 'seventh', '8th': 'eighth', '9th': 'ninth' };
  const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '');
  const words = t => plain(t).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(w => typeof SAY[w] === 'string' ? SAY[w] : w);
  /* A street by the words people use for it: no "Street" at the end, no "North" in front. */
  function core(w) { w = w.slice(); while (w.length > 1 && TYPE.test(w[w.length - 1])) w.pop(); if (w.length > 1 && /^[nsew]$/.test(w[0])) w.shift(); return w.join(' '); }
  const side = w => w.length > 1 && /^[nsew]$/.test(w[0]) ? w[0] : '', type = w => { const l = w[w.length - 1]; return w.length > 1 && TYPE.test(l) ? TYPED[l] || l : ''; };
  const streets = Object.create(null);                        // by those words: its corners and its lines of houses
  const street = name => streets[core(words(name))] ??= { name, corners: [], lines: [] };
  for (const c of CROSS) { const [a, b] = c.name.split(' & ').map(street); a.corners.push({ to: b, c }); b.corners.push({ to: a, c }); }
  for (const l of LINES) { const w = words(l.street); l.side = side(w); l.type = type(w); street(l.street).lines.push(l); }
  const keys = Object.keys(streets), close = keys.filter(k => streets[k].corners.length);   // close: the chariot's own neighborhood goes first

  /* How many slips apart two words are: a letter wrong, missing, extra, or two swapped. */
  function slips(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = [[...Array(b.length + 1).keys()]];
    for (let i = 1; i <= a.length; i++) { d[i] = [i]; for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } }
    return d[a.length][b.length];
  }
  /* The streets that some words could mean, best kind of match first. */
  function which(text) {
    const w = words(text), k = core(w), whole = w.join(' '), out = [];
    if (!k) return out;
    if (streets[k]) out.push([k]);
    for (const l of [close, keys]) out.push(l.filter(x => x.startsWith(k) || x.startsWith(whole)));
    if (k.length > 2) for (const l of [close, keys]) out.push(l.filter(x => x.split(' ').some(p => p.startsWith(k))));
    if (k.length > 4) for (const l of [close, keys]) { const d = l.map(x => [slips(k, x), x]), least = Math.min(...d.map(x => x[0])); if (least <= (k.length > 7 ? 2 : 1)) out.push(d.filter(x => x[0] === least).map(x => x[1])); }
    return out.filter(l => l.length).map(l => l.map(x => streets[x]));
  }
  /* "New Orleans, LA 70117" and "apt 3" say nothing about where on this map. */
  const trim = t => t.replace(/(\S*[^,\s])[,\s]+(?:new orleans|nola)\b(?!\s+(?:st|street)\b).*$/i, (all, w) => /^of$/i.test(w) ? all : w).replace(/[,\s]+(la|louisiana)?[,\s]*70[01]\d\d\b.*$/i, '').replace(/,\s*(la|louisiana|usa|united states)\b.*$/i, '').replace(/[,\s]+(apt|apartment|unit|suite|ste|#)\s*[\w-]+\s*(,.*)?$/i, '').replace(/^\s*(the\s+)?corner\s+of\s+/i, '').trim();
  const split = t => t.split(/\s*(?:&|\+|\/|@|\band\b|\bat\b|\bx\b|\bn\b(?=\s*$))\s*/i);

  /* A street's lines of houses that agree with "South" or "Avenue", where the words said so. */
  function said(s, text) {
    const w = words(text), d = side(w), t = type(w); let l = s.lines;
    if (d) { l = s.lines.filter(x => x.side === d); if (!l.length) l = s.lines.filter(x => !x.side); }
    return t && l.some(x => x.type === t) ? l.filter(x => x.type === t) : l;
  }
  function number(at, n) {
    const i = at.findIndex(p => p.n >= n), b = at[i], a = b && b.n === n ? b : at[i - 1];
    const end = at.find(p => Math.abs(p.n - n) <= 20);         // just past the last house on the street
    if (!a || !b) return end || null;
    if (b.n - a.n > 400) return null;                          // no houses known around it
    const k = a === b ? 0 : (n - a.n) / (b.n - a.n);
    return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k };
  }
  /* The same number can be on two streets of one name. The one nearest to home counts. */
  let hub = HOME; const first = l => l.sort((a, b) => metres(a, hub) - metres(b, hub))[0];      // hub: the town that the words name, or home
  function house(s, n, text) {
    const hits = said(s, text).map(l => { const p = number(l.at, n); return p && { name: n + ' ' + l.street, lat: p.lat, lng: p.lng }; }).filter(Boolean);
    return hits.length ? first(hits) : null;
  }

  /* Where two streets cross, from their houses alone. The last house stands short of the
     corner, so each line is carried on a little at both ends. */
  const EAST = 111320 * Math.cos((more && more.home ? HOME.lat : 29.96) * Math.PI / 180), flat = p => [(p.lng - HOME.lng) * EAST, (p.lat - HOME.lat) * 111320];
  function path(l, more) {
    if (l[more]) return l[more];
    const p = l.at.map(flat).filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 1), on = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [b[0] + (b[0] - a[0]) / d * more, b[1] + (b[1] - a[1]) / d * more]; };
    return l[more] = p.length < 2 ? p : [on(p[1], p[0]), ...p, on(p[p.length - 2], p[p.length - 1])];
  }
  function crossing(a, b, more) {
    const p = path(a, more), q = path(b, more), out = [];
    for (let i = 1; i < p.length; i++) for (let j = 1; j < q.length; j++) {
      const [x, y] = p[i - 1], [u, v] = q[j - 1], dx = p[i][0] - x, dy = p[i][1] - y, du = q[j][0] - u, dv = q[j][1] - v, d = dx * dv - dy * du;
      if (Math.abs(d) < 1e-6) continue;
      const t = ((u - x) * dv - (v - y) * du) / d, r = ((u - x) * dy - (v - y) * dx) / d;
      if (t >= 0 && t <= 1 && r >= 0 && r <= 1) out.push({ lat: HOME.lat + (y + dy * t) / 111320, lng: HOME.lng + (x + dx * t) / EAST });
    }
    return out;
  }
  const bare = l => l.street.replace(/ \w+$/, x => TYPE.test(x.trim().toLowerCase()) ? '' : x);
  function cross(from, to, a, b) {
    if (from.length * to.length > 60) return [];
    const out = [];
    for (const s of from) for (const x of to) if (s !== x) {
      let hits = []; for (const more of [80, 170]) if (!hits.length) for (const l of said(s, a)) for (const m of said(x, b)) for (const p of crossing(l, m, more)) hits.push({ name: bare(l) + ' & ' + bare(m), ...p });
      if (hits.length) out.push(first(hits));
    }
    return out;
  }

  /* Everything the words fit: an address, or corners. */
  function fits(t) {
    const num = t.match(/^(\d+)(?:[a-z]|\s*(?:1\/2|½|-\s*\d+))?\s+(.+)$/i);
    if (num) {
      const n = +num[1], on = num[2].split(',')[0].trim() || num[2], w = on.split(/\s+/);
      const try_ = (l, x) => l.map(s => house(s, n, x)).filter(Boolean);
      /* "3000 magazine st garden district": what follows the street is dropped, a word at a time. */
      for (let i = w.length; i; i--) { const x = w.slice(0, i).join(' '), s = streets[core(words(x))], hit = s && try_([s], x); if (hit && hit.length) return hit; }
      for (const l of which(on)) { const hit = try_(l, on); if (hit.length) return hit; }
      return [];
    }
    let parts = split(t).filter(Boolean);
    if (parts.length === 1) {                                  // "frenchmen chartres", with nothing between them
      const w = t.split(/[\s,]+/);
      for (let i = 1; i < w.length; i++) { const p = [w.slice(0, i).join(' '), w.slice(i).join(' ')], [a, b] = p.map(x => streets[core(words(x))]); if (a && b && a !== b && (a.corners.some(c => c.to === b) || cross([a], [b], ...p).length)) { parts = p; break; } }
      if (parts.length === 1 && !/[&+/@]|\band\b/i.test(t)) return [];
    }
    if (!parts.length) return [];
    const meet = (from, to) => { const out = []; for (const s of from) for (const { to: x, c } of s.corners) if ((!to || to.includes(x)) && !out.some(o => o.s === s && o.x === x)) out.push({ s, x, name: s.name + ' & ' + x.name, lat: c.lat, lng: c.lng }); return out; };
    const [a, b] = parts.map(which); if (!a.length) return [];
    if (!b) return meet(a[0]);
    /* Press Street is Homer Plessy Way by the river now. */
    const now = l => l.map(s => s === streets.press ? streets['homer plessy'] || s : s);
    const turns = a.flatMap((x, i) => b.map((y, j) => [i + j, x, y])).sort((p, q) => p[0] - q[0]);
    for (const [, x, y] of turns) for (const hit of [() => meet(x, y), () => meet(now(x), now(y)), () => cross(x, y, parts[0], parts[1])]) { const l = hit(); if (l.length) return l; }
    return [];
  }

  /* A bar or a hotel by its name, or by enough of it that only one place fits. */
  const called = t => words(t.replace(/&/g, ' and ')).join(' ').replace(/^the /, '');
  const known = NAMED.map(p => ({ p, k: called(p.name) }));
  const one = l => l.length && l.every(x => metres(x.p, l[0].p) < 120) ? l[0].p : null;
  const exactly = t => { const k = called(t); return k ? one(known.filter(x => x.k === k)) : null; };
  function partly(t) { const k = called(t); if (k.length < 5) return null; const l = known.filter(x => x.k.startsWith(k)); if (l.length) return one(l);
    const inside = known.filter(x => (' ' + x.k).includes(' ' + k)); if (inside.length) return one(inside);
    return one(known.filter(x => slips(k, x.k) < 2 || slips(k, x.k.split(' ').slice(0, k.split(' ').length).join(' ')) < 2)); }

  const clean = o => o && ({ name: o.name, lat: o.lat, lng: o.lng });
  function find(text, town) {
    hub = town || HOME; const o = look(text); hub = HOME;
    return !o || !town ? o : o.line || metres(o, town) > town.r ? null : { ...o, name: o.name + ', ' + town.name };
  }
  function look(text) {
    const t = trim(text), num = /^\s*\d+\s/.test(t);
    if (!t) return null;
    if (!num && !streets[core(words(t))]) { const p = exactly(text) || exactly(t); if (p) return clean(p); }
    const f = fits(t);
    if (f.length === 1) return clean(f[0]);
    if (f.length) return null;
    if (num) {                                                  // a number that street hasn't got: the street, if that is one
      const s = streets[core(words(t.replace(/^\d+\S*\s+/, '').split(',')[0]))];
      return clean(exactly(text) || exactly(t)) || (s ? alone(s, t.replace(/^\d+\S*\s+/, '')) : null);
    }
    const s = which(t)[0] || [], long = core(words(t)).length > 3;
    if (s.length !== 1 || !long) return s.length > 1 && s[0].corners.length ? null : clean(partly(t));
    return alone(s[0], t);
  }
  /* The street alone: its corners in order, end to end, or its houses. */
  function alone(s, t) {
    if (s.corners.length < 2) {
      const l = said(s, t).map(x => [Math.min(...x.at.map(p => metres(p, HOME))), x]).sort((a, b) => a[0] - b[0])[0];
      return l ? { name: l[1].street, line: l[1].at.map(({ lat, lng }) => ({ lat, lng })) } : null;
    }
    const p = s.corners.map(c => c.c), tall = Math.max(...p.map(c => c.lat)) - Math.min(...p.map(c => c.lat)) > Math.max(...p.map(c => c.lng)) - Math.min(...p.map(c => c.lng));
    return { name: s.name, line: p.map(({ lat, lng }) => ({ lat, lng })).sort((a, b) => tall ? a.lat - b.lat : a.lng - b.lng) };
  }
  /* Whether some words are an address or a corner, and whether these lists have just that one:
     no letter guessed, and no "West" or "Drive" that the street here doesn't have. */
  find.exact = text => { const t = trim(text); return /^\s*\d+\S*\s+\S/.test(t) || split(t).filter(Boolean).length > 1; };
  const agree = (s, x) => { const w = words(x), d = side(w), t = type(w); return !!s && (!s.lines.length || ((!d || s.lines.some(l => l.side === d)) && (!t || s.lines.some(l => l.type === t)))); };
  find.sure = text => {
    const t = trim(text), num = t.match(/^(\d+)\S*\s+(.+)$/); if (exactly(text) || exactly(t)) return true;
    if (num) { const w = num[2].split(',')[0].trim().split(/\s+/); for (let i = w.length; i; i--) { const x = w.slice(0, i).join(' '), s = streets[core(words(x))]; if (s) return agree(s, x) && !!house(s, +num[1], x); } return false; }
    const p = split(t).filter(Boolean); if (p.length < 2) return false; const o = look(text); return !!o && !o.line && p.slice(0, 2).every(x => agree(streets[core(words(x))], x));
  };
  /* The other way round: the house number at a spot, between the two known ones it's nearest to. */
  find.near = (p, sharp, fine = sharp) => {
    const P = flat(p); let best = null, gap = 800;
    for (const l of LINES) for (let i = 0; i < l.at.length; i++) {
      const b = l.at[i], a = l.at[i - 1] || b, A = flat(a), B = flat(b), x = B[0] - A[0], y = B[1] - A[1], d2 = x * x + y * y, joined = d2 < 90000 && b.n - a.n <= 400;
      const k = joined && d2 ? Math.max(0, Math.min(1, ((P[0] - A[0]) * x + (P[1] - A[1]) * y) / d2)) : 1, d = Math.hypot(P[0] - A[0] - k * x, P[1] - A[1] - k * y);
      if (d < gap) { const n = a.n + (b.n - a.n) * k, end = k < .5 ? a.n : b.n; gap = d; best = { street: l.street, n: end + 2 * Math.round((n - end) / 2), lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k }; }      // the same side of the street as the known one
    }
    let corner = null, off = 500; for (const c of CROSS) { const m = metres(p, c); if (m < off) { off = m; corner = c; } }
    if (fine && best && gap < 120) return { name: best.n + ' ' + best.street, lat: p.lat, lng: p.lng, sharp };
    if (corner && (!fine || off < 250)) return { name: corner.name, ...(sharp ? { lat: p.lat, lng: p.lng } : { lat: corner.lat, lng: corner.lng }), sharp };
    return best && { name: (Math.floor(best.n / 100) * 100 || best.n) + ' ' + best.street, ...(sharp ? { lat: p.lat, lng: p.lng } : { lat: best.lat, lng: best.lng }), sharp };
  };
  return find;
}
