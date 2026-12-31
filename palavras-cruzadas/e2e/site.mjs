// Testa a versão site (dist-site), servida numa subpasta como no GitHub Pages.
// Uso: npm run build:site && node e2e/site.mjs [--real] [--url=https://...] [--fotos=pasta]
// Sem --real, os relays são simulados. Com --url, testa o site publicado.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require(join(dirname(process.execPath), '../lib/node_modules/playwright'));
}
const op = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const real = process.argv.includes('--real') || !!op('url');
const fotos = op('fotos');
const pasta = fileURLToPath(new URL('../dist-site', import.meta.url));
const BASE = '/small-projects/palavras-cruzadas/';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = createServer((req, res) => {
  const caminho = new URL(req.url, 'http://x').pathname;
  const arq = join(pasta, normalize(caminho.slice(BASE.length) || 'index.html'));
  if (!caminho.startsWith(BASE) || !arq.startsWith(pasta) || !existsSync(arq)) return res.writeHead(404).end();
  res.setHeader('Content-Type', TIPOS[extname(arq)] ?? 'application/octet-stream');
  res.end(readFileSync(arq));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const URL_SITE = op('url') ?? `http://127.0.0.1:${srv.address().port}${BASE}`;

/** Relay simulado: guarda o recado mais novo de cada autor e avisa quem está ouvindo. */
const guardados = new Map();
const ouvindo = new Set();
let conexoes = 0;
/** Conexões abertas antes deste número ficam mudas: parecem vivas, mas nada passa. */
let mudasAte = 0;
const relay = (ws) => {
  const numero = ++conexoes;
  const muda = () => numero <= mudasAte;
  let filtro = null;
  const eu = (e) => !muda() && filtro && e.tags.some((t) => t[0] === 't' && filtro.includes(t[1])) && ws.send(JSON.stringify(['EVENT', 'duelo', e]));
  ouvindo.add(eu);
  ws.onMessage((m) => {
    if (muda()) return;
    const [tipo, a, b] = JSON.parse(m);
    if (tipo === 'REQ') {
      filtro = b['#t'];
      guardados.forEach(eu);
      ws.send(JSON.stringify(['EOSE', a]));
    } else if (tipo === 'EVENT') {
      const antes = guardados.get(a.pubkey);
      if (!antes || antes.created_at < a.created_at) {
        guardados.set(a.pubkey, a);
        ouvindo.forEach((f) => f(a));
      }
      ws.send(JSON.stringify(['OK', a.id, true, '']));
    }
  });
  ws.onClose(() => ouvindo.delete(eu));
};

const proxy = real && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' } : undefined;
const nav = await pw.chromium.launch({ proxy });
const erros = [];
const pessoa = async (quem) => {
  const ctx = await nav.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  if (!real) await ctx.routeWebSocket(/^wss:/, relay);
  const abrir = async (url) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erros.push(`${quem}: ${e}`));
    p.on('console', (m) => m.type() === 'error' && !/WebSocket/.test(m.text()) && erros.push(`${quem}: ${m.text()}`));
    await p.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
    await p.goto(url);
    return { p, T: (id) => p.getByTestId(id) };
  };
  return { ctx, abrir };
};
const foto = (x, n) => fotos && x.p.screenshot({ path: join(fotos, `site-${n}.png`) });
try {
  const [ana, beto] = [await pessoa('ana'), await pessoa('beto')];
  let a = await ana.abrir(URL_SITE);
  await a.T('puzzle-card-1').waitFor();
  await a.T('duel-btn').tap();
  await a.T('duel-count-1').tap();
  await a.T('duel-name').fill('Ana');
  await a.T('duel-create').tap();
  await a.T('duel-joined').getByText('Entraram 1 de 2').waitFor();
  await a.T('duel-share').tap();
  await a.T('duel-notice').getByText('Link copiado').waitFor();
  const convite = /https?:\S+/.exec(await a.p.evaluate(() => navigator.clipboard.readText()))[0];
  assert.ok(convite.startsWith(`${URL_SITE}#duelo-`), convite);

  // 1. Ana com a tela aberta: Beto aceita e ela vê sozinha.
  let b = await beto.abrir(convite);
  await b.T('duel-screen').getByText('Ana te chamou').waitFor();
  await b.T('duel-name').fill('Beto');
  await b.T('duel-accept').tap();
  await b.T('duel-play').waitFor({ timeout: 15000 }); // passou do "Falta um passo" sozinho
  await a.T('duel-joined').getByText('Todos entraram (2)').waitFor({ timeout: 15000 });
  await a.T('duel-person-0').getByText('Beto').waitFor();
  await b.T('duel-seen').getByText('Ana já vê você no placar').waitFor({ timeout: 15000 });
  await foto(a, 'entrou');
  console.log('ok  aceite aparece sozinho para quem criou');

  // 2. Ana fecha tudo. Beto joga e fecha. Ana reabre só o endereço do site e vê o resultado dele.
  await a.p.waitForTimeout(1200);
  await a.p.close();
  await b.T('duel-play').tap();
  await b.T('give-up-btn').tap();
  await b.T('confirm-yes').tap();
  await b.T('duel-table').waitFor();
  await b.p.waitForTimeout(real ? 4000 : 1200);
  await b.p.close();
  a = await ana.abrir(URL_SITE);
  await a.T('duel-btn').tap();
  await a.p.locator('[data-testid^=duel-item-]').first().tap();
  await a.T('duel-person-0').getByText('terminou').waitFor({ timeout: 15000 });
  assert.match(await a.T('duel-table').innerText(), /desistiu/);
  console.log('ok  resultado chega com os dois nunca juntos');

  // 3. Jogando: o outro vê em que direta a pessoa está.
  b = await beto.abrir(convite);
  await a.T('duel-play').tap();
  await a.T('grid').waitFor();
  await b.T('duel-person-0').getByText('jogando a direta 1').waitFor({ timeout: 15000 });
  console.log('ok  mostra quem está jogando agora');

  // 4. O link da direta do dia abre nela, em subpasta e na primeira visita, e "voltar" leva à lista.
  const d = await (await pessoa('dora')).abrir(`${URL_SITE}#/diaria`);
  await d.T('grid').waitFor();
  assert.match(await d.p.locator('h1').innerText(), /^Direta do dia/);
  await d.T('back-btn').tap();
  assert.equal(await d.T('daily-btn').getAttribute('data-status'), 'novo');
  console.log('ok  link da direta do dia');

  if (!real) {
    // A conexão de Ana e de Beto morre calada, como no celular que dormiu. Beto desiste, e os dois se acertam ao voltar.
    await a.T('back-btn').tap();
    mudasAte = conexoes;
    const antes = conexoes;
    for (const x of [a, b]) await x.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await a.T('duel-play').tap();
    await a.T('give-up-btn').tap();
    await a.T('confirm-yes').tap();
    await b.T('duel-person-0').getByText('terminou').waitFor({ timeout: 15000 });
    assert.ok(conexoes > antes);
    console.log('ok  conexão morta é refeita e o resultado chega');
  }

  // 4. Offline depois da primeira visita, na subpasta.
  await b.p.goto(URL_SITE);
  await b.p.evaluate(() => navigator.serviceWorker.ready);
  await beto.ctx.setOffline(true);
  await b.p.reload();
  await b.T('puzzle-card-1').waitFor();
  console.log('ok  abre sem internet');
  assert.ok(real || conexoes > 0);
  assert.deepEqual(erros.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)), []);
  console.log('ok  sem erros no console');
} finally {
  await nav.close();
  srv.close();
}
