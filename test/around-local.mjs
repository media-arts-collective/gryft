/* Typed places outside the city's own lists, and the numbers missing from them: node test/around-local.mjs
   The addresses are public buildings. Where the lists put them was compared with another map on
   Dec 30, 2026, and these are those spots, so that a later change can't move them unseen. */
import fs from 'node:fs'; import vm from 'node:vm';
const lib = f => fs.readFileSync(new URL('../docs/lib/' + f, import.meta.url), 'utf8').replace("'use strict';", '');
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== '' ? '  [' + x + ']' : '')); };
const far = (a, b) => Math.hypot((a.lat - b[0]) * 111320, (a.lng - b[1]) * 96400);
/* A pretend page. asked: how often the big list was fetched. signal: whether that works. */
function page(signal = true) {
  const S = { asked: 0 }, c = vm.createContext({ console, setTimeout, clearTimeout, URL, document: { currentScript: { src: 'https://x.test/lib/places.js?4' }, createElement: () => ({}), head: { append: s => { S.asked++; S.url = s.src; setTimeout(() => { if (signal) { vm.runInContext(lib('around.js').replace('const AROUND', 'globalThis.AROUND'), c); s.onload(); } else s.onerror(); }, 20); } } } });
  vm.runInContext("const metres=(a,b)=>{const k=Math.PI/180,y=(b.lat-a.lat)*k,x=(b.lng-a.lng)*k*Math.cos((a.lat+b.lat)/2*k);return Math.hypot(x,y)*6371000};" + ['corners.js', 'addresses.js', 'city.js', 'places.js'].map(lib).join('\n') + ';globalThis.X={find,farther}', c);
  S.find = async t => { const a = c.X.find(t, () => {}); if (!c.X.farther()) return a; await c.X.farther(); return c.X.find(t, () => {}); }; S.X = c.X; return S;
}
const P = page();
for (const t of ['2405 port st', 'canal & carrollton', 'royal & piety', 'cafe du monde', '500 Frenchmen St, New Orleans, LA 70116', 'royal st', '30.4515, -91.1871', 'frenchm']) await P.find(t);
ok('places in the city never fetch the big list', P.asked === 0);
P.X.find('3301 veterans blvd, metairie'); ok('nor does asking without a second argument', !P.X.farther() && P.asked === 0);
{ let again = 0; const a = P.X.find('3301 Veterans Memorial Blvd, Metairie', () => again++); ok('an address outside: nothing yet, then asked again', a === null && again === 0); await P.X.farther(); ok('once', again === 1 && P.asked === 1 && P.url === 'https://x.test/lib/around.js?1', P.url); }
const T = Date.now(); await P.find('1 airline dr, metairie'); console.log('     an answer takes', Date.now() - T, 'ms');
for (const [t, want, at, m = 60] of [
  ['3301 Veterans Memorial Blvd, Metairie, LA 70002', /^3301 Veterans.*, Metairie$/, [30.0036, -90.1578]],
  ['3301 veterans blvd metairie', /^3301 Veterans.*, Metairie$/, [30.0036, -90.1578]],
  ['1221 Elmwood Park Blvd, Jefferson, LA 70123', /^1221 Elmwood Park Blvd/, [29.9656, -90.1906]],
  ['200 Derbigny St, Gretna, LA 70053', /^200 Derbigny St, Gretna$/, [29.9160, -90.0671]],
  ['1801 Williams Blvd, Kenner', /^1801 Williams Blvd, Kenner$/, [29.9894, -90.2422]],
  ['8201 W Judge Perez Dr, Chalmette, LA 70043', /^8201 W Judge Perez Dr, Chalmette$/, [29.9542, -89.9807]],
  ['6400 St Charles Ave', /^6400 St Charles Ave$/, [29.9338, -90.1217]],
  ['6400 st charles', /^6400 St Charles Ave$/, [29.9338, -90.1217]],
  ['1100 4th St, Westwego', /^1100 4th St, Westwego$/, [29.9038, -90.1363], 200],
  ['6437 Jefferson Hwy, Harahan', /^6437 Jefferson Hwy, Harahan$/, [29.9384, -90.1930], 200],
  ['650 Friscoville Ave, Arabi', /^650 Friscoville Ave, Arabi$/, [29.9526, -90.0040], 200]]) { const o = await P.find(t); ok(t, o && !o.line && want.test(o.name) && far(o, at) < m, !o ? 'nothing' : o.line ? 'only the street' : `${o.name} ${Math.round(far(o, at))} m off, ${o.lat.toFixed(4)}, ${o.lng.toFixed(4)}`); }
{ const o = await P.find('severn & veterans, metairie'); ok('a corner in Metairie', o && !o.line && far(o, [30.0038, -90.1595]) < 60, o && `${o.name} ${o.lat.toFixed(4)}, ${o.lng.toFixed(4)}`); }
{ const o = await P.find('3500 w esplanade ave'); ok('West Esplanade is in Metairie, Esplanade in the city', o && /^3500 W Esplanade/.test(o.name) && o.lng < -90.14, o && o.name + ' ' + o.lng.toFixed(3)); }
{ const o = await P.find('3500 esplanade ave'); ok('and without West it stays in the city', o && o.name === '3500 Esplanade Ave' && o.lng > -90.1); }
{ const l = []; for (const t of ['gretna', 'westwego']) { const o = await P.find('300 4th st, ' + t); if (o) l.push(o); } ok('the same street in two towns: the one that was named', l.length === 2 && Math.abs(l[0].lng - l[1].lng) > .04, l.map(o => o.name + ' ' + o.lng.toFixed(3)).join(' / ')); }
{ const names = ['3301 Veterans Memorial Blvd, Metairie', '1801 Williams Blvd, Kenner', '6400 St Charles Ave', '300 4th St, Gretna']; let same = 0; for (const t of names) { const a = await P.find(t), b = a && await P.find(a.name); if (b && far(a, [b.lat, b.lng]) < 1) same++; } ok('what the box then says is found in the same place', same === names.length, same); }
ok('nonsense is nothing', !(await P.find('99999 zzyzx rd, metairie')) && !(await P.find('500 frenchmen st, kenner')));
ok('and the list is fetched once', P.asked === 1);
{ const Q = page(false), a = await Q.find('2405 frenchman st'); ok('no signal: the city still answers', a && a.name === '2405 Frenchmen St' && !(await Q.find('3301 veterans memorial blvd, metairie')), a && a.name); }
/* Two scripts of one page can't give two things the same name: the second one wouldn't run at all. All
   of a page's scripts in one block have the same rule, and node checks it without running them. */
