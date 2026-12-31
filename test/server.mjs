// Runs server/Code.gs outside Google, with stand-ins for Google's services and for Stripe.
// Used by the rehearsal and by server-local.mjs. No packages, and nothing reaches the real ones.
import { now } from './fake.mjs';

/* SHA-256 at once, since a browser's own only answers later. */
const K = [], H0 = []; for (let n = 2; K.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (H0.length < 8) H0.push((n ** .5 % 1) * 2 ** 32 | 0); K.push((n ** (1 / 3) % 1) * 2 ** 32 | 0); } }
export function sha256(b) {
  const l = b.length, m = new Uint8Array((l + 72 >> 6) + (l % 64 === 56 ? 0 : 0) << 6), h = [...H0], w = new Int32Array(64), v = new DataView(m.buffer); m.set(b); m[l] = 128; v.setUint32(m.length - 4, l * 8);
  for (let o = 0; o < m.length; o += 64) {
    for (let i = 0; i < 64; i++) { if (i < 16) w[i] = v.getInt32(o + i * 4); else { const a = w[i - 15], c = w[i - 2], r = (x, n) => x >>> n | x << 32 - n; w[i] = w[i - 16] + (r(a, 7) ^ r(a, 18) ^ a >>> 3) + w[i - 7] + (r(c, 17) ^ r(c, 19) ^ c >>> 10) | 0; } }
    let [a, c, d, e, f, g, i2, j] = h; const r = (x, n) => x >>> n | x << 32 - n;
    for (let i = 0; i < 64; i++) { const t = j + (r(f, 6) ^ r(f, 11) ^ r(f, 25)) + (f & g ^ ~f & i2) + K[i] + w[i] | 0, u = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + (a & c ^ a & d ^ c & d) | 0; j = i2; i2 = g; g = f; f = e + t | 0; e = d; d = c; c = a; a = t + u | 0; }
    [a, c, d, e, f, g, i2, j].forEach((x, i) => { h[i] = h[i] + x | 0; });
  }
  const o = new DataView(new ArrayBuffer(32)); h.forEach((x, i) => o.setInt32(i * 4, x)); return [...new Int8Array(o.buffer)];
}
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');

/* Stripe. The cards: ok, declined, bank (the bank asks first), and bad (no such token). */
function pretendStripe() {
  const s = { all: {}, once: {}, sessions: [], backs: [], freed: [], asked: [], off: false }, id = p => p + '_' + uuid().replace(/-/g, '');
  const show = p => ({ ...p, amount_received: p.status === 'succeeded' ? p.taken ?? p.amount : 0, latest_charge: p.charged ? { refunded: !!p.refunded, disputed: false, payment_method_details: { card: { last4: '4242' } } } : null });
  const write = (p, f) => { p.amount = +f.amount; p.description = f.description; for (const [a, b] of Object.entries(f)) { const m = a.match(/^metadata\[(\w+)\]$/); if (m) p.metadata[m[1]] = b; } };
  s.paid = () => Object.values(s.all).filter(p => p.status === 'succeeded' && !p.refunded); s.approve = secret => { const p = Object.values(s.all).find(p => p.client_secret === secret); p.status = p.capture_method === 'manual' ? 'requires_capture' : 'succeeded'; p.charged = 1; };
  s.answer = (method, path, f = {}, h) => {
    const u = new URL(path, 'http://x/'), no = (c, e) => [c, { error: e }]; s.asked.push(method + ' ' + u.pathname);
    if (s.off) return no(500, { type: 'api_error' }); if (!/^Bearer [rs]k_(live|test)_good/.test(h.Authorization)) return no(401, { type: 'invalid_request_error', message: 'key' });
    if (method === 'post' && u.pathname === '/payment_intents') {
      if (Object.keys(f).some(k => /^(payment_method_types|automatic_payment_methods)/.test(k)) || f['allowed_payment_method_types[0]'] !== 'card') return no(400, { type: 'invalid_request_error', message: 'not in this version' });      // as Stripe says since 2026-09-30
      if (f.confirm && f.confirmation_token === 'ctoken_none') return no(s.lock === 'tokens' ? 403 : 400, { code: 'resource_missing' });
      if (!(+f.amount >= 50)) return no(400, { code: 'amount_too_small' });
      const k = h['Idempotency-Key'], same = JSON.stringify(f); if (k && s.once[k]) return s.once[k][0] === same ? [200, show(s.all[s.once[k][1]])] : no(400, { type: 'idempotency_error' });
      const p = { id: id('pi'), client_secret: id('secret'), currency: f.currency, capture_method: f.capture_method, status: 'requires_payment_method', metadata: {}, charged: 0 }; write(p, f);
      s.all[p.id] = p; if (k) s.once[k] = [same, p.id]; return [200, show(p)];
    }
    if (u.pathname === '/customers') return s.more ? [200, { data: [] }] : no(403, { type: 'invalid_request_error' });
    if (u.pathname === '/payment_intents') return [200, { data: Object.values(s.all).map(show), has_more: false }];
    if (u.pathname === '/payment_method_domains') { s.domain = f.domain_name; return [200, {}]; } if (u.pathname === '/charges') return [200, { data: [] }];
    if (u.pathname === '/refunds') { const p = s.all[f.payment_intent]; if (s.lock === 'refunds') return no(403, {}); if (!p) return no(404, { code: 'resource_missing' }); if (h['Idempotency-Key'] !== 'back-' + p.id) return no(400, {}); if (!p.refunded) { p.refunded = true; s.backs.push(p); } return [200, {}]; }
    const [, , pi, act] = u.pathname.split('/'), p = s.all[pi]; if (!p) return no(404, { code: 'resource_missing' }); if (method === 'get') return [200, show(p)];
    if (act === 'cancel') { if (p.status === 'canceled' || p.status === 'succeeded') return no(400, { code: 'payment_intent_unexpected_state' }); p.status = 'canceled'; s.freed.push(p); return [200, show(p)]; }
    if (act === 'capture') { if (p.status !== 'requires_capture') return no(400, { code: 'payment_intent_unexpected_state' }); if (+f.amount_to_capture > p.amount || +f.amount_to_capture < 50) return no(400, { code: 'amount' }); p.taken = +f.amount_to_capture; for (const k of ['end', 'day', 'driver']) p.metadata[k] = f['metadata[' + k + ']']; p.status = 'succeeded'; if (s.lose) { s.lose = false; return no(500, {}); } return [200, show(p)]; }
    if (p.status === 'requires_capture' && act) return no(400, { code: 'payment_intent_unexpected_state' });
    if (['succeeded', 'canceled'].includes(p.status)) return no(400, { code: 'payment_intent_unexpected_state' });
    if (!act) { write(p, f); return [200, show(p)]; }
    if (f.confirmation_token === 'ctoken_ok' || f.payment_method === 'pm_card_visa') { p.status = p.capture_method === 'manual' ? 'requires_capture' : 'succeeded'; p.charged++; } else if (f.confirmation_token === 'ctoken_bank') p.status = 'requires_action'; else if (f.confirmation_token === 'ctoken_declined') { p.status = 'requires_payment_method'; return no(402, { type: 'card_error', message: 'Your card was declined.' }); } else return no(400, { code: 'resource_missing' });
    return [200, show(p)];
  };
  return s;
}

