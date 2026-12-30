// Static server for the test: serves docs/, but swaps config.js for one that points at the local emulators.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs');
const T = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
export const serve = (port, ns = 'demo-gryft-default-rtdb') => new Promise(ok => { const s = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  if (p === '/config.js') { r.writeHead(200, {'content-type':'text/javascript'}); return r.end(fs.readFileSync(path.join(root, 'config.js'), 'utf8') + ";Object.assign(window.GRYFT,{database:'http://127.0.0.1:9000/?ns=" + ns + "',webKey:'local-test',authTest:'http://127.0.0.1:9099/',pass:{price:'$100',link:'',test:true}})"); }
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
}).listen(port, '127.0.0.1', () => ok(s)); });
