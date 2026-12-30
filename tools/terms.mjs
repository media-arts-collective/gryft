/* Makes docs/lib/terms.js from the list of terms, and with --paid docs/lib/terms-paid.js, and the
   name of those in the server, server/Code.gs. node tools/terms.mjs terms.json --paid https://...
   Two sets of terms. Phones that opened the krewe link get the second one, made with --paid and the
   refund link's address: they can be charged, and for them a ride can really come. Every other phone
   gets the first one. Nobody charges it or comes for it, so what is about real money stays out. */
import fs from 'node:fs'; import { createHash } from 'node:crypto';
const [file, paid, link] = process.argv.slice(2), t = JSON.parse(fs.readFileSync(file, 'utf8'));
if (paid && !/^https:\/\//.test(link || '')) throw new Error('--paid needs the refund link');
const at = f => new URL('../' + f, import.meta.url), read = f => fs.readFileSync(at(f), 'utf8');
const out = s => !paid && /REFUND LINK|are real money, charged/.test(s), gone = ['2.2', '3.4', '3.5'];
/* free/ has no tick, since pressing Ride agrees, and it shows the driver without a word. */
const PROTOTYPE = [['The box that you are about to tick is asking', 'The button that you are about to press is asking'], ['If you tick it,', 'If you press it,'], ['The app always says "driver on the way"', 'The app always shows a driver on the way'], ['The app said it before', 'The app showed it before'], ['It will say it after', 'It will show it after'], ['It is saying it now', 'It is showing it now']];
const words = s => paid ? s.replaceAll(t.refund_link.placeholder, link) : s.replace(/^[^]*$/, x => PROTOTYPE.reduce((y, [a, b]) => y.replace(a, b), x)).replace(/ If you were not in on the joke, you are now, and Section 3\.4 was written for you\./, '').replace(/ The refund link in Section 3\.4 is faster, but it has no chairs\./, '');
/* A paragraph can read differently while the krewe is charged (on) and while it isn't (off). null: it's left out. */
const says = p => ({ t: words(p.text), b: p.bold.map(words), ...(p.items && { i: p.items.map(i => [i.number, i.text]) }) }), or = (k, x) => x === undefined ? {} : { [k]: x && says(x) };
const all = { v: t.version + (paid ? '' : ', nobody is charged'), title: t.title, intro: t.intro.map(words), box: { title: t.box.title, lines: t.box.lines.filter(l => !out(l)).map(words) }, after: t.after_box, last: t.last_line,
  sections: t.sections.map(s => ({ n: s.number, title: paid ? s.title : s.title.replace(' and refunds', ''), ...(s.title_while_charging && { on: s.title_while_charging }), ...(s.title_while_not_charging && { off: s.title_while_not_charging }), p: s.paragraphs.filter(p => paid || !gone.includes(p.number)).map(p => ({ n: p.number, i: [], ...says(p), ...or('on', p.while_charging), ...or('off', p.while_not_charging) })).map(({ n, t, b, i, ...more }) => ({ n, t, b, i, ...more })) })) };
if (paid) all.v = 'gryft ' + createHash('sha256').update(JSON.stringify({ ...all, v: '' })).digest('hex').slice(0, 16);      // every word counts
const js = JSON.stringify(all); if (!paid && /refund|REFUND LINK|real money/i.test(js)) throw new Error('still in there: ' + js.match(/.{40}(refund|real money).{40}/i)[0]);
const TICKED = "/* The first page has a box to tick. free/ has none: pressing Ride agrees. */\nconst ticked = T => JSON.parse(JSON.stringify(T).replace('The button that you are about to press', 'The box that you are about to tick').replace('If you press it,', 'If you tick it,'));\n";
const other = paid && t.main_page_for_other_phones, VIEWS = () => `/* What a krewe phone reads. charged: a real chariot, and no pickup spot that walks. uncharged: nothing about real money. The box on top keeps the bold sentences that are still in the sections. */
const krewe_view = (T, k) => { const bold = [], in_order = (p, n) => n === '3' ? p.map((x, j) => ({ ...x, n: '3.' + (j + 1) })) : p;
  const sections = T.sections.map(s => ({ n: s.n, title: s[k] || s.title, p: in_order(s.p.filter(p => p[k] !== null).map(p => { const x = { n: p.n, t: p.t, b: p.b, i: p.i, ...p[k] }; bold.push(...x.b); return x; }), s.n) }));
  return { ...T, box: { ...T.box, lines: T.box.lines.map(l => bold.find(b => l.startsWith(b))).filter(Boolean) }, sections }; };
const charged = T => krewe_view(T, 'on'), uncharged = T => krewe_view(T, 'off');
/* What every other phone reads on the main page: plain_ride(ticked(TERMS)). There canceling costs the price. free/ still has the two fees. */
const plain_ride = (C => T => ({ ...T, box: { ...T.box, lines: T.box.lines.map(l => l in C.box ? C.box[l] : l).filter(Boolean) },
  sections: T.sections.map(s => ({ ...s, title: C.titles[s.n] || s.title, p: s.p.map((p, j) => ({ ...p, ...C.p[p.n], n: s.n === '3' ? '3.' + (j + 1) : p.n })) })) }))(${JSON.stringify({ box: other.box, titles: other.titles, p: Object.fromEntries(Object.entries(other.paragraphs).map(([n, p]) => [n, says(p)])) })});
`;
const made = `/* Made by tools/terms.mjs. */\nconst ${paid ? 'KREWE_TERMS' : 'TERMS'} = ` + js.replaceAll('},{', '},\n{') + ';\n' + (paid ? VIEWS() : TICKED);
/* Before anything is written: in every view the box says exactly what is bold below it, and Section 3.4 and the like lead somewhere. */
if (paid) {
  const [charged, uncharged, plain] = new Function(read('docs/lib/terms.js') + made + ';return [charged(KREWE_TERMS), uncharged(KREWE_TERMS), plain_ride(ticked(TERMS))]')();
  for (const [name, T] of Object.entries({ charged, uncharged, plain })) {
    const no = s => { throw new Error(name + ': ' + s); }, ps = T.sections.flatMap(s => s.p), bold = new Set(ps.flatMap(p => p.b)), there = new Set([...T.sections.map(s => s.n), ...ps.map(p => p.n)]), text = JSON.stringify(T);
    for (const l of T.box.lines) if (!bold.has(l)) no('only in the box: ' + l); for (const b of bold) if (!T.box.lines.includes(b)) no('not in the box: ' + b);
    for (const p of ps) for (const b of p.b) if (!p.t.includes(b)) no(p.n + ' lost its bold sentence');
    for (const [, n] of text.matchAll(/Section (\d+(?:\.\d+)?)/g)) if (!there.has(n) && !['9.44', '16', '19'].includes(n)) no('there is no Section ' + n);      // those three are jokes
    const bad = text.match(name === 'charged' ? /\$\d|five dollars|pickup spot|not the real position|crowd|\[REFUND/i : /\$\d|five dollars|real money|refund|your bank|people book|crowd/i); if (bad) no('still says ' + bad[0]);
  }
}
fs.writeFileSync(at(`docs/lib/terms${paid ? '-paid' : ''}.js`), made);
if (paid) fs.writeFileSync(at('server/Code.gs'), read('server/Code.gs').replace(/^  terms: '[^']*',/m, `  terms: '${all.v}',`));
