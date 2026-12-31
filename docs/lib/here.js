/* Fills the pickup box with where this phone is: the nearest address, worked out on the phone from
   the lists in lib/. Where those know none, on a page with streets.js, from the open map around it,
   which is asked for a square two kilometres wide. The position itself is sent nowhere. The box stays
   the rider's: typed words win, and an emptied box fills itself again.
     It asks when the page opens, again when an empty box is tapped, and again on Ride, because a
   phone can turn down or put off a question that no tap asked for.
     A phone says where it is again and again, a little different each time. All of that counts, the
   sharper ones more, so the spot settles while somebody stands still (blend).
     Within FINE metres: the house number. Within SHARP: a corner or a block, and still the phone's own
   spot. A rough one, within LOOSE, from a computer or a phone with Precise Location off: the same, and
   that place's spot. Rougher than that, within TOWN: the name of the town, where the page says that
   will do (loose), or else the box stays empty and its dot is crossed out. Where nothing knows a
   name, it's latitude and longitude.
   navigator.permissions isn't asked for anything: Safari's answer there can be wrong. */
'use strict';
const FINE = 50, SHARP = 150, LOOSE = 3000, TOWN = 60000;
/* Two answers in one. The old one counts less with every second, as far as somebody may have walked since. Too far apart, and it's only the new one. */
function blend(old, f) {
  if (!old) return f; const sec = Math.max(0, f.at - old.at) / 1000, was = old.acc ** 2 + 9 * sec, d = metres(old, f); if (d > 2 * (Math.sqrt(was) + f.acc) || sec > 120) return f;
  const k = was / (was + f.acc ** 2); return { lat: old.lat + (f.lat - old.lat) * k, lng: old.lng + (f.lng - old.lng) * k, acc: Math.max(Math.sqrt((1 - k) * was), Math.min(old.acc, f.acc) * .8, 3), at: f.at };
}
function pickup(box, { busy = () => false, changed = () => {}, loose = () => false } = {}) {
  const G = navigator.geolocation, map = typeof streets === 'undefined' ? null : streets; let fix = null, best = null, place = null, town = null, auto = '', watch = null, wanted = false, no = !G, fails = 0, later = 0, typing = false, named = null, asking = false, wait = [];
  const found = () => place || (loose() ? town : null);
  const answer = () => { const l = wait; wait = []; for (const f of l) f(!!found()); };
  function dot() { const open = wanted && !found() && !box.value, seeking = open && !no && (!fix || asking); box.classList.toggle('seeking', seeking); box.classList.toggle('off', open && !seeking); }
  function show() {
    dot();
    if (busy() || typing || (box.value && box.value !== auto)) return;
    const p = found(), t = p ? p.name : ''; if (t === box.value) { auto = t; return; }
    auto = box.value = t; if (document.activeElement === box) box.select();
  }
  /* What the place is called. The first lists answer at once, and the open map a moment later. */
  function name_it() {
    const f = named = best, sharp = f.acc <= SHARP; if (f.acc > LOOSE) { place = null; if (map && f.acc <= TOWN && !town) { asking = true; map.town(f, Math.max(f.acc, 10000)).then(t => { asking = false; town = t && { ...t, sharp: false }; show(); changed(); answer(); }); } return; }
    const was = place, p = place_near(f, sharp, f.acc <= FINE); if (p) { place = p; return; }
    const plain = { ...numbers(f), sharp }; if (!map) { place = plain; return; }
    if (was && metres(was, f) > 300) place = null;              // somewhere else by now
    asking = true; map.at(f).then(() => { if (named !== f) return; asking = false; place = place_near(f, sharp, f.acc <= FINE) || plain; show(); changed(); answer(); });
  }
  function got(p) {
    const f = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; best = blend(best, f);
    if (!(fix && f.acc > SHARP && f.acc > fix.acc * 1.5 && f.at - fix.at < 60000)) fix = f;             // not a worse guess, right after a better one
    no = false; fails = 0;
    if (!named || metres(named, best) > 20 || best.acc < named.acc * .6) name_it();
    show(); changed(); if (found() || (best.acc <= LOOSE && !asking)) answer();
  }
  function start(high) {
    stop(); if (!G) return;
    const mine = watch = G.watchPosition(p => { if (watch === mine) got(p); }, e => {
      if (watch !== mine) return;
      if (e.code === 1) { stop(); no = true; fix = best = named = place = town = null; asking = false; show(); changed(); answer(); return; }
      if (++fails > 2 && !fix) { no = true; show(); answer(); }                                      // the dot is crossed out, and it goes on trying
      clearTimeout(later); later = setTimeout(() => { if (wanted) start(!high); }, Math.min(15000, 500 * 2 ** fails));      // no signal, or too slow: now the other way, by wifi and cell towers
    }, { enableHighAccuracy: high, maximumAge: 10000, timeout: 12000 });
  }
  function stop() { clearTimeout(later); if (watch !== null) G.clearWatch(watch); watch = null; }
  const again = () => { if (!G || found()) return; no = false; fails = 0; start(true); show(); };
  box.addEventListener('pointerup', () => { if (!box.value && no) again(); });
  box.addEventListener('input', () => { typing = document.activeElement === box; dot(); }); box.addEventListener('blur', () => { typing = false; show(); });
  return {
    want(on) { if (on === wanted) return; wanted = on; if (on) { if (!no) start(true); } else stop(); show(); },
    ask: () => new Promise(done => { if (found()) { show(); done(true); return; } wait.push(done); wanted = true; again(); setTimeout(answer, 9000); if (!G) answer(); }),
    fill: show,
    filled: () => !!auto && box.value === auto,
    get fix() { return fix; },                                 // { lat, lng, acc, at }, as the phone gave it
    get best() { return best; },                               // the same, out of all it said
    get place() { return found(); },                           // { name, lat, lng, sharp }
    get spot() { return best && best.acc <= SHARP ? { lat: best.lat, lng: best.lng } : null; },
    get round() { const p = found(); return best && p && !p.sharp ? { lat: best.lat, lng: best.lng, acc: best.acc } : null; },
  };
}
