/* Gryft Lux for members in good standing: a Google Apps Script of its own, inside the private sheet
   that holds the list. It has nothing to do with Gryft's other server, ../Code.gs, or with Stripe.
   How to put it in place is in README.md, beside this file.

   The list says who is in good standing. A member types their email on the site, and if they are on
   the list, this mails them a link of their own. Anybody else is sent on to the dues page, and only
   when the list says so for sure: see dues(). The link marks the phone that opens it, and a marked
   phone is told the door: the name of the place in the database where the real chariot is shown.
   Everyone marked shares one door. When somebody comes off the list, the door gets a new name, only
   the others are told it, and so the one who left sees nothing any more.

   No email is ever written here, in the database, in the log or in an answer: people stand in the
   database under a scrambled name, which can't be turned back without SECRET. This file is public.
   The emails that are sent on to the dues page are kept, with the time, on a page of their own in
   that same private sheet, so the krewe knows who asked. See save(). The site's terms say so.
   The script's own settings (Project Settings, Script properties):
     MAIL       yes, and links are really mailed. Anything else, and no mail goes out. mail_on and
                mail_off set it, so nobody has to open that page
     SAVE       yes, and those emails are kept. save_on and save_off set it
     ask ...    such an email, for the ten minutes at most until it's on that page
     sent       the day, and how many links were mailed on it
     pedals     the day, and the scrambled names of who asked to pedal on it
     SECRET     made by the script itself. Take it out, and everybody has to ask for a new link */
'use strict';

const SET = {
  tab: 'Good standing',        // the sheet's page with the list
  /* What its headings may be called, whatever the capitals. */
  heads: { email: ['email', 'e-mail', 'email address'], good: ['good standing', 'good standing?', 'in good standing', 'in good standing?'], until: ['good until', 'until', 'valid until'] },
  also: '',                    // TEMPORARY, December 30, 2026: any email with this in it is in good standing too. Empty here, because this file is public: see README.md
  link: 86400,                 // seconds that a mailed link works, on any number of phones
  links: 8,                    // links per email that work at one time. With so many out, no more are mailed
  phones: 5,                   // phones per email, so a member with two on the list has ten. One more, and the one that was last used longest ago is out
  door: 86400,                 // the door gets a new name after this long too, while no chariot is out
  asks: 200,                   // emails typed in ten minutes, everybody together. More, and everyone is told to try later
  each: 10,                    // the same, for one email
  sure: 3600,                  // seconds since the list was last read well. Any longer, and nobody is sent to the dues page
  from: 'gryft@kreweofvaporwave.com',       // who the mail is from. The account's Gmail settings have it under Send mail as. Without that, Google sends from the account itself
  day: 300,                    // links mailed in a day, everybody together. Google's own count doesn't see the ones from Gmail
  spare: 200,                  // mails a day that stay free for the account's other mail
  kept: 'Not on the list',     // the sheet's page with the emails that were sent on to the dues page. The script makes it
  saves: 50,                   // new ones in ten minutes, everybody together. More aren't kept, and go to the dues page all the same
  pedals: 100,                 // sign-ups to pedal in a day, everybody together, and one a day for each email. After that the page opens the ready-written email
  most: 1000,                  // lines on that page. With so many, only the times of the ones on it change
  gone: 30,                    // days until the phones of somebody off the list are forgotten. Back on the list sooner, they work again
};
const DB = 'https://gryft-afb35-default-rtdb.firebaseio.com/', PAGE = 'https://gryft.kreweofvaporwave.com/lux/in/';
const NOW = { '.sv': 'timestamp' }, DAY = 86400000, CODE = /^[0-9a-f]{52}$/;

/* ---------- once, by hand: press Run ----------
   Google asks for its permissions here. Then the log says what works. It sends no mail. It stands first,
   because Google's editor offers the first function when somebody opens it. */
