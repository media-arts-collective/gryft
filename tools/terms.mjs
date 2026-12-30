/* Makes docs/lib/terms.js from the list of terms, and with --paid docs/lib/terms-paid.js, and the
   name of those in the server, server/Code.gs. node tools/terms.mjs terms.json
   Two sets of terms. Phones that opened the krewe link get the second one, made with --paid and the
   refund link's address: they can be charged, and for them a ride can really come. Every other phone
   gets the first one. Nobody charges it or comes for it, so what is about real money stays out. */
import fs from 'node:fs'; import { createHash } from 'node:crypto';
const [file, paid, link] = process.argv.slice(2), t = JSON.parse(fs.readFileSync(file, 'utf8'));
if (paid && !/^https:\/\//.test(link || '')) throw new Error('--paid needs the refund link');
const out = s => !paid && /REFUND LINK|are real money, charged/.test(s), gone = ['2.2', '3.4', '3.5'];
/* free/ has no tick, since pressing Ride agrees, and it shows the driver without a word. */
const PROTOTYPE = [['The box that you are about to tick is asking', 'The button that you are about to press is asking'], ['If you tick it,', 'If you press it,'], ['The app always says "driver on the way"', 'The app always shows a driver on the way'], ['The app said it before', 'The app showed it before'], ['It will say it after', 'It will show it after'], ['It is saying it now', 'It is showing it now']];
const words = s => paid ? s.replaceAll(t.refund_link.placeholder, link) : s.replace(/^[^]*$/, x => PROTOTYPE.reduce((y, [a, b]) => y.replace(a, b), x)).replace(/ If you were not in on the joke, you are now, and Section 3\.4 was written for you\./, '').replace(/ The refund link in Section 3\.4 is faster, but it has no chairs\./, '');
const all = { v: t.version + (paid ? '' : ', nobody is charged'), title: t.title, intro: t.intro.map(words), box: { title: t.box.title, lines: t.box.lines.filter(l => !out(l)).map(words) }, after: t.after_box, last: t.last_line,
  sections: t.sections.map(s => ({ n: s.number, title: paid ? s.title : s.title.replace(' and refunds', ''), p: s.paragraphs.filter(p => paid || !gone.includes(p.number)).map(p => ({ n: p.number, t: words(p.text), b: p.bold.map(words), i: (p.items || []).map(i => [i.number, i.text]) })) })) };
if (paid) all.v = 'gryft ' + createHash('sha256').update(JSON.stringify({ ...all, v: '' })).digest('hex').slice(0, 16);      // every word counts
const js = JSON.stringify(all); if (!paid && /refund|REFUND LINK|real money/i.test(js)) throw new Error('still in there: ' + js.match(/.{40}(refund|real money).{40}/i)[0]);
const PLAIN = !paid ? "/* The first page has a box to tick. free/ has none: pressing Ride agrees. */\nconst ticked = T => JSON.parse(JSON.stringify(T).replace('The button that you are about to press', 'The box that you are about to tick').replace('If you press it,', 'If you tick it,'));\n" : "/* While nobody is charged: nothing about real money. */\nconst uncharged = T => JSON.parse(JSON.stringify({ ...T, box: { ...T.box, lines: T.box.lines.filter(l => !/real money|your bank holds|refund|you paid/.test(l)) }, sections: T.sections.map(s => ({ ...s, title: s.title.replace(' and refunds', ''), p: s.p.filter(p => !['2.2', '3.4', '3.5'].includes(p.n)) })) }).replace(/ If you were not in on the joke, you are now, and Section 3\\.4 was written for you\\./, '').replace(/ The refund link in Section 3\\.4 is faster, but it has no chairs\\./, ''));\n";
fs.writeFileSync(new URL(`../docs/lib/terms${paid ? '-paid' : ''}.js`, import.meta.url), `/* Made by tools/terms.mjs. */\nconst ${paid ? 'KREWE_TERMS' : 'TERMS'} = ` + js.replaceAll('},{', '},\n{') + ';\n' + PLAIN);
if (paid) { const f = new URL('../server/Code.gs', import.meta.url); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^  terms: '[^']*',/m, `  terms: '${all.v}',`)); }