for (const file of ['index.html', 'free/index.html', 'lux/index.html', 'driver/index.html']) {
  /* lux/ is the first page with three more files. */
  const mine = file === 'lux/index.html', at = new URL('../docs/' + (mine ? 'index.html' : file), import.meta.url), parts = [...(mine ? ['portal.js', 'lux.js', 'hail.js'].map(lib) : []), ...[...fs.readFileSync(at, 'utf8').matchAll(/<script(?: src="([^"?]+)[^"]*")?>([\s\S]*?)<\/script>/g)].map(m => m[1] ? fs.readFileSync(new URL(m[1], at), 'utf8') : m[2])]; let wrong = '';
  try { new vm.Script("'use strict';{" + [...parts, lib('around.js')].join('\n;\n') + '\n}'); } catch (e) { wrong = e.message; }
  ok(file + ': no name twice', parts.length > 2 && !wrong, wrong);
}
/* The rainbow door is for Lux members only: no other page has it, or fetches its picture, and the way in gets the picture only once an email is accepted. */
{ const files = fs.readdirSync(new URL('../docs/', import.meta.url), { recursive: true }).map(String).filter(f => /\.(html|js|css)$/.test(f)), who = files.filter(f => /portal\.js|door\.webp/.test(fs.readFileSync(new URL('../docs/' + f, import.meta.url), 'utf8')));
  ok('the rainbow door: on Lux pages only', who.sort().join() === 'lib/portal.js,lux/in/index.html,lux/index.html', who.join()); ok('and its picture is asked for only as it plays', !/door\.webp/.test(['index.html', 'lux/index.html', 'lux/in/index.html'].map(f => fs.readFileSync(new URL('../docs/' + f, import.meta.url), 'utf8')).join()) && lib('portal.js').split('= FILM').length === 2); }
{ const L = fs.readFileSync(new URL('../docs/lux/index.html', import.meta.url), 'utf8'), P = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8'), f = new Function('page', 'return (' + L.match(/const lux = (page => page[\s\S]*?);\n/)[1] + ')(page)'), out = f(P); ok('lux/ opens the first page, marked, with its three files', out.includes('class="lux waiting"') && out.includes('<base href="../">') && ['portal', 'lux', 'hail'].every(n => new RegExp('<script src="lib/' + n + '\\.js').test(out)) && out.length - P.length < 300, out.length - P.length); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exitCode = bad ? 1 : 0;
