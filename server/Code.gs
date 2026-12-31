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
  /* Money is in cents. The price of a ride has two parts.
     The line: every paid ride that isn't over yet adds ahead, a part of the price with nobody in line,
     and takes it off again when it ends. There is one chariot, so whoever books makes the next one
     wait. That a price should climb with the line is David Low's result, Optimal Dynamic Pricing
     Policies for an M/M/s Queue, Operations Research 22(3), 1974. ahead is what his kind of calculation
     gives for one chariot, twenty minutes a ride and $10 an hour for a rider's waiting: node
     tools/surge.mjs works it out again.
     The price with nobody in line: it begins at open, each paid booking puts it up by step, and each
     hour on sale takes the same off. So it settles where about one ride an hour is booked. It has no
     floor and no ceiling. While charging is off it stands still.
     At stop no ride is sold. When only the line is that long, until the line is shorter. When the price
     with nobody in line is there, which only a fault would do, until a driver's page clears it. */
  open: 1000, step: 1.1, ahead: .35, stop: 10000,
  /* After the cents, by chance: a small raised fraction, as at a gas station, or a bar over the
     last digit, which then repeats for ever. For the eye only: a card is charged the whole cents. */
  tails: ['9/100', 'bar'],
  held: 600,                   // seconds the price on a rider's screen stays theirs
  /* Who is where. Metres: near is the pickup, off is out of the chariot, there is the destination, and
     a fix rougher than rough counts for nothing. close: what is left of the way at a pickup. Seconds:
     near or there for settle, or it's only a phone's dot jumping about; away from the chariot for
     leave, and the ride is over (late, when the driver pressed picked up and they never were together); an hour with a chariot out, and it costs the full price; a phone that
     has said nothing for dark never pays that, and at most `most` cents. */
  near: 40, off: 90, there: 35, rough: 100, close: 60, settle: 12, leave: 45, late: 300, hour: 3600, gap: 90, fresh: 90, dark: 7200, most: 500,
  on: 3600,                    // seconds the driver's switch stays on by itself
  day: 86400,                  // seconds that the one long window lasts, see day()
  /* The terms that count, by the name tools/terms.mjs gives them, which has a fingerprint of
     every word in it. No tick for exactly these, and no ride. */
  terms: 'gryft ca992c9b11761221',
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
  /* The price study, for the economics paper. Only riders who ticked its own box, exactly these words
     (says, the name in docs/lib/study.js), and only while on. A coin then decides whether the hold
     stays or the ride is free: in blocks of block rides, half of each, in random order. from and to: the
     Carnival days in New Orleans whose rides count, in blocks of their own. Before from, the coin falls
     for practice, and nothing is noted down. After to, there is no coin. ready: the ethics review is
     settled and the plan is fixed. Until then nothing is noted on any day. gap in metres, price in cents:
     what a ride has to have for the coin. */
  study: { on: true, ready: false, says: 'study df2313b2cccac185', from: '2027-02-05', to: '2027-02-09', block: 4, gap: 100, price: 100 },
  least: 50,                   // Stripe takes nothing smaller, so a ride for less costs nothing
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

/* ---------- the door: the switch, and who is krewe ----------
   A driver's login writes the time under /switch, with the name that loot boxes are given in.
   An hour later it is off by itself. day() writes until as well, which no login can, and then it
   is off at that time. Everyone who isn't krewe gets the pretend ride, always. */
const lit = s => !!s && (Date.now() - s.at < SET.on * 1000 || (s.until > Date.now() && s.until - s.at <= SET.day * 1000));
function door(q, at) {
  const on = at.base ? q.on !== false : lit(db('get', 'switch'));      // a test needs no switch
  if (!on || !krewe(q)) return { on };
  const m = market(at); return m.stop ? { on } : { on, krewe: true, ...price(at, m) };
}
/* In test mode the code is just the word trial, so that a real one is never typed into a test. */
const krewe = q => typeof q.krewe === 'string' && (q.trial === true ? q.krewe === 'trial' : KREWE.includes(sha(q.krewe.trim())));
/* The price now, one booking more, one ride out of the line, and an hour on sale. A test ride has a
   price of its own, under /trial. line: the rides that aren't over, by name. */
