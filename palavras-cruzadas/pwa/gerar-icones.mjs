// Gera public/icons/*. Precisa do playwright (global ou local) com o Chromium instalado.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(`${execSync('npm root -g').toString().trim()}/playwright`);
}

const destino = new URL('../public/icons/', import.meta.url);
const [verde, papel, ouro, tinta] = ['#0b6b50', '#fffdf7', '#ffc93c', '#161815'];

// Uma cruzadinha 3x3 em que o "E" é a célula ativa.
const T = 104;
const cel = (l, c, cor) =>
  `<rect x="${94 + c * (T + 6)}" y="${94 + l * (T + 6)}" width="${T}" height="${T}" rx="10" fill="${cor}"/>`;
const desenho = [
  [papel, tinta, papel],
  [papel, ouro, papel],
  [tinta, papel, papel],
]
  .flatMap((linha, l) => linha.map((cor, c) => cel(l, c, cor)))
  .join('');
// Letra em traços, para não depender de fonte instalada.
const letra = `<path d="M282 226H230V286H282M230 256H272" fill="none" stroke="${tinta}" stroke-width="15" stroke-linecap="square"/>`;
const svg = (raio, escala) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${raio}" fill="${verde}"/>` +
  `<g transform="translate(256 256) scale(${escala}) translate(-256 -256)">${desenho}${letra}</g></svg>\n`;

writeFileSync(new URL('icone.svg', destino), svg(112, 1));

const navegador = await playwright.chromium.launch();
for (const [nome, lado, conteudo] of [
  ['icone-192.png', 192, svg(112, 1)],
  ['icone-512.png', 512, svg(112, 1)],
  ['maskable-512.png', 512, svg(0, 0.82)],
  ['apple-touch-180.png', 180, svg(0, 0.95)],
]) {
  const pagina = await navegador.newPage({ viewport: { width: lado, height: lado } });
  await pagina.setContent(`<style>body{margin:0}svg{display:block}</style>${conteudo}`);
  writeFileSync(new URL(nome, destino), await pagina.screenshot({ omitBackground: true }));
  await pagina.close();
}
await navegador.close();
