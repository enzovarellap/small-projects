// Foto de cada página aberta quando um teste falha, na pasta de --falhas. No CI, vira artefato do workflow.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const pasta = process.argv.find((a) => a.startsWith('--falhas='))?.slice(9);

export async function fotografar(contextos, nome) {
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  const limpo = nome.normalize('NFD').replace(/[^\w]+/g, '-').slice(0, 60);
  const paginas = contextos.flatMap((c) => c.pages());
  // A página pode ter fechado ou travado: a falha que importa é a do teste.
  await Promise.all(paginas.map((p, i) => p.screenshot({ path: join(pasta, `${limpo}-${i + 1}.png`), timeout: 5000 }).catch(() => {})));
}
