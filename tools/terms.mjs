/* Makes docs/lib/terms.js from the list of terms, and with --paid docs/lib/terms-paid.js, and the
   name of those in the server, server/Code.gs. node tools/terms.mjs terms.json --paid https://...
   Two sets of terms, from two files. The first page has the second one, made with --paid and the refund
   link's address: a ride there can be charged, and can really come. free/ has the first one. Nobody
   charges it or comes for it, so what is about real money stays out. */
import fs from 'node:fs'; import { createHash } from 'node:crypto';
const [file, paid, link] = process.argv.slice(2), t = JSON.parse(fs.readFileSync(file, 'utf8'));
if (paid && !/^https:\/\//.test(link || '')) throw new Error('--paid needs the refund link');
const at = f => new URL('../' + f, import.meta.url), read = f => fs.readFileSync(at(f), 'utf8');
const out = s => !paid && /REFUND LINK|are real money, charged/.test(s), gone = ['2.2', '3.4', '3.5'];
/* free/ has no tick, since pressing Ride agrees, and it shows the driver without a word. */
const PROTOTYPE = [['The box that you are about to tick is asking', 'The button that you are about to press is asking'], ['If you tick it,', 'If you press it,'], ['The app always says "driver on the way"', 'The app always shows a driver on the way'], ['The app said it before', 'The app showed it before'], ['It will say it after', 'It will show it after'], ['It is saying it now', 'It is showing it now']];
const words = s => paid ? s.replaceAll(t.refund_link.placeholder, link) : s.replace(/^[^]*$/, x => PROTOTYPE.reduce((y, [a, b]) => y.replace(a, b), x)).replace(/ If you were not in on the joke, you are now, and Section 3\.4 was written for you\./, '').replace(/ The refund link in Section 3\.4 is faster, but it has no chairs\./, '');
const says = p => ({ t: words(p.text), b: p.bold.map(words), ...(p.items && { i: p.items.map(i => [i.number, i.text]) }) });
const all = { v: t.version + (paid ? '' : ', nobody is charged'), title: t.title, intro: t.intro.map(words), box: { title: t.box.title, lines: t.box.lines.filter(l => !out(l)).map(words) }, after: t.after_box, last: t.last_line,
  sections: t.sections.map(s => ({ n: s.number, title: paid ? s.title : s.title.replace(' and refunds', ''), p: s.paragraphs.filter(p => paid || !gone.includes(p.number)).map(p => ({ n: p.number, i: [], ...says(p) })).map(({ n, t, b, i }) => ({ n, t, b, i })) })) };
if (paid) all.v = 'gryft ' + createHash('sha256').update(JSON.stringify({ ...all, v: '' })).digest('hex').slice(0, 16);      // every word counts
const js = JSON.stringify(all); if (!paid && /refund|REFUND LINK|real money/i.test(js)) throw new Error('still in there: ' + js.match(/.{40}(refund|real money).{40}/i)[0]);
const made = `/* Made by tools/terms.mjs. */\nconst ${paid ? 'KREWE_TERMS' : 'TERMS'} = ` + js.replaceAll('},{', '},\n{') + ';\n';
/* Before anything is written: the box says exactly what is bold below it, and Section 3.4 and the like lead somewhere. */
if (paid) {
  const no = s => { throw new Error(s); }, ps = all.sections.flatMap(s => s.p), bold = new Set(ps.flatMap(p => p.b)), there = new Set([...all.sections.map(s => s.n), ...ps.map(p => p.n)]);
  for (const l of all.box.lines) if (!bold.has(l)) no('only in the box: ' + l); for (const b of bold) if (!all.box.lines.includes(b)) no('not in the box: ' + b);
  for (const p of ps) for (const b of p.b) if (!p.t.includes(b)) no(p.n + ' lost its bold sentence');
  for (const [, n] of js.matchAll(/Section (\d+(?:\.\d+)?)/g)) if (!there.has(n) && !['9.44', '16', '19'].includes(n)) no('there is no Section ' + n);      // those three are jokes
  const bad = js.match(/\$\d|five dollars|not the real position|crowd|\[REFUND/i); if (bad) no('still says ' + bad[0]);
}
fs.writeFileSync(at(`docs/lib/terms${paid ? '-paid' : ''}.js`), made);
if (paid) fs.writeFileSync(at('server/Code.gs'), read('server/Code.gs').replace(/^  terms: '[^']*',/m, `  terms: '${all.v}',`));
