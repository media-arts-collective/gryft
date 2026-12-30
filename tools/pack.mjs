/* The server's code with no comments and one statement a line, to type into Google's editor, which
   adds brackets and spaces of its own to anything longer. node tools/pack.mjs prints it.
   test/server-local.mjs tests this, and says its mark, which start in the script says too. */
import fs from 'node:fs';
const HEAD = '// Made by tools/pack.mjs from server/Code.gs in the repository media-arts-collective/gryft, where it is explained. Change it there.\n';
export function pack(code) {
  const out = []; let now = '', deep = 0;
  for (const line of code.replace(/\/\*[^]*?\*\//g, '').split('\n').map(l => l.replace(/\s\/\/ .*$/, '').trim()).filter(Boolean)) {
    now += (now && ' ') + line; for (const c of line) deep += '([{'.includes(c) ? 1 : ')]}'.includes(c) ? -1 : 0;
    if (!deep && /[;}]$/.test(now)) { out.push(now); now = ''; }
  }
  if (/(\|\||&&|\?\?)=/.test(out.join())) throw new Error("Google's editor doesn't know ||=");
  if (now || deep) throw new Error('left over: ' + now.slice(0, 80)); return HEAD + out.join('\n') + '\n';
}
if (process.argv[1] && process.argv[1].endsWith('pack.mjs')) process.stdout.write(pack(fs.readFileSync(new URL('../server/Code.gs', import.meta.url), 'utf8')));
