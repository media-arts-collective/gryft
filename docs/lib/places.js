/* Finds a corner or a street address in the words someone typed. It looks only in the
   lists in corners.js and addresses.js, so nothing typed here goes to any service.
     find('chartres & frenchmen')  ->  { name, lat, lng }
     find('2405 port st')          ->  { name, lat, lng }, worked out between known house numbers
     find('royal st')              ->  { name, line: [corners along it] }
     find('the blue house')        ->  null
   guess(words, near) gives up to four that the words could become, nearest first.
   nearest(spot) is the name of the corner within 150 metres of it, or nothing. */
'use strict';
const ADDRESSES = typeof ADDRESS_LIST === 'string' ? ADDRESS_LIST.split('\n').map(l => {
  const [street, ...rest] = l.split('|');
  return { street, at: rest.map(p => { const [n, a, b] = p.split(' '); return { n: +n, lat: 29.9 + a / 1e5, lng: -90 - b / 1e5 }; }) };
}) : [];
function nearest(p) {
  let best = null, gap = 150;
  for (const c of CORNERS) { const m = metres(p, c); if (m < gap) { gap = m; best = c; } }
  return best ? best.name : '';
}
const { find, guess } = (() => {
  const TYPE = /^(st|str|street|ave?|avenue|blvd|boulevard|pl|place|dr|drive|rd|road|aly|alley|ct|court|ln|lane|way|walk)$/;
  const SAY = { saint: 'st', north: 'n', south: 's', no: 'n', so: 's', gov: 'governor', govenor: 'governor' };
  const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '');
  const words = t => plain(t).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(w => SAY[w] || w);
  /* A street by the words people use for it: no "Street" at the end, no "North" in front. */
  function core(w) { w = w.slice(); while (w.length > 1 && TYPE.test(w[w.length - 1])) w.pop(); if (w.length > 1 && /^[ns]$/.test(w[0])) w.shift(); return w.join(' '); }
  const streets = {};                                         // by those words: its corners and its house numbers
  const street = name => streets[core(words(name))] ??= { name, corners: [], numbers: null };
  for (const c of CORNERS) { const [a, b] = c.name.split(' & ').map(street); a.corners.push({ to: b, c }); b.corners.push({ to: a, c }); }
  for (const a of ADDRESSES) { const s = street(a.street); if (!s.numbers || s.numbers.at.length < a.at.length) s.numbers = a; }
  const keys = Object.keys(streets);

  /* How many slips apart two words are: a letter wrong, missing, extra, or two swapped. */
  function slips(a, b) {
    const d = [[...Array(b.length + 1).keys()]];
    for (let i = 1; i <= a.length; i++) { d[i] = [i]; for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } }
    return d[a.length][b.length];
  }
  /* The streets that some words could mean, best kind of match only. */
  function which(text) {
    const w = words(text), k = core(w), whole = w.join(' ');
    if (!k) return [];
    if (streets[k]) return [streets[k]];
    let hit = keys.filter(x => x.startsWith(k) || x.startsWith(whole));
    if (!hit.length && k.length > 2) hit = keys.filter(x => x.split(' ').some(p => p.startsWith(k)));
    if (!hit.length && k.length > 4) { const d = keys.map(x => [slips(k, x), x]).sort((a, b) => a[0] - b[0]), least = d[0][0]; if (least <= (k.length > 7 ? 2 : 1)) hit = d.filter(x => x[0] === least).map(x => x[1]); }
    return hit.map(x => streets[x]);
  }
  /* "New Orleans, LA 70117" and "apt 3" say nothing about where on this map. */
  const trim = t => t.replace(/[,\s]+(new orleans|nola)\b.*$/i, '').replace(/[,\s]+(la|louisiana)?[,\s]*7011\d.*$/i, '').replace(/[,\s]+(apt|apartment|unit|suite|ste|#)\s*[\w-]+\s*$/i, '').replace(/^\s*(the\s+)?corner\s+of\s+/i, '').trim();
  const split = t => t.split(/\s*(?:&|\+|\/|@|\band\b|\bat\b|\bx\b|\bn\b(?=\s*$))\s*/i);

  function number(s, n) {
    const at = s.numbers ? s.numbers.at : [], i = at.findIndex(p => p.n >= n), b = at[i], a = b && b.n === n ? b : at[i - 1];
    const end = at.find(p => Math.abs(p.n - n) <= 20);         // just past the last house on the street
    if (!a || !b) return end || null;
    if (b.n - a.n > 400) return null;                          // no houses known around it
    const k = a === b ? 0 : (n - a.n) / (b.n - a.n);
    return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k };
  }
  const short = s => s.numbers ? s.numbers.street : s.name;
  /* Everything the words fit: corners, then addresses. */
  function fits(text) {
    const t = trim(text), num = t.match(/^(\d+)\s*(?:1\/2|½|-\s*\d+|[a-z](?=\s))?\s+(.+)$/i);
    if (num) return which(num[2]).map(s => { const p = number(s, +num[1]); return p && { name: +num[1] + ' ' + short(s), lat: p.lat, lng: p.lng }; }).filter(Boolean);
    let parts = split(t);
    if (parts.length === 1) {                                  // "frenchmen chartres", with nothing between them
      const w = t.split(/[\s,]+/);
      for (let i = 1; i < w.length; i++) { const a = streets[core(words(w.slice(0, i).join(' ')))], b = streets[core(words(w.slice(i).join(' ')))]; if (a && b && a !== b && a.corners.some(c => c.to === b)) { parts = [a.name, b.name]; break; } }
    }
    if (parts.length < 2) return [];
    const meet = (from, to) => { const out = []; for (const s of from) for (const { to: x, c } of s.corners) if ((!to || to.includes(x)) && !out.some(o => o.s === s && o.x === x)) out.push({ s, x, name: s.name + ' & ' + x.name, lat: c.lat, lng: c.lng }); return out; };
    const [a, b] = parts.filter(Boolean).map(which); if (!a) return [];
    const out = meet(a, b);
    if (out.length || !b) return out;
    /* Press Street is Homer Plessy Way by the river now. */
    const now = l => l.map(s => s === streets.press ? streets['homer plessy'] : s);
    return meet(now(a), now(b));
  }
  const clean = o => ({ name: o.name, lat: o.lat, lng: o.lng });
  function find(text) {
    const f = fits(text);
    if (f.length === 1) return clean(f[0]);
    const s = f.length || /^\s*\d/.test(text) ? [] : which(trim(text));
    if (s.length !== 1 || s[0].corners.length < 2 || core(words(trim(text))).length < 4) return null;
    /* The street alone: its corners in order, end to end. */
    const p = s[0].corners.map(c => c.c), tall = Math.max(...p.map(c => c.lat)) - Math.min(...p.map(c => c.lat)) > Math.max(...p.map(c => c.lng)) - Math.min(...p.map(c => c.lng));
    return { name: s[0].name, line: p.map(({ lat, lng }) => ({ lat, lng })).sort((a, b) => tall ? a.lat - b.lat : a.lng - b.lng) };
  }
  function guess(text, near) {
    let f = fits(text);
    if (!f.length && !/^\s*\d/.test(text) && core(words(text)).length > 1) f = which(trim(text)).flatMap(s => s.corners.map(({ to, c }) => ({ name: s.name + ' & ' + to.name, lat: c.lat, lng: c.lng })));
    const far = p => (p.lat - near.lat) ** 2 + ((p.lng - near.lng) * .866) ** 2, seen = new Set();
    return f.sort((a, b) => far(a) - far(b)).filter(p => !seen.has(p.name) && seen.add(p.name)).slice(0, 4).map(clean);
  }
  return { find, guess };
})();