const market = at => { const m = db('get', at.base + 'market') || {}, base = m.cents === undefined ? SET.open : m.cents, cents = base * (1 + SET.ahead * Object.keys(m.line || {}).length); return { base, cents, stop: m.stop === true || cents >= SET.stop }; };
function dearer(at, id) { const cents = market(at).base * SET.step; db('patch', at.base + 'market', { cents, at: NOW, ['line/' + id]: NOW, ...(cents >= SET.stop && { stop: true }) }); }
const leaves = (at, id) => db('delete', at.base + 'market/line/' + id);
function cheaper() {
  const at = { base: '' }; if (!lit(db('get', 'switch'))) return;
  locked(() => { const m = db('get', 'market') || {}; if (m.stop !== true) db('patch', 'market', { cents: market(at).base / SET.step, at: NOW }); });
}
/* The price that a krewe phone sees when it opens the page is theirs for ten minutes. It comes back
   signed, so nothing is stored and no phone can make up its own. */
const secret = () => prop('SECRET') || locked(() => { if (!prop('SECRET')) props().setProperty('SECRET', sha(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid())); return prop('SECRET'); });
const sign = (at, cents, tail, until) => sha([secret(), at.base, cents, tail, until, secret()].join('|'));
const drawTail = () => SET.tails[Math.floor(dice() * SET.tails.length)] || '';
function price(at, m) {
  const cents = Math.round(m.cents), tail = drawTail(), until = Date.now() + SET.held * 1000;
  return { price: cents, tail, until, sig: sign(at, cents, tail, until), ...(cents < SET.least && { free: true }), ...(SET.study.on && today() <= SET.study.to && { study: SET.study.says }), terms: SET.terms, key: at.pub };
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
   Only while the switch is on, only with a krewe code, only with the tick for exactly these terms.
   The tick is noted before the card is touched, here and on Stripe's payment, with the time. The hold
   is the price, so nobody can ever take more than that. Under fifty cents there is none. */
function ride(q, at) {
  if (!ID.test(q.id)) return { error: 'id' };
  const path = at.base + 'fares/' + q.id, rec = db('get', path) || {};
  if (rec.over) return { used: true };
  if (rec.held) return { ok: true, tail: rec.tail, ...coded(rec), ...view(rec, chariot(q.car, at)) };
  const d = door(q, at); if (!d.krewe) return { shut: true };
  if (q.agreed !== SET.terms) return { terms: SET.terms };
  const from = place(q.from), goal = place(q.goal); if (!from || !goal) return { error: 'where' };
  const good = q.until > Date.now() && q.sig === sign(at, q.price, q.tail, q.until);
  if (!good && rec.price === undefined) return d;             // too old, so here's a new one, for the rider to see first
  if (rec.price === undefined || (good && rec.price !== q.price)) { const n = { price: q.price, tail: q.tail, terms: SET.terms, ticked: NOW, at: NOW }; db('patch', path, n); Object.assign(rec, n); }
  if (rec.price >= SET.least) { const c = charge(at, path, q.id, rec, rec.price, q, 'Gryft', { for: 'ride', ride: q.id, price: rec.price, terms: SET.terms, ticked: new Date(Date.now()).toISOString() }, true); if (!c.paid) return c; }
  const car = chariot(q.car, at), now = Date.now(), run = { price: rec.price, low: rec.price, from, goal, seen: at.base && q.ago > 0 ? now - q.ago : now, lived: 0, idle: 0, ...(q.typed === true && { typed: true }) };
  step(run, run.seen, { ...from, acc: 0 }, car);
  const n = { held: true, booked: NOW, run, ...(!at.base && { door: sha('gryft place ' + q.krewe.trim()) }) };
  /* Asked twice at once, it's still one booking. The coin falls in here too, once for each ride. */
  const had = locked(() => { const f = db('get', path) || {}; if (f.held || f.over) return f; const c = coin(q, at, rec.price, run); if (c) { n.study = c; if (c.free) run.loose = true; } db('patch', path, n); db('put', at.base + 'due/' + q.id, NOW); dearer(at, q.id); return null; });
  if (had) return had.over ? { used: true } : { ok: true, tail: rec.tail, ...coded(had), ...view(had, car) };
  if (run.loose) try { let_go(at, q.id, db('get', path)); db('patch', path, { loose: true }); } catch (x) { console.error(x && x.stack || x); }      // if Stripe is away, where() lets it go
  return { ok: true, tail: rec.tail, ...coded(n), ...view({ ...rec, ...n }, car) };
}

/* ---------- the price study ----------
   The coin: { free, code, ... } for a ride that is in the study, or null for any other. Whatever decides
   that a ride is in is known before the coin falls. A free ride stays in the line, since the chariot
   is just as busy with it. */
const today = () => Utilities.formatDate(new Date(Date.now()), 'America/Chicago', 'yyyy-MM-dd');
const coded = rec => rec.study && rec.study.code ? { code: rec.study.code } : {};      // the phone keeps it, to take the ride out again
function coin(q, at, cents, run) {
  const S = SET.study, day = at.base && /^\d{4}-\d\d-\d\d$/.test(q.day) ? q.day : today(), gap = run.c ? span(run.a, run.c) : 0;
  if (!S.on || q.joined !== S.says || day > S.to || run.typed || !run.c || gap < S.gap || cents < S.price) return null;
  const counts = day >= S.from && (S.ready || !!(at.base && q.ready)), path = at.base + 'study/' + (counts ? 'coins' : 'practice'), left = db('get', path) || Array.from({ length: S.block }, (_, i) => i < S.block / 2 ? 'free' : 'held');
  const free = left.splice(Math.floor(dice() * left.length), 1)[0] === 'free'; db('put', path, left.length ? left : null);
  if (!counts) return { free };
  const line = Object.keys(db('get', at.base + 'market/line') || {}).length;
  return { free, code: sha(Utilities.getUuid() + Utilities.getUuid()).slice(0, 8), day, price: Math.round(cents / 100), line: Math.min(line, 3), gap: gap < 400 ? 'under 400' : gap <= 800 ? '400 to 800' : 'over 800' };
}
/* What is kept of it when the ride ends: eight facts, under the code, which stands nowhere else on the
   server from then on. No place, no phone, no time and no payment. walked: the share of the way to the
   chariot that the rider closed on foot, as the bill counts it, to the nearest 0.05. */
function noted(at, rec, paid) {
  const s = rec.study, r = rec.run; if (!s || !s.code || !r || !r.a || !r.c) return;
  const way = span(r.a, r.c) - SET.close, walked = share((r.m ? span(r.a, r.m) : span(r.a, r.c) - span(r.at || r.a, r.c)) / way), trip = r.m ? (span(r.m, r.goal) - span(r.e, r.goal)) / Math.max(span(r.m, r.goal), 1) : 0;
  const end = trip > .5 ? 'carried' : rec.how === 'cancel' ? 'canceled' : rec.how === 'hour' ? 'hour' : rec.how === 'left' || rec.how === 'there' ? 'walked out' : 'other';
  db('put', at.base + 'study/rides/' + s.code, { event: s.day, coin: s.free ? 'free' : 'held', price: s.price, line: s.line, gap: s.gap, walked: Math.round(walked * 20) / 20, end, kept: Math.round(paid / 100) });
}
/* For whoever writes the paper: run it, and the log has the table. */
function study() { const l = Object.entries(db('get', 'study/rides') || {}); console.log(['code,event,coin,price,line,gap,walked,end,kept', ...l.map(([c, r]) => [c, r.event, r.coin, r.price, r.line, r.gap, r.walked, r.end, r.kept].join(','))].join('\n')); return l.length; }
/* A rider wants out: put their code here in the editor, run it, and take the code out again. */
function forget(code = '') { if (!/^[0-9a-f]{8}$/.test(code || '')) return false; db('delete', 'study/rides/' + code); return true; }

/* ---------- what it costs ----------
   Half of the price is for the chariot coming to get the rider, half for taking them there, and they
   pay for the share of each that the chariot covers. run is the ride so far:
     from, goal   where the rider pressed Ride, and where they're going
     a, c         where the rider and the chariot were when both were there: from then on the ride is on
     m, e         where they met, and the last place where they were together
     low          the lowest price so far, and it never costs more than that */
const span = (a, b) => { const k = Math.PI / 180, x = (b.lng - a.lng) * k * Math.cos((a.lat + b.lat) / 2 * k), y = (b.lat - a.lat) * k; return Math.hypot(x, y) * 6371000; };
const share = x => Math.max(0, Math.min(1, x || 0));
const half = r => Math.round(r.price / 2);
/* What they owe if it ended here: nothing, until the chariot has picked them up. Then the part of the
   way that they didn't walk to it, and how much closer it has taken them. */
function now_owes(r) {
  if (r.loose || !r.m || r.typed) return 0;                   // typed: nobody knows where they really are, so only a cancel costs anything
  const way = span(r.a, r.c) - SET.close, there = span(r.m, r.goal);
  return Math.min(r.low, Math.round(way > 0 ? half(r) * share(1 - span(r.a, r.m) / way) : 0) + Math.round((r.price - half(r)) * share((there - span(r.e, r.goal)) / Math.max(there, span(r.from, r.goal), 1))));
}
/* The price on the screen: the most that it can still come to. was: the look before this one. The
   shorter walk of the two counts, so one jump of a phone's dot doesn't make it cheaper. */
function falls(r, was, me) {
  const far = Math.max(span(was, r.goal), span(me, r.goal)), rest = r.price - half(r), k = share((far - SET.there) / Math.max(span(r.from, r.goal) - SET.there, 1));
  if (r.m) return now_owes({ ...r, low: r.price, e: r.goal });
  const way = span(r.a, r.c) - SET.close, w = way > 0 ? share(1 - Math.min(span(r.a, was), span(r.a, me)) / way) : 0;
  return Math.min(Math.round(r.price * k), Math.round(half(r) * w + rest * k));
}
const finish = (r, how, cents) => { r.over = how; r.cost = r.loose ? 0 : cents; };
function meet(r, me) { r.a = r.a || me; r.c = r.c || me; r.m = r.e = me; r.by = null; }
/* One look at where everybody is, at the time t. me: null when the phone doesn't know. car: null
   with no chariot out, and undefined when nobody can say any more. hit: the driver pressed picked up. */
function step(r, t, me, car, hit) {
  if (r.over || t < r.seen) return;
  const gap = t - r.seen; r.seen = t; me = me && me.acc <= SET.rough ? { lat: me.lat, lng: me.lng } : null;
  if (car === null || r.wait) r.idle += gap;                  // waiting for a chariot costs nothing, and after an hour nothing ever will
  else if (car && me) r.lived += Math.min(gap, SET.gap * 1000);              // the hour runs only while the phone is there and a chariot is out
  if (r.idle >= SET.hour * 1000) r.loose = true;
  if (car !== undefined) r.wait = car ? null : true;
  if (me && r.at && span(r.at, me) > 60 + 15 * (t - r.fixed) / 1000 && !(r.odd && span(r.odd, me) < 100)) { r.odd = me; me = null; }      // faster than any chariot: only if the next one says so too
  if (hit && !r.m) meet(r, me || r.at || r.from);
  if (!me) return;
  const was = r.at || me; r.at = me; r.fixed = t; r.odd = null;
  if (car && !r.a) { r.a = me; r.c = { lat: car.lat, lng: car.lng }; }
  if (!r.a) return;                                           // still waiting for the first one
  /* The pickup. A dot that walks by itself, for a typed place, meets nobody: there the driver says so. */
  if (!r.m && car && !r.typed) { const d = span(me, car); if (d <= SET.near || (r.by && d <= SET.near + 25)) { r.by = r.by || t; if (t - r.by >= SET.settle * 1000) meet(r, me); } else r.by = null; }
  if (r.m && car) { if (r.typed || span(me, car) <= SET.off) { r.e = me; r.gone = null; r.met = true; } else { r.gone = r.gone || t; if (t - r.gone >= (r.met ? SET.leave : SET.late) * 1000) { finish(r, 'left', now_owes(r)); return; } } }      // the driver may press a little early
  r.low = Math.min(r.low, falls(r, was, me));
  const d = span(me, r.goal); if (d <= SET.there || (r.here && d <= SET.there + 15)) { r.here = r.here || t; if (t - r.here >= SET.settle * 1000) { finish(r, 'there', now_owes(r)); return; } } else r.here = null;
  if (!r.m && !r.here && r.lived >= SET.hour * 1000) finish(r, 'hour', r.price);
}

/* ---------- the questions of a page that rides ---------- */
const place = p => p && +p.lat > 29.8 && +p.lat < 30.2 && +p.lng > -90.4 && +p.lng < -89.8 ? { lat: +p.lat, lng: +p.lng } : null;
/* Where the chariot is, or null. A test says for itself where it is. */
const chariot = (car, at) => { if (at.base) return place(car); const c = db('get', 'ride'); return c && Date.now() - c.at < SET.fresh * 1000 ? place(c) : null; };
const picked = (q, at, id, rec) => at.base ? q.picked === true : !!(rec.door && !rec.run.m && db('get', 'riders/' + rec.door + '/' + id + '/picked'));
function view(rec, car) {
  const r = rec.run || {}; if (rec.over || rec.how) return { ok: true, over: rec.how || 'there', cost: rec.cost || 0, paid: rec.paid || 0 };
  return { ok: true, state: r.wait ? 'wait' : r.m ? 'on' : 'come', price: r.loose ? 0 : r.low, cancel: r.loose ? 0 : r.m ? now_owes(r) : r.price, ...(car && { car }), ...(r.gone && r.met && { left: Math.max(0, SET.leave * 1000 - (r.seen - r.gone)) }) };
}
/* Where the phone is now, and where it was while it had no signal: [lat, lng, how rough, how long ago].
   Where the chariot was back then nobody knows. In a test each may say so too: lat and lng of it. */
function where(q, at) {
  if (!ID.test(q.id)) return { error: 'id' };
  const path = at.base + 'fares/' + q.id, rec = db('get', path);
  if (!rec || (!rec.held && !rec.over)) return { ok: true, over: 'gone', cost: 0, paid: 0 };
  if (rec.over) return view(rec); if (rec.owes !== undefined) return close(at, q.id, rec);
  const r = rec.run, now = Date.now(), car = chariot(q.car, at), hit = picked(q, at, q.id, rec), OLD = 20000;
  const l = (Array.isArray(q.trail) ? q.trail : []).filter(f => Array.isArray(f) && place({ lat: f[0], lng: f[1] }) && f[3] >= 0).slice(-60).sort((a, b) => b[3] - a[3]);
  for (const f of l) step(r, now - f[3], { ...place({ lat: f[0], lng: f[1] }), acc: f[2] >= 0 ? +f[2] : 999 }, at.base && f.length > 5 ? place({ lat: f[4], lng: f[5] }) : f[3] < OLD ? car : undefined);
  if (!l.length || l[l.length - 1][3] >= OLD) step(r, now, null, car);
  if (hit && !r.over && !r.m) step(r, r.seen, r.at && { ...r.at, acc: 0 }, car, true);
  if (r.over) return close(at, q.id, rec, r.over, r.cost);
  if (r.loose && !rec.loose) let_go(at, q.id, rec);
  db('patch', path, { run: r, loose: r.loose || null }); return view(rec, car);
}
/* The X. It costs the full price until the pickup, also when the page didn't know of the pickup yet. */
function end(q, at) {
  if (!ID.test(q.id)) return { error: 'id' };
  const rec = db('get', at.base + 'fares/' + q.id); if (!rec) return { ok: true, over: 'gone', cost: 0, paid: 0 };
  if (rec.over) return view(rec); if (!rec.held) return close(at, q.id, rec, 'cancel', 0);
  const r = rec.run; if (picked(q, at, q.id, rec)) meet(r, r.at || r.from);
  return close(at, q.id, rec, r.m ? 'left' : 'cancel', r.m ? now_owes(r) : r.loose ? 0 : r.price);
}
/* The end of it. What is owed is noted first, once, so if this stops halfway, or two ends come at the
   same time, the next try takes the same. */
function close(at, id, rec, how, cost) {
  const path = at.base + 'fares/' + id;
  const f = how ? locked(() => { const f = db('get', path); if (f.over || f.owes !== undefined) return f; const n = { owes: cost, how, cost, ...(rec.run && { run: rec.run }) }; db('patch', path, n); return { ...f, ...n }; }) : rec;
  return view(f.over ? f : { ...f, over: true, paid: settle(at, id, f) });
}
/* Lets the hold go. The ride goes on, for nothing, and out of the line. */
function let_go(at, id, rec) { if (rec.pi) stripe(at, 'post', 'payment_intents/' + rec.pi + '/cancel', {}, 'free-' + rec.pi); if (!(rec.study && rec.study.free)) leaves(at, id); }
/* Takes what is owed out of the hold, and the rest is let go. Under fifty cents all of it is, since
   Stripe takes no less. The payment says which day it was and who drove, so that they can be paid. */
function settle(at, id, rec) {
  let paid = 0, last4 = null; const p = rec.pi ? look(at, rec.pi) : null;
  if (p && p.status === 'requires_capture') {
    if (rec.owes >= SET.least) { const c = stripe(at, 'post', 'payment_intents/' + p.id + '/capture', { amount_to_capture: String(Math.min(rec.owes, p.amount)), 'metadata[end]': rec.how || '', 'metadata[day]': Utilities.formatDate(new Date(Date.now()), 'America/Chicago', 'yyyy-MM-dd'), 'metadata[driver]': driverOf() || '' }, 'take-' + p.id); if (c.state || c.error) throw new Error('not taken'); }
    else stripe(at, 'post', 'payment_intents/' + p.id + '/cancel', {}, 'free-' + p.id);
  } else if (p && !['succeeded', 'canceled', 'processing'].includes(p.status)) stripe(at, 'post', 'payment_intents/' + p.id + '/cancel', {}, 'free-' + p.id);
  const now = p ? look(at, p.id) : null;
  if (now && now.status === 'succeeded') { paid = now.amount_received; last4 = ((now.latest_charge || {}).payment_method_details || {}).card?.last4 || null; }
  noted(at, rec, paid);
  db('patch', at.base + 'fares/' + id, { over: NOW, held: null, paid, last4, ...(rec.study && { study: null, run: null }) }); leaves(at, id); db('delete', at.base + 'due/' + id); return paid;
}
/* Phones that went quiet in the middle. One that was waiting for a chariot: an hour, and the hold is
   let go. Any other: two hours, and the ride is over. It costs what the chariot had done for them
   until then, and never the price of a cancel. */
function overdue(base) {
  const at = { base, key: prop(base ? 'TEST_KEY' : 'STRIPE_KEY') };
  for (const [id, when] of Object.entries(db('get', base + 'due') || {})) try {
    const path = base + 'fares/' + id, rec = db('get', path), r = rec && rec.run, quiet = Date.now() - (r ? r.seen : when);
    if (!rec || rec.over) { leaves(at, id); db('delete', base + 'due/' + id); } else if (rec.owes !== undefined) close(at, id, rec);
    else if (quiet > (rec.loose && !(rec.study && rec.study.free) ? HALFDAY : SET.dark * 1000)) close(at, id, rec, 'dark', r ? Math.min(SET.most, now_owes(r)) : 0);
    else if (r && r.wait && !rec.loose && r.idle + quiet >= SET.hour * 1000) { let_go(at, id, rec); db('patch', path, { loose: true, 'run/loose': true }); }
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
/* ---------- one long window, for testing with real cards: press Run, once ----------
   Krewe phones can be charged for 24 hours from now, and then it is off by itself. The $ on the
   driver's page ends it sooner, and so does any other value of OPEN. This sets OPEN to yes itself, so
   nobody has to open the settings. It works one time: DAY in there says when that was. Rides and refunds that are left over still end as they should. */
function day() {
  if (!live({ key: prop('STRIPE_KEY'), pub: prop('STRIPE_PUBLIC') })) { console.log('NO: a live key is missing. Nothing is on.'); return; }
  if (prop('DAY')) { console.log('NO: this was used on ' + prop('DAY') + '. Nothing has changed.'); return; }
  const at = Date.now(), until = at + SET.day * 1000, by = driverOf(); props().setProperty('OPEN', 'yes');
  db('put', 'switch', { at, until, ...(by && { by }) }); props().setProperty('DAY', new Date(at).toString()); console.log('on until ' + new Date(until).toString());
}
/* Takes away what test rides left in the database. */
function tidy() { db('delete', 'trial'); console.log('done'); }
/* A fingerprint of all of the above, whatever the spaces. */
function mark() {
  const all = [props, prop, hex, sha, locked, dice, doGet, doPost, answer, live, ready, db, lit, door, krewe, market, dearer, leaves, cheaper, secret, sign, drawTail, price, stripe, settled, look, holding, charge, allow, ride, span, share, half, now_owes, falls, finish, meet, step, place, chariot, picked, view, where, end, close, let_go, settle, today, coded, coin, noted, study, forget, overdue, refund, cut, drawLoot, driverOf, tip, owed, beat, start, rehearse, locks, day, tidy, mark];
  return sha((all.map(String).join('') + JSON.stringify([SET, DB, SITE, KREWE, HALFDAY, NOW, CARDS]) + ID).replace(/\s+/g, '')).slice(0, 12);
}
