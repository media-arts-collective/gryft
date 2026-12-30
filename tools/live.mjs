/* Real charging, on or off for the whole site.
     node tools/live.mjs https://script.google.com/macros/s/.../exec    the pages use that server
     node tools/live.mjs off                                            back to the pretend ride
   Changes config.js, the first lines of the two pages, which say who they may talk to, and which
   terms are loaded. Then a pull request, and tools/publish.mjs. Even with this on, nobody can be
   charged without OPEN in the server's settings, the driver's switch, a krewe link and the tick. */
import fs from 'node:fs';
import { page, config } from './modes.mjs';
const url = process.argv[2]; if (url !== 'off' && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url || '')) throw new Error('the server\'s address, or off');
const at = f => new URL('../docs/' + f, import.meta.url), change = (f, how) => { const a = fs.readFileSync(at(f), 'utf8'), b = how(a); if (a === b) console.log(f + ': no change'); fs.writeFileSync(at(f), b); };
for (const f of ['index.html', 'tip/index.html', 'refund/index.html']) change(f, h => page(h, url !== 'off'));
change('config.js', c => config(c, url === 'off' ? '' : url));
