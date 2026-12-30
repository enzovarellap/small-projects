// Joga partidas completas pela interface, com toque, em tela de celular. Uso: npm run e2e [pasta-de-prints] [filtro]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const prints = process.argv[2]; if (prints) mkdirSync(prints, { recursive: true });
const tipos = { html: 'text/html', js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json' };
const srv = createServer((q, r) => { const f = q.url === '/' ? 'index.html' : q.url.slice(1).split('?')[0]; try { const b = readFileSync(new URL(`../dist/${f}`, import.meta.url)); r.setHeader('content-type', tipos[f.split('.').at(-1)] || 'text/plain'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const nav = await chromium.launch();

async function pagina(w, hgt) {
  const cx = await nav.newContext({ viewport: { width: w, height: hgt }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await cx.newPage();
  p.erros = []; p.on('pageerror', (e) => p.erros.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.erros.push(m.text()));
  await p.goto(url); return p;
}
const estado = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('fingidos:v1')).jogo);
const vistos = new Set();
async function confere(p, nome) {
  const r = await p.evaluate(() => ({
    larg: document.documentElement.scrollWidth - innerWidth,
    peq: [...document.querySelectorAll('button,select,summary')].filter((b) => b.offsetParent).map((b) => [b.textContent.slice(0, 20), b.getBoundingClientRect()]).filter(([, r]) => r.height < 44 || r.width < 40).map(([t, r]) => `${t} ${r.width | 0}x${r.height | 0}`),
    corta: [...document.querySelectorAll('h1,h2,.t,.bt,.grade span,.tag,.abas button,.temas button')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent.slice(0, 30)),
  }));
  assert.ok(r.larg <= 0, `${nome}: passa da largura em ${r.larg}px`); assert.deepEqual(r.peq, [], `${nome}: alvo pequeno`); assert.deepEqual(r.corta, [], `${nome}: texto cortado`);
  if (prints && !vistos.has(nome)) { vistos.add(nome); await p.evaluate(() => document.getAnimations().forEach((a) => a.finish())); await p.screenshot({ path: `${prints}/${nome}.png` }); }
}
const clica = (p, a) => p.locator(`[data-a="${a}"]`).first().click();
async function abrir(p) {
  const b = await p.locator('#segure').boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(760); await p.mouse.up();
}
async function comecar(p, modo, nomes, voto) {
  await p.locator(`[data-a=modo][data-v=${modo}]`).click();
  while (await p.locator('.gente li').count() < nomes.length) await clica(p, 'mais1');
  while (await p.locator('.gente li').count() > nomes.length) await p.locator('[data-a=tira]').last().click();
  for (const [i, n] of nomes.entries()) await p.fill(`#n-${i}`, n);
  if (voto) await p.selectOption('#c-voto', voto); await confere(p, `${modo}-config`); await clica(p, 'comecar');
}

async function noite(w, hgt, nomes, rapido, tema, voto) {
  const p = await pagina(w, hgt); await p.locator(`[data-a=tema][data-v=${tema}]`).click(); await confere(p, `${tema}-inicio`); await comecar(p, 'noite', nomes, voto);
  const fundo = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  let s, recarregou = false;
  for (let i = 0; i < 900; i++) {
    s = await estado(p); await confere(p, `${tema}-${s.no}`);
    const priv = ['cartao', 'poder', 'mira', 'bilhete', 'urna'].includes(s.no);
    if (priv) { // nada na tela pode entregar papel de outra pessoa nem o fato de ser Louco
      const t = await p.locator('#app').innerText(), eu = s.jogadores[s.vez];
      if (eu.louco && !(s.no === 'mira' && eu.papel === 'feiticeiro')) assert.ok(!/louco/i.test(t), `Louco avisado em ${s.no}: ${t}`);
      if (s.no === 'cartao') assert.ok((await p.locator('.carta h2').innerText()) !== 'Louco');
      const cores = await p.evaluate(() => getComputedStyle(document.body).backgroundColor); assert.equal(cores, fundo);
    }
    if (s.no === 'bilhete') { // uma cena por bilhete, curta, e dá para rever
      assert.equal(await p.locator('.cena').count(), 1, 'dois palcos denunciam quem atacou');
      assert.equal(await p.locator('.comcena p').count(), (s.notas[s.vez] || ['']).length);
      const vis = await p.evaluate(() => [[...document.querySelectorAll('.comcena p')].at(-1).getBoundingClientRect().bottom, document.querySelector('.fim').getBoundingClientRect().top]);
      assert.ok(vis[0] <= vis[1] + 1, `${tema}: bilhete escondido atrás do botão (${vis}): ${s.notas[s.vez]}`);
      await clica(p, 'rever'); const m = await p.evaluate(() => { const a = document.querySelector('.cena').getAnimations({ subtree: true }); return [a.length, Math.max(0, ...a.map((x) => x.effect.getComputedTiming().endTime))]; });
      assert.ok(m[0] > 0 && m[1] === 2400, `cena: ${m}`); await confere(p, `${tema}-bilhete${s.notas[s.vez]?.length > 1 ? '-duplo' : ''}`);
    }
    if (s.no === 'poder' && !recarregou) { recarregou = true; await p.reload(); assert.equal((await estado(p)).no, 'passar', 'recarregar no segredo deve cobrir'); continue; }
    if (s.no === 'fim') break;
    if (['passar', 'bilhete_passar', 'urna_passar'].includes(s.no)) { if (rapido && i === 0) { await clica(p, 'toque'); } if (rapido) { await p.evaluate(() => { document.querySelector('[data-a=abrir]').disabled = false; }); await clica(p, 'abrir'); } /* a trava tem teste próprio: toqueDuplo */ else await abrir(p); }
    else if (['poder', 'mira'].includes(s.no)) {
      const eu = s.jogadores[s.vez], ok = s.jogadores.filter((x) => x.vivo && x.id !== s.vez && !(eu.time === 'impostor' && x.time === 'impostor'));
      const palp = await p.locator('.grade.txt').count(), a = ok[(i * 7) % ok.length].id;
      await p.locator(palp ? '[data-a=alvo]' : `[data-a=alvo][data-v="${a}"]`).first().click(); await clica(p, 'escolher');
    } else if (s.no === 'urna') {
      const v = s.jogadores.filter((x) => x.vivo), a = v[s.noite % v.length].id;
      if (a === s.vez) await clica(p, 'pular'); else { await p.locator(`[data-a=alvo][data-v="${a}"]`).click(); await clica(p, 'escolher'); }
    } else if (s.no === 'votacao') {
      const v = s.jogadores.filter((x) => x.vivo), alvo = v[i % v.length].id;
      for (let k = 0; k < v.length; k++) await p.locator(`[data-a=maisv][data-v="${alvo}"]`).click();
      await clica(p, 'votar');
    } else await clica(p, 'SEGUIR');
  }
  assert.equal(s.no, 'fim'); await p.locator('details summary').click(); await confere(p, `${tema}-fim-aberto`);
  await clica(p, 'copiar'); await p.waitForTimeout(100);
  assert.deepEqual(p.erros, []); await p.context().close(); return s.noite;
}
async function outro(modo, w, hgt, nomes, voto) {
  const p = await pagina(w, hgt); await comecar(p, modo, nomes, voto); let s, rodadas = 0;
  await clica(p, 'toque');
  for (let i = 0; i < 300; i++) {
    s = await estado(p); await confere(p, `${modo}-${s.no}`);
    if (['passar', 'urna_passar'].includes(s.no)) await clica(p, 'abrir');
    else if (s.no === 'urna') { await p.locator('[data-a=alvo]').nth(s.vez ? 0 : 1).click(); await clica(p, 'escolher'); }
    else if (s.no === 'desenhar') {
      const b = await p.locator('#tela').boundingBox(), n = s.tracos.length, f = (x) => 0.5 + 0.35 * Math.cos(x);
      await p.mouse.move(b.x + b.width * f(n), b.y + b.height * f(n + 1.5)); await p.mouse.down();
      for (let k = 1; k <= 8; k++) await p.mouse.move(b.x + b.width * f(n + k / 5), b.y + b.height * f(n + 1.5 + k / 5)); await p.mouse.up(); await clica(p, 'traco');
    } else if (s.no === 'acusar') { await p.locator('[data-a=alvo]').nth(rodadas ? 0 : s.jogadores.find((x) => x.time === 'impostor').id).click(); await clica(p, 'acusar'); }
    else if (s.no === 'chute') await clica(p, 'errou');
    else if (s.no === 'placar') { if (++rodadas === 2) break; await clica(p, 'REVANCHE'); }
    else await clica(p, 'SEGUIR');
  }
  assert.equal(rodadas, 2); assert.deepEqual(p.erros, []); await p.context().close();
}
async function toqueDuplo() {
  const p = await pagina(360, 640); await comecar(p, 'noite', ['Ana', 'Bia', 'Caio', 'Duda', 'Enzo']); await clica(p, 'toque'); await clica(p, 'abrir'); await clica(p, 'SEGUIR');
  await clica(p, 'pular');
  // o segundo toque cai em cada altura da tela, logo depois do primeiro
  const pt = await p.locator('[data-a=pular]').boundingBox(); await p.mouse.click(pt.x + 20, pt.y + 10);
  for (let y = 300; y < 640; y += 12) await p.mouse.click(180, y).catch(() => {});
  const s = await estado(p); assert.equal(s.vez, 1); assert.ok(['passar'].includes(s.no), `toque duplo abriu ${s.no}`);
  await p.waitForTimeout(600); if (await p.locator('[data-a=abrir]').count()) { await clica(p, 'abrir'); assert.equal((await estado(p)).no, 'cartao'); }
  await p.context().close();
}
async function guia(tema, w) {
  const p = await pagina(w, 700); await p.locator(`[data-a=tema][data-v=${tema}]`).click(); await clica(p, 'ajuda');
  for (const a of ['noite', 'palavra', 'desenho', 'funcoes']) { await p.locator(`.abas [data-v=${a}]`).click(); await confere(p, `${tema}-guia-${a}`); }
  assert.equal(await p.locator('.ficha').count(), 17);
  for (const f of await p.locator('.ficha summary').all()) await f.click();
  await confere(p, `${tema}-guia-aberto`); if (prints) await p.screenshot({ path: `${prints}/${tema}-guia-inteiro.png`, fullPage: true });
  await clica(p, 'voltaguia'); assert.equal(await p.locator('h1').innerText().then((x) => x.toLowerCase()), 'fingidos');
  // dentro da partida abre por cima, sem perder o jogo
  await comecar(p, 'palavra', ['Ana', 'Bia', 'Caio']); await clica(p, 'toque');
  while ((await estado(p)).no !== 'dicas') { const n = (await estado(p)).no; await clica(p, n === 'passar' ? 'abrir' : 'SEGUIR'); }
  await clica(p, 'ajuda'); await p.locator('dialog .abas [data-v=funcoes]').click(); assert.equal(await p.locator('dialog .ficha').count(), 17);
  await clica(p, 'fecha'); assert.equal((await estado(p)).no, 'dicas'); assert.deepEqual(p.erros, []); await p.context().close();
}
async function offline() {
  const p = await pagina(390, 844); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload();
  await p.waitForFunction(() => navigator.serviceWorker.controller); await p.context().setOffline(true); await p.reload();
  assert.equal(await p.locator('h1').innerText(), 'Fingidos'); await p.context().close();
}
const doze = ['Maximiliano 14', 'Bia', 'Caio', 'Duda', 'Enrico', 'Fê', 'Gabi', 'Hugo', 'Isa', 'João Guilherme', 'Karol', 'Léo'];
const casos = {
  'noite 5, cordel, urna secreta, 390px': () => noite(390, 844, doze.slice(0, 5), false, 'cordel', 'secreto'),
  'noite 12, boteco, dedo, 360px': () => noite(360, 640, doze, true, 'boteco', 'aberto'),
  'noite 7, dossiê, urna revela, 390px': () => noite(390, 844, doze.slice(0, 7), true, 'dossie', 'revelado'),
  'noite 6, estação, urna secreta, 320px': () => noite(320, 568, doze.slice(0, 6), true, 'estacao', 'secreto'),
  'palavra 7, dedo, 320px': () => outro('palavra', 320, 568, doze.slice(0, 7), 'aberto'),
  'desenho 4, urna revela, 390px': () => outro('desenho', 390, 844, doze.slice(0, 4), 'revelado'),
  'guia, cordel, 390px': () => guia('cordel', 390),
  'guia, boteco, 320px': () => guia('boteco', 320),
  'toque duplo, 360x640': toqueDuplo,
  offline,
};
const filtro = process.argv[3]; if (filtro) for (const k of Object.keys(casos)) if (!k.includes(filtro)) delete casos[k];
const nomes = Object.keys(casos), r = await Promise.allSettled(Object.values(casos).map((f) => f()));
await nav.close(); srv.close();
r.forEach((x, i) => console.log(x.status === 'fulfilled' ? 'ok   ' : 'FALHA', nomes[i], x.reason?.message ?? ''));
process.exit(r.some((x) => x.status === 'rejected') ? 1 : 0);
