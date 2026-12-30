/* Gryft's server: a Google Apps Script web app. It sets the prices, checks with Stripe that
   a payment went through, puts the request in the database and alerts the driver's phone.
   How to put it in place is in README.md.

   No key is ever written here: this file is public. They go in the script's own settings,
   Project Settings, Script properties:
     STRIPE_KEY, STRIPE_PUBLIC   the live pair: a restricted key (rk_live_) and pk_live_
     TEST_KEY, TEST_PUBLIC       the test mode pair, for test/pay.html. No real money
     OPEN                        yes, and the site uses this server. Anything else, and the site
                                 goes on with the payment link in config.js
   SECRET and PUSH are made by the script itself. */
'use strict';

/* ---------- the settings: every number that may change ---------- */
const SET = {
  /* Money is in cents. A ride, by how many are waiting: from this many on, about this price, give or take. */
  ride: [{ from: 0, price: 1, noise: 1 }, { from: 3, price: 500, noise: 10 }, { from: 6, price: 1000, noise: 20 }],
  /* After the cents, by chance: a small raised fraction, as at a gas station, or a bar over the
     last digit, which then repeats for ever. For the eye only: a card is charged the whole cents. */
  tails: ['9/100', 'bar'],
  held: 3600,                  // seconds the price on a rider's screen stays theirs
  /* The loot box: drawn from least to most. lean: 1 is even odds, and higher leans to the most.
     A rider may type another amount instead, from least to top. */
  loot: { least: 500, most: 2000, lean: 4, top: 10000 },
  /* Who the loot is for, in 100 draws. on: false, and its share goes to the first one. wish: what
     the collective will ask that the money goes to. Kept in Stripe only, never shown to riders. */
  gives: [
    { to: 'Media Arts Collective', odds: 90, on: true },
    { to: 'Lafitte Greenway Partnership', odds: 5, on: true, wish: 'light art' },
    { to: 'Autism Society of Greater New Orleans', odds: 5, on: true, wish: 'sensory friendly art' },
  ],
  fee: { part: 1 / 12, shown: '8.33', bar: true },            // NOMAC's part of it, and how that is written. null, and there is none
  /* Walk to pickup, to a chariot that is out. Metres and seconds. total: how far in all, about
     fifteen minutes. near: this close counts as there. The time for a spot is grace, and its distance
     at pace metres a second, less than half of an ordinary walk. It runs only while the chariot has
     moved by `moving` in the last two minutes, and not on the last stretch, to the chariot itself.
     Out of time, and the ride is forfeited. */
  walk: { total: 900, near: 35, pace: .5, grace: 240, moving: 15 },
  /* Terms and conditions before Ride. Off: no such page, and a forfeited ride is refunded. On: they
     have to be ticked first, and a forfeit keeps the money. real: shown in bold, since it counts.
     Raise v with every change of the words. The words are the krewe's to write. */
  terms: { on: false, v: 1, tick: 'PLACEHOLDER', list: [{ say: 'PLACEHOLDER' }, { say: 'PLACEHOLDER', real: true }] },
  least: 50,                   // Stripe charges nothing smaller, so below this a ride is free
  free: 10,                    // places, of the twenty, that rides below that price may fill
  tries: 30,                   // refused cards in ten minutes, all phones together, against people testing stolen ones
};

const DB = 'https://gryft-afb35-default-rtdb.firebaseio.com/', SITE = 'https://gryft.kreweofvaporwave.com';
const LINK = 'plink_1UsBwtQo7UWBqVNgAuGJzw9A';                // the $10 link in config.js, for who paid while this server was away
/* Phones that ride free: the same fingerprints as in config.js. Here the code itself has to match. */
const PASSES = ['750085cb3e95334f78433df10954888019b8a62bfcc2fc5bb7d5dd8980ee88fb', '8574ec3555e49e72bb0605d4dbdbf904a271331c6883b4e9996455c89042e676'];
const SLOTS = 'abcdefghijklmnopqrst', HALFDAY = 43200000, NOW = { '.sv': 'timestamp' };
const ID = /^[0-9a-f]{32}$/;

