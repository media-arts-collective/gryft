// Stand-ins for the rehearsal: Google's database and login, and a phone in a frame of its own.
// No packages needed. Everything runs FAST times real speed.
export const FAST = +(globalThis.process?.env.FAST || 10);
const st = globalThis.setTimeout, ct = globalThis.clearTimeout;
const T0 = Date.now(); export const now = () => T0 + (Date.now() - T0) * FAST;
export const sleep = s => new Promise(r => st(r, s * 1000 / FAST));          // in the phones' seconds
export const when = async (f, s = 10) => { const t = now(); for (;;) { if (await f()) return Math.max(1, Math.round((now() - t) / 1000)); if (now() - t > s * 1000) return 0; await new Promise(r => st(r, 10)); } };

/* ---- the database: reads database.rules.json and applies it, written from Firebase's description of its rules ---- */
String.prototype.matches = function (re) { return re.test(this); };
class Snap { constructor(v, par, root) { this.v = v === undefined ? null : v; this.p = par; this.r = root || this; }
  child(k) { let s = this; for (const x of String(k).split('/')) s = new Snap(s.v && typeof s.v === 'object' ? s.v[x] : null, s, this.r); return s; }
  val() { return this.v; } exists() { return this.v !== null; } parent() { return this.p; } hasChildren(a) { return a.every(k => this.child(k).exists()); } hasChild(k) { return this.child(k).exists(); }
  isNumber() { return typeof this.v === 'number'; } isString() { return typeof this.v === 'string'; } isBoolean() { return typeof this.v === 'boolean'; } }
const at = (t, p) => p.reduce((o, k) => o && typeof o === 'object' ? o[k] ?? null : null, t);
const put = (t, p, v) => { if (!p.length) return v; const o = t && typeof t === 'object' ? { ...t } : {}; const c = put(o[p[0]] ?? null, p.slice(1), v); if (c === null || (typeof c === 'object' && !Object.keys(c).length)) delete o[p[0]]; else o[p[0]] = c; return Object.keys(o).length ? o : null; };
export function database(rulesText) {
  const rules = JSON.parse(rulesText).rules, db = { tree: null, log: [] }, users = {}, tokens = {}, fresh = {};
  const test = (e, env) => { if (typeof e === 'boolean') return e; try { return !!new Function(...Object.keys(env), 'return (' + e + ')')(...Object.values(env)); } catch { return false; } };
  const walk = (r, k, env) => { if (!r || typeof r !== 'object') return [null, env]; if (k in r) return [r[k], env]; const v = Object.keys(r).find(x => x[0] === '$'); return v ? [r[v], { ...env, [v]: k }] : [null, env]; };
  function allowed(kind, p, next, auth, t) {
    const root = new Snap(db.tree), after = new Snap(next); let env = { root, now: t, auth }, r = rules, d = root, n = after, yes = false;
    for (let i = 0; ; i++) { if (r && r['.' + kind] !== undefined && test(r['.' + kind], { ...env, data: d, newData: n })) yes = true; if (i === p.length) break; [r, env] = walk(r, p[i], env); d = d.child(p[i]); n = n.child(p[i]); }
    return yes;
  }
  function valid(r, d, n, env, p) {                                          // along the way down, then everything below that is new
    if (n.v === null) return true;
    if (r && r['.validate'] !== undefined && !test(r['.validate'], { ...env, data: d, newData: n })) return false;
    const keys = p.length ? [p[0]] : typeof n.v === 'object' ? Object.keys(n.v) : [];
    return keys.every(k => { const [r2, e2] = walk(r, k, env); return valid(r2, d.child(k), n.child(k), e2, p.slice(1)); });
  }
  db.admin = (p, v) => { db.tree = put(db.tree, p.split('/').filter(Boolean), v); };
  db.user = (email, pw, driver) => { const id = 'u' + Object.keys(users).length; users[email] = { id, pw }; if (driver) db.admin('drivers/' + id, true); return id; };
  const issue = id => { const a = 'id-' + id + '-' + Math.random(), b = 're-' + id + '-' + Math.random(); tokens[a] = { uid: id, until: now() + 3600e3 }; fresh[b] = id; return [a, b]; };
  /* One request. Answers { status, value }. owner: the test itself, past every rule. */
  db.answer = (method, url, b, owner) => {
    const u = new URL(url, 'http://x'), out = (status, v) => ({ status, value: JSON.parse(JSON.stringify(v)) });
    if (u.pathname.includes('signUp')) { const j = JSON.parse(b), id = db.user(j.email, j.password); return out(200, { localId: id, idToken: issue(id)[0] }); }                          // for rules.test.mjs
    if (u.pathname.includes('signInWithPassword')) { const j = JSON.parse(b), x = users[j.email]; if (!x || x.pw !== j.password) return out(400, {}); const [a, r] = issue(x.id); return out(200, { idToken: a, refreshToken: r, expiresIn: '3600', localId: x.id }); }
    if (u.pathname.includes('/token')) { const id = fresh[new URLSearchParams(b).get('refresh_token')]; if (!id) return out(400, {}); const [a, r] = issue(id); return out(200, { id_token: a, refresh_token: r, expires_in: '3600', user_id: id }); }
    const p = decodeURIComponent(u.pathname).replace(/\.json$/, '').split('/').filter(Boolean), tk = u.searchParams.get('auth'), k = tokens[tk], t = Math.round(now());
    if (tk && (!k || k.until < t)) return out(401, { error: 'expired' });
    const auth = k ? { uid: k.uid } : null;
    if (owner) {
      if (method === 'GET') return out(200, at(db.tree, p));
      const v = method === 'DELETE' ? null : JSON.parse(b, (_, x) => x && x['.sv'] === 'timestamp' ? t : x);
      if (method === 'PATCH') for (const [k, x] of Object.entries(v)) db.admin([...p, k].join('/'), x); else db.admin(p.join('/'), v);
      return out(200, v);
    }
    if (method === 'GET') return allowed('read', p, db.tree, auth, t) ? out(200, at(db.tree, p)) : out(401, {});
    const v = method === 'DELETE' ? null : JSON.parse(b, (_, x) => x && x['.sv'] === 'timestamp' ? t : x), next = put(db.tree, p, v);
    if (!allowed('write', p, next, auth, t) || !valid(rules, new Snap(db.tree), new Snap(next), { root: new Snap(db.tree), now: t, auth }, p)) return out(401, {});
    db.tree = next; db.log.push([t, method, p.join('/'), v]); return out(200, v);
  };
  db.get = p => at(db.tree, p.split('/').filter(Boolean)); db.hails = () => Object.values(db.get('hails') || {});
  return db;
}

