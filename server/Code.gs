/* Gryft's server: a Google Apps Script web app. It says whether charging is on, knows the krewe's
   links, puts a hold on the card, takes what is owed at the end, and gives it back on asking.
   How to put it in place is in README.md.

   No key is ever written here: this file is public. They go in the script's own settings,
   Project Settings, Script properties:
     STRIPE_KEY, STRIPE_PUBLIC   the live pair: a key with only three permissions (rk_live_ or
                                sk_live_, Stripe uses both) and pk_live_
     TEST_KEY, TEST_PUBLIC       the test mode pair, for test/pay.html. No real money
     OPEN                        yes, and krewe phones can really be charged while the driver's
                                 switch is on. Anything else, and nobody can be
   SECRET is made by the script itself. */
'use strict';

/* ---------- the settings: every number that may change ---------- */
const SET = {
  /* Money is in cents. A ride, by how many are waiting: from this many on, about this price, give or
     take. The same steps as `surge` in docs/config.js, which the pretend ride uses. */
  ride: [{ from: 0, price: 1, noise: 1 }, { from: 3, price: 500, noise: 10 }, { from: 6, price: 1000, noise: 20 }],
  crowd: true,                 // part of who is waiting is made up, as the terms say. false: only riders count
  /* After the cents, by chance: a small raised fraction, as at a gas station, or a bar over the
     last digit, which then repeats for ever. For the eye only: a card is charged the whole cents. */
  tails: ['9/100', 'bar'],
  held: 3600,                  // seconds the price on a rider's screen stays theirs
  /* For the X, and for not walking. Once each per ride at most, and neither when the driver picks
     the rider up, as the terms say. */
  fees: { cancel: 500, still: 500 },
  on: 3600,                    // seconds the driver's switch stays on by itself
  day: 86400,                  // seconds that the one long window lasts, see day()
  /* The terms that count, by the name tools/terms.mjs gives them, which has a fingerprint of
     every word in it. No tick for exactly these, and no ride. */
  terms: 'gryft 48f5b03b1264bfd0',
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
  least: 50,                   // Stripe takes nothing smaller, so a cheap ride with no fee costs nothing
  tries: 30,                   // refused cards in ten minutes, all phones together, against people testing stolen ones
};

const DB = 'https://gryft-afb35-default-rtdb.firebaseio.com/', SITE = 'gryft.kreweofvaporwave.com';
/* The krewe's links: the site's address with ?krewe= and a long random code. These are their
   fingerprints (SHA-256), which can't be turned back into them. Never put a code or a link here.
   Take a line out, and every phone that used that link gets the pretend ride. */
const KREWE = ['b0e81631ea92beae0c6e0ce1bd41828cb4d530217627ddc6be79c9d4cbfa325b'];
const HALFDAY = 43200000, NOW = { '.sv': 'timestamp' };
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
    const f = q.do === 'door' ? door : q.do === 'ride' ? ride : q.do === 'end' ? end : q.do === 'tip' ? tip : q.do === 'refund' ? refund : null;
    return answer(f ? f(q, at) : { error: 'what' });
  } catch (x) { console.error(x && x.stack || x); return answer({ error: 'try again' }); }
}
const answer = v => ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);
/* The two pairs can't be mixed up: test keys never open the site, and live ones never run a test. */
const ready = (at, t) => t ? /^[sr]k_test_/.test(at.key) && /^pk_test_/.test(at.pub) : prop('OPEN') === 'yes' && /^[rs]k_live_/.test(at.key) && /^pk_live_/.test(at.pub);