const props = () => PropertiesService.getScriptProperties();
const prop = k => props().getProperty(k) || '';
const hex = b => b.map(x => ((x + 256) % 256).toString(16).padStart(2, '0')).join('');
const sha = t => hex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8));
const locked = f => { const l = LockService.getScriptLock(); l.waitLock(10000); try { return f(); } finally { l.releaseLock(); } };
const dice = () => parseInt(sha(Utilities.getUuid() + Utilities.getUuid()).slice(0, 13), 16) / 2 ** 52;      // 0 to 1, never 1

/* ---------- the web app ---------- */
function doGet() { return answer({ ok: true }); }
function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents), t = q.trial === true;
    const at = { base: t ? 'trial/' : '', key: prop(t ? 'TEST_KEY' : 'STRIPE_KEY'), pub: prop(t ? 'TEST_PUBLIC' : 'STRIPE_PUBLIC') };
    if (!ready(at, t)) return answer({ off: true });
    const f = q.do === 'price' ? price : q.do === 'ride' ? ride : q.do === 'cancel' ? cancel : q.do === 'tip' ? tip : null;
    return answer(f ? f(q, at) : { error: 'what' });
  } catch (x) { console.error(x && x.stack || x); return answer({ error: 'try again' }); }
}
const answer = v => ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);
/* The two pairs can't be mixed up: test keys never open the site, and live ones never run a test. */
const ready = (at, t) => t ? /^[sr]k_test_/.test(at.key) && /^pk_test_/.test(at.pub) : prop('OPEN') === 'yes' && /^rk_live_/.test(at.key) && /^pk_live_/.test(at.pub);

