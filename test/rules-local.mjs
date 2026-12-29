// Runs rules.test.mjs against the stand-in database. Real speed, or the times don't match.
process.env.FAST = '1'; const { database } = await import('./fake.mjs'); const f = new URL('../database.rules.json', import.meta.url).pathname;
const db = await database(f, 9000); db.server2 = (await import('node:http')).createServer((q, s) => db.server.emit('request', q, s)).listen(9099, '127.0.0.1');
await import('./rules.test.mjs');
