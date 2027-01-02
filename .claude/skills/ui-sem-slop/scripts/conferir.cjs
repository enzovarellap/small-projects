#!/usr/bin/env node
// Abre a tela no navegador e mede o que dá para medir. Precisa do pacote "playwright" já instalado.
// Uso: node conferir.cjs <url ou arquivo.html> <pasta de saída> [--clicar "seletor"]...
// --clicar repete: chega a uma tela interna antes de medir. Aceita seletor do Playwright, como 'text=Elenco'.
// Saída 0: passou. 1: há problema. 2: erro de uso ou a página não abriu.
const { existsSync, mkdirSync } = require('node:fs'), { resolve, join } = require('node:path'), { pathToFileURL } = require('node:url');
const args = process.argv.slice(2), cliques = [], soltos = [];
for (let i = 0; i < args.length; i++) args[i] === '--clicar' ? cliques.push(args[++i]) : soltos.push(args[i]);
const [alvo, saida] = soltos;
if (!alvo || !saida || soltos.length > 2 || cliques.includes(undefined)) { console.error('Uso: node conferir.cjs <url ou arquivo.html> <pasta de saída> [--clicar "seletor"]...'); process.exit(2); }
const url = /^https?:|^file:/.test(alvo) ? alvo : existsSync(alvo) ? pathToFileURL(resolve(alvo)).href : null;
if (!url) { console.error(`Não achei ${alvo}`); process.exit(2); }

