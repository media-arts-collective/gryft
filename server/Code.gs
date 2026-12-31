/* Gryft's server: a Google Apps Script web app. It says whether charging is on, knows the krewe's
   links, puts a hold on the card, takes what is owed at the end, and gives it back on asking.
   How to put it in place is in README.md.

   No key is ever written here: this file is public. They go in the script's own settings,
   Project Settings, Script properties:
     STRIPE_KEY, STRIPE_PUBLIC   the live pair: a key with only three permissions (rk_live_ or
                                sk_live_, Stripe uses both) and pk_live_
     TEST_KEY, TEST_PUBLIC       the test mode pair, for test/pay.html. No real money
     OPEN                        yes, and krewe phones can really be charged while the driver's
                                 switch is on. Anything else, and nobody can be: every ride costs $0
   SECRET is made by the script itself. */
'use strict';

/* ---------- the settings: every number that may change ---------- */
const SET = {
  /* Money is in cents. The price of a ride has two parts.
     The line: every paid ride that isn't over yet adds ahead, a part of the price with nobody in line,
     and takes it off again when it ends. There is one chariot, so whoever books makes the next one
     wait. That a price should climb with the line is David Low's result, Optimal Dynamic Pricing
     Policies for an M/M/s Queue, Operations Research 22(3), 1974. ahead is what his kind of calculation
     gives for one chariot, twenty minutes a ride and $10 an hour for a rider's waiting: node
     tools/surge.mjs works it out again.
     The price with nobody in line: it begins at open, each paid booking puts it up by step, and each
     hour with a chariot out takes the same off. So it settles where about one ride an hour is booked. It
     has no floor and no ceiling. With no chariot out nothing is on sale, so each hour brings it as much
     nearer to open, from either side: charging is always on, and it would be nothing within days. While
     charging is off it stands still.
     At stop every ride is a gift. When only the line is that long, until the line is shorter. When the price
     with nobody in line is there, which only a fault would do, until a driver's page clears it. */
  open: 1000, step: 1.1, ahead: .35, stop: 10000,
  /* After the cents, by chance: a small raised fraction, as at a gas station, or a bar over the
     last digit, which then repeats for ever. For the eye only: a card is charged the whole cents. */
  tails: ['9/100', 'bar'],
  held: 600,                   // seconds the price on a rider's screen stays theirs
  /* Who is where. Metres: near is the pickup, off is out of the chariot, there is the destination, and
     a fix rougher than rough counts for nothing. close: what is left of the way at a pickup. Seconds:
     near or there for settle, or it's only a phone's dot jumping about; away from the chariot for
     leave, and the ride is over (late, when the driver pressed picked up and they never were together);
     an hour on the way to a chariot that is out, and it costs the full price; a phone that has said
     nothing for dark never pays that, and at most `most` cents. With no chariot out, quiet is enough
     for that, and it costs nothing. */
  near: 40, off: 90, there: 35, rough: 100, close: 60, settle: 12, leave: 45, late: 300, hour: 3600, gap: 90, fresh: 90, dark: 7200, quiet: 3600, most: 500,
  /* Standing still, away from the pickup: still seconds within move metres, then a countdown of warn
     seconds on the rider's screen, and it costs the full price. Together they are the two minutes in the
     terms. It counts only for a phone that knows where it is within sharp metres and said so in the last
     live seconds, that has asked every pause seconds, and that is more than beside metres from the chariot. */
  still: 60, warn: 60, move: 25, sharp: 50, live: 45, pause: 30, beside: 80,
  /* The terms that count, by the name tools/terms.mjs gives them, which has a fingerprint of
     every word in it. No tick for exactly these, and no ride. */
  terms: 'gryft b691a9df451a14a4',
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
  least: 50,                   // Stripe takes nothing smaller, so a ride for less costs nothing
  tries: 30,                   // refused cards in ten minutes, all phones together, against people testing stolen ones
};

