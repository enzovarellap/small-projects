// Junta tudo em um HTML só. dist/index.html = app instalável e offline. dist/artifact.html = página única, sem service worker.
import { readFileSync as le, writeFileSync as grava, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const aqui = (p) => new URL(p, import.meta.url);
const fonte = (n, a, w) => `@font-face{font-family:${n};font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${le(aqui(`assets/${a}.woff2`)).toString('base64')}) format("woff2")}`;
const css = [fonte('Titulo', 'titulo', 400), fonte('TituloBoteco', 'titulo-boteco', 400), fonte('TituloDossie', 'titulo-dossie', 400), fonte('TituloEstacao', 'titulo-estacao', 700), fonte('Texto', 'texto', 400), fonte('Texto', 'texto-negrito', 700), le(aqui('src/estilo.css'), 'utf8')].join('\n');
// módulos na ordem de dependência, sem import/export, cada um no mesmo escopo
const js = ['dados', 'grafo', 'noite', 'motor', 'temas', 'guia', 'arte', 'cenas', 'tela'].map((m) => `// ===== ${m}.js =====\n` + le(aqui(`src/${m}.js`), 'utf8').replace(/^import .*$/gm, '').replace(/^export (?=const|function)/gm, '')).join('\n');
const pagina = (extra) => `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Fingidos</title>
<meta name="claude:search" content="Jogo de festa em português para um celular só, no estilo dedução social (Feign, Máfia, Lobisomem, jogo do impostor). O celular passa de mão em mão e cada pessoa vê seu papel em segredo. Três modos: Noite, Palavra e Desenho. Visual escuro com papéis coloridos e quatro temas: Cordel, Boteco, Dossiê e Estação.">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#17151c">${extra}
<style>
${css}</style></head><body><div id="app"></div><dialog id="dlg" aria-label="Janela"></dialog>
<script type="module">
${js}
</script></body></html>
`;
mkdirSync(aqui('dist'), { recursive: true });
const html = pagina('\n<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icone-192.png"><link rel="apple-touch-icon" href="icone-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">');
grava(aqui('dist/index.html'), html);
grava(aqui('dist/artifact.html'), pagina(''));
grava(aqui('dist/manifest.webmanifest'), JSON.stringify({ name: 'Fingidos', short_name: 'Fingidos', lang: 'pt-BR', start_url: './', display: 'standalone', orientation: 'portrait', background_color: '#17151c', theme_color: '#17151c', icons: [192, 512].map((n) => ({ src: `icone-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any maskable' })) }, null, 2));
const v = createHash('sha256').update(html).digest('hex').slice(0, 10);
grava(aqui('dist/sw.js'), `const C='fingidos-${v}',A=['./','index.html','manifest.webmanifest','icone-192.png','icone-512.png'];
addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(A)).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('fingidos-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{if(e.request.method==='GET')e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
`);
for (const n of [192, 512]) if (existsSync(aqui(`assets/icone-${n}.png`))) copyFileSync(aqui(`assets/icone-${n}.png`), aqui(`dist/icone-${n}.png`));
console.log(`ok: ${(html.length / 1024).toFixed(0)} KB, versão ${v}`);