/* The script, with a database from fake.mjs. more: text run after it, inside it. */
export function makeServer(code, db, settings = {}) {
  const store = new Map(Object.entries({ STRIPE_KEY: 'rk_live_good', STRIPE_PUBLIC: 'pk_live_x', OPEN: 'yes', ...settings })), cache = new Map(), me = { stripe: pretendStripe(), triggers: [], pushes: [], log: [], store, away: false, later: 0 }; let held = false;
  const reply = (c, v) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(v ?? null) });
  const fetch = (url, o = {}) => {
    if (url.startsWith('https://api.stripe.com/v1/')) return reply(...me.stripe.answer(o.method || 'get', url.slice(26), o.payload, o.headers));
    if (/firebaseio/.test(url)) { if (o.headers.Authorization !== 'Bearer owner-token') throw new Error('not the owner'); const a = db.answer(o.method.toUpperCase(), new URL(url).pathname, o.payload, true); return reply(a.status, a.value); }
    me.pushes.push({ url, ...o }); return reply(me.gone && url.includes(me.gone) ? 410 : 201, '');
  };
  const utf = t => [...new Int8Array(new TextEncoder().encode(t).buffer.slice(0))];
  const world = {
    UrlFetchApp: { fetch, fetchAll: l => l.map(r => fetch(r.url, r)) }, ScriptApp: { getOAuthToken: () => 'owner-token', getProjectTriggers: () => me.triggers.map(n => ({ getHandlerFunction: () => n })), newTrigger: n => ({ timeBased: () => ({ everyHours: () => ({ create: () => { me.triggers.push(n); } }) }) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => store.get(k) ?? null, setProperty: (k, v) => { store.set(k, v); } }) },
    CacheService: { getScriptCache: () => ({ get: k => { const c = cache.get(k); return c && c[1] > now() ? c[0] : null; }, put: (k, v, s) => { if (s > 21600) throw new Error('six hours at most'); cache.set(k, [v, now() + s * 1000]); } }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (held) throw new Error('waits for itself'); held = true; }, releaseLock() { held = false; } }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => t }) },
    Utilities: { formatDate: (d, z) => new Intl.DateTimeFormat('en-CA', { timeZone: z }).format(d), DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, getUuid: uuid, computeDigest: (a, t) => sha256(new TextEncoder().encode(t)), base64EncodeWebSafe: b => btoa(String.fromCharCode(...b.map(x => (x + 256) % 256))).replace(/\+/g, '-').replace(/\//g, '_'), newBlob: t => ({ getBytes: () => utf(t) }) },
    Date: class extends Date { static now() { return Math.round(now()) + me.later; } }, console: { log: (...a) => me.log.push(a.join(' ')), error: (...a) => me.log.push('ERROR ' + a.join(' ')) },
  };
  const f = new Function(...Object.keys(world), code + '\nreturn { doPost, doGet, beat, start, day, owed, overdue, drawLoot, tidy, study, forget, SET };')(...Object.values(world));
  Object.assign(me, f); me.ask = q => JSON.parse(f.doPost({ postData: { contents: typeof q === 'string' ? q : JSON.stringify(q) } }));
  me.post = body => ({ status: 200, value: me.ask(body) });
  return me;
}
