// Stand-ins for the rehearsal: Google's database and login, and a phone. Everything runs FAST times real speed.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import {createRequire} from 'node:module';
const {JSDOM, VirtualConsole} = createRequire(process.env.MODS + '/')('jsdom');
export const FAST = +(process.env.FAST || 10);
const T0 = Date.now(); export const now = () => T0 + (Date.now() - T0) * FAST;
export const sleep = s => new Promise(r => setTimeout(r, s * 1000 / FAST));          // in the phones' seconds
export const when = async (f, s = 10) => { const t = now(); for (;;) { if (await f()) return Math.max(1, Math.round((now() - t) / 1000)); if (now() - t > s * 1000) return 0; await new Promise(r => setTimeout(r, 10)); } };

/* ---- the database: reads database.rules.json and applies it, written from Firebase's description of its rules ---- */
String.prototype.matches = function (re) { return re.test(this); };
class Snap { constructor(v, par, root) { this.v = v === undefined ? null : v; this.p = par; this.r = root || this; }
  child(k) { let s = this; for (const x of String(k).split('/')) s = new Snap(s.v && typeof s.v === 'object' ? s.v[x] : null, s, this.r); return s; }
  val() { return this.v; } exists() { return this.v !== null; } parent() { return this.p; } hasChildren(a) { return a.every(k => this.child(k).exists()); } hasChild(k) { return this.child(k).exists(); }
  isNumber() { return typeof this.v === 'number'; } isString() { return typeof this.v === 'string'; } isBoolean() { return typeof this.v === 'boolean'; } }
const at = (t, p) => p.reduce((o, k) => o && typeof o === 'object' ? o[k] ?? null : null, t);
const put = (t, p, v) => { if (!p.length) return v; const o = t && typeof t === 'object' ? { ...t } : {}; const c = put(o[p[0]] ?? null, p.slice(1), v); if (c === null || (typeof c === 'object' && !Object.keys(c).length)) delete o[p[0]]; else o[p[0]] = c; return Object.keys(o).length ? o : null; };
export function database(rulesFile, port = 0) {
  const rules = JSON.parse(fs.readFileSync(rulesFile, 'utf8')).rules, db = { tree: null, log: [] }, users = {}, tokens = {}, fresh = {};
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
  db.server = http.createServer((q, s) => { let b = ''; q.on('data', c => b += c); q.on('end', () => {
    const u = new URL(q.url, 'http://x'), out = (c, v) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(v)); };
    if (u.pathname.includes('signUp')) { const j = JSON.parse(b), id = db.user(j.email, j.password); return out(200, { localId: id, idToken: issue(id)[0] }); }                          // for rules.test.mjs
    if (u.pathname.includes('signInWithPassword')) { const j = JSON.parse(b), x = users[j.email]; if (!x || x.pw !== j.password) return out(400, {}); const [a, r] = issue(x.id); return out(200, { idToken: a, refreshToken: r, expiresIn: '3600' }); }
    if (u.pathname.includes('/token')) { const id = fresh[new URLSearchParams(b).get('refresh_token')]; if (!id) return out(400, {}); const [a, r] = issue(id); return out(200, { id_token: a, refresh_token: r, expires_in: '3600' }); }
    const p = decodeURIComponent(u.pathname).replace(/\.json$/, '').split('/').filter(Boolean), tk = u.searchParams.get('auth'), k = tokens[tk], t = Math.round(now());
    if (tk && (!k || k.until < t)) return out(401, { error: 'expired' });
    const auth = k ? { uid: k.uid } : null;
    if (q.headers.authorization === 'Bearer owner') { db.admin(p.join('/'), JSON.parse(b)); return out(200, null); }
    if (q.method === 'GET') return allowed('read', p, db.tree, auth, t) ? out(200, at(db.tree, p)) : out(401, {});
    const v = q.method === 'DELETE' ? null : JSON.parse(b, (_, x) => x && x['.sv'] === 'timestamp' ? t : x), next = put(db.tree, p, v);
    if (!allowed('write', p, next, auth, t) || !valid(rules, new Snap(db.tree), new Snap(next), { root: new Snap(db.tree), now: t, auth }, p)) return out(401, {});
    db.tree = next; db.log.push([t, q.method, p.join('/'), v]); out(200, v);
  }); });
  db.get = p => at(db.tree, p.split('/').filter(Boolean)); db.hails = () => Object.values(db.get('hails') || {});
  return new Promise(ok => db.server.listen(port, '127.0.0.1', () => { db.url = 'http://127.0.0.1:' + db.server.address().port + '/'; ok(db); }));
}

/* ---- the site, with config.js pointed at the stand-in ---- */
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
export const site = (docs, dbUrl) => new Promise(ok => { const s = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(docs, p); if (!f.startsWith(docs) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (p === '/config.js') b += `;Object.assign(window.GRYFT,{database:'${dbUrl}',webKey:'test',authTest:'${dbUrl}',pass:{price:'$100',link:'',test:true}})`;
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(b); }).listen(0, '127.0.0.1', () => ok({ s, url: 'http://127.0.0.1:' + s.address().port + '/' })); });

/* ---- a phone: storage that outlives the page, a signal, a location, a screen that locks ----
   net: 'ok' | 'off' (fails at once) | 'hang' (never answers) | 'lost' (arrives, but the answer doesn't) */
