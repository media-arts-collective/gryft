/* Lux for members, and the old shared links, for the whole site.
     node tools/lux.mjs https://script.google.com/macros/s/.../exec    members can ask for a link of their own
     node tools/lux.mjs off                                            nobody can
     node tools/lux.mjs shared off                                     the two shared links stop marking phones, and phones they marked get the page to type an email in
     node tools/lux.mjs pack                                           prints server/lux/Lux.gs the way Google's editor wants it
   Changes config.js. Then a pull request, and tools/publish.mjs. shared off is half of it: the other
   half is shared_off in the server, which shuts their doors in the database. See server/lux/README.md. */
import fs from 'node:fs'; import { pack } from './pack.mjs';
export const server = () => pack(fs.readFileSync(new URL('../server/lux/Lux.gs', import.meta.url), 'utf8')).replace('server/Code.gs', 'server/lux/Lux.gs').replace('tools/pack.mjs', 'tools/lux.mjs pack');
if (process.argv[1] && process.argv[1].endsWith('lux.mjs')) {
  const [a, b] = process.argv.slice(2), at = new URL('../docs/config.js', import.meta.url), c = fs.readFileSync(at, 'utf8');
  if (a === 'pack') process.stdout.write(server());
  else {
    const url = a === 'off' ? '' : /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(a || '') ? a : null; let d;
    if (a === 'shared' && b === 'off') { if (/^  lux: '',/m.test(c)) throw new Error('members have no other way in yet: put the address in first'); d = c.replace(/^  passes: \[[^\]]*\],/m, '  passes: [],'); }
    else if (url !== null) d = c.replace(/^  lux: '[^']*',/m, `  lux: '${url}',`); else throw new Error("the server's address, or off, or shared off, or pack");
    console.log(c === d ? 'no change' : 'changed'); fs.writeFileSync(at, d);
  }
}
