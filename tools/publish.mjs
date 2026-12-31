/* The only way to publish: node tools/publish.mjs <pull request>
   It lints first, on exactly what would go live, and a failure stops it. Then it merges. */
import { execFileSync as run } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const n = process.argv[2], root = new URL('..', import.meta.url).pathname, git = (...a) => run('git', a, { cwd: root, maxBuffer: 1e9 }), api = (...a) => run('gh', ['api', ...a], { cwd: root, encoding: 'utf8' }).trim(), repo = 'repos/media-arts-collective/gryft';
if (!/^\d+$/.test(n || '')) throw new Error('which pull request?');
const head = api(`${repo}/pulls/${n}`, '--jq', '.head.sha'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gryft-'));
git('fetch', '-q', 'origin', head); run('tar', ['-x', '-C', dir], { input: git('archive', head) });
for (const [t, ...a] of [['tools/lint.mjs'], ['tools/lint.mjs', '--root', path.join(dir, 'docs/free')], ['test/walk-local.mjs'], ['test/here-local.mjs'], ['test/around-local.mjs'], ['test/streets-local.mjs']]) try { run('node', [path.join(dir, t), ...a], { stdio: 'inherit' }); } catch { console.log(`NOT PUBLISHED: ${t} failed`); process.exit(1); }
console.log(api('-X', 'PUT', `${repo}/pulls/${n}/merge`, '-f', 'merge_method=squash', '-f', 'sha=' + head, '--jq', '.sha'));
