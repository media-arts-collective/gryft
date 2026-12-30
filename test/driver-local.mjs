// The driver's page, run without a browser: its own script, the real rules, a pretend database, and stand-ins
// for the screen and the map. Nothing to install: node test/driver-local.mjs     How it looks isn't tested here.
import fs from 'node:fs'; import vm from 'node:vm'; process.env.FAST = '1';
const { database, sleep, when } = await import('./fake.mjs');
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), html = read('docs/driver/index.html');
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  [' + JSON.stringify(x) + ']')); };

/* One page. Its timers run twenty times as fast, and the clock is the real one. */
function open(db, store = new Map(), server = 'https://server.test/') {
  const make = () => { const on = new Set(), at = new Map(), e = { hidden: false, disabled: false, textContent: '', innerHTML: '', value: '', className: '', dataset: {}, style: {}, kids: [],
    classList: { toggle: (c, y = !on.has(c)) => { y ? on.add(c) : on.delete(c); }, add: c => on.add(c), remove: c => on.delete(c), contains: c => on.has(c) },
    setAttribute: (k, v) => at.set(k, String(v)), removeAttribute: k => at.delete(k), getAttribute: k => at.get(k) ?? null, addEventListener() {}, blur() {}, querySelector: () => make(), querySelectorAll: () => [], replaceChildren(...k) { e.kids = k; } }; return e; };
  const el = {}; for (const m of html.replace(/<script[\s\S]*/, '').matchAll(/<(\w+)[^>]*\bid="(\w+)"([^>]*)>([^<]*)/g)) { const e = el[m[2]] = make(); e.hidden = /\bhidden\b/.test(m[0]); e.textContent = m[4]; for (const a of m[0].matchAll(/(aria-\w+)="([^"]*)"/g)) e.setAttribute(a[1], a[2]); for (const c of (m[0].match(/class="([^"]*)"/)?.[1] || '').split(' ')) e.classList.add(c); }
  const pins = new Set(), errors = [], page = { el, pins, errors, store, sent: [], net: true };
  const any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : any(), apply: () => any(), construct: () => any() });
  const marker = p => { const e = make(), m = { p, tap: null, addTo: () => m, on: (_, f) => (m.tap = f, m), setLatLng: q => (m.p = q, m), getElement: () => e, remove: () => pins.delete(m) }; pins.add(m); return m; };
  const w = { console, URL, URLSearchParams, AbortController, TextEncoder, crypto, performance, Uint8Array, clearTimeout, clearInterval, setTimeout: (f, t = 0, ...a) => setTimeout(f, t / 20, ...a), setInterval: (f, t) => setInterval(f, t / 20), addEventListener() {}, matchMedia: () => ({ matches: true, addEventListener() {} }), requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    navigator: { geolocation: { watchPosition: y => (setTimeout(y, 5, { coords: { latitude: 29.967, longitude: -90.056, accuracy: 8 } }), 1), clearWatch() {}, getCurrentPosition() {} }, wakeLock: { request: async () => ({ released: false, release: async () => {}, addEventListener() {} }) } },
    document: { hidden: false, getElementById: id => el[id], querySelectorAll: () => [], createElement: make, addEventListener() {} },
    fetch: async (u, o = {}) => { await new Promise(r => setTimeout(r, 2)); if (!page.net) throw new TypeError('no signal'); const a = db.answer(o.method || 'GET', String(u), o.body === undefined ? undefined : String(o.body)); page.sent.push((o.method || 'GET') + ' ' + new URL(u).pathname + (a.status === 200 ? '' : ' ' + a.status)); return { status: a.status, ok: a.status < 300, json: async () => a.value }; } };
  w.window = w.globalThis = w; const c = vm.createContext(w), run = (s, f) => vm.runInContext(s, c, { filename: f });
  w.GRYFT = { database: 'https://db.test/', webKey: 'test', authTest: 'https://db.test/', server };
  for (const f of ['lib/gryft.js', 'lib/corners.js', 'lib/places.js']) run(read('docs/' + f), f);
  /* The map and its drawing are stand-ins. What the page puts on it is what counts. */
  const L = any(); w.L = new Proxy(L, { get: (t, k) => k === 'marker' ? marker : L[k] }); run('makeChariot = () => ({ move() {}, forget() {} })', 'stand-ins');
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) run(m[1], 'driver/index.html');
  page.login = async () => { el.email.value = 'driver@example.com'; el.password.value = 'pw'; await el.form.onsubmit({ preventDefault() {} }); };
  page.money = () => ({ says: el.money.textContent, label: el.money.getAttribute('aria-label'), pressed: el.money.getAttribute('aria-pressed'), alarm: el.money.classList.contains('sign'), quiet: el.money.classList.contains('quiet') }); return page;
}
process.on('unhandledRejection', e => { ok('no errors', false, String(e && e.stack || e)); process.exit(1); });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), OFF = { says: '$', label: 'Charge the krewe', pressed: 'false', alarm: false, quiet: true }, ON = { ...OFF, pressed: 'true', quiet: false }, FULL = { says: '$100', label: 'Start the price over', pressed: null, alarm: true, quiet: true };
const fresh = (rules = read('database.rules.json')) => { const db = database(rules); db.user('driver@example.com', 'pw', true); return db; }, soon = (p, x) => when(() => same(p.money(), x), 4);

