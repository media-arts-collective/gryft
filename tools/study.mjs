/* Names the study's words by their fingerprint, in docs/lib/study.js and in the server, so that a tick
   counts only for exactly the words that were on the screen. node tools/study.mjs   --check only looks. */
import fs from 'node:fs'; import { createHash } from 'node:crypto';
const at = f => new URL('../' + f, import.meta.url), read = f => fs.readFileSync(at(f), 'utf8'), js = read('docs/lib/study.js'), gs = read('server/Code.gs');
const S = new Function(js + ';return STUDY')(), v = 'study ' + createHash('sha256').update(JSON.stringify([S.title, S.says])).digest('hex').slice(0, 16);
const put = [['docs/lib/study.js', js.replace(/v: 'study \w+'/, `v: '${v}'`)], ['server/Code.gs', gs.replace(/says: 'study \w+'/, `says: '${v}'`)]];
if (process.argv.includes('--check')) { if (put[0][1] !== js || put[1][1] !== gs) { console.log('FAILED: run node tools/study.mjs'); process.exitCode = 1; } else console.log(v); } else { for (const [f, t] of put) fs.writeFileSync(at(f), t); console.log(v); }
