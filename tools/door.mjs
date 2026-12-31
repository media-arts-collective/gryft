/* Makes docs/lib/door.webp, the moving picture that docs/lib/portal.js plays where its own scene can't run:
   the same scene, frame by frame, see-through where the map shows. Again after any change to the scene, and
   then raise the number after door.webp in portal.js.
     node tools/door.mjs      needs playwright with a Chromium (or CHROMIUM=/its/path), and ffmpeg */
import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const { chromium } = createRequire(process.env.PLAYWRIGHT || import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname, W = 420, H = 700, FPS = 25, SECS = 6.7, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'door-'));      // SECS: a little less than END in portal.js, as it plays: by then nothing is left
const site = http.createServer((q, r) => fs.readFile(path.join(root, path.normalize(new URL(q.url, 'http://x').pathname)), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': q.url.endsWith('.js') ? 'text/javascript' : q.url.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(b); })).listen(0, '127.0.0.1'); await new Promise(r => site.on('listening', r));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: W, height: H } });
await p.goto(`http://127.0.0.1:${site.address().port}/test/portal.html#still`); await p.evaluate(() => portal.start({ at: 0, any: true, calm: false })); await p.waitForFunction(() => portal.show);
for (let i = 0; i <= SECS * FPS; i++) fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.png`), Buffer.from((await p.evaluate(t => { portal.show(t); return document.querySelector('#portal canvas').toDataURL(); }, i / FPS)).split(',')[1], 'base64'));
await b.close(); site.close();
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(dir, '%03d.png'), '-c:v', 'libwebp_anim', '-pix_fmt', 'yuva420p', '-quality', '75', '-compression_level', '6', '-loop', '1', path.join(root, 'docs/lib/door.webp')]);
fs.rmSync(dir, { recursive: true }); console.log(fs.statSync(path.join(root, 'docs/lib/door.webp')).size, 'bytes');
