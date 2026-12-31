/* The word linter. node tools/lint.mjs     It runs before every publish, and a failure stops it.
   The rules: a tenth of the words the page had on December 30, 2026, three pages at most, and one
   button with words on it, which is all a whole ride takes. test/scam.html checks that last part by riding.

   Counted: every word a person can see in docs/index.html and docs/tip/, a phrase once for each of the
   two files, wherever it shows: text, button and box labels, titles and descriptions of pictures, pop up
   messages, and strings in scripts. The map's credit counts once for each page with a map.
   Counted apart: words that Guy asked for himself, each marked data-asked with when and what. Seven at most in one place: the
   longest is Ride will automatically cancel in 60s. It was five before that.
   Not counted: numbers, the terms, street names, which come from the rider and the lists in lib/,
   and, listed apart, labels that only a screen reader says and the browser tab's name.
   node tools/lint.mjs --root <a copy of docs> --count     only counts. --save keeps that as the start. */
import fs from 'node:fs'; import path from 'node:path';
const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; }, has = n => process.argv.includes(n);
const here = new URL('..', import.meta.url).pathname, root = arg('--root') || path.join(here, 'docs'), START = path.join(here, 'tools/words.json');
const NOT_PAGES = ['lux', 'driver', 'free', 'refund', 'pedal'];        // the real chariot's pages, which keep their words, the refund link, which belongs to the terms, and pedal, which is an email box and a button
const words = t => (t.replace(/&[a-z]+;/g, ' ').match(/[\p{L}][\p{L}'’]*/gu) || []);
/* Strings that a script has and nobody sees: names of keys, tags, styles and events. */
const HIDDEN = [/^(Enter|Escape|INPUT|Not a page|GET|PUT|DELETE)$/, /^[a-z][\w-]*$/, /^[#.][\w-]+/, /^[MLCZ ]?[-\d. MLCZmlczhvHVsSqQaA,]+$/, /^gryft[.:]/, /^(https?:|\.\.\/|lib\/|tip\/|driver\/|lux\/|free\/|krewe\/|riders\/)/, /^\?|^#|^--/, /^2-digit$|^var\(/, /^(translate|rotate|scale)[XY]?\(/, /^\(prefers-/, /^cubic-bezier|^ease/, /^use strict$/, /^(pin|bit|frac|bar|fee|sum|new|top|for|way|trail|area|flap|fly|say)( (pin|new|end|goal|fee|for))*\s*$/, /^ (new|end|goal)$/];
function strings(js) {                                        // every string in a script, without comments and regular expressions
  const out = []; let i = 0, last = '';
  const quoted = q => { let s = ''; for (i++; i < js.length && js[i] !== q; i++) { if (js[i] === '\\') { s += js[i + 1] === 'n' ? ' ' : /[xu]/.test(js[i + 1]) ? '' : js[i + 1]; i += js[i + 1] === 'u' ? 5 : js[i + 1] === 'x' ? 3 : 1; continue; } if (q === '`' && js[i] === '$' && js[i + 1] === '{') { let d = 1, a = i += 2; for (; d; i++) { if (js[i] === '{') d++; if (js[i] === '}') d--; } out.push(...strings(js.slice(a, --i))); s += ' \u0000 '; continue; } s += js[i]; } i++; last = 'x'; out.push(s); };
  while (i < js.length) {
    const c = js[i];
    if (js.startsWith('//', i)) { i = js.indexOf('\n', i); if (i < 0) break; continue; }
    if (js.startsWith('/*', i)) { i = js.indexOf('*/', i) + 2; continue; }
    if (c === '"' || c === "'" || c === '`') { quoted(c); continue; }
    if (c === '/' && /[=(,:;!&|?{}\n]|^$/.test(last)) { let set = false; for (i++; js[i] !== '/' || set; i++) { if (js[i] === '\\') i++; else if (js[i] === '[') set = true; else if (js[i] === ']') set = false; } i++; last = 'x'; continue; }
    if (!/\s/.test(c)) last = c; i++;
  }
  return out;
}
const said = [], tab = [], seen = [], asked = [];                         // screen readers only, the tab's name, and what people see
const cut = (h, tag) => h.replace(new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`, 'g'), ' ');
const had = new Set(), see = (t, where, how) => { const w = words(t), k = where.replace(/ script$/, '') + '|' + w.join(' '); if (!w.length || had.has(k)) return; had.add(k); for (const x of w) seen.push([x, where, how]); };
function markup(h, where) {
  for (const m of h.matchAll(/\s(placeholder|title|alt|value|label)="([^"]*)"/g)) see(m[2], where, m[1]);
  for (const m of h.matchAll(/\saria-(?:label|description)="([^"]*)"/g)) said.push(...words(m[1]));
  for (const t of h.replace(/\u0000/g, ' ').split(/<[^>]*>/)) see(t, where, 'text');
}
let pages = 0, buttons = [], maps = 0; const folded = [];      // folded: the terms' own name, beside the box to tick. It belongs to the terms
const files = fs.readdirSync(root, { recursive: true }).filter(f => f.endsWith('.html') && !NOT_PAGES.includes(f.split(path.sep)[0]) && !/^[^<]*(<[^>]+>[^<]*)*<script>location\.replace\('\.\.\/'\);<\/script>\s*$/.test(fs.readFileSync(path.join(root, f), 'utf8').replace(/<!--[\s\S]*?-->/g, ''))).sort();
for (const f of files) {
  const h = fs.readFileSync(path.join(root, f), 'utf8').replace(/<!--[\s\S]*?-->/g, ''), body = h.slice(h.indexOf('<body'));
  const marked = [...body.matchAll(/data-page="(\w+)"/g)].length || (f === 'index.html' ? 3 : 1); pages += marked;       // before December 30 no page was marked: ask, terms, walk
  if (/id="map"/.test(body)) maps += f === 'index.html' ? 2 : 1;
  for (const m of h.matchAll(/<title>([^<]*)/g)) tab.push(...words(m[1]));
  /* What stands inside <!-- --> is gone already, and the terms are marked by id="terms". */
  const plain = cut(cut(cut(body, 'script'), 'style'), 'title'), terms = plain.replace(/<section id="terms"[\s\S]*?<\/section>/, ' ').replace(/<div id="agree">[\s\S]*?<\/div>/, a => { folded.push(...words(a.replace(/<[^>]*>/g, ' '))); return ' '; }).replace(/<(\w+)[^>]*\sdata-asked="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g, (all, tag, who, t) => { asked.push([words(t.replace(/<[^>]*>/g, " ")), who]); return ' '; });
  markup(terms, f);
  for (const m of terms.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)) { const t = words(m[1].replace(/<[^>]*>/g, ' ')).join(' '); if (t) buttons.push(t); }
  for (const m of body.matchAll(/<script>([\s\S]*?)<\/script>/g)) { let before = ''; for (const s of strings(m[1])) {
    const label = /^aria-/.test(before); before = s; if (label) { said.push(...words(s.replace(/\u0000/g, ' '))); continue; }
    if (/<[a-z]/.test(s)) { markup(s, f + ' script'); continue; }
    if (HIDDEN.some(r => r.test(s.replace(/\u0000/g, '').trim())) || !words(s.replace(/\u0000/g, ' ')).length) continue;
    see(s.replace(/\u0000/g, ' '), f + ' script', JSON.stringify(s.replace(/\u0000/g, '..')).slice(0, 60));
  } }
}
const credit = words((fs.readFileSync([root, path.join(here, 'docs')].map(d => path.join(d, 'lib/gryft.js')).find(f => fs.existsSync(f)), 'utf8').match(/attribution: '([^']*)'/) || ['', ''])[1].replace(/<[^>]*>/g, ' ')); for (let i = 0; i < maps; i++) for (const w of credit) seen.push([w, 'the map', 'credit']);
const by = {}; for (const [w, f, how] of seen) (by[f + ', ' + how] ||= []).push(w);
for (const [k, v] of Object.entries(by)) console.log(`  ${v.join(' ')}   (${k})`);
console.log(`${seen.length} words, ${pages} pages, ${buttons.length} button${buttons.length === 1 ? '' : 's'} with words: ${buttons.join(', ')}`); if (folded.length) console.log(`apart: ${folded.join(' ')}, which unfolds the terms, with a box to tick`); for (const [w, who] of asked) console.log(`apart: ${w.join(' ')}, asked for: ${who}`); console.log(`apart: ${said.length} for screen readers only (${said.join(' ')}), and the tab's name, ${tab.join(' ')}`);
{ const f = path.join(here, 'server/Code.gs'), m = !arg('--root') && fs.existsSync(f) && fs.readFileSync(f, 'utf8').match(/says: \[(.*?)\] \}\)/); if (m) console.log(`apart: while charging is on, the loot box says who gets the money before anyone pays, in the server's words: ${[...new Set(strings(m[1]).flatMap(words))].join(' ')}, and who it is for`); }
if (has('--save')) fs.writeFileSync(START, JSON.stringify({ when: arg('--save'), words: seen.length, pages, most: Math.floor(seen.length / 10) }, null, 1) + '\n');
if (!has('--count')) {
  const s = JSON.parse(fs.readFileSync(START, 'utf8')), bad = [];
  if (seen.length > s.words / 10) bad.push(`${seen.length} words, and ${s.most} is the most, a tenth of ${s.words}`);
  if (asked.some(a => a[0].length > 7)) bad.push('more than 7 words in one place marked as asked for'); if (pages > 3) bad.push(`${pages} pages, and 3 is the most`); if (buttons.length !== 1) bad.push(`${buttons.length} buttons with words, and it has to be 1`);
  /* The joke at free/, for strangers: no way from it to the other pages, and nothing it could send to. It has the same words to count: --root docs/free. */
  for (const f of ['free/index.html', 'free/tip/index.html']) { const p = path.join(root, f); if (!fs.existsSync(p)) continue; const h = fs.readFileSync(p, 'utf8').replace(/<!--[\s\S]*?-->/g, ''), up = f.includes('tip') ? '../../' : '../'; if (h.split(up).slice(1).some(x => !x.startsWith('lib/')) || /till\.js|config\.js|(driver|lux|refund)\//.test(h)) bad.push(f + ' leads to another page'); if (!/connect-src 'none'; form-action 'none'; frame-src 'none'/.test(h)) bad.push(f + ' could send something'); }
  console.log(bad.length ? 'FAILED: ' + bad.join('; ') : `passed: ${seen.length} of ${s.words} words, ${(seen.length / s.words * 100).toFixed(1)}%`); process.exitCode = bad.length ? 1 : 0;
}
