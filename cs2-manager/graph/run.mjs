// Runs every node's validator in dependency order. A red node blocks the ones that need it; green nodes are not rerun
// until their files (or those of a node they need) change. `npm run graph -- --all` ignores the cache, `-- engine` runs one node.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const root = join(import.meta.dirname, '..');
const { nodes } = JSON.parse(readFileSync(join(root, 'graph/graph.json'), 'utf8'));
const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('--')), all = args.includes('--all');
const bad = only.find((n) => !nodes[n]); if (bad) { console.error(`Unknown node: ${bad}. Nodes: ${Object.keys(nodes).join(', ')}`); process.exit(2); }
const cacheFile = join(root, 'node_modules/.tmp/graph.json');
const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
const hashDir = (h, d) => { const p = join(root, d); if (existsSync(p)) for (const f of readdirSync(p, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.parentPath.includes('shots')).map((f) => join(f.parentPath, f.name)).sort()) h.update(f).update(readFileSync(f)); };
const digest = {}, state = {}; let failed = false;
const visit = (n) => {
  if (state[n]) return; for (const d of nodes[n].needs) visit(d);
  const h = createHash('sha256'); hashDir(h, 'src/core'); hashDir(h, `src/${n}`); if (n === 'ui') hashDir(h, 'e2e'); for (const d of nodes[n].needs) h.update(digest[d]);
  digest[n] = h.digest('hex');
  const stuck = nodes[n].needs.filter((d) => state[d] !== 'pass');
  if (stuck.length) { state[n] = 'blocked'; failed = true; console.log(`BLOCKED  ${n} (waiting for ${stuck.join(', ')})`); return; }
  if (!all && !only.includes(n) && cache[n] === digest[n]) { state[n] = 'pass'; console.log(`CACHED   ${n}`); return; }
  const t = Date.now();
  const cmd = n === 'ui' ? ['npm', ['run', '-s', 'test:e2e']] : ['npx', ['vitest', 'run', nodes[n].validator + '/', '--reporter=dot']];
  const r = spawnSync(...cmd, { cwd: root, encoding: 'utf8' });
  state[n] = r.status === 0 ? 'pass' : 'fail'; if (r.status) { failed = true; delete cache[n]; console.log(r.stdout + r.stderr); } else cache[n] = digest[n];
  console.log(`${r.status ? 'FAIL    ' : 'PASS    '} ${n} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
};
for (const n of only.length ? only : Object.keys(nodes)) visit(n);
mkdirSync(join(root, 'node_modules/.tmp'), { recursive: true }); writeFileSync(cacheFile, JSON.stringify(cache));
process.exit(failed ? 1 : 0);
