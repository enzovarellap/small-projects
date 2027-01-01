// Soma a cobertura da unidade e dos testes no navegador e exige o limite.
// Uso: node cobertura/juntar.mjs [--limite=100] [pasta-de-dados]
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarContador, ehDoApp } from './instrumentar.ts';

const require = createRequire(import.meta.url);
const { createCoverageMap } = require('istanbul-lib-coverage');
const { createContext } = require('istanbul-lib-report');
const relatorios = require('istanbul-reports');

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const limite = Number(args.find((a) => a.startsWith('--limite='))?.slice(9) ?? 100);
const pasta = args.find((a) => !a.startsWith('--')) ?? join(RAIZ, 'cobertura/dados');
const saida = join(RAIZ, 'cobertura/relatorio');
const MEDIDAS = { statements: 'instruções', branches: 'ramos', functions: 'funções', lines: 'linhas' };

// Todo arquivo de src entra zerado: o que nenhum teste carregou também conta.
const mapa = createCoverageMap({});
/** Posições de tudo que se conta: se mudaram, os dados são de outra versão do arquivo. */
const planta = (d) => JSON.stringify([d.statementMap, d.fnMap, d.branchMap]);
const esperado = new Map();
const contador = criarContador();
for (const f of readdirSync(join(RAIZ, 'src'), { recursive: true }).map((x) => `src/${x.split(sep).join('/')}`).filter(ehDoApp).sort()) {
  contador.instrumentSync(readFileSync(join(RAIZ, f), 'utf8'), join(RAIZ, f));
  const zerado = contador.lastFileCoverage();
  esperado.set(f, planta(zerado));
  mapa.addFileCoverage(zerado);
}

const lidos = existsSync(pasta) ? readdirSync(pasta, { recursive: true }).filter((f) => f.endsWith('.json')) : [];
const origens = new Set(lidos.map((f) => f.split(sep).at(-1).split('-')[0]));
for (const f of lidos)
  for (const [caminho, dados] of Object.entries(JSON.parse(readFileSync(join(pasta, f), 'utf8')))) {
    // Em outra máquina a raiz é outra; vale o caminho a partir de src.
    const local = `src/${caminho.split('/src/').at(-1)}`;
    if (esperado.get(local) !== planta(dados)) {
      console.error(`${f}: ${local} não é a versão atual do arquivo. Apague cobertura/dados e meça de novo.`);
      process.exit(2);
    }
    mapa.addFileCoverage({ ...dados, path: join(RAIZ, local) });
  }
for (const o of ['unidade', 'e2e', 'site', 'dupla', 'artefato'])
  if (!origens.has(o)) {
    console.error(`Faltam os dados de "${o}" em ${relative(process.cwd(), pasta) || '.'}.`);
    process.exit(2);
  }

mkdirSync(saida, { recursive: true });
const contexto = createContext({ dir: saida, coverageMap: mapa, defaultSummarizer: 'nested' });
for (const r of ['html', 'json-summary', 'lcovonly']) relatorios.create(r).execute(contexto);

const faltas = [];
for (const f of mapa.files()) {
  const fc = mapa.fileCoverageFor(f);
  const linhas = new Set();
  for (const [id, n] of Object.entries(fc.s)) if (!n) linhas.add(fc.statementMap[id].start.line);
  for (const [id, n] of Object.entries(fc.f)) if (!n) linhas.add(fc.fnMap[id].loc.start.line);
  for (const [id, ns] of Object.entries(fc.b)) ns.forEach((n, i) => !n && linhas.add(`${fc.branchMap[id].loc.start.line}:${(fc.branchMap[id].locations[i].start?.column ?? 0) + 1} (${fc.branchMap[id].type} ${i + 1})`));
  if (linhas.size) faltas.push({ f: relative(RAIZ, f), r: fc.toSummary(), linhas: [...linhas] });
}
for (const { f, r, linhas } of faltas)
  console.log(`${f}  ${Object.keys(MEDIDAS).map((m) => `${r[m].pct}%`).join(' ')}\n    ${linhas.join(', ')}`);
const geral = mapa.getCoverageSummary();
const linha = Object.entries(MEDIDAS).map(([m, nome]) => `${nome} ${geral[m].pct}% (${geral[m].covered}/${geral[m].total})`).join(', ');
console.log(`\nCobertura junta de ${mapa.files().length} arquivos: ${linha}`);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `Cobertura: ${linha}\n`, { flag: 'a' });
const curto = Object.keys(MEDIDAS).some((m) => geral[m].covered * 100 < geral[m].total * limite);
if (curto) console.error(`Abaixo do limite de ${limite}%.`);
process.exit(curto ? 1 : 0);