/* ---------- the database, as its owner ---------- */
function db(method, path, body) {
  const r = UrlFetchApp.fetch(DB + path + '.json', { method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, contentType: 'application/json', payload: body === undefined ? undefined : JSON.stringify(body), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('database ' + r.getResponseCode() + ' ' + method + ' ' + path.split('/')[0]);
  return JSON.parse(r.getContentText());
}

/* ---------- the door: the switch, and who is krewe ----------
   A driver's login writes the time under /switch, with the name that loot boxes are given in.
   An hour later it is off by itself. day() writes until as well, which no login can, and then it
   is off at that time. Everyone who isn't krewe gets the pretend ride, always. */
const lit = s => !!s && (Date.now() - s.at < SET.on * 1000 || (s.until > Date.now() && s.until - s.at <= SET.day * 1000));
function door(q, at) {
  const on = at.base ? q.on !== false : lit(db('get', 'switch'));      // a test needs no switch
  return !on ? { on } : krewe(q) ? { on, krewe: true, ...price(at) } : { on };
}
/* In test mode the code is just the word trial, so that a real one is never typed into a test. */
const krewe = q => typeof q.krewe === 'string' && (q.trial === true ? q.krewe === 'trial' : KREWE.includes(sha(q.krewe.trim())));
/* Who is waiting: krewe riders whose ride is on right now, and the made up part, which goes up and
   down with the clock, the same as on the pages (docs/lib/surge.js). A test counts no riders. */
const crowd = ms => { const t = ms / 60000; return Math.max(0, Math.min(8, Math.round(2.6 + 3 * Math.sin(t / 7) + 2.4 * Math.sin(t / 2.9 + 1)))); };
const riders = () => Object.values(db('get', 'riders') || {}).reduce((n, l) => n + Object.values(l).filter(r => !r.picked && Date.now() - r.at < 900000).length, 0);
const waiting = at => (SET.crowd ? crowd(Date.now()) : 0) + (at.base ? 0 : riders());
/* The price is drawn when a krewe phone opens the page, and it's theirs for an hour. It comes back
   signed, so nothing is stored and no phone can make up its own. */
const secret = () => prop('SECRET') || locked(() => { if (!prop('SECRET')) props().setProperty('SECRET', sha(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid())); return prop('SECRET'); });
const sign = (at, cents, tail, until) => sha([secret(), at.base, cents, tail, until, secret()].join('|'));
const drawTail = () => SET.tails[Math.floor(dice() * SET.tails.length)] || '';
function price(at) {
  const n = waiting(at), s = SET.ride.filter(x => n >= x.from).pop(), cents = Math.max(1, s.price - s.noise + Math.floor(dice() * (2 * s.noise + 1))), tail = drawTail(), until = Date.now() + SET.held * 1000;
  return { price: cents, tail, until, sig: sign(at, cents, tail, until), hold: hold(cents), fees: SET.fees, terms: SET.terms, key: at.pub };
}
/* The most that a ride can cost: the ride, and each fee once. This much is held on the card, and
   Stripe itself lets nobody take more than that. */
const hold = cents => cents + Object.values(SET.fees).reduce((a, b) => a + b, 0);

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
   through once. rec is what the database has under path. held: only a hold, to be taken or let go
   later. Answers { paid }, { pay: cents }, { action } for a bank's own check, or { no: why }. */
function charge(at, path, id, rec, cents, q, about, tags, held) {
  const good = p => held ? p.status === 'requires_capture' : settled(p);
  let p = rec.pi ? look(at, rec.pi) : null;
  if (p && good(p)) return { paid: true };
  if (p && p.status === 'processing') throw new Error('still going');
  if (!q.token || q.cents !== cents) return { pay: cents, key: at.pub };
  if (!/^ctoken_\w+$/.test(q.token)) return { error: 'token' };
  if (!allow('tries', SET.tries, true)) return { no: 'Try again later.' };
  if (p && (p.status === 'succeeded' || p.status === 'canceled')) p = null;       // refunded, or called off: a new one
  const tagged = { amount: String(cents), description: about };
  for (const [k, v] of Object.entries(tags)) if (v !== '' && v != null) tagged['metadata[' + k + ']'] = String(v);
  if (!p) {
    const form = { ...tagged, currency: 'usd', 'payment_method_types[0]': 'card', ...(held && { capture_method: 'manual' }) };
    p = stripe(at, 'post', 'payment_intents', form, sha(id + (rec.pi || '') + JSON.stringify(form)));
    db('patch', path, { pi: p.id });                          // noted before any money moves
    if (held) db('put', at.base + 'due/' + id, NOW);
  }
  if (p.amount !== cents) stripe(at, 'post', 'payment_intents/' + p.id, tagged);
  let c; try { c = stripe(at, 'post', 'payment_intents/' + p.id + '/confirm', { confirmation_token: q.token }); } catch (x) { allow('tries', SET.tries); throw x; }
  if (c.error) { allow('tries', SET.tries); return { no: c.error.message || 'Your card was declined.' }; }
  const now = c.state ? look(at, p.id) : c;
  if (now.status === (held ? 'requires_capture' : 'succeeded')) return { paid: true };
  if (now.status === 'requires_action') return { action: now.client_secret };
  return { pay: cents, key: at.pub };
}
/* At most n of these in ten minutes. ask: only looks, and counts nothing. */
const allow = (what, n, ask) => locked(() => { const c = CacheService.getScriptCache(), k = what + Math.floor(Date.now() / 600000), had = +c.get(k) || 0; if (had >= n) return false; if (!ask) c.put(k, String(had + 1), 900); return true; });

/* ---------- a ride ----------
   Only while the switch is on, only with a krewe code, only with the tick for exactly these terms.
   The tick is noted before the card is touched, here and on Stripe's payment, with the time. */
function ride(q, at) {
  if (!ID.test(q.id)) return { error: 'id' };
  const path = at.base + 'fares/' + q.id, rec = db('get', path) || {};
  if (rec.over) return { used: true };
  if (rec.held) return { ok: true, price: rec.price, tail: rec.tail };
  const d = door(q, at); if (!d.krewe) return { shut: true };
  if (q.agreed !== SET.terms) return { terms: SET.terms };
  const good = q.until > Date.now() && q.sig === sign(at, q.price, q.tail, q.until);
  if (!good && !rec.price) return d;                          // too old, so here's a new one, for the rider to see first
  if (!rec.price || (good && rec.price !== q.price)) { const n = { price: q.price, tail: q.tail, terms: SET.terms, ticked: NOW, at: NOW }; db('patch', path, n); Object.assign(rec, n); }
  const c = charge(at, path, q.id, rec, hold(rec.price), q, 'Gryft', { for: 'ride', ride: q.id, price: rec.price, terms: SET.terms, ticked: new Date(Date.now()).toISOString() }, true);
  if (!c.paid) return c;
  db('patch', path, { held: true }); return { ok: true, price: rec.price, tail: rec.tail };
}
/* The end of it, there or by the X. fees: which of the two the page counted. Takes the ride and
   the fees out of the hold, and the rest is let go. Under fifty cents nothing is taken, since
   Stripe takes no less. What is owed is noted first, so if this stops halfway,
   the next try takes the same. */
function end(q, at) {
  if (!ID.test(q.id)) return { error: 'id' };
  const path = at.base + 'fares/' + q.id, rec = db('get', path);
  if (!rec) return { ok: true };
  if (rec.over) return { ok: true, paid: rec.paid || 0 };
  if (rec.owes === undefined) { const f = [...new Set(Array.isArray(q.fees) ? q.fees : [])].filter(k => Object.keys(SET.fees).includes(k)), n = { fees: f.join(' '), owes: rec.held ? rec.price + f.reduce((t, k) => t + SET.fees[k], 0) : 0 }; db('patch', path, n); Object.assign(rec, n); }
  return { ok: true, paid: settle(at, q.id, rec) };
}
function settle(at, id, rec) {
  let paid = 0, last4 = null; const p = rec.pi ? look(at, rec.pi) : null;
  if (p && p.status === 'requires_capture') {
    if (rec.owes >= SET.least) { const c = stripe(at, 'post', 'payment_intents/' + p.id + '/capture', { amount_to_capture: String(Math.min(rec.owes, p.amount)), 'metadata[fees]': rec.fees || '' }, 'take-' + p.id); if (c.state || c.error) throw new Error('not taken'); }
    else stripe(at, 'post', 'payment_intents/' + p.id + '/cancel', {}, 'free-' + p.id);
  } else if (p && !['succeeded', 'canceled', 'processing'].includes(p.status)) stripe(at, 'post', 'payment_intents/' + p.id + '/cancel', {}, 'free-' + p.id);
  const now = p ? look(at, p.id) : null;
  if (now && now.status === 'succeeded') { paid = now.amount_received; last4 = ((now.latest_charge || {}).payment_method_details || {}).card?.last4 || null; }
  db('patch', at.base + 'fares/' + id, { over: NOW, held: null, paid, last4 }); db('delete', at.base + 'due/' + id); return paid;
}
/* A phone that went away in the middle: twelve hours later the hold is let go, and nothing is
   taken, unless it was already noted what is owed. */
function overdue(base) {
  const at = { base, key: prop(base ? 'TEST_KEY' : 'STRIPE_KEY') };
  for (const [id, when] of Object.entries(db('get', base + 'due') || {})) try {
    const rec = db('get', base + 'fares/' + id);
    if (!rec || rec.over) db('delete', base + 'due/' + id); else if (rec.owes >= SET.least || Date.now() - when > HALFDAY) settle(at, id, { ...rec, owes: rec.owes || 0 });
  } catch (x) { console.error(x && x.stack || x); }            // the next time, then
}

/* ---------- money back ----------
   Everything that was paid for a ride, fees included, no question asked. The phone that rode knows
   the ride's name. From any other phone: the card's last four digits and the amount, which can only
   send the money back to that same card. Stripe keeps its own fee, and the collective bears that. */
function refund(q, at) {
  let ids = [];
  if (Array.isArray(q.ids)) ids = q.ids.filter(i => ID.test(i)).slice(0, 50);
  else if (/^\d{4}$/.test(q.last4) && q.cents > 0) {
    if (!allow('backs', 40)) return { error: 'busy' };
    const hit = Object.entries(db('get', at.base + 'fares') || {}).filter(([, r]) => r.last4 === q.last4 && r.paid === q.cents && !r.back).sort((a, b) => b[1].at - a[1].at)[0]; if (hit) ids = [hit[0]];
  } else return { error: 'which' };
  let back = 0;
  for (const id of ids) {
    const path = at.base + 'fares/' + id; let rec = db('get', path); if (!rec || rec.back) continue;
    if (!rec.over) { if (q.look === true) continue; if (rec.owes === undefined) db('patch', path, { owes: 0, fees: '' }); settle(at, id, { ...rec, owes: rec.owes || 0 }); rec = db('get', path); }
    if (!rec.paid) continue; if (q.look === true) { back += rec.paid; continue; }                // only asked how much there is
    const p = look(at, rec.pi); if (settled(p)) { stripe(at, 'post', 'refunds', { payment_intent: rec.pi, reason: 'requested_by_customer' }, 'back-' + rec.pi); back += rec.paid; }
    db('patch', path, { back: NOW });
  }
  return { ok: true, back };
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
/* The name in the driver's page when the switch was put on. */
const driverOf = at => String(db('get', 'switch/by') || '').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').trim().slice(0, 24) || null;
function tip(q, at) {
  if (!ID.test(q.id) || !ID.test(q.ride)) return { error: 'id' };
  const path = at.base + 'tips/' + q.id;
  let rec = db('get', path);
  if (!rec) {
    const f = db('get', at.base + 'fares/' + q.ride); if (!f || !f.terms || !f.pi) return { shut: true };      // only after a krewe ride
    if (!allow('draws', 200)) return { error: 'busy' };
    rec = { ...drawLoot(), at: NOW, ride: q.ride, driver: driverOf(at) }; db('put', path, rec);
  }
  if (!rec.paid) {
    const own = Math.round(+q.amount);                         // typed by the rider: exactly that, within the limits
    if (q.amount !== undefined && own > 0 && own !== rec.cents && !(rec.pi && settled(look(at, rec.pi)))) {
      const cents = Math.max(SET.loot.least, Math.min(SET.loot.top, own)), now = { cents, tail: '', own: true, ...cut(cents) };
      db('patch', path, now); rec = { ...rec, ...now };
    }
    const c = charge(at, path, q.id, rec, rec.cents, q, 'Donation to ' + rec.to + (rec.driver ? ' in the name of ' + rec.driver : ''), { for: 'loot', to: rec.to, wish: (SET.gives.find(g => g.to === rec.to) || {}).wish, to_cents: rec.left, nomac_fee_cents: rec.fee, nomac_fee_percent: rec.percent, driver: rec.driver, ride: rec.ride });
    if (!c.paid) return { ...c, ...(c.pay && { tail: rec.tail, fee: rec.fee, left: rec.left, says: ['Donation' + (rec.driver ? ' in the name of ' + rec.driver : ''), rec.percent ? 'NOMAC ' + rec.percent + '%' : '', rec.to] }) };       // who gets it is said in words before anyone pays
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
      const s = sum[p.metadata.to] || (sum[p.metadata.to] = { boxes: 0, owed: 0, fee: 0, drivers: {} }), d = p.metadata.driver || '-';
      s.boxes++; s.owed += +p.metadata.to_cents; s.fee += +p.metadata.nomac_fee_cents; s.drivers[d] = (s.drivers[d] || 0) + +p.metadata.to_cents;
    }
    if (!l.has_more) break; after = '&starting_after=' + l.data[l.data.length - 1].id;
  }
  const $ = c => '$' + (c / 100).toFixed(2);
  for (const [to, s] of Object.entries(sum)) console.log(to + ': ' + $(s.owed) + ' from ' + s.boxes + ' boxes, after ' + $(s.fee) + ' for NOMAC. By driver: ' + Object.entries(s.drivers).map(([d, c]) => d + ' ' + $(c)).join(', '));
  return sum;
}

/* ---------- every hour, by a time trigger ---------- */
function beat() {
  if (prop('STRIPE_KEY')) overdue(''); if (prop('TEST_KEY')) overdue('trial/');
  for (const what of ['fares', 'tips']) for (const [k, v] of Object.entries(db('get', what) || {})) if (Date.now() - (v.at || 0) > 400 * 86400000) db('delete', what + '/' + k);        // the ticks are kept longer than any bank lets a charge be disputed
  for (const [k, v] of Object.entries(db('get', 'trial/fares') || {})) if (v.over && Date.now() - (v.at || 0) > 7 * 86400000) db('delete', 'trial/fares/' + k);
}

/* ---------- once, by hand: press Run ----------
   Google asks for its permissions here. Then it says, in the log, what works. No key is shown. */
function start() {
  const say = (n, f) => { let r; try { r = f() || 'works'; } catch (x) { r = 'NO: ' + x.message; } console.log(n + ': ' + r); };
  say('code', mark);
  say('database', () => { db('put', 'trial/start', { at: NOW }); if (!db('get', 'trial/start/at')) throw new Error('nothing came back'); db('delete', 'trial/start'); });
  say('every hour', () => { if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'beat')) ScriptApp.newTrigger('beat').timeBased().everyHours(1).create(); });
  for (const [n, k, p, t] of [['Stripe test mode', 'TEST_KEY', 'TEST_PUBLIC', true], ['Stripe live', 'STRIPE_KEY', 'STRIPE_PUBLIC', false]]) say(n, () => {
    const at = { key: prop(k), pub: prop(p) };
    if (!(t ? /^[sr]k_test_/ : /^[rs]k_live_/).test(at.key)) return k + ' is missing or of the wrong kind';
    if (!(t ? /^pk_test_/ : /^pk_live_/).test(at.pub)) return p + ' is missing or of the wrong kind';
    stripe(at, 'get', 'payment_intents?limit=1'); stripe(at, 'get', 'charges?limit=1');
    stripe(at, 'post', 'payment_method_domains', { domain_name: SITE });      // for Apple Pay and Google Pay on the site
    if (t) return;
    let more = true; try { stripe(at, 'get', 'customers?limit=1'); } catch (x) { more = !/^Stripe 40[13] /.test(x.message); }
    if (more) return 'works, but NO: this key can do more than it needs. Set all but the three permissions to None';
  });
}
/* ---------- one long window, for testing with real cards: press Run, once ----------
   Krewe phones can be charged for 24 hours from now, and then it is off by itself. The $ on the
   driver's page ends it sooner, and so does any other value of OPEN. It works one time: DAY in the
   settings says when that was. Rides and refunds that are left over still end as they should. */
function day() {
  if (!ready({ key: prop('STRIPE_KEY'), pub: prop('STRIPE_PUBLIC') }, false)) { console.log('NO: OPEN or a live key is missing. Nothing is on.'); return; }
  if (prop('DAY')) { console.log('NO: this was used on ' + prop('DAY') + '. Nothing has changed.'); return; }
  const at = Date.now(), until = at + SET.day * 1000, by = driverOf();
  db('put', 'switch', { at, until, ...(by && { by }) }); props().setProperty('DAY', new Date(at).toString()); console.log('on until ' + new Date(until).toString());
}
/* A fingerprint of all of the above, whatever the spaces. */
function mark() {
  const all = [props, prop, hex, sha, locked, dice, doGet, doPost, answer, ready, db, lit, door, krewe, crowd, riders, waiting, secret, sign, drawTail, price, hold, stripe, settled, look, charge, allow, ride, end, settle, overdue, refund, cut, drawLoot, driverOf, tip, owed, beat, start, day, mark];
  return sha((all.map(String).join('') + JSON.stringify([SET, DB, SITE, KREWE, HALFDAY, NOW]) + ID).replace(/\s+/g, '')).slice(0, 12);
}
