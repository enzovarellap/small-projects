// As partes do teste no navegador, para o CI rodar em paralelo e para rodar tudo aqui.
// Uso: node e2e/apoio/partes.mjs --lista | --roda=<nome> | --tudo
// Script novo em e2e/ entra sozinho: recebe --pasta=<build> e --falhas=<pasta de fotos>.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const FATIAS = 4;
/** Passa quase todo o tempo esperando os relays simulados: as duas pastas juntas cabem na mesma máquina, e a parte cai à metade. */
const JUNTAS = ['dupla'];
/** O pacote que vai ao ar é o dist-site; só o artifact tem build próprio. */
const real = (script) => (script === 'artefato' ? 'dist-artefato' : 'dist-site');
/** O run.mjs mede no build sem relays: é onde aparecem os textos de quem não tem servidor nenhum. */
const medido = (script) => `dist-cobertura/${{ artefato: 'artefato', run: 'padrao' }[script] ?? 'site'}`;

const partes = readdirSync(new URL('..', import.meta.url)).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).sort()
  .flatMap((script) => (script === 'run'
    ? Array.from({ length: FATIAS }, (_, i) => ({ nome: `run-${i + 1}`, script, extra: [`--parte=${i + 1}/${FATIAS}`] }))
    : [{ nome: script, script, extra: [] }]));

/** `guardar`: a saída só aparece no fim, para não se misturar com a da outra pasta. */
const abrir = ({ nome, script, extra }, pasta, COBERTURA, guardar) => new Promise((ok) => {
  const titulo = `\n== ${nome} em ${pasta}`;
  if (!guardar) console.log(titulo);
  const saida = [];
  const p = spawn(process.execPath, [`e2e/${script}.mjs`, `--pasta=${pasta}`, `--falhas=e2e/falhas/${nome}/${pasta}`, ...extra], { cwd: RAIZ, stdio: guardar ? ['ignore', 'pipe', 'pipe'] : 'inherit', env: { ...process.env, COBERTURA } });
  for (const cano of [p.stdout, p.stderr]) cano?.on('data', (d) => saida.push(d));
  p.on('close', (codigo) => {
    if (guardar) console.log(`${titulo}\n${Buffer.concat(saida)}`);
    ok(codigo === 0);
  });
});

async function rodar(parte) {
  // Primeiro o pacote que vai ao ar, sem contador nenhum; depois o mesmo roteiro, medindo.
  const vezes = [[real(parte.script), '0'], [medido(parte.script), '1']];
  if (JUNTAS.includes(parte.script)) return (await Promise.all(vezes.map((v) => abrir(parte, ...v, true)))).every(Boolean);
  for (const v of vezes) if (!(await abrir(parte, ...v, false))) return false;
  return true;
}

const [modo, valor] = (process.argv[2] ?? '').split('=');
if (modo === '--lista') console.log(JSON.stringify(partes.map((p) => p.nome)));
else {
  const alvo = modo === '--tudo' ? partes : modo === '--roda' ? partes.filter((p) => p.nome === valor) : [];
  if (!alvo.length) {
    console.error(`Parte desconhecida. Existem: ${partes.map((p) => p.nome).join(', ')}`);
    process.exit(2);
  }
  const ruins = [];
  for (const p of alvo) if (!(await rodar(p))) ruins.push(p.nome);
  if (ruins.length) console.error(`\nFalhou: ${ruins.join(', ')}`);
  process.exit(ruins.length ? 1 : 0);
}
