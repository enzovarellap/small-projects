import { relative } from 'node:path';
import { createInstrumenter } from 'istanbul-lib-instrument';
import type { Plugin } from 'vite';

const RAIZ = new URL('..', import.meta.url).pathname;

/**
 * Conta linhas, funções e ramos de `src`, direto no TypeScript original. O mesmo
 * contador vale no Vitest e no navegador, então os dois resultados se somam sem
 * adivinhar posições por sourcemap. Só entra com COBERTURA=1: o pacote publicado não muda.
 */
export function instrumentar(): Plugin {
  const contador = criarContador();
  return {
    name: 'entrelinhas-cobertura',
    enforce: 'pre',
    transform(codigo, id) {
      const arquivo = id.split('?')[0]!;
      if (!ehDoApp(relative(RAIZ, arquivo))) return;
      return { code: contador.instrumentSync(codigo, arquivo), map: contador.lastSourceMap() as never };
    },
  };
}

export const ehDoApp = (caminho: string) => /^src\/.*\.tsx?$/.test(caminho) && !/^src\/test\/|\.d\.ts$/.test(caminho);

export const criarContador = () =>
  createInstrumenter({
    esModules: true,
    produceSourceMap: true,
    compact: false,
    coverageVariable: '__coverage__',
    coverageGlobalScope: 'globalThis',
    coverageGlobalScopeFunc: false,
    parserPlugins: ['typescript', 'jsx'],
  });
