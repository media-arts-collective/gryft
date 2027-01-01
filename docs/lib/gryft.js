/* Shared by the rider page and the driver page: the data calls, the map and the
   chariot drawing. No outside libraries but Leaflet, which is in this folder. */
'use strict';
const $ = id => document.getElementById(id);
const say = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
const MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M42.21 34.58L42.00 31.18L41.37 27.83L40.31 24.55L38.83 21.38L36.94 18.33L34.62 15.44L31.90 12.72L28.77 10.20L25.22 7.91L21.27 5.86L16.92 4.10L12.16 2.64L7.00 1.50L7.34 2.75L8.10 5.03L8.97 7.04L9.94 8.81L10.46 9.62L11.56 11.08L12.75 12.36L14.00 13.50L6.50 13.00L7.06 14.14L7.66 15.21L8.31 16.21L9.00 17.14L9.73 18.00L10.50 18.81L11.31 19.56L12.16 20.26L13.97 21.51L15.92 22.58L18.00 23.50L12.00 24.50L13.16 26.28L14.50 27.98L16.01 29.58L17.69 31.07L19.52 32.45L21.50 33.70L23.62 34.81L25.89 35.78L28.28 36.60L30.80 37.25L33.44 37.72L36.19 38.01L39.05 38.11L42.00 38.00ZM46.60 16.67L45.52 18.01L44.53 19.50L43.67 21.01L42.03 24.36L43.04 27.51L43.67 30.86L43.91 34.47L43.66 38.38L43.57 38.65L43.28 39.12L42.86 39.47L42.60 39.59L42.06 39.70L39.11 39.81L36.14 39.71L33.26 39.41L30.38 38.89L27.74 38.21L25.34 37.39L22.96 36.38L20.59 35.13L18.61 33.88L17.91 33.36L17.06 33.76L16.19 34.30L15.33 35.01L14.62 34.70L13.70 34.41L12.53 34.19L11.41 34.13L10.35 34.22L9.38 34.41L8.49 34.68L6.37 35.46L5.30 35.76L4.81 35.82L4.32 35.82L3.26 35.70L2.55 35.82L1.92 36.16L1.42 36.68L1.23 36.99L1.02 37.68L1.00 38.04L1.12 38.75L1.27 39.08L1.70 39.65L2.29 40.07L2.98 40.28L3.83 40.40L4.94 40.42L6.23 40.27L7.12 40.05L9.89 39.06L10.94 38.78L11.42 38.73L11.91 38.75L12.46 38.84L13.09 39.04L13.44 39.20L13.43 39.80L13.57 40.93L13.93 42.19L8.76 48.01L8.47 48.39L8.24 48.82L8.09 49.27L8.01 49.75L8.01 50.23L8.08 50.71L8.24 51.16L12.24 60.66L12.45 61.08L12.73 61.46L13.06 61.79L13.45 62.07L13.87 62.28L14.32 62.42L14.78 62.49L15.25 62.49L15.72 62.41L16.16 62.26L16.58 62.05L16.96 61.77L17.29 61.44L17.57 61.05L17.78 60.63L17.92 60.18L17.99 59.72L17.99 59.25L17.91 58.78L17.76 58.34L14.50 50.58L19.13 45.37L20.25 45.35L22.98 45.17L25.00 45.10L41.03 45.60L42.13 45.55L43.19 45.40L44.20 45.15L45.11 44.83L45.69 44.55L53.08 46.90L51.19 51.95L51.06 52.40L51.00 52.87L51.02 53.34L51.11 53.80L51.27 54.24L51.50 54.65L51.79 55.02L52.13 55.35L52.52 55.61L52.95 55.81L53.40 55.94L53.87 56.00L54.34 55.98L54.80 55.89L55.24 55.73L55.65 55.50L56.02 55.21L56.35 54.87L56.61 54.48L56.81 54.05L59.81 46.05L59.94 45.59L60.00 45.10L59.98 44.62L59.87 44.14L59.70 43.69L59.45 43.27L59.14 42.90L58.77 42.58L58.36 42.33L57.91 42.14L50.30 39.72L50.80 38.59L51.23 37.40L51.58 36.14L53.08 30.10L53.72 28.15L54.33 26.70L57.85 27.58L58.60 27.72L59.30 27.76L59.93 27.70L60.56 27.54L61.11 27.31L61.69 26.95L62.16 26.52L62.56 26.02L62.87 25.44L63.08 24.81L63.19 24.12L63.19 23.34L63.08 22.57L62.86 21.79L62.71 21.56L54.49 13.84L52.04 8.74L51.90 8.55L51.70 8.43L51.46 8.40L51.23 8.46L51.05 8.61L50.95 8.76L48.99 14.63L47.77 15.53Z"/></svg>';
document.querySelectorAll('[data-mark]').forEach(e => { e.innerHTML = MARK; });