/* ---------- the database, as its owner ---------- */
function db(method, path, body) {
  const r = UrlFetchApp.fetch(DB + path + '.json', { method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, contentType: 'application/json', payload: body === undefined ? undefined : JSON.stringify(body), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('database ' + r.getResponseCode() + ' ' + method + ' ' + path.split('/')[0]);
  return JSON.parse(r.getContentText());
}

/* ---------- Stripe ---------- */
function stripe(at, method, path, form, once) {
  const headers = { Authorization: 'Bearer ' + at.key, 'Stripe-Version': '2026-12-16.endive' };
  if (once) headers['Idempotency-Key'] = once;
  const r = UrlFetchApp.fetch('https://api.stripe.com/v1/' + path, { method, headers, payload: form, muteHttpExceptions: true });
  const v = JSON.parse(r.getContentText()), c = r.getResponseCode();
  if (c >= 200 && c < 300) return v;
  if (c === 402 && v.error) return { error: v.error };        // the card was refused
  if (v.error && v.error.code === 'payment_intent_unexpected_state') return { state: true };
  throw new Error('Stripe ' + c + ' ' + path.split('?')[0] + ' ' + (v.error && (v.error.code || v.error.type) || '') + ' ' + (v.error && v.error.message || ''));
}
const settled = p => { const c = p.latest_charge; return p.status === 'succeeded' && !(c && (c.refunded || c.disputed)); };
const look = (at, pi) => stripe(at, 'get', 'payment_intents/' + pi + '?expand[]=latest_charge');
/* One payment for each id, however often it's tried: it is made once, and Stripe lets it go
   through once. rec is what the database has under path. Answers { paid }, { pay: cents },
   { action } for a bank's own check, or { no: why }. */
function charge(at, path, id, rec, cents, q, about, tags) {
  let p = rec.pi ? look(at, rec.pi) : null;
  if (p && settled(p)) return { paid: true };
  if (p && p.status === 'processing') throw new Error('still going');
  if (!q.token || q.cents !== cents) return { pay: cents, key: at.pub };
  if (!/^ctoken_\w+$/.test(q.token)) return { error: 'token' };
  if (!allow('tries', SET.tries, true)) return { no: 'Try again later.' };
  if (p && (p.status === 'succeeded' || p.status === 'canceled')) p = null;       // refunded, or called off: a new one
  const tagged = { amount: String(cents), description: about };
  for (const [k, v] of Object.entries(tags)) if (v !== '' && v != null) tagged['metadata[' + k + ']'] = String(v);
  if (!p) {
    const form = { ...tagged, currency: 'usd', 'payment_method_types[0]': 'card' };
    p = stripe(at, 'post', 'payment_intents', form, sha(id + (rec.pi || '') + JSON.stringify(form)));
    db('patch', path, { pi: p.id, cents });                   // noted before any money moves
    if (tags.for === 'ride') db('put', at.base + 'due/' + id, NOW);
  }
  if (p.amount !== cents) stripe(at, 'post', 'payment_intents/' + p.id, tagged);
  let c; try { c = stripe(at, 'post', 'payment_intents/' + p.id + '/confirm', { confirmation_token: q.token }); } catch (x) { allow('tries', SET.tries); throw x; }
  if (c.error) allow('tries', SET.tries);
  if (c.error) return { no: c.error.message || 'Your card was declined.' };
  const now = c.state ? look(at, p.id) : c;
  if (now.status === 'succeeded') return { paid: true };
  if (now.status === 'requires_action') return { action: now.client_secret };
  return { pay: cents, key: at.pub };
}
/* At most n of these in ten minutes. ask: only looks, and counts nothing. */
const allow = (what, n, ask) => locked(() => { const c = CacheService.getScriptCache(), k = what + Math.floor(Date.now() / 600000), had = +c.get(k) || 0; if (had >= n) return false; if (!ask) c.put(k, String(had + 1), 900); return true; });

/* ---------- the price of a ride ----------
   Drawn when a rider opens the page, and theirs for an hour: it comes back signed, so
   nothing is stored and no phone can make up its own. */
const secret = () => prop('SECRET') || locked(() => { if (!prop('SECRET')) props().setProperty('SECRET', sha(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid())); return prop('SECRET'); });
const sign = (at, cents, tail, until) => sha([secret(), at.base, cents, tail, until, secret()].join('|'));
const open = w => Object.values(w || {}).filter(q => q && q.r && Date.now() - q.at < HALFDAY);
function drawPrice(waiting) {
  const s = SET.ride.filter(s => waiting >= s.from).pop();
  return Math.max(1, s.price - s.noise + Math.floor(dice() * (2 * s.noise + 1)));
}
const drawTail = () => SET.tails[Math.floor(dice() * SET.tails.length)] || '';
function price(q, at) {
  const cents = drawPrice(at.base && q.waiting >= 0 ? q.waiting : open(db('get', at.base + 'wait')).length), tail = drawTail(), until = Date.now() + SET.held * 1000;
  return { price: cents, tail, until, sig: sign(at, cents, tail, until), key: at.pub, push: at.base ? undefined : pushKey(), walk: SET.walk, terms: SET.terms.on ? SET.terms : null };
}

/* ---------- a request ---------- */
function ride(q, at) {
  if (!ID.test(q.id)) return { error: 'id' };
  const what = place(q.what); if (!what) return { error: 'place' };
  const path = at.base + 'fares/' + q.id, rec = db('get', path) || {};
  if (rec.used || rec.over) return { used: true };
  /* Paid, a free phone, or a ride too cheap to charge. Once it has been let in, it stays in. */
  let how = rec.how || '';
  if (how === 'free' && Date.now() - rec.at > SET.held * 1000) how = '';          // free for as long as its price was held
  if (rec.pi && (!how || how === 'paid')) how = settled(look(at, rec.pi)) ? 'paid' : '';     // paid while the answer got lost, or refunded since
  if (!how && typeof q.pass === 'string' && PASSES.includes(sha(q.pass.trim()))) how = 'pass';
  let linked;
  if (!how && q.link && (linked = claim(at, q.id, path))) how = 'paid';
  const told = SET.terms.on && q.agreed === SET.terms.v;
  if (SET.terms.on && !told && !rec.terms && how !== 'pass' && how !== 'paid') return price(q, at);       // the terms come first
  if (told && !rec.terms) db('patch', path, { terms: SET.terms.v, ticked: NOW });
  if (!how) {
    const good = q.until > Date.now() && q.sig === sign(at, q.price, q.tail, q.until), cents = good ? q.price : 0;
    if (!good && !rec.pi) return price(q, at);                // too old, so here's a new one, for the rider to see first
    if (good && cents < SET.least) how = 'free';
    else {
      const c = charge(at, path, q.id, rec, good ? cents : rec.cents, q, 'Gryft', { for: 'ride', ride: q.id });
      if (!c.paid) return c;
      how = 'paid';
    }
  }
  if (how === 'free' && !rec.how && !allow('free', SET.free)) return { full: true };
  if (rec.how !== how) db('patch', path, { how, at: NOW, ok: true });
  const got = locked(() => put(at, q.id, what, how));
  if (got.fresh && !at.base) try { alertAll(); } catch (x) { console.error(x && x.stack || x); }       // the request is in, whatever happens to this
  return got.slot ? { ok: true, slot: got.slot, paid: how === 'paid' || undefined, linked } : { full: true, paid: how === 'paid' || undefined, linked };
}
function place(w) {
  if (!w || typeof w !== 'object') return null;
  const o = {};
  if (typeof w.place === 'string' && w.place.trim()) o.place = w.place.trim().slice(0, 40);
  if (w.lat > 29.8 && w.lat < 30.2 && w.lng > -90.4 && w.lng < -89.8) { o.lat = +(+w.lat).toFixed(5); o.lng = +(+w.lng).toFixed(5); }
  return o.place || o.lat ? o : null;
}
/* One of the twenty places. The same id never takes two. */
function put(at, id, what, how) {
  const all = db('get', at.base + 'wait') || {}, taken = s => all[s] && all[s].r && Date.now() - all[s].at < HALFDAY;
  const had = [...SLOTS].find(s => taken(s) && all[s].r[id]);
  if (!had && how === 'free' && open(all).filter(q => q.free).length >= SET.free) return {};
  const slot = had || [...SLOTS].find(s => !taken(s));
  if (!slot) return {};
  const body = { id, at: NOW, r: { [id]: what } }; if (how === 'free') body.free = true;
  db('put', at.base + 'wait/' + slot, body);
  return { slot, fresh: !had };
}
/* Somebody who paid on the $10 link while this server was away. Each of those payments counts once. */
function claim(at, id, path) {
  if (at.base) return undefined;
  const since = Math.floor(Date.now() / 1000) - 172800, all = stripe(at, 'get', 'checkout/sessions?limit=100&status=complete&payment_link=' + LINK + '&created[gte]=' + since).data || [];
  return locked(() => {
    const seen = db('get', 'claims') || {}, s = all.find(s => s.payment_status === 'paid' && !seen[s.id]);
    if (!s) return undefined;
    db('put', 'claims/' + s.id, { id, at: NOW }); db('patch', path, { pi: s.payment_intent, cents: s.amount_total }); db('put', 'due/' + id, NOW); return true;
  });
}
/* Cancel before the pickup: the money goes back. Over is noted first, and then a driver can't
   pick that rider up any more, so it's always one or the other. */
function cancel(q, at) {
  /* late: the page says they didn't walk to the pickup in time. The money stays only if they
     ticked the terms for this very ride. */
  if (!ID.test(q.id)) return { error: 'id' };
  const path = at.base + 'fares/' + q.id, rec = db('get', path);
  if (!rec) return { ok: true };
  db('patch', path, { over: true, ok: null });
  if (db('get', path + '/used')) { db('patch', path, { over: null }); return { used: true }; }
  for (const [s, w] of Object.entries(db('get', at.base + 'wait') || {})) if (w.r && w.r[q.id]) db('delete', at.base + 'wait/' + s);
  if (q.late === true && rec.terms) { db('patch', path, { kept: NOW }); db('delete', at.base + 'due/' + q.id); return { ok: true, kept: true }; }
  if (rec.kept) return { ok: true, kept: true };
  return { ok: true, back: give_back(at, q.id, rec) || undefined };
}
/* Stripe keeps its own fee for the payment: the collective bears that. Once for each payment. */
function give_back(at, id, rec) {
  let back = false;
  if (rec.pi && settled(look(at, rec.pi))) { stripe(at, 'post', 'refunds', { payment_intent: rec.pi, reason: 'requested_by_customer' }, 'back-' + rec.pi); db('patch', at.base + 'fares/' + id, { back: NOW }); back = true; }
  db('delete', at.base + 'due/' + id); return back;
}
/* Paid, and not picked up in twelve hours: the money goes back by itself. /due has the ones to look at. */
function overdue(base) {
  const at = { base, key: prop(base ? 'TEST_KEY' : 'STRIPE_KEY') };
  for (const [id, when] of Object.entries(db('get', base + 'due') || {})) try {
    if (db('get', base + 'fares/' + id + '/used')) db('delete', base + 'due/' + id);
    else if (Date.now() - when > HALFDAY) cancel({ id }, at);
  } catch (x) { console.error(x && x.stack || x); }            // the next time, then
}

/* ---------- the loot box ----------
   The amount, and who it's for, are drawn once for each id and kept, so closing the form and
   opening it again changes nothing. */
const cut = cents => { const fee = SET.fee ? Math.round(cents * SET.fee.part) : 0; return { fee, left: cents - fee }; };
function drawLoot() {
  const L = SET.loot, cents = L.most - Math.floor((L.most - L.least + 1) * dice() ** L.lean);
  let n = dice() * SET.gives.reduce((a, g) => a + g.odds, 0), to = SET.gives[0];
  for (const g of SET.gives) { if (n < g.odds) { to = g; break; } n -= g.odds; }
  return { cents, tail: drawTail(), to: (to.on ? to : SET.gives[0]).to, ...cut(cents), percent: SET.fee ? SET.fee.shown : null, bar: !!(SET.fee && SET.fee.bar) };
}
/* The name in the driver's page when that rider was picked up. */
const driverOf = (at, ride) => String(db('get', at.base + 'fares/' + ride + '/by') || '').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').trim().slice(0, 24) || null;
function tip(q, at) {
  if (!ID.test(q.id) || (q.ride && !ID.test(q.ride))) return { error: 'id' };
  const path = at.base + 'tips/' + q.id;
  let rec = db('get', path);
  if (!rec) {
    if (!allow('draws', 200)) return { error: 'busy' };
    rec = { ...drawLoot(), at: NOW, ride: q.ride || null, driver: q.ride ? driverOf(at, q.ride) : null }; db('put', path, rec);
  }
  if (!rec.paid) {
    const own = Math.round(+q.amount);                         // typed by the rider: exactly that, within the limits
    if (q.amount !== undefined && own > 0 && own !== rec.cents && !(rec.pi && settled(look(at, rec.pi)))) {
      const cents = Math.max(SET.loot.least, Math.min(SET.loot.top, own)), now = { cents, tail: '', own: true, ...cut(cents) };
      db('patch', path, now); rec = { ...rec, ...now };
    }
    const c = charge(at, path, q.id, rec, rec.cents, q, 'Donation to ' + rec.to + (rec.driver ? ' in the name of ' + rec.driver : ''), { for: 'loot', to: rec.to, wish: (SET.gives.find(g => g.to === rec.to) || {}).wish, to_cents: rec.left, nomac_fee_cents: rec.fee, nomac_fee_percent: rec.percent, driver: rec.driver, ride: rec.ride });
    if (!c.paid) return { ...c, ...(c.pay && { tail: rec.tail, driver: rec.driver, to: rec.to, fee: rec.fee, left: rec.left, percent: rec.percent, bar: rec.bar }) };
    db('patch', path, { paid: NOW });
  }
  return { ok: true, cents: rec.cents };
}
/* What each one is owed, read from the tags on Stripe's payments: press Run on this, and read
   the log. Refunded ones don't count. Stripe's own fee isn't taken off: the collective bears it.
   In Stripe's payments list, the same comes from filtering by metadata: to, and the name. */
function owed() {
  const at = { key: prop('STRIPE_KEY') }, sum = {}; let after = '';
  for (;;) {
    const l = stripe(at, 'get', 'payment_intents?limit=100&expand[]=data.latest_charge' + after);
    for (const p of l.data) if (p.metadata.for === 'loot' && settled(p)) {
      const s = sum[p.metadata.to] ||= { boxes: 0, owed: 0, fee: 0, drivers: {} }, d = p.metadata.driver || '-';
      s.boxes++; s.owed += +p.metadata.to_cents; s.fee += +p.metadata.nomac_fee_cents; s.drivers[d] = (s.drivers[d] || 0) + +p.metadata.to_cents;
    }
    if (!l.has_more) break; after = '&starting_after=' + l.data[l.data.length - 1].id;
  }
  const $ = c => '$' + (c / 100).toFixed(2);
  for (const [to, s] of Object.entries(sum)) console.log(to + ': ' + $(s.owed) + ' from ' + s.boxes + ' boxes, after ' + $(s.fee) + ' for NOMAC. By driver: ' + Object.entries(s.drivers).map(([d, c]) => d + ' ' + $(c)).join(', '));
  return sum;
}

/* ---------- alerts ----------
   Web push with nothing in it: the driver's phone only learns that a request is there. The
   phones are under /alerts, written by a driver's own login on Start and removed on Stop. A
   Stop that was forgotten counts a day later. */
const PUSH = /^https:\/\/(fcm\.googleapis\.com|[\w-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com)\//;
function alertAll() {
  const all = db('get', 'alerts') || {}, to = [];
  for (const [uid, l] of Object.entries(all)) for (const [k, a] of Object.entries(l)) if (a && PUSH.test(a.to) && Date.now() - a.at < 86400000) to.push(['alerts/' + uid + '/' + k, a.to]);
  if (!to.length) return;
  const r = UrlFetchApp.fetchAll(to.slice(0, 20).map(([, url]) => ({ url, method: 'post', headers: { TTL: '3600', Urgency: 'high', Authorization: 'vapid t=' + pass(url.match(/^https:\/\/[^/]+/)[0]) + ', k=' + pushKey() }, payload: '', muteHttpExceptions: true })));
  r.forEach((a, i) => { const c = a.getResponseCode(); if (c === 404 || c === 410) db('delete', to[i][0]); else if (c >= 300) console.error('alert ' + c + ' ' + a.getContentText().slice(0, 200)); });
}
const web64 = b => Utilities.base64EncodeWebSafe(b).replace(/=+$/, '');
const toBytes = h => h.match(/../g).map(x => { const n = parseInt(x, 16); return n > 127 ? n - 256 : n; });
const h64 = n => n.toString(16).padStart(64, '0');
/* The key is made once and kept in the script's settings: private, then the public half. */
function pushPair() {
  const had = prop('PUSH'); if (had) return had.split('.');
  return locked(() => {
    if (!prop('PUSH')) { const d = big(sha(Array.from({ length: 4 }, () => Utilities.getUuid()).join())) % (N - 1n) + 1n, [x, y] = times(G, d); props().setProperty('PUSH', h64(d) + '.' + web64(toBytes('04' + h64(x) + h64(y)))); }
    return prop('PUSH').split('.');
  });
}
const pushKey = () => pushPair()[1];
function pass(aud) {                                           // good for twelve hours, and used again for five
  const c = CacheService.getScriptCache(), k = 'pass' + sha(aud).slice(0, 20), had = c.get(k); if (had) return had;
  const t = web64(Utilities.newBlob(JSON.stringify({ typ: 'JWT', alg: 'ES256' })).getBytes()) + '.' + web64(Utilities.newBlob(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: SITE })).getBytes());
  const j = t + '.' + web64(toBytes(es256(t, big(pushPair()[0])))); c.put(k, j, 18000); return j;
}
/* ES256 by hand, since Apps Script has no elliptic curves. P-256, points as [X, Y, Z]. */
const big = h => BigInt('0x' + h), P = big('ffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), N = big('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
const G = [big('6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), big('4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
const mod = (a, m) => { const r = a % m; return r < 0n ? r + m : r; };
function inv(a, m) { let [r, s, x, y] = [mod(a, m), m, 1n, 0n]; while (r > 1n) { const q = s / r; [r, s, x, y] = [s - q * r, r, y - q * x, x]; } return mod(x, m); }
function twice([x, y, z]) {
  if (!z) return [x, y, z];
  const d = mod(z * z, P), g = mod(y * y, P), b = mod(x * g, P), a = mod(3n * (x - d) * (x + d), P), X = mod(a * a - 8n * b, P);
  return [X, mod(a * (4n * b - X) - 8n * g * g, P), mod((y + z) * (y + z) - g - d, P)];
}
function plus([x, y, z], [u, v]) {
  if (!z) return [u, v, 1n];
  const zz = mod(z * z, P), h = mod(u * zz - x, P), r = mod(v * zz * z - y, P);
  if (!h) return r ? [1n, 1n, 0n] : twice([x, y, z]);
  const hh = mod(h * h, P), k = mod(hh * h, P), w = mod(x * hh, P), X = mod(r * r - k - 2n * w, P);
  return [X, mod(r * (w - X) - y * k, P), mod(z * h, P)];
}
function times(p, k) {
  let q = [1n, 1n, 0n]; for (const b of k.toString(2)) { q = twice(q); if (b === '1') q = plus(q, p); }
  const i = inv(q[2], P), ii = mod(i * i, P); return [mod(q[0] * ii, P), mod(q[1] * ii * i, P)];
}
function es256(text, d) {
  const e = big(sha(text));
  for (;;) {
    const k = big(sha(h64(d) + text + Utilities.getUuid() + Utilities.getUuid())) % (N - 1n) + 1n, r = times(G, k)[0] % N, s = mod(inv(k, N) * (e + r * d), N);
    if (r && s) return h64(r) + h64(s);
  }
}

/* ---------- every five minutes, by a time trigger ----------
   The time under /server tells the database's rules that this server is there. While it is,
   only this server lets requests in. Fifteen minutes without it, and phones may write their
   own again, after the payment link. */
function beat() {
  const at = { base: '', key: prop('STRIPE_KEY'), pub: prop('STRIPE_PUBLIC') };
  if (ready(at, false)) { stripe(at, 'get', 'payment_intents?limit=1'); db('put', 'server', { at: NOW }); }     // no answer from Stripe: no time, so the site goes back to the link
  else if (db('get', 'server')) db('delete', 'server');
  if (at.key) overdue(''); if (prop('TEST_KEY')) overdue('trial/');
  for (const [s, q] of Object.entries(db('get', 'wait') || {})) if (!q.r || Date.now() - q.at > HALFDAY) locked(() => { const n = db('get', 'wait/' + s); if (n && (!n.r || Date.now() - n.at > HALFDAY)) db('delete', 'wait/' + s); });
  const c = CacheService.getScriptCache(); if (c.get('swept')) return;
  c.put('swept', '1', 21600);
  db('delete', 'trial');
  for (const [what, days] of [['fares', 90], ['tips', 90], ['claims', 30]]) for (const [k, v] of Object.entries(db('get', what) || {})) if (Date.now() - ((v.paid > 1 && v.paid) || v.at || 0) > days * 86400000) db('delete', what + '/' + k);
}

/* ---------- once, by hand: press Run ----------
   Google asks for its permissions here. Then it says, in the log, what works. No key is shown. */
function start() {
  const say = (n, f) => { let r; try { r = f() || 'works'; } catch (x) { r = 'NO: ' + x.message; } console.log(n + ': ' + r); };
  say('database', () => { db('put', 'trial/start', { at: NOW }); if (!db('get', 'trial/start/at')) throw new Error('nothing came back'); db('delete', 'trial/start'); });
  say('alerts', () => { if (pushKey().length !== 87) throw new Error('key'); pass('https://fcm.googleapis.com'); });
  for (const [n, k, p, t] of [['Stripe test mode', 'TEST_KEY', 'TEST_PUBLIC', true], ['Stripe live', 'STRIPE_KEY', 'STRIPE_PUBLIC', false]]) say(n, () => {
    const at = { key: prop(k), pub: prop(p) };
    if (!(t ? /^[sr]k_test_/ : /^rk_live_/).test(at.key)) return k + ' is missing or of the wrong kind';
    if (!(t ? /^pk_test_/ : /^pk_live_/).test(at.pub)) return p + ' is missing or of the wrong kind';
    stripe(at, 'get', 'payment_intents?limit=1'); stripe(at, 'get', 'charges?limit=1'); stripe(at, 'get', 'checkout/sessions?limit=1');
  });
}
