/* Gryft Lux: a member's request, from Ride to the pickup, and the real chariot. The page itself is the
   first page, ../index.html, which lux/ opens with class="lux" on it and with this file.

   lux_rides({ where, changed, over })   where(): the phone's own sharp spot, or null. changed(): there is
                                         something new to draw. over(how): the request has ended, and not by this
                                         page's own Cancel. picked: just now. past: while nobody looked. cancel: in another tab
     .open()    may this phone be here at all? Resolves to where to go instead, or to '' and then .ask is what is still open
     .begin({ place, pos, from, to })   Ride. place: typed words, and pos their spot if the page knows it. from: the
                                         phone's spot instead. to: { name, lat, lng }, or only the name. Gives the request
     .cancel()  Cancel
     .look()    somebody looks at the page again
     .car       where the chariot is, or null while none is out. .good: false when that is old, or our signal is gone
     .spot      where the driver is told that the rider is

   What the phone keeps:
     gryft.ask    the open request { id, place, pos, to, at, held, slot, from }, so a reload or a closed tab doesn't lose
                  it. It ends on Cancel and on pickup, and after ten minutes without the page. held means that it waits
                  in the database too, at slot, or that no chariot was out when the page was last open: then it lasts
                  for twelve hours. from is kept only until it waits there
     gryft.gone   requests to take out of the database, [slot, id], until that has worked
     gryft.lux, gryft.door and gryft.pass   see lux.js. Without one of them nobody gets in */
'use strict';
const LUX_TERMS = ['We keep your email.', 'After you press Ride, the driver can see where you are until the ride ends.'];
const lux_kept = k => { try { return JSON.parse(localStorage.getItem('gryft.' + k)); } catch { return null; } };
const LUX_LIVES = a => a && Math.abs(Date.now() - a.at) < (a.held ? 43200000 : 600000);
const lux_member = () => !!lux_got('lux') || lux_got('paid') === '1' || (window.GRYFT.passes || []).includes(lux_got('pass'));
const lux_driver = () => lux_got('side') === 'worker' && !!lux_got('login');

/* A member opens the page: a rainbow door opens on the map. It draws over the page and holds nothing up. Not on
   a reload, on coming back to a tab, or with a request open, because then they need the map. */
window.portal?.start(LUX_LIVES(lux_kept('ask')) || location.hash === '#reset' || lux_driver() ? false : lux_member() && !document.wasDiscarded && (performance.getEntriesByType('navigation')[0] || {}).type === 'navigate' ? {} : undefined);

