/* Lux for members, for the whole site.
     node tools/lux.mjs https://script.google.com/macros/s/.../exec    members can ask for a link of their own
     node tools/lux.mjs off                                            nobody can
     node tools/lux.mjs pack                                           prints server/lux/Lux.gs the way Google's editor wants it
   Changes config.js. Then a pull request, and tools/publish.mjs. See server/lux/README.md. */
import fs from 'node:fs'; import { pack } from './pack.mjs';
export const server = () => pack(fs.readFileSync(new URL('../server/lux/Lux.gs', import.meta.url), 'utf8')).replace('server/Code.gs', 'server/lux/Lux.gs').replace('tools/pack.mjs', 'tools/lux.mjs pack');
if (process.argv[1] && process.argv[1].endsWith('lux.mjs')) {
  const [a] = process.argv.slice(2), at = new URL('../docs/config.js', import.meta.url), c = fs.readFileSync(at, 'utf8');
  if (a === 'pack') process.stdout.write(server());
  else {
    const url = a === 'off' ? '' : /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(a || '') ? a : null; if (url === null) throw new Error("the server's address, or off, or pack");
    const d = c.replace(/^  lux: '[^']*',/m, `  lux: '${url}',`);
    console.log(c === d ? 'no change' : 'changed'); fs.writeFileSync(at, d);
  }
}
