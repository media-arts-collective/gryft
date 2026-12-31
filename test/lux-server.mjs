// Runs server/lux/Lux.gs outside Google: a pretend list, pretend mail, and the database from fake.mjs.
// Used by lux-local.mjs and lux.html. Nothing reaches the real ones, and no mail can go out.
import { now } from './fake.mjs'; import { sha256 } from './server.mjs';
const uuid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
export const HEAD = ['Name', 'Email', 'Good standing', 'Why', 'Good until'];
/* list: { rows, zone, name }, rows as Google gives them: text, true or false, dates, '' for empty. */
export function makeLux(code, db, list, settings = {}) {
  const store = new Map(Object.entries({ MAIL: 'yes', ...settings })), cache = new Map(), me = { mails: [], log: [], triggers: [], store, list, quota: 1500, slept: 0, asked: 0, kept: null }; let held = false;
  /* Reading is all there is: anything that would write in the list stops the test. The page with the
     emails that aren't on it is me.kept, lines of cells, and can be written. */
  const sheet = () => ({ getDataRange: () => ({ getValues: () => me.list.rows.length ? me.list.rows : [['']] }) });
  const kept = () => ({ getLastRow: () => me.kept.length, getDataRange: () => ({ getValues: () => me.kept.map(r => [...r]) }), getRange: (r, c, h = 1, w = 1) => { const range = { setValues: v => { if (v.length !== h || v.some(x => x.length !== w)) throw new Error('size'); v.forEach((l, i) => l.forEach((x, j) => { while (me.kept.length < r + i) me.kept.push([]); me.kept[r - 1 + i][c - 1 + j] = x; })); return range; }, setValue: v => range.setValues([[v]]), setNumberFormat: () => range }; return range; } });
  const world = {
    UrlFetchApp: { fetch: (url, o = {}) => { me.asked++; if (me.net === 'off') throw new Error('Address unavailable'); if (!url.startsWith('https://gryft-afb35') || o.headers.Authorization !== 'Bearer owner-token') throw new Error('nowhere else'); const a = db.answer(o.method.toUpperCase(), new URL(url).pathname, o.payload, true); return { getResponseCode: () => a.status, getContentText: () => JSON.stringify(a.value ?? null) }; } },
    ScriptApp: { getOAuthToken: () => 'owner-token', getProjectTriggers: () => me.triggers.map(n => ({ getHandlerFunction: () => n })), newTrigger: n => ({ timeBased: () => ({ everyMinutes: m => { if (![1, 5, 10, 15, 30].includes(m)) throw new Error('minutes'); return { create: () => { me.triggers.push(n); } }; } }) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => store.get(k) ?? null, setProperty: (k, v) => { if (me.full) throw new Error('quota'); store.set(k, String(v)); }, deleteProperty: k => { store.delete(k); }, getKeys: () => [...store.keys()], getProperties: () => Object.fromEntries(store) }) },
    CacheService: { getScriptCache: () => ({ get: k => { const c = cache.get(k); return c && c[1] > now() ? c[0] : null; }, put: (k, v, s) => { cache.set(k, [v, now() + s * 1000]); } }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (held) throw new Error('waits for itself'); held = true; }, releaseLock() { held = false; } }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => t }) },
    Gmail: { Users: { Messages: { send: ({ raw }, who) => { if (who !== 'me' || !/^[\w=-]+$/.test(raw)) throw new Error('raw'); if (me.mailBroken || me.gmailBroken) throw new Error('Gmail refuses ann@example.com'); const t = Buffer.from(raw, 'base64url').toString(), top = t.split('\r\n\r\n')[0], head = k => top.match(new RegExp('^' + k + ': (.*)$', 'm'))[1].trim(), part = k => t.split('--lux\r\n').find(x => x.startsWith('Content-Type: text/' + k)).split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n(--lux--\r\n)?$/, ''), [, name, from] = head('From').match(/^(.*) <(.*)>$/); me.mails.push({ to: head('To'), name, from, ...(/^Reply-To:/m.test(top) && { replyTo: head('Reply-To') }), top, subject: head('Subject'), body: part('plain'), htmlBody: part('html') }); } } } },
    Utilities: { base64EncodeWebSafe: t => Buffer.from(t).toString('base64url'), DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, getUuid: uuid, sleep: ms => { me.slept = ms; }, computeDigest: (a, t) => sha256(new TextEncoder().encode(t)), formatDate: (d, zone, f) => { if (f === 'yyyy-MM-dd HH:mm') return new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).format(d); if (f !== 'yyyy-MM-dd') throw new Error(f); return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } },
    MailApp: { getRemainingDailyQuota: () => me.quota, sendEmail: m => { if (me.mailBroken) throw new Error('mail'); me.quota--; me.mails.push({ ...m, from: 'the account' }); } },
    /* As in Google: a script inside a sheet has that sheet when it runs by hand or by a trigger, and not as a web app. */
    SpreadsheetApp: { flush() { if (me.flushed) me.flushed(); }, getActiveSpreadsheet: () => me.web ? null : { getSpreadsheetTimeZone: () => me.list.zone || 'America/Chicago', getSheetByName: n => n === me.list.name ? sheet() : n === 'Not on the list' && me.kept ? kept() : null, getSheets: () => me.kept ? [1, 1] : [1], insertSheet: (n, i) => { if (n !== 'Not on the list' || i !== 1) throw new Error('another page'); me.kept = []; return kept(); } } },
    Date: class extends Date { static now() { return Math.round(now()); } }, console: { log: (...a) => me.log.push(a.join(' ')), error: (...a) => me.log.push('ERROR ' + a.join(' ')) },
  };
  Object.assign(me, new Function(...Object.keys(world), code + '\nreturn { doPost, doGet, beat, start, read, mail_on, mail_off, save_on, save_off, SET };')(...Object.values(world)));
  me.ask = q => { me.web = true; try { return JSON.parse(me.doPost({ postData: { contents: typeof q === 'string' ? q : JSON.stringify(q) } })); } finally { me.web = false; } };
  me.post = body => me.away ? { status: 500, value: null } : { status: 200, value: me.ask(body) };
  me.link = (m = me.mails.at(-1)) => m && (m.body.match(/#me=(\S+)/) || [])[1];
  return me;
}