function lux_rides({ where, changed, over }) {
  const POLL = 3000, BEAT = 6000, STALE = 60000;               // ms between looks at the chariot, and between the rider's places during a ride. A chariot this quiet turns the map gray
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  const five = p => ({ lat: +p.lat.toFixed(5), lng: +p.lng.toFixed(5) });
  let ask = null, slot = '', lookAt = 0, keeps = false;        // lookAt: when park() looks next, 0 for at once
  let car = null, good = false;
  const spot = () => !ask ? null : ask.place ? ask.pos : where() || ask.from;

  /* ---------- what the phone keeps ---------- */
  const keep = () => { try { localStorage.setItem('gryft.ask', JSON.stringify({ ...ask, at: Date.now(), held: !car || !!slot, slot, from: slot && lookAt > 1 ? null : ask.from })); keeps = true; } catch { /* private window: lost on a reload */ } };
  const elsewhere = () => keeps && (lux_kept('ask') || {}).id !== ask.id;       // cancelled, or asked again, in another tab
  const leave = (s, id) => { if (s) lux_note('gone', JSON.stringify([...(lux_kept('gone') || []), [s, id]].slice(-20))); };
  if (location.hash === '#reset') {
    const k = lux_kept('ask'); if (k) leave(k.slot, k.id);
    for (const k of ['side', 'ask', 'fare', 'going', 'seen', 'paid', 'pass', 'plus', 'door', 'login', 'riding', 'home', 'lux', 'agreed', 'agreed.lux']) lux_note(k, null);
    history.replaceState(null, '', location.pathname);          // or the same address typed once more would do nothing
  }
  addEventListener('hashchange', () => { if (location.hash === '#reset') location.reload(); });

  /* ---------- waiting: the request itself ----------
     It goes in one of the database's twenty places for waiting requests, under a long random name that
     only this page knows, and only the driver can list them. It stays there with the phone locked or the
     page closed, until Cancel or the pickup. After twelve hours the driver isn't shown it, and the next
     request may take its place. With all twenty taken, this page holds the request, tries again every
     minute, and sends it during a ride as below. */
  const SLOTS = 'abcdefghijklmnopqrst', AGAIN = 600000, FULL = 60000, at = (s, id) => 'wait/' + s + '/r/' + id;
  let parking = false, sweeper = 0;
  async function park() {
    if (parking || !ask || Date.now() < lookAt) return;
    const mine = ask, id = ask.id, gone = () => mine !== ask || elsewhere(), tried = slot;
    parking = true;
    try {
      if (tried) {
        const had = await db('GET', at(tried, id)); if (gone()) return;
        if (had.value) { if (!mine.place && !mine.from && had.value.lat) mine.from = five(had.value); lookAt = Date.now() + AGAIN; keep(); return; }
        if (await was_picked(id)) { if (!gone() && !car) { end('past'); drop(id); } return; }      // picked up, and that ride is over. During a ride, pulse() sees it
        if (had.denied) await db('DELETE', at(tried, id));      // past its twelve hours, with somebody still waiting: once more
        if (gone()) return;
      }
      const s = spot(); if (!mine.place && !s) return;          // the phone hasn't said yet where it is
      const what = { ...(mine.place && { place: mine.place }), ...(s && five(s)), ...(mine.to && { to: mine.to }) };
      for (const s of tried + SLOTS.replace(tried, '')) {
        slot = s; keep();                                       // noted first, because the answer may get lost
        let r;
        try { r = await db('PUT', 'wait/' + s, { body: { id, at: NOW, r: { [id]: what } } }); }
        catch (e) { if (gone()) { leave(s, id); sweep(); } throw e; }
        if (r.denied && s === tried && (await db('GET', at(s, id))).value) r = {};          // an earlier try got there after all
        if (gone()) { if (!r.denied) { leave(s, id); sweep(); } return; }
        if (!r.denied) { lookAt = Date.now() + AGAIN; keep(); return; }
      }
      slot = ''; lookAt = Date.now() + FULL; keep();
    } catch { /* no signal: tick() asks again */ } finally { parking = false; }
  }
  async function sweep() {
    clearTimeout(sweeper);
    for (const [s, id] of lux_kept('gone') || []) {
      try { await db('DELETE', at(s, id)); await db('DELETE', 'hails/' + id); } catch { sweeper = setTimeout(sweep, 5000); return; }
      const left = (lux_kept('gone') || []).filter(g => g[1] !== id || g[0] !== s); lux_note('gone', left.length ? JSON.stringify(left) : null);
    }
  }

  /* ---------- hailing: during a ride, with the page on the screen ----------
     Keeps the driver up to date on where the rider is, and hears about the pickup. Same random name.
     Deleted on Cancel, on pickup and when the ride ends. */
  let hailing = '', refused = 0, plain = false, sent = false, beat = 0;
  function hail() { if (hailing || !ask || (!ask.place && !spot())) return; hailing = ask.id; pulse(); }
  async function pulse() {
    clearTimeout(beat); const id = hailing; if (!id) return;
    if (elsewhere()) { end('cancel', false); return; }
    try {
      const had = await db('GET', 'hails/' + id);               // every time: the answer to an earlier try may have got lost
      if (id !== hailing) return;
      if (had.value && had.value.picked) { end('picked'); return; }
      const { place, to } = ask, s = spot(), there = s && { ...five(s), at: NOW }, put = body => db('PUT', 'hails/' + id, { body: { ...body, ...(to && { to }) } });
      let r = await put(!place ? there : !there ? { place, at: NOW } : plain ? there : { place, ...there });
      if (r.denied && place && there && !plain && id === hailing) { r = await put(there); plain = !r.denied; }   // older rules take words or a spot, not both
      if (id !== hailing) { drop(id); return; }                 // cancelled while it was on its way
      if (elsewhere()) { end('cancel', false); return; }        // the same, in another tab
      if (!r.denied) { sent = true; keep(); }
      else if (!sent && !slot && ++refused > 1 && car) { end('cancel'); return; }        // still refused with a ride on, so don't look as if it went. Once can be a ride that just ended
    } catch { if (id !== hailing) { drop(id); return; } }       // no signal: try again on the next beat. Cancelled meanwhile: it may have arrived all the same
    if (id === hailing) beat = setTimeout(pulse, BEAT);
  }
  /* The driver's mark outlasts the ride, so a phone that was in a pocket still learns about its pickup. */
  async function was_picked(id) { const r = await db('GET', 'hails/' + id); return !!(r.value && r.value.picked); }
  async function drop(id, last) {
    if (last) { db('DELETE', 'hails/' + id, { last }).catch(() => {}); return; }
    try { if (ask && ask.id === id && await was_picked(id) && ask && ask.id === id) end('past'); await db('DELETE', 'hails/' + id); } catch { setTimeout(drop, 5000, id); }
  }
  /* last: the page closes. A waiting request stays, and so does a pickup mark. */
  function stop(last) { clearTimeout(beat); if (!hailing) return; const id = hailing; hailing = ''; if (!last || !slot) drop(id, last); }
  addEventListener('pagehide', () => stop(true));

  /* The request is over. ours: this tab ended it, and not another one. */
  function end(how, ours = true) {
    if (!ask) return; const { id } = ask; leave(slot, id); if (ours) lux_note('ask', null);
    ask = null; slot = ''; keeps = false; stop(); sweep(); if (how) over(how); tick();
  }

  /* ---------- the chariot, and the clock ----------
     Its place comes from the database, which hands out none that is older than five minutes, so a dead
     phone doesn't leave it on the map. A member's own phone, see lux.js: the door may have a new name.
     Off the list, the open request is taken back, and the page to type an email in comes up. */
  let timer = 0, turn = 0, misses = 0, settled = false, seenAt = 0, seenSince = null;
  const reask = () => lux_door({ news: () => tick(), out: async () => { end('cancel'); await swept(); location.replace('lux/in/'); } });
  const swept = () => Promise.race([sweep(), new Promise(r => setTimeout(r, 4000))]);
  async function feed() {
    const door = lux_got('door'); if (!door) { reask(); return null; }       // a shared link opened before December 30, 2026: open it once more
    const r = await db('GET', 'chariot/' + door); if (r.denied) { reask(); return null; } return r.value;
  }
  /* Fresh means that the time on it changed while we watched, or that it is recent by this phone's clock.
     The first part covers phones whose clock is wrong. */
  function fresh(f) {
    if (f.at !== seenAt) { seenSince = seenAt ? performance.now() : null; seenAt = f.at; }
    return Math.abs(Date.now() - f.at) < STALE || (seenSince !== null && performance.now() - seenSince < STALE);
  }
  /* Looks only while the page is on the screen. */
  async function tick() {
    const mine = ++turn; clearTimeout(timer); if (document.hidden || !DB) return;
    try {
      const f = await feed(); if (mine !== turn) return;
      misses = 0; car = f; good = !!f && fresh(f);
      if (ask) {
        if (elsewhere()) { end('cancel', false); return; } keep();
        if (car) hail();
        else if (hailing || settled) stop();                    // the ride ended first: keep waiting for the next one
        else { settled = true; const id = ask.id; if (await was_picked(id)) { if (mine === turn) { end('past'); drop(id); } return; } if (mine !== turn) return; }   // or it ended with this rider on board, and the page was closed
      }
    } catch { if (mine !== turn) return; if (car && ++misses > 5) good = false; }                  // our own signal is gone
    park(); changed(); timer = setTimeout(tick, POLL + Math.random() * 500);
  }
  function look() { if (lookAt > 1) lookAt = 1; tick(); if (!document.hidden) pulse(); }
  addEventListener('storage', e => { if (e.key === 'gryft.ask' && ask && elsewhere()) end('cancel', false); });

  /* ?pass=... in the address: a shared link, if the code is a real one. The address is cleaned at once, so the
     code isn't left on the screen. A wrong code changes nothing and says nothing. */
  async function admit(code) {
    try {
      const f = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code.trim()))), b => b.toString(16).padStart(2, '0')).join('');
      if (!(window.GRYFT.passes || []).includes(f)) return;
      lux_note('pass', f); lux_note('door', await door_of(code)); window.portal?.next(); window.portal?.start();
    } catch { /* a browser without it: not let in */ }
  }
  return {
    async open() {
      const code = new URLSearchParams(location.search).get('pass'); if (code) { history.replaceState(null, '', location.pathname); await admit(code); }
      if (!lux_member()) { await swept(); return window.GRYFT.lux ? 'lux/in/' : './'; }           // only marked phones see this page. The others can ask for a link
      if (lux_driver()) return 'driver/';
      lux_note('side', 'patron'); let k = lux_kept('ask'); if (k && !LUX_LIVES(k)) { lux_note('ask', null); drop(k.id); leave(k.slot, k.id); k = null; }
      /* A request is still open: carry on with it, under the same name. One from before this page kept pos has only its words. */
      if (k) { const f = k.place && !k.pos ? find(k.place) : null; ask = { id: k.id, place: k.place || '', pos: k.pos || (f && !f.line ? five(f) : null), from: k.from || null, to: k.to || null }; slot = k.slot || ''; keep(); }
      sweep(); reask(); tick(); return '';
    },
    begin(q) { ask = { id: newId(), place: '', pos: null, from: null, to: null, ...q }; slot = ''; lookAt = refused = 0; sent = plain = settled = false; keep(); tick(); park(); return ask; },
    cancel() { end(''); }, look,
    get ask() { return ask; }, get car() { return car; }, get good() { return good; }, get spot() { return spot(); },
  };
}