const DB = 'https://gryft-afb35-default-rtdb.firebaseio.com/', SITE = 'gryft.kreweofvaporwave.com';
/* The krewe's links: the site's address with ?krewe= and a long random code. These are their
   fingerprints (SHA-256), which can't be turned back into them. Never put a code or a link here.
   Take a line out, and every phone that used that link is a stranger's. */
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
    const at = { base: t ? 'trial/' : '', key: prop(t ? 'TEST_KEY' : 'STRIPE_KEY'), pub: prop(t ? 'TEST_PUBLIC' : 'STRIPE_PUBLIC') }; at.open = ready(at, t);
    if (!at.open && (t || q.do === 'tip' || q.do === 'refund')) return answer({ off: true });
    const f = q.do === 'door' ? door : q.do === 'ride' ? ride : q.do === 'at' ? where : q.do === 'end' ? end : q.do === 'tip' ? tip : q.do === 'refund' ? refund : null;
    return answer(f ? f(q, at) : { error: 'what' });
  } catch (x) { console.error(x && x.stack || x); return answer({ error: 'try again' }); }
}
const answer = v => ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);
/* The two pairs can't be mixed up: test keys never open the site, and live ones never run a test. */
const live = at => /^[rs]k_live_/.test(at.key) && /^pk_live_/.test(at.pub);
const ready = (at, t) => t ? /^[sr]k_test_/.test(at.key) && /^pk_test_/.test(at.pub) : prop('OPEN') === 'yes' && live(at);

