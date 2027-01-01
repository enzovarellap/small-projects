// Joga o pacote final num celular e num desktop. --dist=<pasta> testa o pacote que vai ao ar.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
const require = createRequire(import.meta.url); let pw; for (const m of ['playwright', '@playwright/test', '../../palavras-cruzadas/node_modules/@playwright/test']) { try { pw = require(m); break; } catch { /* próximo */ } }
const arg = process.argv.find((a) => a.startsWith('--dist=')), dist = resolve(arg ? arg.slice(7) : 'dist'), shots = join(import.meta.dirname, 'shots'); mkdirSync(shots, { recursive: true });
if (!existsSync(join(dist, 'index.html'))) { console.error('Rode npm run build antes.'); process.exit(2); }
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const server = createServer((q, s) => { const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!existsSync(f)) { s.writeHead(404).end(); return; } s.writeHead(200, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f)); }).listen(0);
const url = `http://localhost:${server.address().port}/`, browser = await pw.chromium.launch(), bad = [];
const check = (ok, t) => { console.log(`${ok ? 'ok  ' : 'FALHA'} ${t}`); if (!ok) bad.push(t); };
async function play(name, viewport, create) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 }), p = await ctx.newPage(), errors = []; p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); p.on('dialog', (d) => d.accept()); p.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(`${r.status()} ${r.url()}`); });
  const btn = (n) => p.getByRole('button', { name: n }).filter({ visible: true }).first(), nav = (n) => p.getByRole('navigation').getByRole('button', { name: n }).click(), tab = (n) => p.getByRole('tab', { name: n }).click();
  const shot = async (n) => { await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150); await p.screenshot({ path: join(shots, `${name}-${n}.png`), fullPage: !/vivo/.test(n) }); const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); check(w[0] <= w[1], `${name}/${n}: cabe na largura (${w})`); };
  await p.goto(url); await p.getByRole('heading', { name: 'CS2 Manager' }).waitFor(); await shot('inicio');
  if (create) { await tab('Criar minha org'); await p.getByLabel('Nome da org').fill('Capivaras'); await shot('criar'); await btn('Criar org').click(); }
  else { await p.getByLabel('Buscar time ou jogador').fill('molodoy'); await btn(/FURIA/).click(); await btn('Assumir FURIA').click(); }
  await p.getByText(create ? 'Capivaras' : 'FURIA').first().waitFor(); await shot('hoje');
  const choose = async () => { const s = p.locator('section[aria-labelledby=dec] button.opt'); await s.first().click(); };
  const until = async () => { for (let i = 0; i < 90; i++) { await p.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => /^(Avançar|Jogar a partida|Voltar à partida|Começar de novo)$/.test(b.textContent)) || document.querySelector('section[aria-labelledby=dec]'), null, { timeout: 90000 }); if (await btn('Jogar a partida').count()) return true; if (await p.locator('section[aria-labelledby=dec]').count()) { await choose(); continue; } if (await btn('Começar de novo').count()) return false; await btn(/^Avançar$/).click(); } return false; };
  await nav('Clube'); await shot('elenco'); await p.locator('table button.link').first().click(); await p.getByRole('heading', { name: 'Habilidades' }).waitFor(); await shot('jogador'); await btn('Trade').click(); await btn('Voltar').click();
  await tab('Academy'); await shot('academy'); await tab('Mercado'); await shot('mercado'); await tab('Caixa'); await shot('caixa');
  await nav('Mapas'); await shot('mapas'); await btn(/Mirage/).click(); await shot('mapa'); await btn('Tática').click(); await shot('mapa2d');
  await nav('Mundo'); await shot('calendario'); await tab('Ranking'); await shot('ranking'); await nav('Hoje');
  check(await until(), `${name}: chega a um dia de jogo`); await btn('Jogar a partida').click(); await shot('pre'); await btn('Fazer o veto').click(); await shot('veto'); await btn(/^Começar /).click(); await p.getByText(/%/).first().waitFor(); await p.waitForFunction(() => !/…/.test(document.querySelector('[aria-label="Tática"]')?.textContent ?? '…')); await shot('entre');
  await btn(/^Jogar round 1/).click(); await p.waitForTimeout(3500); await shot('vivo-3d'); await btn('Tática').click(); await p.waitForTimeout(900); await shot('vivo-2d');
  await btn('Parar').click(); const s0 = await p.locator('.bug .mid').innerText(); await p.waitForTimeout(700); check(await p.locator('.bug .mid').innerText() === s0, `${name}: parar segura o relógio`); await btn('Seguir').click(); await btn('Semi 3D').click();
  await btn('Ir para o fim do round').click(); await btn('Próximo round').waitFor(); await shot('vivo-fim'); await btn('Próximo round').click();
  // recarrega no meio do mapa: volta ao mesmo round
  await btn(/^Jogar round 2/).waitFor(); const sc = await p.locator('.bug').innerText(); await p.waitForTimeout(400); await p.reload(); await btn('Voltar à partida').click(); await btn(/^Jogar round 2/).waitFor(); check(await p.locator('.bug').innerText() === sc, `${name}: recarregar mantém o placar`);
  await btn(/^Pausa/).click(); await btn('Time ajustado').waitFor();
  for (let i = 0; i < 6; i++) { if (await btn('Simular o mapa').count()) { await btn('Simular o mapa').click(); await p.getByRole('heading', { name: /^Mapa (nosso|deles)/ }).waitFor(); if (!i) await shot('fim-mapa'); await btn('Seguir').click(); } if (await btn('Voltar ao clube').count()) break; await btn(/^Começar /).click(); await btn('Simular o mapa').waitFor(); }
  await shot('fim-serie'); await btn('Voltar ao clube').click(); await p.getByRole('navigation').waitFor(); await shot('hoje2');
  const t0 = Date.now(); check(await until(), `${name}: chega ao jogo seguinte (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  await nav('Mundo'); await p.locator('button.opt').filter({ hasText: /Agora|Campeão/ }).first().click(); await shot('evento');
  check(!/undefined|NaN|\bnull\b/.test(await p.locator('main').innerText()), `${name}: sem texto quebrado`); check(!errors.length, `${name}: sem erro no console ${errors.slice(0, 3).join(' | ')}`); await ctx.close();
}
/** save: aba velha não apaga a nova, save de outra versão avisa, erro ao avançar volta ao último ponto */
async function saves() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), a = await ctx.newPage(), b = await ctx.newPage(); for (const p of [a, b]) p.setDefaultTimeout(20000);
  const btn = (p, n) => p.getByRole('button', { name: n }).filter({ visible: true }).first();
  await a.goto(url); await btn(a, /FURIA/).click(); await btn(a, 'Assumir FURIA').click(); await a.locator('section[aria-labelledby=dec], button:text-is("Avançar")').first().waitFor(); await a.waitForTimeout(400);
  await b.goto(url); await b.getByText('FURIA').first().waitFor();
  const act = async (p) => { const d = p.locator('section[aria-labelledby=dec] button.opt'); if (await d.count()) await d.first().click(); else await btn(p, 'Só um dia').click(); await p.waitForTimeout(250); };
  for (let i = 0; i < 5; i++) await act(a); const day = await a.locator('header .r .sub').innerText(); await act(b); await b.getByRole('alert').getByText(/outra aba/).waitFor(); for (let i = 0; i < 3; i++) await act(b);
  await a.reload(); await a.getByText('FURIA').first().waitFor(); check(await a.locator('header .r .sub').innerText() === day, `save: aba velha não apaga a nova (${day})`);
  await b.close();
  const edit = (code) => a.evaluate((c) => new Promise((ok) => { const r = indexedDB.open('cs2-manager'); r.onsuccess = () => { const db = r.result, t = db.transaction('save', 'readwrite'), s = t.objectStore('save'); for (const k of ['a', 'b']) { const g = s.get(k); g.onsuccess = () => { if (!g.result) return; const w = JSON.parse(g.result.json); new Function('w', c)(w); s.put({ n: g.result.n, json: JSON.stringify(w) }, k); }; } t.oncomplete = () => { db.close(); ok(); }; }; }), code);
  await edit('w.decisions = []; for (const t of Object.values(w.teams)) delete t.facilities;'); await a.reload(); await btn(a, /^Avançar$/).click(); await a.getByText('Algo deu errado ao avançar').waitFor(); check(true, 'save: erro ao avançar avisa e volta');
  await edit('w.v = 99'); await a.reload(); await a.getByText('O jogo salvo é de outra versão').waitFor(); await btn(a, /FURIA/).click(); await btn(a, 'Assumir FURIA').click(); await btn(a, 'Apagar o jogo atual e assumir').click(); await a.getByText('1º do mundo').first().waitFor(); check(true, 'save: versão antiga avisa e pede confirmação'); await ctx.close();
}
const r = await Promise.allSettled([saves(), play('celular', { width: 390, height: 844 }, false), play('desktop', { width: 1280, height: 860 }, true)]); for (const x of r) if (x.status === 'rejected') check(false, String(x.reason).slice(0, 700));
await browser.close(); server.close(); console.log(bad.length ? `\n${bad.length} falha(s)` : '\ntudo certo'); process.exit(bad.length ? 1 : 0);
