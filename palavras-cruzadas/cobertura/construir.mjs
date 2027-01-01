// Os três builds com contador, em dist-cobertura/. Nunca são publicados.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
for (const [nome, ...modo] of [['padrao'], ['site', '--mode', 'site'], ['artefato', '--mode', 'artefato']]) {
  const r = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', ...modo, '--outDir', `dist-cobertura/${nome}`], { cwd: RAIZ, stdio: 'inherit', env: { ...process.env, COBERTURA: '1' } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
