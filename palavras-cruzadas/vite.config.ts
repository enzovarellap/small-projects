import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { instrumentar } from './cobertura/instrumentar.ts';

/**
 * Gera dist/sw.js a partir de pwa/sw.template.js, com a lista de TODOS os
 * arquivos do build e uma versão derivada do conteúdo deles.
 */
function serviceWorker(): Plugin {
  let saida = 'dist';
  return {
    name: 'entrelinhas-service-worker',
    apply: 'build',
    configResolved(config) {
      saida = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const arquivos = readdirSync(saida, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => join(f.parentPath, f.name))
        .filter((f) => !f.endsWith('sw.js') && !f.endsWith('.map'))
        .sort();
      const modelo = readFileSync(new URL('./pwa/sw.template.js', import.meta.url), 'utf8');
      const hash = createHash('sha256').update(modelo);
      for (const f of arquivos) hash.update(f.slice(saida.length)).update(readFileSync(f));
      // index.html entra como "./" para não depender de redirecionamento do servidor.
      const urls = arquivos
        .map((f) => relative(saida, f).split(sep).join('/'))
        .map((f) => (f === 'index.html' ? './' : f));
      writeFileSync(
        join(saida, 'sw.js'),
        modelo
          .replace("'__VERSAO__'", () => JSON.stringify(hash.digest('hex').slice(0, 12)))
          .replace("['__PRECACHE__']", () => JSON.stringify(urls)),
      );
    },
  };
}

/** Tira do HTML o que não existe dentro de um artifact e descreve a página para a busca de lá. */
function artefato(): Plugin {
  const total = readdirSync(new URL('./src/data/puzzles', import.meta.url)).filter((f) => f.endsWith('.json')).length;
  const busca =
    `Jogo de palavras cruzadas em português, com ${total} quadros do 5x5 ao 15x15, do fácil ao mestre, ` +
    'e superdiretas, com as pistas dentro da grade. ' +
    'A pessoa escolhe um quadro, toca na grade e digita as respostas; pode abrir o banco de palavras, verificar, revelar e usar lápis. Tem duelo por link, de 2 a 6 pessoas, e uma direta do dia igual para todos. ' +
    'Visual limpo de jornal, em branco e verde. Também chamado de crossword ou cruzadinha.';
  return {
    name: 'entrelinhas-artefato',
    enforce: 'post',
    // Um arquivo só: dentro do iframe isolado, assets com crossorigin poderiam ser recusados.
    generateBundle(_, pacote) {
      const html = pacote['index.html'];
      if (html?.type !== 'asset') return;
      let texto = String(html.source);
      for (const [nome, item] of Object.entries(pacote)) {
        if (item.type === 'chunk') {
          const codigo = item.code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
          texto = texto.replace(/\s*<script type="module"[^>]*src=[^>]*><\/script>/, '')
            .replace('</body>', () => `<script type="module">${codigo}</script>\n  </body>`);
        } else if (nome.endsWith('.css')) {
          texto = texto.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${String(item.source)}</style>`);
        } else continue;
        delete pacote[nome];
      }
      html.source = texto;
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html
          .replace(/\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '')
          .replace(/\s*<meta name="(apple-mobile-web-app-title|mobile-web-app-capable)"[^>]*>/g, '')
          .replace('</title>', `</title>\n    <meta name="claude:search" content="${busca}" />`)
          .replace('<div id="root"></div>', '<div id="root"><p style="padding:24px">Buscando seu progresso...</p></div>'),
    },
  };
}

const COBERTURA = process.env.COBERTURA === '1';

export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: mode === 'artefato' ? false : 'public',
  build: mode === 'artefato' ? { outDir: 'dist-artefato', assetsInlineLimit: 1e6, modulePreload: { polyfill: false } } : mode === 'site' ? { outDir: 'dist-site' } : {},
  plugins: [...(COBERTURA ? [instrumentar()] : []), react(), tailwindcss(), mode === 'artefato' ? artefato() : serviceWorker()],
  test: { include: ['src/**/*.test.ts'], environment: 'node', setupFiles: COBERTURA ? ['cobertura/gravar.ts'] : [] },
}));