/* ---- the $ button ---- */
{ const db = fresh(), p = open(db); await p.login(); ok('no price yet: the $ as always', await soon(p, OFF), p.money());
  await p.el.money.onclick(); ok('a press charges the krewe', same(p.money(), ON) && db.get('switch/at') > 0, p.money());
  db.admin('market', { cents: 4321, at: Date.now() }); await sleep(1.8); ok('a price without a stop changes nothing', same(p.money(), ON), p.money());
  db.admin('market', { cents: 10000, at: Date.now(), stop: true }); ok('at $100 the button says so, by itself', await soon(p, FULL), p.money());
  p.net = false; await p.el.money.onclick(); ok('no signal: it stays, and so does the price', same(p.money(), FULL) && db.get('market/stop') === true && !p.el.money.disabled, p.money()); p.net = true;
  await p.el.money.onclick(); ok('one press clears the price, and it is the $ again', same(p.money(), ON) && db.get('market') === null, p.money()); ok('charging was left alone', db.get('switch/at') > 0);
  await p.el.money.onclick(); ok('and the next press stops charging', same(p.money(), OFF) && db.get('switch') === null, p.money()); }
{ const j = JSON.parse(read('database.rules.json')); delete j.rules.market; const db = fresh(JSON.stringify(j)), p = open(db); db.admin('market', { cents: 10000, at: 1, stop: true }); await p.login(); await when(() => p.sent.includes('GET /market.json 401'));
  await p.el.money.onclick(); ok('rules from before /market: the $ works as before', p.sent.includes('GET /market.json 401') && same(p.money(), ON), p.money()); }
{ const p = open(fresh(), undefined, ''); await p.login(); await sleep(.3); ok('no server set up: the button is hidden and nothing is asked', p.el.money.hidden && !p.sent.some(s => /market|switch/.test(s)), p.sent); }

/* ---- krewe riders ---- */
{ const db = fresh(), p = open(db), door = 'a'.repeat(64), one = '1'.repeat(32), two = '2'.repeat(32), old = '3'.repeat(32), R = 'riders/' + door + '/', rider = (m, id, b) => db.answer(m, 'https://db.test/' + R + id + '.json', b && JSON.stringify(b)).status, spot = { lat: 29.9645, lng: -90.0578, at: { '.sv': 'timestamp' } };
  db.admin('doors/' + door, 'krewe'); ok('a krewe phone asks with no chariot out', db.get('ride') === null && rider('PUT', one, spot) === 200 && rider('PUT', two, { ...spot, lat: 29.98, place: 'Royal & Frenchmen' }) === 200);
  db.admin(R + old, { lat: 29.96, lng: -90.05, at: Date.now() - 3700e3 }); await p.login(); await sleep(.3); ok('nobody shows before Start', p.pins.size === 0);
  p.el.start.onclick(); ok('the driver starts, and those who waited are on the map', await when(() => p.pins.size === 2, 3), p.pins.size); ok('the chariot is shared', await when(() => db.get('ride/lat') === 29.967, 3)); ok('one that went quiet over an hour ago is cleared away', await when(() => db.get(R + old) === null, 3));
  const pinOf = lat => [...p.pins].find(m => m.p.lat === lat); await pinOf(29.9645).tap(); ok('the first press only shows where they are', p.el.away.textContent !== '' && db.get(R + one).picked === undefined, p.el.away.textContent);
  await sleep(.6); await pinOf(29.9645).tap(); ok('the second marks them picked up, with no place left', same(Object.keys(db.get(R + one)).sort(), ['at', 'picked']) && p.pins.size === 1, db.get(R + one));
  ok('the page takes the mark away, and nothing comes back', rider('DELETE', one) === 200 && (await sleep(.5), p.pins.size === 1));
  await pinOf(29.98).tap(); ok('one is chosen', p.el.away.textContent === 'Royal & Frenchmen'); rider('DELETE', two); ok('and their page takes them away: gone from the map, and from the words', await when(() => p.pins.size === 0 && p.el.away.textContent === '', 3));
  rider('PUT', two, spot); await when(() => p.pins.size === 1, 3); await p.el.stop.onclick(); ok('Stop takes the chariot away, and a waiting rider stays', db.get('ride') === null && db.get(R + two) !== null && p.pins.size === 0); p.el.start.onclick(); ok('and is there again at the next Start', await when(() => p.pins.size === 1, 3)); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