/* ---- a phone: storage that outlives the page, a signal, a location, a screen that locks ----
   how: 'reload', or 'navigate' for a page that was just opened, on which Lux plays its rainbow door
   net: 'ok' | 'off' (fails at once) | 'hang' (never answers) | 'lost' (arrives, but the answer doesn't) */
export const PASS = { code: 'for-tests-only-0123456789', print: '994e72db0ef214b22e6a7e05c2fcf9c9e7b50560a02d5028910d00e9f33052db' };     // works in the tests only
export class Phone {
  constructor(site, db, geo, o = {}) { Object.assign(this, { site, db, geo, net: 'ok', locked: false, perm: true, store: new Map(), tab: new Map(), errors: [], went: null, lateBy: 0, wakeOk: true, locks: [], search: '', hash: '', pay: false, card: 'ok', said: [], bell: 'default', passes: [PASS.print], how: 'reload', ...o }); }
  /* The page is written into a frame, so the stand-ins are there before its own code. Going to another page only
     sets `went`. No map pictures are loaded: they would be thousands. pay: false is a site with no payment set up. */
  async open(p = '') {
    this.shutQuietly(); this.went = null;
    const base = new URL(p, this.site).href, set = `Object.assign(window.GRYFT,{passes:${JSON.stringify(this.passes)},database:'https://db.test/',webKey:'test',drive:true,server:'${this.db.server ? 'https://server.test/' : ''}',lux:'${this.db.lux ? 'https://lux.test/' : ''}',authTest:'https://db.test/'${this.pay ? '' : ",pay:''"}})`;
    /* lux/ opens the first page with a few things added. Its own words for that are run here, so what is tested is what it makes. */
    let page = await (await fetch(base + 'index.html')).text(); const lux = (page.match(/const lux = (page => page[\s\S]*?);\n/) || [])[1]; if (lux) page = new Function('page', 'return (' + lux + ')(page)')(await (await fetch(new URL('index.html', this.site))).text());
    if (lux) { const js = await (await fetch(new URL('lib/hail.js', this.site))).text(); page = page.replace(/<script src="lib\/hail\.js[^>]*>/, () => '<script>' + js); }      // into the page, for the stand-ins below
    const src = page.replace('<head><base href="../">', '<head>')
      .replace(/location\.(search|hash)/g, 'PHONE.$1').replace(/location\.href = ([^;]+)/g, 'PHONE.went = $1').replace(/location\.(?:replace|assign)\(/g, 'PHONE.go(').replace(/location\.reload\(/g, 'PHONE.go(')
      .replace('<head>', `<head><base href="${lux ? this.site : base}"><meta http-equiv="Content-Security-Policy" content="img-src 'self' data:"><script>parent.fitting(window)</script>`).replace(/(<script src="[^"]*config\.js[^"]*"><\/script>)/, `$1<script>${set}</script>`);
    const f = this.frame = document.createElement('iframe'); document.getElementById('phones').append(f); this.w = f.contentWindow;
    window.fitting = w => w.frameElement.phone.fit(w); f.phone = this;
    this.w.document.open(); this.w.document.write(src); this.w.document.close();
    await new Promise(r => { if (this.w.document.readyState === 'complete') r(); else this.w.addEventListener('load', r); }); return this;
  }
  go(where) { this.went = where ?? 'reload'; }
  fit(w) {
    const me = this, page = { dead: false, held: [] }; this.page = page;
    const run = f => { if (page.dead) return; if (me.locked) page.held.push(f); else f(); };
    w.PHONE = me; w.onerror = m => { me.errors.push(String(m)); }; w.addEventListener('unhandledrejection', e => { me.errors.push(String(e.reason && e.reason.stack || e.reason)); });
    w.history.pushState = w.history.replaceState = (s, t, to) => { me.search = me.hash = ''; };              // a frame shares its history with this page
    let n = 0; const live = new Map();
    w.setTimeout = (f, ms = 0, ...a) => { const id = ++n; live.set(id, st(() => run(() => { if (live.delete(id)) f(...a); }), ms / FAST)); return id; };
    w.clearTimeout = w.clearInterval = id => { ct(live.get(id)); live.delete(id); };
    w.setInterval = (f, ms) => { const id = ++n; const go = () => live.set(id, st(() => run(() => { if (live.has(id)) { go(); f(); } }), ms / FAST)); go(); return id; };
    page.end = () => { page.dead = true; for (const t of live.values()) ct(t); };
    w.Date.now = () => Math.round(now() + me.lateBy); const p0 = now(); w.performance.now = () => now() - p0; w.performance.getEntriesByType = () => [{ type: me.how }];
    Object.defineProperty(w, 'localStorage', { configurable: true, value: { getItem: k => me.store.get(k) ?? null, setItem: (k, v) => { if (!page.dead) me.store.set(k, String(v)); }, removeItem: k => { if (!page.dead) me.store.delete(k); } } });
    Object.defineProperty(w, 'sessionStorage', { configurable: true, value: { getItem: k => me.tab.get(k) ?? null, setItem: (k, v) => { if (!page.dead) me.tab.set(k, String(v)); }, removeItem: k => { if (!page.dead) me.tab.delete(k); } } });       // each phone has a tab of its own
    /* Stripe's form: press pays with `card`, one of the cards in server.mjs, or 'closed' for an Apple Pay sheet that was shut. */
    w.Stripe = key => ({
      elements: o => { me.form = { key, ...o }; return { update: x => Object.assign(me.form, x), create: () => ({ mount(b) { b.textContent = 'card'; }, destroy() { me.form = null; } }), submit: async () => me.card === 'closed' ? { error: { type: 'validation_error', message: 'closed' } } : {} }; },
      createConfirmationToken: async () => ({ confirmationToken: { id: 'ctoken_' + me.card } }),
      handleNextAction: async ({ clientSecret }) => me.bank === 'no' ? { error: { message: 'Not approved.' } } : (me.db.server.stripe.approve(clientSecret), {}) });
    /* Alerts: bell is what the person has said to the phone's own question. rung: alerts shown. */
    const N = w.Notification = function () {}; Object.defineProperty(N, 'permission', { get: () => me.bell }); N.requestPermission = async () => { me.asked = (me.asked || 0) + 1; return me.bell = me.answer || 'granted'; };
    const reg = { pushManager: { getSubscription: async () => me.sub || null, subscribe: async o => me.sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/' + (me.name = 'phone' + Math.random()), options: { applicationServerKey: o.applicationServerKey.buffer }, unsubscribe: async () => { me.sub = null; } } } };
    w.PushManager = function () {}; Object.defineProperty(w.navigator, 'serviceWorker', { value: { register: async () => reg, ready: Promise.resolve(reg) } });
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
    w.fetch = (u, o = {}) => new Promise((yes, no) => {
      if (page.dead) return;                                              // taking a frame away makes the browser say goodbye for it. A dead battery doesn't
      const net = me.net, fail = () => run(() => no(new TypeError('no signal')));
      if (o.signal) o.signal.addEventListener('abort', () => run(() => no(new Error('timed out'))));
      if (String(u).startsWith('https://server.test/') && me.db.server.away) return void st(fail, 3); const lux = String(u).startsWith('https://lux.test/');
      if (net === 'off') return void st(fail, 3); if (net === 'hang') return;
      const last = !!o.keepalive, answer = lux ? me.db.lux.post(String(o.body)) : String(u).startsWith('https://server.test/') ? me.db.server.post(String(o.body)) : me.db.answer(o.method || 'GET', String(u), o.body === undefined ? undefined : String(o.body));
      if (net !== 'lost') st(() => { if (last || !page.dead) run(() => yes({ status: answer.status, ok: answer.status < 300, json: async () => answer.value })); }, 3);
    });
    const watches = new Map(); let g = 0; page.watches = watches;
    const fix = () => ({ coords: { latitude: me.geo[0], longitude: me.geo[1], accuracy: me.geo[2] ?? 8 } });
    const ask = (y, x) => st(() => run(() => me.perm === false ? x?.({ code: 1 }) : me.geo ? y(fix()) : null), 5);
    Object.defineProperty(w.navigator, 'geolocation', { value: {
      getCurrentPosition: ask, watchPosition: (y, x) => { const id = ++g; watches.set(id, y); ask(p => watches.has(id) && y(p), x); return id; }, clearWatch: id => watches.delete(id) } });
    page.tick = () => { if (me.perm && me.geo) for (const y of watches.values()) run(() => y(fix())); };
    Object.defineProperty(w.navigator, 'wakeLock', { value: { request: async () => { if (!me.wakeOk) throw new Error('low battery'); const l = Object.assign(new w.EventTarget(), { released: false, release: async () => { if (l.released) return; l.released = true; l.dispatchEvent(new w.Event('release')); } }); me.locks.push(l); return l; } } });
    Object.defineProperty(w.document, 'hidden', { get: () => me.away });
  }
  get away() { return this.locked || !!this.behind; }
  move(...geo) { this.geo = geo; this.page.tick(); }
  lock() { for (const l of this.locks) l.release(); this.locked = false; this.behind = true; this.w.document.dispatchEvent(new this.w.Event('visibilitychange')); this.behind = false; this.locked = true; }        // screen off: the page hears it, then freezes
  unlock() { this.locked = false; const h = this.page.held.splice(0); this.w.document.dispatchEvent(new this.w.Event('visibilitychange')); h.forEach(f => f()); this.page.tick(); }
  shutQuietly() { if (this.frame) { this.page.end(); this.frame.remove(); this.frame = null; } this.locked = false; }                                                   // battery dies, or the phone throws the page away
  shut() { this.w.dispatchEvent(new this.w.Event('pagehide')); this.shutQuietly(); }                      // the person closes or reloads it
  $(q) { return this.w.document.querySelector(q); }
  shown(q) { let e = this.$(q); if (!e) return false; for (; e && e !== this.w.document; e = e.parentElement) if (e.hidden) return false; return true; }
  tap(q) { if (!this.shown(q)) throw new Error('not on screen: ' + q); if (!this.$(q).disabled) this.$(q).click(); }
  type(q, t) { this.$(q).value = t; }
  // rider
  /* Where a member's page stands. Lead: no chariot is out, so the way leads to the destination. Map: it's out, and the pickup. */
  get rider() { if (this.went === 'tip/') return 'Tip'; if (!this.shown('#ride')) return 'Ride form'; return { lead: 'Lead', come: 'Map', on: 'On board', over: 'Over' }[this.$('#ride').dataset.state]; }
  ready() { return when(() => !this.$('html').classList.contains('waiting') && !this.$('#go').disabled, 30); }      // the server has answered, and Ride can be pressed
  async cancel() { this.tap('#hail'); await sleep(.7); this.tap('#yes'); }
  async ride(where, to = 'Royal & Piety') { if (!this.frame) await this.open('lux/'); if (where) this.type('#where', where); else await when(() => this.$('#where').value); if (this.$('#dest') && !this.$('#dest').value) this.type('#dest', to); await this.ready(); this.tap('#go'); }
  // driver
  get driver() { for (const p of ['login', 'idle', 'riding']) if (this.shown('#' + p)) return p === 'riding' ? this.$('#state').getAttribute('aria-label') : p; }
  async pickup(q = '.pin.hail') { this.$(q).click(); await sleep(1); this.$(q).click(); }         // two presses on the rider
  get pins() { return this.w.document.querySelectorAll('.pin.hail, #asks button').length; }
  async drive() { await this.open('driver/'); if (this.driver === 'login') { this.type('#email', 'driver@example.com'); this.type('#password', 'pw'); this.$('#form').dispatchEvent(new this.w.Event('submit', { cancelable: true })); await when(() => this.driver === 'idle'); } if (this.driver === 'idle') this.tap('#start'); }
}
