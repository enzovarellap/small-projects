// Testa a versão site (dist-site), servida numa subpasta como no GitHub Pages.
// Uso: npm run build:site && node e2e/site.mjs [--real] [--url=https://...] [--fotos=pasta]
// Sem --real, os relays são simulados, mesmo com --url, que testa o site publicado: relay caído não é defeito da versão.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { acompanhar, gravarCobertura } from '../cobertura/navegador.mjs';
import { fotografar } from './apoio/falhas.mjs';

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require(join(dirname(process.execPath), '../lib/node_modules/playwright'));
}
const op = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const real = process.argv.includes('--real');
const fotos = op('fotos');
const pasta = fileURLToPath(new URL(`../${op('pasta') ?? 'dist-site'}`, import.meta.url));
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
/** Enquanto for lista, os relays recebem mas não respondem nem repassam. */
let presas = null;
let publicados = 0;
const soltar = () => {
  const fila = presas;
  presas = null;
  fila.forEach((f) => f());
};
const relay = (ws) => {
  const numero = ++conexoes;
  const muda = () => numero <= mudasAte;
  let filtro = null;
  const eu = (e) => !muda() && filtro && e.tags.some((t) => t[0] === 't' && filtro.includes(t[1])) && ws.send(JSON.stringify(['EVENT', 'duelo', e]));
  ouvindo.add(eu);
  const tratar = (m) => {
    if (muda()) return;
    if (presas) return void presas.push(() => tratar(m));
    const [tipo, a, b] = JSON.parse(m);
    if (tipo === 'REQ') {
      filtro = b['#t'];
      guardados.forEach(eu);
      ws.send(JSON.stringify(['EOSE', a]));
    } else if (tipo === 'EVENT') {
      publicados++;
      const antes = guardados.get(a.pubkey);
      if (!antes || antes.created_at < a.created_at) {
        guardados.set(a.pubkey, a);
        ouvindo.forEach((f) => f(a));
      }
      ws.send(JSON.stringify(['OK', a.id, true, '']));
    }
  };
  ws.onMessage(tratar);
  ws.onClose(() => ouvindo.delete(eu));
};

/** Recado assinado de verdade por uma chave qualquer, como um estranho faria. */
const recado = (codigo, dados) => {
  const chave = schnorr.utils.randomPrivateKey();
  const pubkey = bytesToHex(schnorr.getPublicKey(chave));
  const e = { pubkey, created_at: Math.floor(Date.now() / 1000) + 60, kind: 30078, tags: [['d', `entrelinhas-${codigo}`], ['t', `entrelinhas-${codigo}`]], content: JSON.stringify(dados) };
  const id = sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])));
  return { ...e, id: bytesToHex(id), sig: bytesToHex(schnorr.sign(id, chave)) };
};