/* ---------- the database, as its owner ---------- */
function db(method, path, body) {
  const r = UrlFetchApp.fetch(DB + path + '.json', { method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, contentType: 'application/json', payload: body === undefined ? undefined : JSON.stringify(body), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('database ' + r.getResponseCode() + ' ' + method + ' ' + path.split('/')[0]);
  return JSON.parse(r.getContentText());
}

/* ---------- the door: who rides, and whether it costs anything ----------
   krewe   a phone that opened a krewe link. It pays
   lux     a member's phone. It knows the name of a place where the real chariot is shown, see
           ../server/lux/, and only a phone that is let in has such a name. The same ride for $0
   Anybody else gets no ride at all. A gift is a ride that costs $0, and no card is touched: for Lux,
   and for everyone while money can't be taken: the switch is off, OPEN isn't yes, or the price is at stop.
     The switch is on from when always() or a driver's login writes /switch until a driver's page takes
   it away. It has the name in it that loot boxes are given in. */
const lit = s => !!s;
function door(q, at) {
  const who = rider(q, at); if (!who) return { krewe: false };
  const on = at.base ? q.on !== false : at.open && lit(db('get', 'switch')), m = market(at);      // a test needs no switch
  return { krewe: true, ...((who === 'lux' || !on || m.stop) && { gift: true }), ...(who === 'lux' && { lux: true }), ...price(at, m) };
}
/* In test mode the code is just the word trial, so that a real one is never typed into a test. */
const rider = (q, at) => at.base ? (q.door === 'trial' ? 'lux' : q.krewe === 'trial' ? 'krewe' : '') : luxe(q.door) ? 'lux' : typeof q.krewe === 'string' && KREWE.includes(sha(q.krewe.trim())) ? 'krewe' : '';
const luxe = d => typeof d === 'string' && /^[0-9a-f]{64}$/.test(d) && db('get', 'doors/' + d) === 'lux';
/* The price now, one booking more, one ride out of the line, and an hour on sale. A test ride has a
   price of its own, under /trial. line: the rides that aren't over, by name. */
const market = at => { const m = db('get', at.base + 'market') || {}, base = m.cents === undefined ? SET.open : m.cents, cents = base * (1 + SET.ahead * Object.keys(m.line || {}).length); return { base, cents, stop: m.stop === true || cents >= SET.stop }; };
function dearer(at, id) { const cents = market(at).base * SET.step; db('patch', at.base + 'market', { cents, at: NOW, ['line/' + id]: NOW, ...(cents >= SET.stop && { stop: true }) }); }
const leaves = (at, id) => db('delete', at.base + 'market/line/' + id);
function cheaper() {
  const at = { base: '' }; if (!lit(db('get', 'switch'))) return;
  const out = !!chariot(null, at);
  locked(() => { const m = db('get', 'market') || {}, b = market(at).base; if (m.stop !== true) db('patch', 'market', { cents: out ? b / SET.step : b > SET.open ? Math.max(SET.open, b / SET.step) : Math.min(SET.open, b * SET.step), at: NOW }); });
}
/* The price that a krewe phone sees when it opens the page is theirs for ten minutes. It comes back
   signed, so nothing is stored and no phone can make up its own. */
const secret = () => prop('SECRET') || locked(() => { if (!prop('SECRET')) props().setProperty('SECRET', sha(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid())); return prop('SECRET'); });
const sign = (at, cents, tail, until) => sha([secret(), at.base, cents, tail, until, secret()].join('|'));
const drawTail = () => SET.tails[Math.floor(dice() * SET.tails.length)] || '';
function price(at, m) {
  const cents = Math.round(m.cents), tail = drawTail(), until = Date.now() + SET.held * 1000;
  return { price: cents, tail, until, sig: sign(at, cents, tail, until), ...(cents < SET.least && { free: true }), terms: SET.terms, key: at.pub };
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
/* Cards only, Apple Pay and Google Pay among them. */
const CARDS = { currency: 'usd', 'allowed_payment_method_types[0]': 'card' }, holding = amount => ({ amount, ...CARDS, capture_method: 'manual' });
/* One payment for each id, however often it's tried: it is made once, and Stripe lets it go
   through once. rec is what the database has under path. held: only a hold, to be taken or let go
   later. Answers { paid }, { pay: cents }, { action } for a bank's own check, or { no: why }. */
function charge(at, path, id, rec, cents, q, about, tags, held) {
  const good = p => held ? p.status === 'requires_capture' : settled(p);
  let p = rec.pi ? look(at, rec.pi) : null;
  if (p && good(p)) return { paid: true };
  if (p && p.status === 'processing') throw new Error('still going');
  if (!q.token || q.cents !== cents) return { pay: cents, key: at.pub };
  const paper = /^ctoken_\w+$/.test(q.token) ? { confirmation_token: q.token } : at.base && /^pm_card_\w+$/.test(q.token) ? { payment_method: q.token } : null; if (!paper) return { error: 'token' };      // Stripe's own test cards by name, in a test only
  if (!allow('tries', SET.tries, true)) return { no: 'Try again later.' };
  if (p && (p.status === 'succeeded' || p.status === 'canceled')) p = null;       // refunded, or called off: a new one
  const tagged = { amount: String(cents), description: about };
  for (const [k, v] of Object.entries(tags)) if (v !== '' && v != null) tagged['metadata[' + k + ']'] = String(v);
  if (!p) {
    const form = held ? { ...tagged, ...holding(String(cents)) } : { ...tagged, ...CARDS };
    p = stripe(at, 'post', 'payment_intents', form, sha(id + (rec.pi || '') + JSON.stringify(form)));
    db('patch', path, { pi: p.id });                          // noted before any money moves
    if (held) db('put', at.base + 'due/' + id, NOW);
  }
  if (p.amount !== cents) stripe(at, 'post', 'payment_intents/' + p.id, tagged);
  let c; try { c = stripe(at, 'post', 'payment_intents/' + p.id + '/confirm', paper); } catch (x) { allow('tries', SET.tries); throw x; }
  if (c.error) { allow('tries', SET.tries); return { no: c.error.message || 'Your card was declined.' }; }
  const now = c.state ? look(at, p.id) : c;
  if (now.status === (held ? 'requires_capture' : 'succeeded')) return { paid: true };
  if (now.status === 'requires_action') return { action: now.client_secret };
  return { pay: cents, key: at.pub };
}
/* At most n of these in ten minutes. ask: only looks, and counts nothing. */
const allow = (what, n, ask) => locked(() => { const c = CacheService.getScriptCache(), k = what + Math.floor(Date.now() / 600000), had = +c.get(k) || 0; if (had >= n) return false; if (!ask) c.put(k, String(had + 1), 900); return true; });

/* ---------- a ride ----------
   Only for a krewe or a Lux phone, and a krewe one only with the tick for exactly these terms.
   The tick is noted before the card is touched, here and on Stripe's payment, with the time. The hold
   is the price, so nobody can ever take more than that. Under fifty cents there is none. */
function ride(q, at) {
  if (!ID.test(q.id)) return { error: 'id' };
  const path = at.base + 'fares/' + q.id, rec = db('get', path) || {};
  if (rec.over) return { used: true };
  if (rec.held) return { ok: true, tail: rec.tail, ...view(rec, chariot(q.car, at)) };
  const d = door(q, at); if (!d.krewe) return { shut: true };
  if (!d.lux && q.agreed !== SET.terms) return { terms: SET.terms };       // Lux has two lines of its own, and no money in it
  if (q.gift === true && !d.gift) return d;                    // it was free a moment ago, so they see first that it isn't
  const from = place(q.from), goal = place(q.goal); if (!from || !goal) return { error: 'where' };
  const good = q.until > Date.now() && q.sig === sign(at, q.price, q.tail, q.until);
  if (!good && rec.price === undefined) return d;             // too old, so here's a new one, for the rider to see first
  if (rec.price === undefined || (good && rec.price !== q.price)) { const n = { price: q.price, tail: q.tail, terms: d.lux ? 'lux' : SET.terms, ticked: NOW, at: NOW }; db('patch', path, n); Object.assign(rec, n); }
  if (!d.gift && rec.price >= SET.least) { const c = charge(at, path, q.id, rec, rec.price, q, 'Gryft', { for: 'ride', ride: q.id, price: rec.price, terms: SET.terms, ticked: new Date(Date.now()).toISOString() }, true); if (!c.paid) return c; }
  const car = chariot(q.car, at), now = Date.now(), run = { price: rec.price, low: rec.price, from, goal, seen: at.base && q.ago > 0 ? now - q.ago : now, lived: 0, ...(d.gift && { gift: true }), ...(q.typed === true && { typed: true }) };
  step(run, run.seen, { ...from, acc: 0 }, car);
  const n = { held: true, booked: NOW, run, ...(d.gift && { gift: true }), ...(d.lux && { lux: true }), ...(!at.base && { door: d.lux ? q.door : sha('gryft place ' + q.krewe.trim()) }) };      // lux: true marks it for whoever counts paid rides
  /* Asked twice at once, it's still one booking. */
  const had = locked(() => { const f = db('get', path) || {}; if (f.held || f.over) return f; db('patch', path, n); db('put', at.base + 'due/' + q.id, NOW); if (!d.gift) dearer(at, q.id); return null; });
  return had && had.over ? { used: true } : { ok: true, tail: rec.tail, ...view(had || { ...rec, ...n }, car) };
}

/* ---------- what it costs ----------
   Half of the price is for the chariot coming to get the rider, half for taking them there, and they
   pay for the share of each that the chariot covers. run is the ride so far:
     from, goal   where the rider pressed Ride, and where they're going
     a, c         where the rider and the chariot were when it became the pickup, see step()
     m, e         where they met, and the last place where they were together
     low          the lowest price so far, and it never costs more than that
     s            where they stand still: { lat, lng, since, last, warn }, see stands()
     gift         it costs nothing, however it ends. The price moves all the same */
const span = (a, b) => { const k = Math.PI / 180, x = (b.lng - a.lng) * k * Math.cos((a.lat + b.lat) / 2 * k), y = (b.lat - a.lat) * k; return Math.hypot(x, y) * 6371000; };
const share = x => Math.max(0, Math.min(1, x || 0));
const half = r => Math.round(r.price / 2);
/* What they owe if it ended here: nothing, until the chariot has picked them up. Then the part of the
   way that they didn't walk to it, and how much closer it has taken them. */
function now_owes(r) {
  if (!r.m || r.typed) return 0;                   // typed: nobody knows where they really are, so only a cancel costs anything
  const way = span(r.a, r.c) - SET.close, there = span(r.m, r.goal);
  return Math.min(r.low, Math.round(way > 0 ? half(r) * share(1 - span(r.a, r.m) / way) : 0) + Math.round((r.price - half(r)) * share((there - span(r.e, r.goal)) / Math.max(there, span(r.from, r.goal), 1))));
}
/* The price on the screen: the most that it can still come to. was: the look before this one. The
   shorter walk of the two counts, so one jump of a phone's dot doesn't make it cheaper. */
function falls(r, was, me) {
  const far = Math.max(span(was, r.goal), span(me, r.goal)), rest = r.price - half(r), k = share((far - SET.there) / Math.max(span(r.from, r.goal) - SET.there, 1));
  if (r.m) return now_owes({ ...r, low: r.price, e: r.goal });
  if (!r.a) return Math.round(r.price * k);                   // no chariot has come out yet
  const way = span(r.a, r.c) - SET.close, w = way > 0 ? share(1 - Math.min(span(r.a, was), span(r.a, me)) / way) : 0;
  return Math.min(Math.round(r.price * k), Math.round(half(r) * w + rest * k));
}
const finish = (r, how, cents) => { r.over = how; r.cost = r.gift ? 0 : cents; };
function meet(r, me) { r.a = r.a || me; r.c = r.c || me; r.m = r.e = me; r.by = null; }
/* One look at where everybody is, at the time t. me: null when the phone doesn't know. car: null
   with no chariot out, and undefined when nobody can say any more. hit: the driver pressed picked up.
     With a chariot out when they press Ride, it is the pickup. With none, they are led to their
   destination, and one that comes out later becomes the pickup only when it's nearer than what is left
   of their way. The price doesn't go up for that. While it's away again, they are led on. */
function step(r, t, me, car, hit) {
  if (r.over || t < r.seen) return;
  const gap = t - r.seen; r.seen = t; const fine = !!me && me.acc <= SET.sharp; me = me && me.acc <= SET.rough ? { lat: me.lat, lng: me.lng } : null;
  if (car !== undefined) r.wait = car ? null : true;
  if (car && me && r.a) r.lived += Math.min(gap, SET.gap * 1000);            // the hour runs only while the phone is there and the chariot too
  if (me && r.at && span(r.at, me) > 60 + 15 * (t - r.fixed) / 1000 && !(r.odd && span(r.odd, me) < 100)) { r.odd = me; me = null; }      // faster than any chariot: only if the next one says so too
  if (hit && !r.m) meet(r, me || r.at || r.from);
  /* Only typed words, and no phone that knows where it is: once the driver has them, they are where the chariot is. */
  if (r.typed && r.m && car !== undefined) { r.gone = car ? null : r.gone || t; r.here = car && span(car, r.goal) <= SET.near ? r.here || t : null; if (r.here && t - r.here >= SET.settle * 1000) finish(r, 'there', 0); else if (r.gone && t - r.gone >= SET.late * 1000) finish(r, 'left', 0); return; }
  if (r.typed && !r.a && car && span(r.from, car) <= span(r.from, r.goal)) { r.a = r.from; r.c = { lat: car.lat, lng: car.lng }; }
  if (!me) return;
  const first = !r.at, was = r.at || me; r.at = me; r.fixed = t; r.odd = null; if (fine) r.sharp = t;
  if (car && !r.a && (first || span(me, car) <= span(me, r.goal))) { r.a = me; r.c = { lat: car.lat, lng: car.lng }; }
  if (!r.m && car && r.a && !r.typed) { const d = span(me, car); if (d <= SET.near || (r.by && d <= SET.near + 25)) { r.by = r.by || t; if (t - r.by >= SET.settle * 1000) meet(r, me); } else r.by = null; }
  if (r.m && car) { if (span(me, car) <= SET.off) { r.e = me; r.gone = null; r.met = true; } else { r.gone = r.gone || t; if (t - r.gone >= (r.met ? SET.leave : SET.late) * 1000) { finish(r, 'left', now_owes(r)); return; } } }      // the driver may press a little early
  r.low = Math.min(r.low, falls(r, was, me));
  const d = span(me, r.goal); if (d <= SET.there || (r.here && d <= SET.there + 15)) { r.here = r.here || t; if (t - r.here >= SET.settle * 1000) { finish(r, 'there', now_owes(r)); return; } } else r.here = null;
  if (!r.m && !r.here && r.lived >= SET.hour * 1000) finish(r, 'hour', r.price);
}
/* Standing still, now. shown: for how many seconds the rider has had the countdown on the screen, without a
   break. way: false when their page has no place to send them to. The page can only make this later or stop it: the server looks
   for itself where they are, and for how long. Anything it isn't sure of starts the wait again. */
function stands(r, t, car, shown, way) {
  if (r.over) return;
  const sure = r.at && !r.typed && r.sharp && t - r.sharp <= SET.live * 1000 && way !== false, there = r.m || r.here || (car && span(r.at || r.from, car) < SET.beside);
  if (!sure || there) { r.s = null; return; }
  if (!r.s || span(r.s, r.at) > SET.move || t - r.s.last > SET.pause * 1000) r.s = { ...r.at, since: t };
  r.s.last = t; if (t - r.s.since >= SET.still * 1000) r.s.warn = r.s.warn || t;
  if (r.s.warn && t - r.s.warn >= SET.warn * 1000 && shown >= SET.warn) finish(r, 'still', r.price);
}

/* ---------- the questions of a page that rides ---------- */
const place = p => p && typeof p.lat === 'number' && typeof p.lng === 'number' && Math.abs(p.lat) < 90 && Math.abs(p.lng) < 180 && (p.lat || p.lng) ? { lat: p.lat, lng: p.lng } : null;      // anywhere there is
/* Where the chariot is, or null. A test says for itself where it is. */
const chariot = (car, at) => { if (at.base) return place(car); const c = db('get', 'ride'); return c && Date.now() - c.at < SET.fresh * 1000 ? place(c) : null; };
const picked = (q, at, id, rec) => at.base ? q.picked === true : !!(rec.door && !rec.run.m && db('get', 'riders/' + rec.door + '/' + id + '/picked'));
function view(rec, car) {
  const r = rec.run || {}; if (rec.over || rec.how) return { ok: true, over: rec.how || 'there', cost: rec.cost || 0, paid: rec.paid || 0, ...(rec.gift && { gift: true }) };
  return { ok: true, state: r.m ? 'on' : r.a && !r.wait ? 'come' : 'lead', price: r.low, cancel: r.gift ? 0 : r.m ? now_owes(r) : r.price, ...(r.gift && { gift: true }), ...(r.s && r.s.warn && { still: true }), ...(car && { car }), ...(r.gone && r.met && { left: Math.max(0, SET.leave * 1000 - (r.seen - r.gone)) }) };
}
/* Where the phone is now, and where it was while it had no signal: [lat, lng, how rough, how long ago].
   Where the chariot was back then nobody knows. In a test each may say so too: lat and lng of it. */
function where(q, at) {
  if (!ID.test(q.id)) return { error: 'id' };
  const path = at.base + 'fares/' + q.id, rec = db('get', path);
  if (!rec || (!rec.held && !rec.over)) return { ok: true, over: 'gone', cost: 0, paid: 0 };
  if (rec.over) return view(rec); if (rec.owes !== undefined) return close(at, q.id, rec);
  const r = rec.run, now = Date.now(), car = chariot(q.car, at), hit = picked(q, at, q.id, rec), OLD = 20000;
  if (rec.lux && q.door !== rec.door && !at.base && luxe(q.door)) { gone(rec, q.id); rec.door = q.door; }       // the members' place got a new name
  const l = (Array.isArray(q.trail) ? q.trail : []).filter(f => Array.isArray(f) && place({ lat: f[0], lng: f[1] }) && f[3] >= 0).slice(-60).sort((a, b) => b[3] - a[3]);
  if (l.length) r.typed = null;                               // the phone knows now where it is
  for (const f of l) step(r, now - f[3], { ...place({ lat: f[0], lng: f[1] }), acc: f[2] >= 0 ? +f[2] : 999 }, at.base && f.length > 5 ? place({ lat: f[4], lng: f[5] }) : f[3] < OLD ? car : undefined);
  if (!l.length || l[l.length - 1][3] >= OLD) step(r, now, null, car);
  if (hit && !r.over && !r.m) step(r, r.seen, r.at && { ...r.at, acc: 0 }, car, true);
  stands(r, now, car, +q.shown || 0, q.way);
  if (r.over) return close(at, q.id, rec, r.over, r.cost);
  db('patch', path, { run: r, ...(rec.door && { door: rec.door }) }); return view(rec, car);
}
/* Cancel. It costs the full price until the pickup, also when the page didn't know of the pickup yet. */
function end(q, at) {
  if (!ID.test(q.id)) return { error: 'id' };
  const rec = db('get', at.base + 'fares/' + q.id); if (!rec) return { ok: true, over: 'gone', cost: 0, paid: 0 };
  if (rec.over) return view(rec); if (!rec.held) return close(at, q.id, rec, 'cancel', 0);
  const r = rec.run; if (picked(q, at, q.id, rec)) meet(r, r.at || r.from);
  return close(at, q.id, rec, r.m ? 'left' : 'cancel', r.gift ? 0 : r.m ? now_owes(r) : r.price);
}
/* The end of it. What is owed is noted first, once, so if this stops halfway, or two ends come at the
   same time, the next try takes the same. */
function close(at, id, rec, how, cost) {
  const path = at.base + 'fares/' + id;
  const f = how ? locked(() => { const f = db('get', path); if (f.over || f.owes !== undefined) return f; const n = { owes: cost, how, cost, ...(rec.run && { run: rec.run }) }; db('patch', path, n); return { ...f, ...n }; }) : rec;
  if (how) gone(rec, id);
  return view(f.over ? f : { ...f, over: true, paid: settle(at, id, f) });
}
/* The driver's page shows them no more, also when their phone can't say so itself. */
const gone = (rec, id) => { if (rec.door) db('delete', 'riders/' + rec.door + '/' + id); };
/* Takes what is owed out of the hold, and the rest is let go. Under fifty cents all of it is, since
   Stripe takes no less. The payment says which day it was and who drove, so that they can be paid. */
function settle(at, id, rec) {
  if (rec.pi && !at.open && !at.beat) throw new Error('not open');
  let paid = 0, last4 = null; const p = rec.pi ? look(at, rec.pi) : null;
  if (p && p.status === 'requires_capture') {
    if (rec.owes >= SET.least) { const c = stripe(at, 'post', 'payment_intents/' + p.id + '/capture', { amount_to_capture: String(Math.min(rec.owes, p.amount)), 'metadata[end]': rec.how || '', 'metadata[day]': Utilities.formatDate(new Date(Date.now()), 'America/Chicago', 'yyyy-MM-dd'), 'metadata[driver]': driverOf() || '' }, 'take-' + p.id); if (c.state || c.error) throw new Error('not taken'); }
    else stripe(at, 'post', 'payment_intents/' + p.id + '/cancel', {}, 'free-' + p.id);
  } else if (p && !['succeeded', 'canceled', 'processing'].includes(p.status)) stripe(at, 'post', 'payment_intents/' + p.id + '/cancel', {}, 'free-' + p.id);
  const now = p ? look(at, p.id) : null;
  if (now && now.status === 'succeeded') { paid = now.amount_received; last4 = ((now.latest_charge || {}).payment_method_details || {}).card?.last4 || null; }
  db('patch', at.base + 'fares/' + id, { over: NOW, held: null, paid, last4 }); leaves(at, id); db('delete', at.base + 'due/' + id); return paid;
}
/* Phones that went quiet in the middle. One with no chariot out: an hour. Any other: two hours. And
   after half a day it's over whatever the phone says, since a bank doesn't hold for ever. It costs what
   the chariot had done for them until then, and never the price of a cancel. */
function overdue(base) {
  const at = { base, beat: true, key: prop(base ? 'TEST_KEY' : 'STRIPE_KEY') };
  for (const [id, when] of Object.entries(db('get', base + 'due') || {})) try {
    const rec = db('get', base + 'fares/' + id), r = rec && rec.run, quiet = Date.now() - (r ? r.seen : when);
    if (!rec || rec.over) { leaves(at, id); db('delete', base + 'due/' + id); } else if (rec.owes !== undefined) close(at, id, rec);
    else if (quiet > (r && !r.m && (r.wait || !r.a) ? SET.quiet : SET.dark) * 1000 || Date.now() - when > HALFDAY) close(at, id, rec, 'dark', r && !r.gift ? Math.min(SET.most, now_owes(r)) : 0);
  } catch (x) { console.error(x && x.stack || x); }            // the next time, then
}

/* ---------- money back ----------
   Everything that was paid for a ride, no question asked. The phone that rode knows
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
    if (!rec.over) { if (q.look === true) continue; close(at, id, rec, 'refund', 0); rec = db('get', path); }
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
/* The name in the driver's page: who shares the chariot now, or who put the switch on. */
const driverOf = () => String(db('get', 'ride/by') || db('get', 'switch/by') || '').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').trim().slice(0, 24) || null;
function tip(q, at) {
  if (!ID.test(q.id) || !ID.test(q.ride)) return { error: 'id' };
  const path = at.base + 'tips/' + q.id;
  let rec = db('get', path);
  if (!rec) {
    const f = db('get', at.base + 'fares/' + q.ride); if (!f || !f.terms || !f.booked) return { shut: true };      // only after a krewe ride
    if (!allow('draws', 200)) return { error: 'busy' };
    rec = { ...drawLoot(), at: NOW, ride: q.ride, driver: driverOf() }; db('put', path, rec);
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
  cheaper();
  overdue(''); if (prop('TEST_KEY')) overdue('trial/');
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
    if (t) { rehearse(at); return; }
    const no = locks(at); if (no.length) return 'NO: this key may not do: ' + no.join(', ');
    let more = true; try { stripe(at, 'get', 'customers?limit=1'); } catch (x) { more = !/^Stripe 40[13] /.test(x.message); }
    if (more) return 'works, but NO: this key can do more than it needs. Set all but the three permissions to None';
  });
}
/* A ride from hold to refund, on Stripe's own test card. Test mode only: no real money. */
function rehearse(at) {
  const p = stripe(at, 'post', 'payment_intents', { ...holding('1492'), description: 'Gryft', 'metadata[for]': 'start' }), on = 'payment_intents/' + p.id;
  if (stripe(at, 'post', on + '/confirm', { payment_method: 'pm_card_visa' }).status !== 'requires_capture') throw new Error('no hold');
  if (stripe(at, 'post', on + '/capture', { amount_to_capture: '992' }).amount_received !== 992) throw new Error('not taken');
  stripe(at, 'post', 'refunds', { payment_intent: p.id }, 'back-' + p.id);
}
/* What the live key may not do. Each of these asks for something that isn't there, or for no
   money at all, so Stripe turns it down either way, and nothing is made: only the reason counts. */
const locks = at => [['post', 'payment_intents', holding('0')], ['post', 'payment_intents/pi_none/confirm', {}], ['post', 'payment_intents/pi_none/capture', {}], ['post', 'payment_intents/pi_none/cancel', {}], ['post', 'refunds', { payment_intent: 'pi_none' }], ['post', 'payment_intents', { ...holding('1492'), confirm: 'true', confirmation_token: 'ctoken_none' }]]
  .filter(([m, path, form]) => { try { stripe(at, m, path, form); return false; } catch (x) { return /^Stripe 40[13] /.test(x.message); } }).map(([, path]) => path.replace(/_none/g, ''));
/* ---------- charging, from now on: press Run ----------
   It stays on until somebody presses the $ on the driver's page, which turns it on again too. This sets OPEN
   to yes itself, so nobody has to open the settings. */
function always() {
  if (!live({ key: prop('STRIPE_KEY'), pub: prop('STRIPE_PUBLIC') })) { console.log('NO: a live key is missing. Nothing is on.'); return; }
  const by = driverOf(); props().setProperty('OPEN', 'yes'); db('put', 'switch', { at: NOW, ...(by && { by }) }); console.log('on');
}
/* Takes away what test rides left in the database. */
function tidy() { db('delete', 'trial'); console.log('done'); }
/* A fingerprint of all of the above, whatever the spaces. */
function mark() {
  const all = [props, prop, hex, sha, locked, dice, doGet, doPost, answer, live, ready, db, lit, door, rider, luxe, market, dearer, leaves, cheaper, secret, sign, drawTail, price, stripe, settled, look, holding, charge, allow, ride, span, share, half, now_owes, falls, finish, meet, step, stands, place, chariot, picked, view, where, end, close, gone, settle, overdue, refund, cut, drawLoot, driverOf, tip, owed, beat, start, rehearse, locks, always, tidy, mark];
  return sha((all.map(String).join('') + JSON.stringify([SET, DB, SITE, KREWE, HALFDAY, NOW, CARDS]) + ID).replace(/\s+/g, '')).slice(0, 12);
}