export class Phone {
  constructor(base, geo, o = {}) { Object.assign(this, { base, geo, net: 'ok', locked: false, perm: true, store: new Map(), errors: [], went: null, lateBy: 0, wakeOk: true, locks: [], ...o }); }
  async open(p = '') {
    const me = this; this.shutQuietly(); this.went = null; const vc = new VirtualConsole();
    vc.on('jsdomError', e => { if (/navigation/i.test(e.message)) me.went = true; else me.errors.push(e.message + ' ' + (e.cause?.stack || e.detail?.stack || '').slice(0, 300)); });
    this.dom = await JSDOM.fromURL(this.base + p, { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc, beforeParse: w => me.fit(w) });
    this.w = this.dom.window; if (this.w.document.readyState !== 'complete') await new Promise(r => this.w.addEventListener('load', r)); return this;
  }
  fit(w) {
    const me = this, page = { dead: false, held: [] }; this.page = page;
    const run = f => { if (page.dead) return; if (me.locked) page.held.push(f); else f(); };
    const real = { st: setTimeout, ct: clearTimeout }; let n = 0; const live = new Map();
    w.setTimeout = (f, ms = 0, ...a) => { const id = ++n; live.set(id, real.st(() => run(() => { if (live.delete(id)) f(...a); }), ms / FAST)); return id; };
    w.clearTimeout = w.clearInterval = id => { real.ct(live.get(id)); live.delete(id); };
    w.setInterval = (f, ms) => { const id = ++n; const go = () => live.set(id, real.st(() => run(() => { if (live.has(id)) { go(); f(); } }), ms / FAST)); go(); return id; };
    page.end = () => { page.dead = true; for (const t of live.values()) real.ct(t); };
    w.Date.now = () => Math.round(now() + me.lateBy); const p0 = now(); w.performance.now = () => now() - p0;
    w.AbortSignal.timeout = ms => { const c = new w.AbortController(); w.setTimeout(() => c.abort(), ms); return c.signal; };
    Object.defineProperty(w, 'localStorage', { configurable: true, value: { getItem: k => me.store.get(k) ?? null, setItem: (k, v) => me.store.set(k, String(v)), removeItem: k => me.store.delete(k) } });
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
    Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get: () => 390 }); Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get: () => 520 });
    w.fetch = (u, o = {}) => new Promise((yes, no) => {
      const net = me.net, fail = () => run(() => no(new TypeError('no signal')));
      if (o.signal) o.signal.addEventListener('abort', () => run(() => no(new Error('timed out'))));
      if (net === 'off') return void real.st(fail, 3); if (net === 'hang') return;
      const body = o.body && typeof o.body !== 'string' ? String(o.body) : o.body;
      fetch(String(u), { method: o.method, body }).then(async r => { const j = await r.json(); if (net === 'lost') return; if (!o.keepalive && page.dead) return; run(() => yes({ status: r.status, ok: r.ok, json: async () => j })); }, fail);
    });
    const watches = new Map(); let g = 0; page.watches = watches;
    const fix = () => ({ coords: { latitude: me.geo[0], longitude: me.geo[1], accuracy: me.geo[2] ?? 8 } });
    const ask = (y, x) => real.st(() => run(() => me.perm === false ? x?.({ code: 1 }) : me.geo ? y(fix()) : null), 5);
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
  shutQuietly() { if (this.dom) { this.page.end(); this.dom.window.close(); this.dom = null; } this.locked = false; }                                                   // battery dies, or the phone throws the page away
  shut() { this.w.dispatchEvent(new this.w.Event('pagehide')); this.shutQuietly(); }                      // the person closes or reloads it
  $(q) { return this.w.document.querySelector(q); }
  shown(q) { let e = this.$(q); if (!e) return false; for (; e && e !== this.w.document; e = e.parentElement) if (e.hidden) return false; return true; }
  tap(q) { if (!this.shown(q)) throw new Error('not on screen: ' + q); if (!this.$(q).disabled) this.$(q).click(); }
  type(q, t) { this.$(q).value = t; }
  // rider
  get rider() { if (this.shown('#choose')) return 'choose'; if (this.shown('#pay')) return 'pay'; const lost = this.$('#view').className === 'lost'; if (this.shown('#ride')) return this.$('#hail').textContent + (lost ? ' gray' : ' map'); return this.$('#go').textContent + ' form'; }
  async ride(where) { if (!this.dom) await this.open(); if (this.shown('#choose')) this.tap('#patron'); if (where) this.type('#where', where); else await when(() => this.$('#where').value); this.tap('#go'); if (this.shown('#pay')) this.tap('#paid'); }
  // driver
  get driver() { for (const p of ['login', 'idle', 'riding']) if (this.shown('#' + p)) return p === 'riding' ? this.$('#state').getAttribute('aria-label') : p; }
  async pickup(q = '.pin.hail') { this.$(q).click(); await sleep(1); this.$(q).click(); }         // two presses on the rider
  get pins() { return this.w.document.querySelectorAll('.pin.hail, #asks button').length; }
  async drive() { await this.open('driver/'); if (this.driver === 'login') { this.type('#email', 'driver@example.com'); this.type('#password', 'pw'); this.$('#form').dispatchEvent(new this.w.Event('submit', { cancelable: true })); await when(() => this.driver === 'idle'); } if (this.driver === 'idle') this.tap('#start'); }
}
