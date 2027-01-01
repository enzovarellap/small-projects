// Junta os contadores de cobertura das páginas do Playwright. Sem COBERTURA=1 não faz nada.
import { mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const LIGADA = process.env.COBERTURA === '1';
const PASTA = new URL('./dados/', import.meta.url);
const total = LIGADA ? createRequire(import.meta.url)('istanbul-lib-coverage').createCoverageMap({}) : null;
let recebidos = 0;

const somar = (texto) => {
  if (!texto) return;
  recebidos++;
  total.merge(JSON.parse(texto));
};

/**
 * Uma página perde os contadores ao navegar, recarregar ou fechar. Ao navegar, ela mesma
 * os manda no `beforeunload` (no `pagehide` o recado já não chega); ao fechar, são lidos
 * antes, em todos os quadros.
 */
export async function acompanhar(ctx) {
  if (!LIGADA) return ctx;
  await ctx.exposeBinding('__guardarCobertura', (_, texto) => somar(texto));
  await ctx.addInitScript(() => {
    addEventListener('beforeunload', () => {
      if (globalThis.__coverage__) globalThis.__guardarCobertura(JSON.stringify(globalThis.__coverage__));
    });
  });
  const ler = async (pagina) => {
    if (pagina.isClosed()) return;
    for (const quadro of pagina.frames())
      // Quadro que some no meio da leitura já mandou os seus no `beforeunload`.
      somar(await quadro.evaluate(() => globalThis.__coverage__ && JSON.stringify(globalThis.__coverage__)).catch(() => null));
  };
  const observar = (pagina) => {
    const fechar = pagina.close.bind(pagina);
    pagina.close = async (...a) => {
      await ler(pagina);
      await fechar(...a);
    };
  };
  ctx.on('page', observar);
  const fecharTudo = ctx.close.bind(ctx);
  ctx.close = async (...a) => {
    for (const pagina of ctx.pages()) await ler(pagina);
    await fecharTudo(...a);
  };
  return ctx;
}

/** Chame no fim, com os contextos já fechados. Cobertura pedida e não recebida é erro, não zero. */
export function gravarCobertura(nome) {
  if (!LIGADA) return;
  if (!recebidos) throw new Error('COBERTURA=1, mas nenhuma página mandou contadores: o build foi feito com COBERTURA=1?');
  mkdirSync(PASTA, { recursive: true });
  writeFileSync(new URL(`${nome}-${randomUUID()}.json`, PASTA), JSON.stringify(total));
}
