// Gera os ícones PNG a partir da arte. Precisa do Playwright. Uso: node tools/icone.mjs
import { createRequire } from 'node:module';
import { capa } from '../src/arte.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(), p = await b.newPage();
for (const n of [192, 512]) {
  await p.setViewportSize({ width: n, height: n });
  await p.setContent(`<body style="margin:0;background:#17151c">${capa().replace('viewBox="0 0 400 330"', `viewBox="40 -18 320 320" width="${n}" height="${n}"`)}`);
  await p.screenshot({ path: new URL(`../assets/icone-${n}.png`, import.meta.url).pathname });
}
await b.close();
