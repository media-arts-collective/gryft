// Runs rules.test.mjs against the stand-in database, with nothing to install: node test/rules-local.mjs
// Real speed, or the times don't match.
import http from 'node:http'; import fs from 'node:fs'; process.env.FAST = '1';
const { database } = await import('./fake.mjs'), db = database(fs.readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'));
for (const port of [9000, 9099]) await new Promise(ok => http.createServer((q, s) => { let b = ''; q.on('data', c => b += c); q.on('end', () => {
  const a = db.answer(q.method, q.url, b, q.headers.authorization === 'Bearer owner'); s.writeHead(a.status, { 'content-type': 'application/json' }); s.end(JSON.stringify(a.value)); }); }).listen(port, '127.0.0.1', ok));
await import('./rules.test.mjs');