function start() {
  const say = (n, f) => { let r; try { r = f() || 'works'; } catch (x) { r = 'NO: ' + x.message; } console.log(n + ': ' + r); };
  say('code', mark);
  say('list', () => {
    const l = read(); return 'works, ' + l.good.length + ' in good standing' + (l.odd.length ? '. Lines that can\'t be read: ' + l.odd.join(', ') : '') + (l.bare ? '. With no email, so sent to the dues page: ' + l.bare : '') + (l.blind || !l.good.length ? '. Nobody is sent to the dues page until that is put right' : '');
  });
  say('others let in', () => SET.also ? 'on, ' + Object.keys(db('get', 'lux/also') || {}).length + ' came' : 'off');
  say('database', () => { beat(); if (!db('get', 'lux/door/name')) throw new Error('nothing came back'); });
  say('every ten minutes', () => { if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'beat')) ScriptApp.newTrigger('beat').timeBased().everyMinutes(10).create(); });
  say('emails not on the list', () => { put_down(); const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SET.kept); return 'SAVE is ' + (prop('SAVE') === 'yes' ? 'on' : 'off') + ', ' + (s ? Math.max(0, s.getLastRow() - 1) : 0) + ' kept'; });
  say('mail', () => { const left = MailApp.getRemainingDailyQuota(); return (left > SET.spare ? 'works, ' : 'NO: ') + left + ' left today. MAIL is ' + (prop('MAIL') === 'yes' ? 'on' : 'off'); });
}

const props = () => PropertiesService.getScriptProperties();
const prop = k => props().getProperty(k) || '';
const hex = b => b.map(x => ((x + 256) % 256).toString(16).padStart(2, '0')).join('');
const sha = t => hex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8));
const random = () => sha(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
const locked = f => { const l = LockService.getScriptLock(); l.waitLock(10000); try { return f(); } finally { l.releaseLock(); } };
const secret = () => prop('SECRET') || locked(() => { if (!prop('SECRET')) props().setProperty('SECRET', random()); return prop('SECRET'); });
/* The scrambled name that somebody stands under. A code, in a link or on a phone, is that name and
   32 random digits, and the database only has the code's fingerprint. */
const name = email => { const s = secret(); return sha([s, box(email), s].join('|')).slice(0, 20); };
const who = code => code.slice(0, 20);
/* One mailbox, one name: Gmail takes no notice of dots, or of a + and what follows it. */
const box = e => e.replace(/^([^@+]+)(\+[^@]*)?@(gmail|googlemail)\.com$/, (_, a) => a.replace(/\./g, '') + '@gmail.com');
const clean = t => { const e = String(t === undefined || t === null ? '' : t).trim().toLowerCase(); return e.length < 255 && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]+$/.test(e) ? e : ''; };

/* ---------- the web app ---------- */
function doGet() { return answer({ ok: true }); }
function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents), f = q.do === 'mail' ? mail : q.do === 'open' ? open : q.do === 'here' ? here : q.do === 'pedal' ? pedal : null;
    return answer(f ? f(q) : { error: 'what' });
  } catch (x) { console.error(String(x && x.stack || x).replace(/\S+@\S+\.\S+/g, '(an email)')); return answer({ error: 'try again' }); }
}
const answer = v => ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);

/* ---------- the database, as its owner ----------
   /lux/good/<name>    true                       on the list, as it was read last
   /lux/also/<name>    true                       let in by SET.also, not by the list. Counts only while that is filled in
   /lux/unsure/<name>  true                       on a line that can't be read, or on two that disagree
   /lux/list           { at, blind }              when it was read, and how many lines have an email that can't be read
   /lux/people/<name>  { links: { <fingerprint>: when }, phones: { <fingerprint>: last used } }
   /lux/door           { name, at }
   /lux/has/<name>     true                       has been told the door's name of now
   The rules let nobody else near /lux. The door itself stands under /doors, see database.rules.json. */
