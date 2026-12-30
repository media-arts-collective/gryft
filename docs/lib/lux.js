/* Gryft Lux, one phone for one member: what the pages ask the server in ../server/lux/. The phone keeps
   gryft.lux, a code of its own, and gryft.door, where the real chariot is shown, see lib/gryft.js. The
   door gets a new name now and then, and only phones of members who are still on the list are told it. */
'use strict';
async function lux_ask(what, more = {}, ms = 25000) {
  const r = await fetch(window.GRYFT.lux, { method: 'POST', body: JSON.stringify({ do: what, ...more }), signal: within(ms) });
  if (!r.ok) throw new Error('lux ' + r.status);
  const a = await r.json(); if (!a || a.error) throw new Error('lux ' + (a && a.error)); return a;
}
const lux_got = k => { try { return localStorage.getItem('gryft.' + k); } catch { return null; } };
const lux_note = (k, v) => { try { if (v === null) localStorage.removeItem('gryft.' + k); else localStorage.setItem('gryft.' + k, v); } catch { /* private window: lost on a reload */ } };

/* Asks for the door again: when the page opens, and when the database says no to the one we have,
   which it also does while no chariot is out. So it waits longer each time, five minutes at most.
   news: called when the door has a new name. out: when this phone is no longer let in. */
let lux_next = 0, lux_wait = 60000, lux_busy = false;
async function lux_door({ news, out }) {
  const phone = lux_got('lux'); if (!phone || !window.GRYFT.lux || lux_busy || Date.now() < lux_next) return;
  lux_busy = true;
  try {
    const a = await lux_ask('here', { phone }); if (lux_got('lux') !== phone) return;
    if (a.no) { lux_note('lux', null); lux_note('door', null); out(); return; }
    const old = lux_got('door'); lux_note('door', a.door); if (a.door !== old) lux_wait = 60000; lux_next = Date.now() + lux_wait; lux_wait = Math.min(300000, lux_wait * 2); if (a.door !== old) news();
  } catch { lux_next = Date.now() + 15000; } finally { lux_busy = false; }      // no signal, or the server is away: the door we have goes on working
}