/* ---------- the data: plain web requests to the Firebase Realtime Database ----------
   /ride        { lat, lng, at, by }      the chariot, while the driver shares it, and the name saved on the driver's
                                          page. Only drivers read this one, and the server.
   /hails/<id>  { lat, lng, at }          one rider asking. Only the driver can list these.
                { place, at }             the same, when the rider typed where they are.
                { place, lat, lng, at }   the same, when the page knows the typed place.
                { picked: true, at }      set by the driver, and the location goes away.
                With to: { name, lat, lng }, or only the name: where the rider wants to go.
   /wait/<a-t>  { id, at, r: { <id>: { place, lat, lng, to } } }
                                          the same request, waiting with no page open. Twenty
                                          places. Only the driver can list these.
   /chariot/<door>      { lat, lng, at }  the chariot, for Lux phones. The door is a name that only
                                          somebody who opened such a link can work out, see door_of()
   /riders/<door>/<id>  { lat, lng, at }  a krewe rider, from Ride until the ride ends. With place, the
                                          words they typed. { picked: true, at } once the driver has them
   /market      { cents, at, stop: true } the paying ride's price. Only the server writes it. stop: it reached
                                          $100 and no more rides are sold, until a driver clears it away.
   /doors       { <door>: 'lux' }         the doors there are, or 'krewe'. Edited in the console only, read by drivers.
   /lux         members' phones, see server/lux/. Nobody but that server gets in.
   /drivers     { <user id>: true }       who may drive. Edited in the console only.
   "at" is always the database's own clock. */
const NOW = { '.sv': 'timestamp' };
const DB = (() => { try { return new URL(window.GRYFT.database); } catch { return null; } })();

/* Gives up on a request after `ms`. Also works on phones too old for AbortSignal.timeout. */
const within = ms => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
/* A location worse than this many metres is a guess from cell towers, or a phone with precise location off. */
const ROUGH = 200;

async function db(method, path, { body, token, last } = {}) {
  if (!DB) throw new Error('config.js is empty');
  const u = new URL(DB);
  u.pathname = '/' + path + '.json';
  if (token) u.searchParams.set('auth', token);
  const r = await fetch(u, {
    method, cache: 'no-store', keepalive: !!last, signal: last ? undefined : within(8000),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 401 || r.status === 403) return { denied: true };
  if (!r.ok) throw new Error('database ' + r.status);
  return { value: await r.json() };
}

/* The name of the place in the database where the holder of a link may look. The link's code can't be
   worked out from it, and it isn't the fingerprint that stands in config.js and the server. */
const door_of = async code => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('gryft place ' + code.trim()))), b => b.toString(16).padStart(2, '0')).join('');

/* ---------- distance ---------- */
function metres(a, b) {
  const k = Math.PI / 180, y = (b.lat - a.lat) * k, x = (b.lng - a.lng) * k * Math.cos((a.lat + b.lat) / 2 * k);
  return Math.hypot(x, y) * 6371000;
}

/* ---------- the map ---------- */
const NOLA = [29.955, -90.07];
function makeMap() {
  const map = L.map('map', { zoomControl: false, attributionControl: false }).setView(NOLA, 14);
  L.control.attribution({ prefix: false }).addTo(map);
  /* The credit has to stay visible: OpenStreetMap's tile policy asks for it. */
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '©&nbsp;<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
  return map;
}
/* Dragging the map is for looking around. Ten seconds later it keeps up with the chariot again. */
function lookAround(map, follow) {
  let t = 0;
  map.on('dragstart', () => { clearTimeout(t); follow(false); }).on('dragend', () => { clearTimeout(t); t = setTimeout(follow, 10000, true); });
}
const pin = (cls = '') => L.divIcon({ className: 'pin ' + cls, iconSize: [48, 48], html: '<i></i>' });

/* ---------- the chariot: side view, flipped and tilted to follow its street ---------- */
const HORSE = (coat, mane, legs) => `<path d="M10 34C2 36-3 46-4 58 2 52 8 50 13 44z" fill="${mane}"/>${legs}
  <path d="M10 40C10 30 20 27 34 29 46 30 54 27 60 18 65 10 71 5 77 4L79-3 83 5C87 9 89 13 91 17L99 26C101 30 98 34 94 34 89 34 86 31 81 29 79 38 76 46 70 51 60 56 46 52 34 53 20 55 10 52 10 40z" fill="${coat}"/>
  <path d="M79 3C68 2 58 12 54 24 50 28 46 29 42 30 54 34 62 26 65 18 68 11 73 7 79 3z" fill="${mane}"/><circle cx="84" cy="14" r="2.4" fill="var(--ink)"/>`;
