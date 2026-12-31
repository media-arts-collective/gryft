/* Gryft Lux: who may be here, and the real chariot. The page itself is the first page, ../index.html,
   which lux/ opens with class="lux" on it and with this file. The ride is the same as anybody's, see there.

   lux_chariot({ changed })   changed(): there is something new to draw
     .open()    may this phone be here at all? Resolves to where to go instead, or to ''
     .news()    asks for the door's name of now. True when it is another one than before
     .look()    somebody looks at the page again
     .car       where the chariot is, or null while none is out. .good: false when that is old, or our signal is gone

   What the phone keeps: gryft.lux, gryft.door and gryft.pass, see lux.js. Without one of them nobody gets in. */
'use strict';
const LUX_TERMS = ['We keep your email.', 'After you press Ride, the driver can see where you are until the ride ends.'];
const lux_kept = k => { try { return JSON.parse(localStorage.getItem('gryft.' + k)); } catch { return null; } };
const lux_riding = () => { const k = lux_kept('scam'); return !!k && !k.over && Math.abs(Date.now() - k.since) < 43200000; };
const lux_member = () => !!lux_got('lux') || lux_got('paid') === '1' || (window.GRYFT.passes || []).includes(lux_got('pass'));
const lux_driver = () => lux_got('side') === 'worker' && !!lux_got('login');

/* A member opens the page: a rainbow door opens on the map. It draws over the page and holds nothing up. Not on
   a reload, on coming back to a tab, or during a ride, because then they need the map. */
window.portal?.start(lux_riding() || location.hash === '#reset' || lux_driver() ? false : lux_member() && !document.wasDiscarded && (performance.getEntriesByType('navigation')[0] || {}).type === 'navigate' ? {} : undefined);

function lux_chariot({ changed }) {
  const POLL = 3000, STALE = 60000;                            // ms between looks at the chariot, and how long it may be quiet
  let car = null, good = false, timer = 0, turn = 0, misses = 0, seenAt = 0, seenSince = null;
  if (location.hash === '#reset') {
    for (const k of ['side', 'fare', 'going', 'seen', 'paid', 'pass', 'plus', 'door', 'login', 'riding', 'home', 'lux', 'scam', 'agreed', 'agreed.lux']) lux_note(k, null);
    history.replaceState(null, '', location.pathname);          // or the same address typed once more would do nothing
  }
  addEventListener('hashchange', () => { if (location.hash === '#reset') location.reload(); });
  /* Until January 2027 a member's request waited in the database in another way. One that is left there is taken out. */
  async function sweep() {
    const k = lux_kept('ask'), l = [...(lux_kept('gone') || []), ...(k ? [[k.slot, k.id]] : [])]; if (!l.length) return; lux_note('gone', JSON.stringify(l)); lux_note('ask', null);
    try { for (const [s, id] of l) { if (s) await db('DELETE', 'wait/' + s + '/r/' + id); await db('DELETE', 'hails/' + id); } lux_note('gone', null); } catch { setTimeout(sweep, 20000); }
  }
  /* Its place comes from the database, which hands out none that is older than five minutes, so a dead
     phone doesn't leave it on the map. A member's own phone, see lux.js: the door may have a new name.
     Off the list, the page to type an email in comes up. */
  const reask = () => lux_door({ news: () => tick(), out: () => { if (!lux_riding()) location.replace('lux/in/'); } });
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
    try { const f = await feed(); if (mine !== turn) return; misses = 0; car = f; good = !!f && fresh(f); }
    catch { if (mine !== turn) return; if (car && ++misses > 5) good = false; }                  // our own signal is gone
    changed(); timer = setTimeout(tick, POLL + Math.random() * 500);
  }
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
      sweep(); if (!lux_member()) return window.GRYFT.lux ? 'lux/in/' : './';           // only marked phones see this page. The others can ask for a link
      if (lux_driver()) return 'driver/';
      lux_note('side', 'patron'); reask(); tick(); return '';
    },
    async news() { const was = lux_got('door'); await reask(); return !!lux_got('door') && lux_got('door') !== was; },
    look: tick, get car() { return car; }, get good() { return good; },
  };
}