const proxy = real && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' } : undefined;
const nav = await pw.chromium.launch({ proxy });
const erros = [];
const pessoa = async (quem) => {
  const ctx = await nav.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  await acompanhar(ctx);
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

  // Revanche. Prazos folgados para os relays de verdade.
  const prazo = { timeout: 20000 };
  const diretas = JSON.parse(readFileSync(new URL('../src/data/duelos.json', import.meta.url), 'utf8'));
  const codigoDe = (x) => /#duelo-([a-z0-9]+)/.exec(x.p.url())[1];
  const resolver = async (x) => {
    const { grade } = diretas[Number(codigoDe(x).slice(2, 4)) - 1];
    await x.T('grid').waitFor();
    for (const [l, linha] of grade.entries())
      for (const [k, letra] of [...linha].entries()) {
        if (letra === '#') continue;
        await x.T(`cell-${l}-${k}`).evaluate((e) => e.click());
        await x.p.keyboard.insertText(letra);
      }
    await x.T('duel-table').waitFor();
  };
  const desistir = async (x) => {
    await x.T('give-up-btn').tap();
    await x.T('confirm-yes').tap();
    await x.T('duel-table').waitFor();
  };
  /** Dois aparelhos novos, já com um duelo de uma direta terminado: Ana venceu. */
  const duplaPronta = async () => {
    const gente = [await pessoa('ana'), await pessoa('beto')];
    const x = await gente[0].abrir(URL_SITE);
    await x.T('duel-btn').tap();
    await x.T('duel-count-1').tap();
    await x.T('duel-name').fill('Ana');
    await x.T('duel-create').tap();
    await x.T('duel-share').tap();
    await x.T('duel-notice').getByText('Link copiado').waitFor();
    const link = /https?:\S+/.exec(await x.p.evaluate(() => navigator.clipboard.readText()))[0];
    const y = await gente[1].abrir(link);
    await y.T('duel-name').fill('Beto');
    await y.T('duel-accept').tap();
    await x.T('duel-joined').getByText('Todos entraram (2)').waitFor(prazo);
    await x.T('duel-play').tap();
    await resolver(x);
    assert.equal(await y.T('duel-rematch').count(), 0, 'sem revanche antes de terminar');
    await y.T('duel-person-0').getByText('terminou').waitFor(prazo);
    await y.T('duel-play').tap();
    await desistir(y);
    await x.T('duel-overall').getByText('você 1 x 0 Beto').waitFor(prazo);
    await y.T('duel-overall').getByText('você 0 x 1 Ana').waitFor(prazo);
    return { gente, x, y, antigo: codigoDe(x) };
  };
  {
    const { gente, x, y, antigo } = await duplaPronta();
    // Beto fecha tudo. Ana pede revanche e sai na hora: o recado chega assim mesmo.
    await y.p.waitForTimeout(real ? 4000 : 800);
    await y.p.close();
    if (!real) presas = [];
    await x.T('duel-rematch').tap();
    await x.T('rematch-sent').waitFor();
    const novo = codigoDe(x);
    assert.notEqual(novo, antigo);
    assert.notEqual(novo.slice(2, 4), antigo.slice(2, 4), 'direta nova');
    assert.equal(novo.slice(0, 2) + novo[4], antigo.slice(0, 2) + antigo[4], 'mesmas regras');
    assert.match(decodeURIComponent(await x.T('duel-whats').getAttribute('href')), /text=Quero revanche/);
    await foto(x, 'revanche-pedida');
    await x.T('duel-back').tap();
    await x.T('puzzle-card-1').waitFor();
    if (!real) {
      await x.p.waitForTimeout(500);
      soltar();
    }
    await x.p.waitForTimeout(real ? 5000 : 500);
    await x.p.close();
    // Beto reabre o antigo, vê o pedido e entra sem digitar nada.
    const y2 = await gente[1].abrir(URL_SITE);
    await y2.T('duel-btn').tap();
    await y2.T(`duel-item-${antigo}`).tap();
    await y2.T('rematch-ask').getByText('Ana quer revanche').waitFor(prazo);
    await foto(y2, 'revanche-vista');
    await y2.T('duel-rematch').tap();
    await y2.T('duel-joined').getByText('Todos entraram (2)').waitFor();
    assert.equal(codigoDe(y2), novo);
    assert.equal(await y2.T('duel-name').count(), 0, 'não pede o nome de novo');
    const x2 = await gente[0].abrir(`${URL_SITE}#duelo-${novo}`);
    await x2.T('duel-joined').getByText('Todos entraram (2)').waitFor(prazo);
    await y2.T('duel-play').tap();
    await resolver(y2);
    await x2.T('duel-person-0').getByText('terminou').waitFor(prazo);
    await x2.T('duel-play').tap();
    await desistir(x2);
    await x2.T('duel-overall').getByText('você 1 x 1 Beto').waitFor(prazo);
    await y2.T('duel-overall').getByText('você 1 x 1 Ana').waitFor(prazo);
    await foto(x2, 'revanche-placar');
    await x2.p.evaluate(() => (document.documentElement.dataset.tema = 'escuro'));
    await foto(x2, 'revanche-placar-escuro');
    await x2.T('duel-new').tap();
    assert.match(await x2.T('rival-0').innerText(), /Beto\s+1 x 1/);
    if (fotos) {
      await x2.T('rivals').scrollIntoViewIfNeeded();
      await foto(x2, 'revanche-lista');
    }
    for (const g of gente) await g.ctx.close();
    console.log('ok  revanche: pedido chega com quem pediu já fora, rival entra num toque, placar geral 1 x 1 nos dois');
  }
  if (!real) {
    // O antigo ficou aberto em outra aba: as duas não podem disputar o recado, nem a velha apagar o pedido.
    const { gente, x, y, antigo } = await duplaPronta();
    const aba = await gente[0].abrir(`${URL_SITE}#duelo-${antigo}`);
    await aba.T('duel-overall').waitFor();
    await aba.p.waitForTimeout(800);
    publicados = 0;
    await x.T('duel-rematch').tap();
    await y.T('rematch-ask').getByText('Ana quer revanche').waitFor(prazo);
    await x.p.waitForTimeout(1500);
    assert.ok(publicados < 60, `recados demais: ${publicados}`);
    assert.equal(await y.T('rematch-ask').count(), 1, 'o pedido continua de pé');
    const novo = codigoDe(x);
    await aba.T('duel-rematch').tap();
    assert.equal(codigoDe(aba), novo, 'a aba velha vai para a mesma revanche');
    for (const g of gente) await g.ctx.close();
    console.log('ok  revanche: outra aba no duelo antigo não atrapalha');
  }
  if (!real)
    for (const comecou of [false, true]) {
      const { gente, x, y, antigo } = await duplaPronta();
      // Históricos diferentes: sem isso os dois sorteariam o mesmo duelo.
      const livres = [5, 6, 7].filter((n) => n !== Number(antigo.slice(2, 4)));
      for (const [g, livre] of [[x, livres[0]], [y, livres[1]]])
        await g.p.evaluate((n) => {
          const k = 'entrelinhas:v1:duelos';
          const d = JSON.parse(localStorage.getItem(k));
          for (let i = 1; i <= 30; i++) if (i !== n) d[`m2${String(i).padStart(2, '0')}gzzz`] = { quando: 1, marcas: [1], rivais: [], id: 'zzzz' };
          localStorage.setItem(k, JSON.stringify(d));
        }, livre);
      presas = [];
      await Promise.all([x.T('duel-rematch').tap(), y.T('duel-rematch').tap()]);
      for (const g of [x, y]) await g.p.waitForFunction((c) => !location.hash.includes(c), antigo);
      const pedidos = [codigoDe(x), codigoDe(y)];
      assert.notEqual(...pedidos);
      const perde = pedidos[0] < pedidos[1] ? y : x;
      let fica = pedidos.toSorted()[0];
      if (comecou) {
        // Quem perderia no critério já está jogando: o outro é que vai para lá.
        fica = codigoDe(perde);
        await perde.T('duel-play').tap();
        await perde.T('grid').waitFor();
      }
      await perde.p.waitForTimeout(600); // o recado do duelo novo também saiu
      soltar();
      for (const g of [x, y]) await g.p.waitForFunction((c) => location.hash.includes(c), fica);
      if (comecou) {
        await perde.p.waitForTimeout(500);
        await perde.T('grid').waitFor(); // continua no jogo
        await perde.T('back-btn').tap();
      }
      for (const g of [x, y]) await g.T('duel-joined').getByText('Todos entraram (2)').waitFor({ timeout: 15000 });
      await x.p.waitForTimeout(600);
      for (const g of [x, y]) {
        assert.equal(codigoDe(g), fica);
        // O que perdeu a vez não fica na lista, e o antigo leva ao que vale.
        await g.p.goto('about:blank');
        await g.p.goto(`${URL_SITE}#duelo-`);
        const perdido = pedidos.find((c) => c !== fica);
        await g.T(`duel-item-${fica}`).waitFor();
        assert.equal(await g.T(`duel-item-${perdido}`).count(), 0);
        await g.T(`duel-item-${antigo}`).tap();
        await g.T('duel-rematch').getByText('Ir para a revanche').tap();
        assert.equal(codigoDe(g), fica);
        // O link do que perdeu, já mandado por mensagem, também leva ao que vale.
        await g.p.goto('about:blank');
        await g.p.goto(`${URL_SITE}#duelo-${perdido}`);
        await g.p.waitForFunction((c) => location.hash.includes(c), fica);
      }
      for (const g of gente) await g.ctx.close();
      console.log(`ok  revanche: os dois tocam juntos e caem no mesmo duelo${comecou ? ', no que já começou' : ''}`);
    }

  if (!real) {
    // Beto entra na revanche pelo link da mensagem, e não pelo duelo antigo. Ana volta a ela pelo antigo.
    const { gente, x, y, antigo } = await duplaPronta();
    await y.p.close();
    await x.T('duel-rematch').tap();
    await x.T('duel-share').tap();
    await x.T('duel-notice').getByText('Link copiado').waitFor();
    const link = /https?:\S+/.exec(await x.p.evaluate(() => navigator.clipboard.readText()))[0];
    const novo = codigoDe(x);
    await x.p.waitForTimeout(800); // o recado de Ana na revanche saiu: Beto descobre de que duelo ela é
    await x.p.close();
    const y2 = await gente[1].abrir(link);
    await y2.p.waitForTimeout(800);
    await y2.T('duel-accept').tap();
    await y2.T('duel-play').tap();
    await desistir(y2);
    await y2.p.waitForTimeout(1200);
    const x2 = await gente[0].abrir(`${URL_SITE}#duelo-${antigo}`);
    await x2.T('duel-rematch').getByText('Ir para a revanche').waitFor();
    await x2.p.waitForTimeout(1200); // o recado de Beto no antigo já chegou
    await x2.T('duel-rematch').tap();
    assert.equal(codigoDe(x2), novo);
    await x2.T('duel-person-0').getByText('terminou').waitFor({ timeout: 5000 });
    for (const g of gente) await g.ctx.close();
    console.log('ok  revanche: quem entra pelo link é a mesma pessoa do duelo antigo');
  }
  if (!real) {
    // Ana tem o antigo em duas abas, pede revanche numa e a fecha: a que ficou não pode apagar o pedido do relay.
    const { gente, x, y, antigo } = await duplaPronta();
    await y.p.close();
    const aba = await gente[0].abrir(`${URL_SITE}#duelo-${antigo}`);
    await aba.T('duel-overall').waitFor();
    await aba.p.waitForTimeout(800);
    await x.T('duel-rematch').tap();
    const novo = codigoDe(x);
    await x.p.close();
    await aba.p.waitForTimeout(1500);
    assert.ok([...guardados.values()].some((e) => e.tags[0][1] === `entrelinhas-${antigo}` && JSON.parse(e.content).revanche === novo), 'o pedido continua no relay');
    const aberta = await gente[0].abrir(`${URL_SITE}#duelo-${novo}`);
    await aberta.T('duel-play').waitFor();
    // Agora a mesma revanche em duas abas: joga numa e a fecha; a outra não apaga o resultado quando Beto entra.
    const joga = await gente[0].abrir(`${URL_SITE}#duelo-${novo}`);
    await joga.T('duel-play').tap();
    await desistir(joga);
    await joga.p.close();
    const y2 = await gente[1].abrir(`${URL_SITE}#duelo-${antigo}`);
    await y2.T('rematch-ask').getByText('Ana quer revanche').waitFor({ timeout: 5000 });
    await y2.T('duel-rematch').tap();
    await aberta.T('duel-joined').getByText('Todos entraram (2)').waitFor({ timeout: 5000 });
    await aberta.p.waitForTimeout(800);
    const marcas = await aberta.p.evaluate((c) => JSON.parse(localStorage.getItem('entrelinhas:v1:duelos'))[c].marcas, novo);
    assert.deepEqual(marcas, ['x']);
    await y2.T('duel-person-0').getByText('terminou').waitFor({ timeout: 5000 });
    for (const g of gente) await g.ctx.close();
    console.log('ok  revanche: aba esquecida não apaga pedido nem resultado');
  }
  if (!real) {
    // Navegador que não guarda nada: a revanche segue em memória, já aceita e com o mesmo nome.
    const { gente, x, y } = await duplaPronta();
    await x.p.evaluate(() => {
      localStorage.clear();
      Storage.prototype.setItem = () => {
        throw new Error('cheio');
      };
    });
    await x.T('duel-rematch').tap();
    await x.T('duel-play').waitFor({ timeout: 5000 });
    await y.T('duel-rematch').getByText('Entrar na revanche').tap();
    await x.T('duel-joined').getByText('Todos entraram (2)').waitFor({ timeout: 5000 });
    for (const g of gente) await g.ctx.close();
    console.log('ok  revanche: funciona sem armazenamento');
  }

  if (!real) {
    // Estados raros montados no armazenamento: cada pessoa abre o app de verdade e publica o que tem.
    const d = (marcas, rivais, mais = {}) => ({ quando: 1, marcas, inicio: null, rivais, aceito: true, criador: true, avisou: true, ...mais });
    const r = (nome, marca, id) => ({ nome, marcas: [marca], ...(id && { id }) });
    const LER = (c) => JSON.parse(localStorage.getItem('entrelinhas:v1:duelos'))[c];
    const com = async (nome, duelos, codigo) => {
      const g = await pessoa(nome);
      const antes = await g.abrir(URL_SITE);
      const meus = Object.fromEntries(Object.entries(duelos).map(([c, x]) => [c, { ...x, id: nome.padEnd(4, 'a') }]));
      await antes.p.evaluate(([n, x]) => {
        localStorage.setItem('entrelinhas:v1:nome', JSON.stringify(n));
        localStorage.setItem('entrelinhas:v1:duelos', JSON.stringify(x));
      }, [nome, meus]);
      await antes.p.close();
      return { ...(await g.abrir(`${URL_SITE}#duelo-${codigo}`)), ctx: g.ctx };
    };
    const jogando = { inicio: Date.now() };
    {
      // Os dois já jogam em revanches diferentes: ninguém é arrancado do jogo, e quem perde a vez escolhe ir.
      const [de, fica, perde] = ['m201gdua', 'm202gdua', 'm203gdua'];
      const x = await com('ana', { [de]: d([100], [r('beto', 200, 'beto')], { revanche: fica }), [fica]: d([null], [], { de, ...jogando }) }, fica);
      const y = await com('beto', { [de]: d([200], [r('ana', 100, 'anaa')], { revanche: perde }), [perde]: d([null], [], { de, ...jogando }) }, perde);
      await y.T('rematch-other').getByText('Ana já começou outra revanche.').waitFor();
      assert.equal(await x.T('rematch-other').count(), 0);
      const guardado = await y.p.evaluate(() => localStorage.getItem('entrelinhas:v1:duelos'));
      await y.p.evaluate((c) => {
        const k = 'entrelinhas:v1:duelos';
        const { [c]: _, ...resto } = JSON.parse(localStorage.getItem(k));
        localStorage.setItem(k, JSON.stringify(resto));
      }, de);
      await y.T('rematch-switch').tap();
      assert.equal(codigoDe(y), perde, 'duelo anterior apagado em outra aba: fica onde está');
      await y.p.evaluate((v) => localStorage.setItem('entrelinhas:v1:duelos', v), guardado);
      await y.T('rematch-switch').tap();
      for (const g of [x, y]) await g.T('duel-joined').getByText('Todos entraram (2)').waitFor(prazo);
      assert.equal(codigoDe(y), fica);
      assert.ok((await y.p.evaluate(LER, perde)).inicio, 'o que jogou continua guardado');

      // Caio abriu o convite que perdeu a vez, sem aceitar: cai no que vale, ainda como convite.
      const z = await com('beto', { [de]: d([200], [r('ana', 100, 'anaa')]), m204gdua: d([null], [], { de, aceito: false }) }, 'm204gdua');
      await z.p.waitForFunction((c) => location.hash.includes(c), fica);
      await z.T('duel-accept').waitFor();
      for (const g of [x, y, z]) await g.ctx.close();
    }
    {
      // Comecei outra em outra aba, e ela já tem a sua própria revanche, que não se perde na ida.
      const [de, fica, aqui, neta] = ['m205gdua', 'm206gdua', 'm207gdua', 'm208gdua'];
      const x = await com('ana', {
        [de]: d([100], [r('beto', 200, 'beto')], { revanche: fica }), [fica]: d([300], [r('beto', 200, 'beto')], { de, revanche: neta }), [aqui]: d([null], [], { de, ...jogando }),
      }, aqui);
      await x.T('rematch-other').getByText('Seu rival já começou outra revanche.').waitFor();
      await x.T('rematch-switch').tap();
      await x.T('duel-rematch').getByText('Ir para a revanche').waitFor();
      assert.deepEqual([codigoDe(x), (await x.p.evaluate(LER, fica)).revanche], [fica, neta]);
      await x.ctx.close();
      // O contrário: tinha ido para outra, mas todos voltaram para esta.
      const y = await com('ana', { [de]: d([100], [r('beto', 200, 'beto')], { revanche: aqui }), [aqui]: d([null], [], { de, revanche: neta }) }, aqui);
      await y.p.waitForFunction((c) => !JSON.parse(localStorage.getItem('entrelinhas:v1:duelos'))[c].revanche, aqui);
      assert.equal(codigoDe(y), aqui);
      await y.ctx.close();
    }
    {
      // Trio: dois já querem revanche, e quem falta terminar fica sabendo.
      const [de, nova] = ['m301gtri', 'm302gtri'];
      const par = [];
      for (const [eu, ela] of [['ana', 'beto'], ['beto', 'ana']])
        par.push(await com(eu, { [de]: d([100], [r(ela, 100, ela.padEnd(4, 'a')), r('caio', null, 'caio')], { revanche: nova }), [nova]: d([null], [], { de }) }, nova));
      for (const g of par) await g.T('duel-joined').getByText('Entraram 2 de 3').waitFor(prazo);
      await par[0].T('rematch-sent').getByText(/^Pedido entregue\. Caio vai ver/).waitFor(prazo);
      const c = await com('caio', { [de]: d([null], [r('ana', 100, 'anaa'), r('beto', 100, 'beto')]) }, de);
      await c.T('rematch-ask').getByText(/^(Ana e Beto|Beto e Ana) querem revanche\. Termine este duelo para entrar$/).waitFor(prazo);
      assert.equal(await c.T('duel-rematch').count(), 0);
      for (const g of [...par, c]) await g.ctx.close();
    }
    {
      // Duelos da primeira versão, em que ninguém tinha id: valem os nomes.
      const [de, nova] = ['m303gtri', 'm304gtri'];
      const x = await com('ana', { [de]: d([100], [r('gil', 200), r('hugo', 200)], { revanche: nova }), [nova]: d([null], [r('gil', null)], { de }), m209gdua: d([100], [r('gil', 200)]) }, nova);
      await x.T('rematch-sent').getByText(/^Pedido entregue\. Hugo vai ver/).waitFor(prazo);
      await x.p.goto('about:blank');
      await x.p.goto(`${URL_SITE}#duelo-m209gdua`);
      await x.T('duel-rematch').tap();
      await x.T('rematch-sent').getByText(/Gil vai ver/).waitFor(prazo);
      await x.ctx.close();
    }
    {
      const x = await com('ana', { m210gdua: d([null], [r('beto', null, 'beto')]) }, 'm210gdua');
      const y = await com('beto', { m210gdua: d([null], [r('ana', null, 'anaa')]) }, 'm210gdua');
      await x.T('duel-play').tap();
      await y.T('duel-person-0').getByText('jogando a direta 1').waitFor(prazo);
      await y.T('duel-play').tap();
      await y.T('rival-bar').getByText('Ana está nesta').waitFor();
      for (const g of [x, y]) await g.ctx.close();
    }
    {
      // Notícia do rival chega com o dedo a caminho do botão: nada pode sair do lugar. Cada passo muda uma parte da tela.
      const codigo = 'm31112gdua';
      const x = await com('ana', { [codigo]: d([null, null], [], { criador: false }) }, codigo);
      await x.T('duel-play').waitFor();
      const lugares = () => x.p.evaluate(() => Object.fromEntries(['duel-play', 'duel-share', 'duel-whats'].map((id) => [id, document.querySelector(`[data-testid=${id}]`).getBoundingClientRect().top + scrollY])));
      const antes = await lugares();
      const beto = { nome: 'beto', marcas: [null, null], id: 'beto' };
      const y = await com('beto', { [codigo]: d([5000, 'x'], [{ nome: 'ana', marcas: [null, null], id: 'anaa' }], { revanche: 'm31314gdua' }) }, codigo);
      await x.T('duel-seen').getByText('Beto já vê você').waitFor(prazo);
      await x.T('duel-table').getByText('0:05').waitFor(prazo);
      await x.T('rematch-ask').getByText('Beto quer revanche').waitFor(prazo);
      assert.deepEqual(await lugares(), antes);

      // Estranho assina com a chave dele um recado com o id de Beto, mais novo que o de Beto: a tela de Ana não muda.
      const chave = (await x.p.evaluate(LER, codigo)).rivais.find((r) => r.id === beto.id).chave;
      assert.match(chave, /^[0-9a-f]{64}$/);
      const falso = recado(codigo, { ...beto, nome: 'falso', marcas: [100, 100], viu: [], rodada: -1 });
      const quantos = guardados.size;
      guardados.set(falso.pubkey, falso);
      ouvindo.forEach((f) => f(falso));
      assert.equal(guardados.size, quantos + 1);
      const semFalso = async () => {
        await x.p.waitForTimeout(500);
        assert.doesNotMatch(await x.T('duel-screen').innerText(), /falso/i);
      };
      await semFalso();
      await x.p.reload();
      await x.T('duel-table').getByText('desistiu').waitFor(prazo);
      await semFalso();
      assert.deepEqual((await x.p.evaluate(LER, codigo)).rivais, [{ ...beto, marcas: [5000, 'x'], chave }]);
      for (const g of [x, y]) await g.ctx.close();
      guardados.delete(falso.pubkey);
      console.log('ok  duelo: notícia do rival não move os botões, e recado com o id dele e outra chave não vale');
    }
    const lugarDe = (x, ...ids) => x.p.evaluate((ids) => ids.map((id) => document.querySelector(`[data-testid=${id}]`).getBoundingClientRect().top + scrollY), ids);
    {
      // Terminei e espero: rival que entra, acaba e pede revanche não move os botões, nem põe "Revanche" no lugar de outro.
      const codigo = 'm215gdua';
      const x = await com('ana', { [codigo]: d([100], []) }, codigo);
      const fixos = ['duel-share', 'duel-whats', 'duel-new'];
      await x.T('duel-new').waitFor();
      const antes = await lugarDe(x, ...fixos);
      const y = await com('beto', { [codigo]: d([null], [r('ana', 100, 'anaa')]) }, codigo);
      await x.T('duel-person-0').getByText('entrou').waitFor(prazo);
      const [revanche] = await lugarDe(x, 'duel-rematch');
      assert.deepEqual(await lugarDe(x, ...fixos), antes, 'o rival entrou');
      await y.T('duel-play').tap();
      await desistir(y);
      await x.T('duel-overall').waitFor(prazo);
      assert.deepEqual(await lugarDe(x, 'duel-rematch', ...fixos), [revanche, ...antes], 'o rival acabou');
      await y.T('duel-rematch').tap();
      await x.T('rematch-ask').getByText('Beto quer revanche').waitFor(prazo);
      assert.deepEqual(await lugarDe(x, 'duel-rematch', ...fixos), [revanche, ...antes], 'o rival pediu revanche');
      assert.ok(antes.every((t) => Math.abs(t - revanche) >= 48), 'revanche tem lugar próprio');
      for (const g of [x, y]) await g.ctx.close();
    }
    {
      // No convite, o título cresce quando se descobre quem chamou.
      const codigo = 'm216gdua';
      const x = await com('ana', { [codigo]: d([null], [], { aceito: false, criador: false }) }, codigo);
      await x.T('duel-accept').waitFor();
      const antes = await lugarDe(x, 'duel-accept');
      const y = await com('beto', { [codigo]: d([null], []) }, codigo);
      await x.T('duel-screen').getByText('Beto te chamou').waitFor(prazo);
      assert.deepEqual(await lugarDe(x, 'duel-accept'), antes);
      for (const g of [x, y]) await g.ctx.close();
      console.log('ok  duelo: quem espera o rival, ou lê o convite, não vê botão sair do lugar');
    }
    {
      // No duelo de origem, um estranho com o id de Beto diz que já começou outra revanche: Ana não sai da dela.
      const [de, aqui, isca] = ['m217gdua', 'm218gdua', 'm219gdua'];
      const falso = recado(de, { id: 'beto', nome: 'falso', marcas: [200], viu: [], rodada: -1, revanche: isca, comecou: true });
      guardados.set(falso.pubkey, falso);
      const x = await com('ana', { [de]: d([100], [{ ...r('beto', 200, 'beto'), chave: 'ab'.repeat(32) }], { revanche: aqui }), [aqui]: d([null], [], { de }) }, aqui);
      await x.T('rematch-sent').getByText(/^Pedido entregue/).waitFor(prazo);
      await x.p.waitForTimeout(500);
      assert.equal(codigoDe(x), aqui);
      assert.equal(await x.T('rematch-other').count(), 0);
      await x.ctx.close();
      guardados.delete(falso.pubkey);
      console.log('ok  revanche: pedido de estranho com o id do rival não leva ninguém');
    }
    console.log('ok  revanche: começadas em paralelo, trio, duelo sem id e volta atrás');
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
  for (const c of nav.contexts()) await c.close();
  gravarCobertura('site');
} catch (e) {
  await fotografar(nav.contexts(), 'site');
  throw e;
} finally {
  await nav.close();
  srv.close();
}