const leg = (n, x, y, c) => `<path data-leg="${n}" data-at="${x} ${y}" transform="translate(${x} ${y})" d="M-5-4H5L4 12 3 27H8V31H-3L-3 12z" fill="${c}"/>`;
function chariotSvg() {
  let spokes = '';
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4, c = (15 * Math.cos(a)).toFixed(1), s = (15 * Math.sin(a)).toFixed(1); spokes += `M${-c} ${-s}L${c} ${s}`; }
  const wheel = (x, y, rim) => `<g transform="translate(${x} ${y})"><g data-wheel><circle r="16" fill="none" stroke="var(--ink)" stroke-width="7"/><circle r="16" fill="none" stroke="${rim}" stroke-width="3.5"/><path d="${spokes}" stroke="var(--ink)" stroke-width="5"/><path d="${spokes}" stroke="${rim}" stroke-width="2.2"/><circle r="4.5" fill="${rim}" stroke="var(--ink)" stroke-width="1.5"/></g></g>`;
  const far = '#ffd3ea', W = '#ffffff';
  return `<svg viewBox="-50 -50 100 100" role="img" aria-label="Chariot"><circle r="46" fill="var(--pink)" stroke="#fff" stroke-width="4"/><g data-pointer><path d="M46-13L66 0 46 13C50 4 50-4 46-13z" fill="var(--pink)"/></g>
   <g data-body><g transform="translate(-39 -25) scale(.66)">
    ${wheel(30, 50, far)}
    <path d="M36 50C56 52 66 40 78 38" fill="none" stroke="var(--ink)" stroke-width="4.5" stroke-linecap="round"/>
    <g transform="translate(61 1) scale(.68)">${HORSE(far, 'var(--teal)', leg(0, 20, 48, far) + leg(1, 64, 46, far))}</g>
    <g transform="translate(47 14) scale(.72)">${HORSE(W, 'var(--teal)', leg(2, 19, 49, W) + leg(3, 63, 47, W))}</g>
    <path d="M36 14C54 10 74 20 92 24" fill="none" stroke="var(--ink)" stroke-width="2.5"/>
    <path d="M-6 26C8 30 18 24 24 6 27-2 40-3 42 6 45 22 46 40 40 54H2C-4 48-6 38-6 26z" fill="var(--teal)" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>
    <path d="M4 38C16 38 28 32 33 14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    ${wheel(16, 55, W)}
   </g></g></svg>`;
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Glides from each spot to the next over `every` milliseconds. */
function makeChariot(map, every) {
  let marker = null, from = null, to = null, since = 0, heading = null, frame = 0;
  const spot = now => { const k = Math.min(1, (now - since) / every); return { lat: from.lat + (to.lat - from.lat) * k, lng: from.lng + (to.lng - from.lng) * k }; };
  function paint() {
    frame = 0;
    if (!marker) return;
    const now = performance.now(), moving = now - since < every && metres(from, to) > 1, el = marker.getElement();
    marker.setLatLng(spot(now));
    if (el) {
      const P = el.querySelector('[data-pointer]'), B = el.querySelector('[data-body]');
      if (heading === null) P.style.display = 'none';
      else {
        P.style.display = '';
        P.setAttribute('transform', `rotate(${(heading * 180 / Math.PI).toFixed(1)})`);
        const tilt = Math.max(-26, Math.min(26, Math.asin(Math.sin(heading)) * 28));
        B.setAttribute('transform', `scale(${Math.cos(heading) < -.05 ? -1 : 1} 1) rotate(${tilt.toFixed(1)})`);
      }
      if (moving && !calm) {
        const t = now / 1000;
        el.querySelectorAll('[data-wheel]').forEach(w => w.setAttribute('transform', `rotate(${(t * 110 % 360).toFixed(1)})`));
        el.querySelectorAll('[data-leg]').forEach(l => l.setAttribute('transform', `translate(${l.dataset.at}) rotate(${(26 * Math.sin(t * 7 + [0, 2.2, 3.1, 5.3][l.dataset.leg])).toFixed(1)})`));
      }
    }
    if (now - since < every) frame = requestAnimationFrame(paint);
  }
  return {
    move(p) {
      const now = performance.now();
      if (!marker) { marker = L.marker(p, { icon: L.divIcon({ className: 'chariot', iconSize: [84, 84], html: chariotSvg() }), zIndexOffset: 500, interactive: false, keyboard: false }).addTo(map); from = to = p; since = now - every; }
      const here = spot(now), gap = metres(here, p);
      from = calm || gap > 400 ? p : here;            // after a gap, do not slide across the map
      if (gap > 4) heading = Math.atan2(-(p.lat - here.lat), (p.lng - here.lng) * Math.cos(p.lat * Math.PI / 180));
      to = p; since = now;
      if (!frame) frame = requestAnimationFrame(paint);
    },
    forget() { if (marker) marker.remove(); if (frame) cancelAnimationFrame(frame); marker = from = to = heading = null; frame = 0; },
    get at() { return to; },
  };
}
