// Balanceamento, um processo por tamanho de mesa. Uso: node tools/simular.mjs [partidas] [n:impostores:neutros ...]
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { jogarNoite } from './robo.mjs';
import { sugestao } from '../src/dados.js';

if (!isMainThread) {
  const { n, cfg, N } = workerData, linhas = [];
  for (const luc of [1, 2, 3]) {
    const c = { inocente: 0, impostor: 0, solo: 0, ninguem: 0 }; let noites = 0;
    for (let i = 0; i < N; i++) { const s = jogarNoite(n, cfg, i * 7919 + n * 13 + luc, luc); c[s.resultado.time]++; noites += s.noite; }
    const pc = (x) => `${Math.round((x / N) * 100)}%`;
    linhas.push(`| ${n} | ${cfg.impostores} | ${cfg.neutros} | ${luc}x | ${pc(c.inocente)} | ${pc(c.impostor)} | ${pc(c.solo)} | ${(noites / N).toFixed(1)} |`);
  }
  parentPort.postMessage(linhas);
} else {
  const N = +(process.argv[2] || 800);
  const casos = process.argv.slice(3).map((x) => x.split(':').map(Number)).map(([n, impostores, neutros]) => ({ n, cfg: { impostores, neutros } }));
  if (!casos.length) for (let n = 4; n <= 12; n++) casos.push({ n, cfg: sugestao(n) });
  const saida = [], fila = casos.map((c, i) => ({ ...c, i }));
  const roda = async () => { let c; while ((c = fila.pop())) saida[c.i] = await new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { ...c, N } }).on('message', ok).on('error', no)); };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, roda));
  console.log(`${N} partidas por linha. Lucidez = quantas vezes mais a mesa vota em culpado do que em inocente.\n`);
  console.log('| Pessoas | Impostores | Neutros | Lucidez | Inocentes | Impostores | Solo | Noites |\n|--|--|--|--|--|--|--|--|');
  console.log(saida.flat().join('\n'));
}
