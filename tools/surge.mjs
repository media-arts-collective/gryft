/* Where the price's numbers come from, and what the price does in a night. node tools/surge.mjs

   One chariot and a line of riders is a queue with one server. David W. Low, Optimal Dynamic Pricing
   Policies for an M/M/s Queue, Operations Research 22(3), 1974, pages 545 to 561: when people come at
   random, and fewer of them the higher the price, the price that earns the most, less what waiting
   costs, never goes down as the line gets longer. best() finds those prices, by going round and round
   until they settle. Our own guesses, in GUESS, go in; ahead in server/Code.gs is a straight line
   through what comes out. How many people look hardly matters: 6 or 25 an hour give the same line. */
import fs from 'node:fs';
export const GUESS = { ride: 1 / 3, wait: 1000, looks: 15 };      // hours a ride takes, cents an hour of waiting is worth to a rider, people an hour who look at the price
/* mean: what a ride is worth to people, on average, spread as exp(-price / mean). Answers the best price with 0, 1, 2 ... riders in line. */
export function best(mean, { ride, wait, looks } = GUESS, most = 40) {
  const done = 1 / ride, all = looks + done; let v = new Float64Array(most + 1), d = v;
  for (let k = 0; k < 20000; k++) {
    const w = new Float64Array(most + 1); d = v.map((x, n) => x - (n < most ? v[n + 1] : 2 * x - (v[n - 1] ?? x)));      // d: what one rider more costs everybody else
    for (let n = 0; n <= most; n++) w[n] = (looks * mean * Math.exp(-1 - d[n] / mean) - wait * n + done * v[Math.max(0, n - 1)] + looks * v[n]) / all;
    const z = w[0]; let off = 0; for (let n = 0; n <= most; n++) { w[n] -= z; off = Math.max(off, Math.abs(w[n] - v[n])); } v = w; if (off < 1e-7) break;
  }
  return Array.from(d, x => x + mean);
}
/* The same, for the mean at which open is the best price with nobody in line. As parts of open. */
export function ladder(open, guess = GUESS) { let a = open / 20, b = open; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (best(m, guess)[0] > open) b = m; else a = m; } return best(a, guess).map(p => p / open); }

/* A night with pretend riders. rule: { price(hour, line), book(hour), hour() }. worth: half of the
   people would pay more than that, in cents. Chance comes from seed, so that two rules get the same people. */
export function night(rule, { hours, looks, worth, ride = GUESS.ride, seed = 1 }) {
  let s = seed * 2654435761 >>> 0; const dice = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, gap = m => -Math.log(1 - dice()) * m;
  const seen = [], ends = [], waits = []; let t = 0, free = 0, money = 0, next = 1, rides = 0;
  for (;;) {
    t += gap(1 / looks); if (t > hours) break; for (; next <= t; next++) rule.hour();
    const line = ends.filter(e => e > t).length, p = rule.price(t, line), pays = worth * Math.exp(.8 * Math.sqrt(-2 * Math.log(1 - dice())) * Math.cos(2 * Math.PI * dice())), long = (gap(ride / 4) + gap(ride / 4) + gap(ride / 4) + gap(ride / 4)), books = p !== null && pays >= p;
    if (books) { const at = Math.max(t, free); free = at + long; ends.push(free); waits.push((at - t) * 60); money += p; rides++; rule.book(t); }
    seen.push({ t, p, line, books });
  }
  for (; next <= hours; next++) rule.hour();
  return { seen, ends, rides, money, wait: rides ? waits.reduce((a, b) => a + b) / rides : 0, longest: Math.max(0, ...waits), after: rule.price(hours, 0) };
}
const SET = Object.fromEntries([...fs.readFileSync(new URL('../server/Code.gs', import.meta.url), 'utf8').matchAll(/\b(open|step|ahead|stop): ([\d.]+)/g)].map(m => [m[1], +m[2]]));
export const now = () => { let base = SET.open; return { price: (t, line) => { const p = base * (1 + SET.ahead * line); return p >= SET.stop ? null : p; }, book: () => { base *= SET.step; }, hour: () => { base /= SET.step; } }; };
/* Until December 31, 2026: a tenth more for each booking, a tenth less for each day. */
export const before = () => { let base = SET.open, at = 0, shut = false; const p = t => base / 1.1 ** ((t - at) / 24); return { price: t => shut ? null : p(t), book: t => { base = p(t) * 1.1; at = t; shut ||= base >= SET.stop; }, hour() {} }; };

if (process.argv[1] && process.argv[1].endsWith('surge.mjs')) {
  const l = ladder(SET.open), $ = c => '$' + (c / 100).toFixed(2);
  console.log('riders in line   best    ours'); for (const n of [0, 1, 2, 3, 4, 5, 6, 8, 10]) console.log(String(n).padStart(8), $(l[n] * SET.open).padStart(14), $(SET.open * (1 + SET.ahead * n)).padStart(7));
  for (const [name, hours, looks] of [['quiet night: 4 hours, 3 people look', 4, .75], ['busy night: 5 hours, 75 people look', 5, 15]]) for (const worth of [500, 1000, 2500]) {
    console.log(`\n${name}, half would pay ${$(worth)}`);
    for (const [who, rule] of [['before', before], ['now', now]]) { const N = 2000, a = {}; for (let i = 1; i <= N; i++) { const r = night(rule(), { hours, looks, worth, seed: i }); for (const k of ['rides', 'money', 'wait', 'longest', 'after']) a[k] = (a[k] || 0) + (r[k] ?? 10000) / N; } console.log(`  ${who.padEnd(7)} ${a.rides.toFixed(1)} rides, ${$(a.money / a.rides)} each, ${$(a.money)} in all, ${a.wait.toFixed(0)} minutes to wait, ${a.longest.toFixed(0)} at most. Then ${$(a.after)}`); }
  }
}