function db(method, path, body) {
  const r = UrlFetchApp.fetch(DB + path + '.json', { method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, contentType: 'application/json', payload: body === undefined ? undefined : JSON.stringify(body), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('database ' + r.getResponseCode() + ' ' + method + ' ' + path.split('/')[0]);
  return JSON.parse(r.getContentText());
}
const good = n => db('get', 'lux/good/' + n) === true || (!!SET.also && db('get', 'lux/also/' + n) === true);
const person = n => db('get', 'lux/people/' + n) || {};

/* ---------- a typed email ----------
   ok: a link is in that mailbox. dues: not in good standing, so the page goes on to the dues page.
   no: neither is sure, so the page asks to try again. */
function mail(q) {
  const email = clean(q.email); if (!email || !allow('asks', SET.asks)) return { no: true };
  const n = name(email); if (!allow(n, SET.each)) return { no: true };
  if (SET.also && box(email).includes(SET.also)) db('patch', 'lux/also', { [n]: true });       // by the mailbox, so a + and the word behind anybody's Gmail name is no way in
  if (good(n)) return send(email, n);
  if (!dues(n)) return { no: true };
  save(email, n); return { dues: true };
}
/* A mail that was only a link, with a long code in it, went to spam on December 30, 2026. So it says what
   it is, who asked and who it's from. */
function send(email, n) {
  const links = person(n).links || {}; if (Object.values(links).filter(live).length >= SET.links) return { ok: true };       // that many are in there already
  if (prop('MAIL') !== 'yes') { console.log('MAIL is off, so a link was not mailed.'); return { no: true }; }
  if (MailApp.getRemainingDailyQuota() <= SET.spare || !daily()) throw new Error('no mails left for today');
  const code = n + random().slice(0, 32);
  db('patch', 'lux/people/' + n + '/links', { [sha(code)]: NOW });
  const at = PAGE + '#me=' + code, words = l => ['Hi,', 'Here is the Gryft Lux link you asked for:', l, 'It works for 24 hours. If you didn\'t ask for it, you can ignore this email.', 'Krewe of Vaporwave'];
  try { post({ to: email, name: 'Gryft', subject: 'Your Gryft Lux link', body: words(at).join('\n\n'), htmlBody: words('<a href="' + at + '">Open Gryft Lux</a>').map(x => '<p>' + x + '</p>').join('') }); } catch (x) { db('delete', 'lux/people/' + n + '/links/' + sha(code)); throw x; }
  return { ok: true };
}
/* From Gryft's own address, by Gmail, which this script may only send with. If Gmail refuses, it goes the old way,
   from the account's own address, so a link always gets out. */
function post(m) {
  const part = (type, t) => ['--lux', 'Content-Type: text/' + type + '; charset=UTF-8', '', t];
  const raw = ['From: ' + m.name + ' <' + SET.from + '>', 'To: ' + m.to, ...(m.replyTo ? ['Reply-To: ' + m.replyTo] : []), 'Subject: ' + m.subject, 'MIME-Version: 1.0', 'Content-Type: multipart/alternative; boundary="lux"', '', ...part('plain', m.body), ...part('html', m.htmlBody), '--lux--', ''].join('\r\n');
  try { Gmail.Users.Messages.send({ raw: Utilities.base64EncodeWebSafe(raw, Utilities.Charset.UTF_8) }, 'me'); }
  catch (x) { console.error('Not from its own address, so from the account: ' + String(x.message).replace(/\S+@\S+/g, '(an email)')); MailApp.sendEmail(m); }
}
/* ---------- somebody wants to pedal ----------
   One mail to Gryft's own address, which an answer goes back from to whoever typed theirs. Nothing is mailed to
   the typed address, because anybody can type anybody's. The same email again that day is ok too, with no
   second mail. Whether it's on any list is never looked up, so no answer can tell. On no, or an error, the page
   opens the ready-written email instead, so nobody is lost. */
function pedal(q) {
  const email = clean(q.email); if (!PLAIN.test(email) || prop('MAIL') !== 'yes') return { no: true };
  const n = name(email), today = () => { const [d, ...all] = prop('pedals').split(' '), now = Utilities.formatDate(new Date(Date.now()), 'America/Chicago', 'yyyy-MM-dd'); return [now, ...(d === now ? all : [])]; };
  const first = locked(() => { const t = today(); if (t.includes(n)) return false; if (t.length > SET.pedals) return null; props().setProperty('pedals', [...t, n].join(' ')); return true; });
  if (first === null) return { no: true }; if (!first) return { ok: true };
  const words = ['I want to pedal the Gryft!', email];
  try { if (MailApp.getRemainingDailyQuota() <= SET.spare) throw new Error('no mails left for today'); post({ to: SET.from, name: 'Gryft', replyTo: email, subject: words[0], body: words.join('\n\n'), htmlBody: words.map(x => '<p>' + x + '</p>').join('') }); }
  catch (x) { locked(() => props().setProperty('pedals', today().filter(k => k !== n).join(' '))); throw x; }
  return { ok: true };
}
const daily = () => locked(() => { const d = Utilities.formatDate(new Date(Date.now()), 'America/Chicago', 'yyyy-MM-dd'), [was, n] = prop('sent').split(' '), had = was === d ? +n : 0; if (had >= SET.day) return false; props().setProperty('sent', d + ' ' + (had + 1)); return true; });
/* Nobody is asked for money by mistake: the list was read well within the hour, somebody is on it,
   every email on it can be read, and no line leaves this one open. An error anywhere is a no too. */
function dues(n) {
  const l = db('get', 'lux/list'), any = db('get', 'lux/good'), open = db('get', 'lux/unsure/' + n);
  const sure = !!l && l.blind === 0 && Date.now() - l.at < SET.sure * 1000 && !!any && !any[n] && open !== true;
  if (!sure) console.log('Not sure about somebody, so not sent to the dues page. Run start to see which lines can\'t be read.'); return sure;
}
const live = when => Date.now() - when < SET.link * 1000;
const allow = (what, n) => locked(() => { const c = CacheService.getScriptCache(), k = what + Math.floor(Date.now() / 600000), had = +c.get(k) || 0; if (had >= n) return false; c.put(k, String(had + 1), 900); return true; });

/* ---------- the emails that were sent on to the dues page ----------
   Kept once per email, with the time it was typed last. The web app has no sheet at hand, so it leaves
   them in the script's own settings, and beat() puts them down. Whatever goes wrong here, whoever
   typed it goes on to the dues page. Only plain emails, so nothing on the page can be a formula. */
const PLAIN = /^[a-z0-9][a-z0-9._%+'-]*@[a-z0-9.-]+\.[a-z]{2,}$/, ASK = 'ask ';
function save(email, n) {
  try {
    if (prop('SAVE') !== 'yes' || !PLAIN.test(email)) return;
    if (!prop(ASK + n) && (!allow('saves', SET.saves) || props().getKeys().length > SET.most)) { console.log('Too many at once, so an email was not kept.'); return; }
    props().setProperty(ASK + n, JSON.stringify([email, Date.now()]));
  } catch (x) { console.error('An email was not kept: ' + x.message); }
}
function put_down() {
  const all = props().getProperties(), asks = Object.keys(all).filter(k => k.startsWith(ASK)); if (!asks.length) return;
  const file = SpreadsheetApp.getActiveSpreadsheet(), sheet = file.getSheetByName(SET.kept) || file.insertSheet(SET.kept, file.getSheets().length);
  if (!sheet.getLastRow()) sheet.getRange(1, 1, 1, 2).setValues([['email', 'last asked']]);
  const rows = sheet.getDataRange().getValues(), [E, T] = ['email', 'last asked'].map(h => rows[0].findIndex(x => String(x).trim().toLowerCase() === h)); if (E < 0 || T < 0) throw new Error('no headings email and last asked on ' + SET.kept);
  const at = {}; rows.forEach((r, i) => { const e = box(clean(r[E])); if (i && e) at[e] = i + 1; }); let last = rows.length;
  for (const k of asks) {
    const [email, when] = JSON.parse(all[k]), e = box(email); let row = at[e];
    if (!row && last <= SET.most) { row = at[e] = ++last; sheet.getRange(row, E + 1).setValue(email); }
    if (row) sheet.getRange(row, T + 1).setValue(Utilities.formatDate(new Date(when), 'America/Chicago', 'yyyy-MM-dd HH:mm')).setNumberFormat('yyyy-mm-dd hh:mm'); else console.log(SET.kept + ' is full, so an email was not kept.');
  }
  SpreadsheetApp.flush();
  locked(() => { for (const k of asks) if (prop(k) === all[k]) props().deleteProperty(k); });       // typed again meanwhile: it stays for the next time
}

/* ---------- a link is opened ----------
   The phone gets a code of its own, so the link can run out. was: the code it had before. */
function open(q) {
  if (typeof q.link !== 'string' || !CODE.test(q.link)) return { no: true };
  const n = who(q.link), p = person(n), when = (p.links || {})[sha(q.link)];
  if (!when || !live(when) || !good(n)) return { no: true };
  const code = n + random().slice(0, 32), was = typeof q.was === 'string' ? sha(q.was) : '';
  const old = Object.entries(p.phones || {}).filter(([k]) => k !== was).sort((a, b) => b[1] - a[1]).slice(SET.phones - 1).map(([k]) => k);
  const change = { [sha(code)]: NOW }; for (const k of [...old, was]) if (k && (p.phones || {})[k]) change[k] = null;
  db('patch', 'lux/people/' + n + '/phones', change); return { phone: code, door: tell(n) };
}
/* ---------- a marked phone asks for the door ---------- */
function here(q) {
  if (typeof q.phone !== 'string' || !CODE.test(q.phone)) return { no: true };
  const n = who(q.phone), k = sha(q.phone), used = (person(n).phones || {})[k]; if (!used || !good(n)) return { no: true };
  if (Date.now() - used > DAY) db('patch', 'lux/people/' + n + '/phones', { [k]: NOW });       // when it was last used, to the day
  return { door: tell(n) };
}
function tell(n) { db('patch', 'lux/has', { [n]: true }); const d = db('get', 'lux/door'); return d ? d.name : turn(true); }

/* ---------- the door ----------
   All in one write, so there is never a door without its name being known, or two of them. */
function turn(first) {
  return locked(() => {
    const d = db('get', 'lux/door'); if (first && d) return d.name;
    const now = random(), change = { ['doors/' + now]: 'lux', 'lux/door': { name: now, at: NOW } };
    if (d) { change['doors/' + d.name] = null; change['chariot/' + d.name] = null; change['lux/has'] = null; }
    db('patch', '', change); return now;
  });
}

/* ---------- the list ----------
   Somebody else keeps it, and nothing here ever writes on that page. Found by its headings, in the first ten
   lines, so columns can be moved and added. A line with no email is skipped. Good standing is yes, or a ticked box.
   Good until is the last day, and empty means no end. Anything that can't be read is a no. Somebody
   on two lines is in if one of them is good today, unless another line says no.
   unsure: an email with no yes that can be read, and no plain no either. blind: lines whose email
   can't be read. bare: lines in good standing with no email, so nobody can tell who they are. */
function read() {
  const file = SpreadsheetApp.getActiveSpreadsheet(), sheet = file.getSheetByName(SET.tab); if (!sheet) throw new Error('no page named ' + SET.tab);
  const all = sheet.getDataRange().getValues(), col = (r, k) => r.findIndex(x => SET.heads[k].includes(String(x).trim().toLowerCase()));
  const at = all.slice(0, 10).findIndex(r => ['email', 'good', 'until'].every(k => col(r, k) >= 0)); if (at < 0) throw new Error('no line with the headings Email, Good standing and Good until');
  const [E, G, U] = ['email', 'good', 'until'].map(k => col(all[at], k)), rows = all.slice(at + 1);
  const day = (d, zone) => Utilities.formatDate(d, zone, 'yyyy-MM-dd'), today = day(new Date(Date.now()), 'America/Chicago'), yes = {}, no = {}, open = {}, odd = []; let blind = 0, bare = 0;
  rows.forEach((r, i) => {
    const e = box(clean(r[E])), g = String(r[G]).trim().toLowerCase(), u = r[U]; let last = '';
    if (Object.prototype.toString.call(u) === '[object Date]') last = day(u, file.getSpreadsheetTimeZone());
    else if (String(u).trim()) { const t = String(u).trim(), a = t.match(/^(\d{4})-(\d\d?)-(\d\d?)$/), b = t.match(/^(\d\d?)\/(\d\d?)\/(\d{4})$/), p = a ? [a[1], a[2], a[3]] : b ? [b[3], b[1], b[2]] : null; last = p ? p.map(x => x.padStart(2, '0')).join('-') : '?'; }
    const is = /^(yes|y|true)$/.test(g), not = /^(no|n|false)$/.test(g), now_in = is && last !== '?' && (!last || last >= today);
    if (!String(r[E]).trim()) { if (now_in) bare++; return; }
    if (!e || last === '?' || !(is || not || !g)) odd.push(at + i + 2);
    if (!e) { blind++; return; }
    if (not) no[e] = true; else if (now_in) yes[e] = true; else if (!is || last === '?') open[e] = true;
  });
  const good = Object.keys(yes).filter(e => !no[e]); return { good, unsure: [...Object.keys(open), ...Object.keys(yes).filter(e => no[e])].filter(e => !good.includes(e)), blind, bare, odd };
}
/* Every ten minutes, by a time trigger. A list that can't be read changes nothing: whoever was in,
   stays in, and the log says why. */
function beat() {
  try { put_down(); } catch (x) { console.error('Emails that wait to be put down: ' + x.message); }
  const l = read(), now = {}, unsure = {}; for (const e of l.good) now[name(e)] = true; for (const e of l.unsure) unsure[name(e)] = true;
  db('patch', 'lux', { good: now, unsure, list: { at: NOW, blind: l.blind } });
  if (SET.also) for (const n of Object.keys(db('get', 'lux/also') || {})) now[n] = true;       // after the list is written, which stays the list alone
  const d = db('get', 'lux/door'), has = Object.keys(db('get', 'lux/has') || {});
  if (!d || db('get', 'doors/' + d.name) !== 'lux' || has.some(n => !now[n])) turn();
  else if (Date.now() - d.at > SET.door * 1000 && Date.now() - (db('get', 'ride/at') || 0) > 300000) turn();
  for (const [n, p] of Object.entries(db('get', 'lux/people') || {})) {
    const times = [...Object.values(p.links || {}), ...Object.values(p.phones || {})];
    if (!now[n] && times.every(t => Date.now() - t > SET.gone * DAY)) { db('delete', 'lux/people/' + n); continue; }
    const old = Object.entries(p.links || {}).filter(([, t]) => !live(t)); if (old.length) db('patch', 'lux/people/' + n + '/links', Object.fromEntries(old.map(([k]) => [k, null])));
  }
}

/* ---------- by hand: whether links are really mailed ---------- */
function mail_on() { props().setProperty('MAIL', 'yes'); console.log('MAIL is on'); }
function mail_off() { props().setProperty('MAIL', 'no'); console.log('MAIL is off'); }
/* The same for keeping the emails that aren't on the list. Off, and the ones that are kept stay. */
function save_on() { props().setProperty('SAVE', 'yes'); console.log('SAVE is on'); }
function save_off() { props().setProperty('SAVE', 'no'); console.log('SAVE is off'); }
/* A fingerprint of all of the above, whatever the spaces. */
function mark() {
  const all = [props, prop, hex, sha, random, locked, secret, name, who, box, clean, doGet, doPost, answer, db, good, person, mail, send, post, pedal, daily, dues, save, put_down, live, allow, open, here, tell, turn, read, beat, start, mail_on, mail_off, save_on, save_off, mark];
  return sha((all.map(String).join('') + JSON.stringify([SET, DB, PAGE, NOW, DAY, ASK]) + CODE + PLAIN).replace(/\s+/g, '')).slice(0, 12);
}
