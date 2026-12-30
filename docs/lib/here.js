/* Fills the pickup box with where this phone is: the nearest address, worked out on the phone from
   the lists in lib/, so the position is sent nowhere. The box stays the rider's: typed words win, and
   an emptied box fills itself again.
     It asks when the page opens, again when an empty box is tapped, and again on Ride, because a
   phone can turn down or put off a question that no tap asked for.
     Sharp, within SHARP metres: the house number. A rough one, within LOOSE, from a computer or a
   phone with Precise Location off: the nearest corner, or the block. Rougher than that: the box stays
   empty, and its dot is crossed out. Where the lists know no address, it's latitude and longitude.
   navigator.permissions isn't asked for anything: Safari's answer there can be wrong. */
'use strict';
const SHARP = 150, LOOSE = 3000;
function pickup(box, { busy = () => false, changed = () => {} } = {}) {
  const G = navigator.geolocation; let fix = null, place = null, auto = '', watch = null, wanted = false, no = !G, fails = 0, later = 0, typing = false, named = null, wait = [];
  const answer = () => { const l = wait; wait = []; for (const f of l) f(!!place); };
  function dot() { const open = wanted && !place && !box.value, seeking = open && !no && !fix; box.classList.toggle('seeking', seeking); box.classList.toggle('off', open && !seeking); }
  function show() {
    dot();
    if (busy() || typing || (box.value && box.value !== auto)) return;
    const t = place ? place.name : ''; if (t === box.value) { auto = t; return; }
    auto = box.value = t; if (document.activeElement === box) box.select();
  }
  function got(p) {
    const f = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
    if (fix && f.acc > SHARP && f.acc > fix.acc * 1.5 && f.at - fix.at < 60000) return;             // a worse guess, right after a better one
    fix = f; no = false; fails = 0;
    if (!place || !named || metres(named, f) > 20 || f.acc < named.acc * .6) { named = f; place = f.acc <= LOOSE ? place_near(f, f.acc <= SHARP) || { ...numbers(f), sharp: f.acc <= SHARP } : null; }
    show(); changed(); if (place || f.acc <= LOOSE) answer();
  }
  function start(high) {
    stop(); if (!G) return;
    const mine = watch = G.watchPosition(p => { if (watch === mine) got(p); }, e => {
      if (watch !== mine) return;
      if (e.code === 1) { stop(); no = true; fix = place = null; show(); changed(); answer(); return; }
      if (++fails > 2 && !fix) { no = true; show(); answer(); }                                      // the dot is crossed out, and it goes on trying
      clearTimeout(later); later = setTimeout(() => { if (wanted) start(!high); }, Math.min(15000, 500 * 2 ** fails));      // no signal, or too slow: now the other way, by wifi and cell towers
    }, { enableHighAccuracy: high, maximumAge: 10000, timeout: 12000 });
  }
  function stop() { clearTimeout(later); if (watch !== null) G.clearWatch(watch); watch = null; }
  const again = () => { if (!G || place) return; no = false; fails = 0; start(true); show(); };
  box.addEventListener('pointerup', () => { if (!box.value && no) again(); });
  box.addEventListener('input', () => { typing = document.activeElement === box; dot(); }); box.addEventListener('blur', () => { typing = false; show(); });
  return {
    want(on) { if (on === wanted) return; wanted = on; if (on) { if (!no) start(true); } else stop(); show(); },
    ask: () => new Promise(done => { if (place) { show(); done(true); return; } wait.push(done); wanted = true; again(); setTimeout(answer, 9000); if (!G) answer(); }),
    fill: show,
    filled: () => !!auto && box.value === auto,
    get fix() { return fix; },                                 // { lat, lng, acc, at }, as the phone gave it
    get place() { return place; },                             // { name, lat, lng, sharp }
    get spot() { return fix && fix.acc <= SHARP ? { lat: fix.lat, lng: fix.lng } : null; },
    get round() { return fix && place && !place.sharp ? { lat: fix.lat, lng: fix.lng, acc: fix.acc } : null; },
  };
}