/** Roda dentro da página. */
const medir = (soContraste) => {
  const W = document.documentElement.clientWidth, r = { larguraPagina: document.documentElement.scrollWidth, sobra: [], alvos: [], contraste: [], naoMedido: 0, escondido: [], infinitas: 0 };
  const nome = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} "${(e.getAttribute('aria-label') || e.innerText || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 32)}"`;
  const px = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); px.canvas.width = px.canvas.height = 1;
  const rgba = (c) => { px.clearRect(0, 0, 1, 1); px.fillStyle = c; px.fillRect(0, 0, 1, 1); const [a, b, d, o] = px.getImageData(0, 0, 1, 1).data; return [a, b, d, o / 255]; };
  const sobre = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
  const lum = (c) => { const [a, b, d] = c.map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * a + .7152 * b + .0722 * d; };
  const caixa = (e) => e.getBoundingClientRect(), vis = (e) => e.checkVisibility({ visibilityProperty: true }) && caixa(e).width > 1 && caixa(e).height > 1;
  const opac = (e) => { let o = 1; for (let p = e; p; p = p.parentElement) o *= +getComputedStyle(p).opacity; return o; };
  const rola = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true; return false; };
  const papel = [document.documentElement, document.body].map((e) => rgba(getComputedStyle(e).backgroundColor)).find((c) => c[3] > .99) ?? rgba('Canvas');
  // Cor pintada atrás do texto, lida da pilha real de elementos naquele ponto: pega camada irmã por baixo, e não só os pais.
  // Gradiente, imagem, SVG, canvas ou vídeo no caminho: não dá para medir daqui. Pseudo-elemento não aparece na pilha.
  const fundos = (e) => {
    const faixa = document.createRange(); faixa.selectNodeContents(e); const R = [...faixa.getClientRects()].filter((q) => q.width > 2), pontos = [];
    for (const q of [R[0], R[R.length - 1]]) if (q) for (const x of [.05, .5, .95]) for (const y of [.25, .75]) pontos.push([q.left + q.width * x, q.top + q.height * y]);
    return pontos.map(([x, y]) => {
      const pilha = document.elementsFromPoint(x, y), i = pilha.findIndex((p) => p === e); if (i < 0) return undefined; const L = [];
      for (const p of pilha.slice(i)) { const s = getComputedStyle(p); if (s.backgroundImage !== 'none' || p.matches('canvas,video,img,svg,svg *')) return null; const c = rgba(s.backgroundColor); c[3] *= opac(p); if (c[3]) L.push(c); if (c[3] > .99) break; }
      let b = papel; for (const c of L.reverse()) b = sobre(c, b); return b;
    }).filter((b) => b !== undefined);
  };
  if (soContraste) { const s = document.createElement('style'); s.textContent = '*{pointer-events:auto!important;scroll-behavior:auto!important}'; document.head.append(s); }
  const vistos = new Set(), mudos = new Set();
  for (const e of document.body.querySelectorAll('*')) {
    if (!vis(e)) continue;
    const b = caixa(e), s = getComputedStyle(e);
    if (!soContraste) {
    if ((b.right > W + 1 && b.left < W || b.left < -1 && b.right > 0) && !rola(e) && s.position !== 'fixed' && !(s.position === 'absolute' && !e.innerText?.trim()) && r.sobra.length < 6 && ![...vistos].some((v) => v.contains(e))) { vistos.add(e); r.sobra.push(`${nome(e)} ${b.right > W + 1 ? `passa ${Math.round(b.right - W)}px à direita` : `cortado ${Math.round(-b.left)}px à esquerda`}`); }
    if (e.matches('a[href],button,select,textarea,input:not([type=hidden]),summary,[role=button],[role=tab],[role=link],[role=switch]')) {
      const lab = e.closest('label') ?? (e.id ? document.querySelector(`label[for="${CSS.escape(e.id)}"]`) : null), B = lab ? caixa(lab) : b, w = Math.max(b.width, B.width), h = Math.max(b.height, B.height);
      const emTexto = e.tagName === 'A' && s.display === 'inline' && [...e.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 2);
      if (!emTexto && (w < 43.5 || h < 43.5)) r.alvos.push(`${nome(e)} ${Math.round(w)}x${Math.round(h)}`);
    }
    }
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.closest('[aria-hidden=true]') && !e.matches(':disabled, :disabled *, [aria-disabled=true]')) {
      const o = opac(e); if (o < .1) { let p = e; while (opac(p.parentElement) < .1) p = p.parentElement; if (!mudos.has(p)) { mudos.add(p); r.escondido.push(nome(p)); } continue; }
      if (!soContraste) continue;
      e.scrollIntoView({ block: 'center', inline: 'center' });
      const f = rgba(s.color), F = fundos(e); if (f[3] < .05 || F.includes(null) || !F.length) { r.naoMedido++; continue; }
      const k = Math.min(...F.map((bg) => { const a = lum(sobre([f[0], f[1], f[2], f[3] * o], bg)), z = lum(bg); return (Math.max(a, z) + .05) / (Math.min(a, z) + .05); })), t = parseFloat(s.fontSize), min = t >= 24 || (t >= 18.66 && +s.fontWeight >= 700) ? 3 : 4.5;
      if (k < min) r.contraste.push(`${nome(e)} ${k.toFixed(2)}, mínimo ${min}`);
    }
  }
  r.infinitas = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).length;
  return r;
};
/** Rola a página e mede o intervalo entre quadros. */
const rolar = () => new Promise((fim) => { const q = [], alto = document.documentElement.scrollHeight - innerHeight; let a = performance.now(), n = 0; const p = (t) => { q.push(t - a); a = t; if (++n < 90) { scrollTo(0, alto * n / 90); requestAnimationFrame(p); } else { q.sort((x, y) => x - y); scrollTo(0, 0); fim(q[Math.floor(q.length * .95)]); } }; requestAnimationFrame(p); });

(async () => {
  const { chromium } = require('playwright'), nav = await chromium.launch(); let ruins = 0;
  const diz = (rotulo, L, ruim = true) => { if (!L.length) return; if (ruim) ruins += L.length; console.log(`  ${ruim ? 'RUIM' : 'veja'} ${rotulo}: ${L.length}`); for (const x of L.slice(0, 12)) console.log(`    ${x}`); if (L.length > 12) console.log(`    e mais ${L.length - 12}`); };
  mkdirSync(saida, { recursive: true });
  try {
    for (const [w, h, calmo] of [[390, 844, false], [1280, 800, false], [390, 844, true]]) {
      const ctx = await nav.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, reducedMotion: calmo ? 'reduce' : 'no-preference' }), pag = await ctx.newPage(), erros = new Set();
      pag.setDefaultTimeout(8000);
      pag.on('console', (m) => m.type() === 'error' && erros.add(m.text().slice(0, 200))); pag.on('pageerror', (e) => erros.add(String(e).slice(0, 200))); pag.on('requestfailed', (q) => erros.add(`não carregou: ${q.url().slice(0, 140)}`));
      await pag.goto(url, { waitUntil: 'load', timeout: 20000 }); for (const c of cliques) await pag.locator(c).first().click(); await pag.waitForTimeout(1500);
      const m = await pag.evaluate(medir, false), base = `${w}${calmo ? '-calmo' : ''}`;
      console.log(`\n${w}px${calmo ? ' com redução de movimento' : ''}`);
      if (calmo) { diz('animação sem fim que ignora a redução de movimento', m.infinitas ? [`${m.infinitas} rodando`] : []); diz('texto invisível', m.escondido); await ctx.close(); continue; }
      await pag.screenshot({ path: join(saida, `${base}-tela.png`) }); await pag.screenshot({ path: join(saida, `${base}-inteira.png`), fullPage: true });
      if (m.larguraPagina > w + 1) diz('a página rola para o lado', [`conteúdo com ${m.larguraPagina}px`]);
      diz('passa da borda da tela', m.sobra); if (w < 500) diz('alvo de toque menor que 44px', m.alvos);
      diz('texto invisível até rolar', m.escondido);
      const c = await pag.evaluate(medir, true); diz('contraste baixo', c.contraste); if (c.naoMedido) diz('texto sobre gradiente, imagem ou coberto por outra peça, confira no olho', [`${c.naoMedido} trecho(s)`], false);
      diz('erro no console', [...erros]);
      if (m.infinitas > 1) diz('animações sem fim ao mesmo tempo', [`${m.infinitas}`], false);
      if (w < 500) { const cdp = await ctx.newCDPSession(pag); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); const q = await pag.evaluate(rolar); if (q > 34) diz('rolagem com CPU 4x mais lenta', [`95% dos quadros em até ${q.toFixed(0)}ms, alvo perto de 17ms`], false); }
      await ctx.close();
    }
    console.log(`\nImagens em ${resolve(saida)}. ${ruins ? `${ruins} problema(s).` : 'Nada medido deu problema. Agora olhe as imagens.'}`); process.exitCode = ruins ? 1 : 0;
  } catch (e) { console.error(`Não consegui conferir: ${String(e.message).split('\n')[0]}`); process.exitCode = 2; } finally { await nav.close(); }
})().catch((e) => { console.error(`Navegador não abriu: ${String(e.message).split('\n')[0]}`); process.exit(2); });
