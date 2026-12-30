/* Real charging, and real rides, on or off for the whole site.
     node tools/live.mjs https://script.google.com/macros/s/.../exec    the pages use that server
     node tools/live.mjs off                                            nobody is charged
     node tools/live.mjs rides on      krewe phones see the real chariot, and the driver sees who pressed Ride
     node tools/live.mjs rides off
   Changes config.js and the first lines of the pages, which say who they may talk to. Then a pull
   request, and tools/publish.mjs. Even with a server, nobody can be charged without OPEN in the
   server's settings, the driver's switch, a krewe link and the tick. */
import fs from 'node:fs';
import { page, config, state } from './modes.mjs';
const [a, b] = process.argv.slice(2), what = a === 'rides' && /^(on|off)$/.test(b) ? { rides: b === 'on' } : a === 'off' ? { url: '' } : /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(a || '') ? { url: a } : null;
if (!what) throw new Error('the server\'s address, or off, or rides on, or rides off');
const at = f => new URL('../docs/' + f, import.meta.url), change = (f, how) => { const x = fs.readFileSync(at(f), 'utf8'), y = how(x); if (x === y) console.log(f + ': no change'); fs.writeFileSync(at(f), y); };
change('config.js', c => config(c, what)); const { on, rides } = state(fs.readFileSync(at('config.js'), 'utf8'));
for (const f of ['index.html', 'tip/index.html', 'refund/index.html']) change(f, h => page(h, on, rides, f === 'index.html'));
