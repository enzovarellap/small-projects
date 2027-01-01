// Testa a direta em dupla na versão site (dist-site), com dois aparelhos ao mesmo tempo.
// Uso: npm run build:site && node e2e/dupla.mjs [--real] [--url=https://...] [--pasta=dist-site] [--falhas=pasta] [--fotos=pasta] [--atraso=50]
// Sem --real, os relays são simulados, com --atraso ms em cada trecho, mesmo com --url, que testa o site publicado.
// Nos builds sem relays que existirem, confere também que lá a dupla não aparece.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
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
const atraso = Number(op('atraso') ?? 50);
if (fotos) mkdirSync(fotos, { recursive: true });
const raiz = fileURLToPath(new URL('..', import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
/** /site/, /dist/ e /artefato/ servem os três builds. Medindo o site com contador, os outros dois também são os com contador. */
const site = op('pasta') ?? 'dist-site';
const PASTAS = site.startsWith('dist-cobertura/')
  ? { site, dist: 'dist-cobertura/padrao', artefato: 'dist-cobertura/artefato' }
  : { site, dist: 'dist', artefato: 'dist-artefato' };
const srv = createServer((req, res) => {
  const [, qual, resto] = /^\/(\w+)\/(.*)$/.exec(new URL(req.url, 'http://x').pathname) ?? [];
  const pasta = PASTAS[qual] && join(raiz, PASTAS[qual]);
  const arq = pasta && join(pasta, normalize(resto || 'index.html'));
  if (!arq || !arq.startsWith(pasta) || !existsSync(arq)) return res.writeHead(404).end();
  res.setHeader('Content-Type', TIPOS[extname(arq)] ?? 'application/octet-stream');
  res.end(readFileSync(arq));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const LOCAL = `http://127.0.0.1:${srv.address().port}`;
const URL_SITE = op('url') ?? `${LOCAL}/site/`;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const prazo = { timeout: 20_000 };

/** Tudo o que passou pelos relays, nos dois sentidos. */
const quadros = [];
/** Um relay por endereço: repassa o vivo e guarda o retrato mais novo de cada autor. */
const relays = new Map();
const relay = (fora) => (ws) => {
  if (fora()) return void ws.close();
  const r = relays.get(ws.url()) ?? { guardados: new Map(), fios: new Set() };
  relays.set(ws.url(), r);
  let filtros = [];
  const serve = (e) => filtros.some((f) => f.kinds.includes(e.kind) && e.tags.some((t) => t[0] === 'd' && f['#d'].includes(t[1])) && (!f.authors || f.authors.includes(e.pubkey)));
  const mandar = (m) => setTimeout(() => {
    const texto = JSON.stringify(m);
    quadros.push(texto);
    if (fio.vivo) ws.send(texto);
  }, atraso);
  const fio = { vivo: true, fora, ws, eu: (e) => serve(e) && mandar(['EVENT', 'dupla', e]) };
  r.fios.add(fio);
  ws.onMessage((texto) => {
    quadros.push(String(texto));
    setTimeout(() => {
      if (!fio.vivo) return;
      const [tipo, a, ...resto] = JSON.parse(texto);
      if (tipo === 'REQ') {
        if (a === 'dupla') {
          filtros = resto;
          r.guardados.forEach(fio.eu);
        }
        return mandar(['EOSE', a]);
      }
      if (tipo !== 'EVENT') return;
      if (a.kind === 30078) {
        const antes = r.guardados.get(a.pubkey);
        if (antes && antes.created_at >= a.created_at) return mandar(['OK', a.id, false, 'replaced: have newer event']);
        r.guardados.set(a.pubkey, a);
      }
      r.fios.forEach((f) => f.eu(a));
      mandar(['OK', a.id, true, '']);
    }, atraso);
  });
  ws.onClose(() => {
    fio.vivo = false;
    r.fios.delete(fio);
  });
};

const proxy = real && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' } : undefined;
const nav = await pw.chromium.launch({ proxy });
const erros = [];
const enderecos = [];
/** `antes`: roda na página antes do app. */
const pessoa = async (quem, { antes, arg, viewport = { width: 360, height: 640 } } = {}) => {
  const ctx = await nav.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport, hasTouch: true, isMobile: true });
  await acompanhar(ctx);
  let fora = false;
  if (!real) await ctx.routeWebSocket(/^wss:/, relay(() => fora));
  const abrir = async (url) => {
    const p = await ctx.newPage();
    if (antes) await p.addInitScript(antes, arg);
    p.on('pageerror', (e) => erros.push(`${quem}: ${e}`));
    p.on('console', (m) => (m.type() === 'error' && !/WebSocket|ERR_INTERNET_DISCONNECTED/.test(m.text())) && erros.push(`${quem}: ${m.text()}`));
    p.on('console', (m) => quadros.push(m.text()));
    p.on('request', (r) => enderecos.push(r.url(), JSON.stringify(r.headers())));
    p.on('websocket', (ws) => ['framesent', 'framereceived'].forEach((ev) => ws.on(ev, (f) => quadros.push(String(f.payload)))));
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined });
      window.pares = 0;
      const Original = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends Original {
        constructor(...a) {
          super(...a);
          window.pares++;
        }
      };
    });
    await p.goto(url);
    return { p, T: (id) => p.getByTestId(id) };
  };
  const rede = async (ligada) => {
    fora = !ligada;
    await ctx.setOffline(fora);
    if (fora) for (const r of relays.values()) for (const f of r.fios) if (f.fora()) {
      f.vivo = false;
      f.ws.close();
    }
  };
  return { ctx, abrir, rede };
};
const TAMANHOS = [[360, 640], [390, 844]];
const foto = async (x, nome, tamanhos = TAMANHOS) => {
  if (!fotos) return;
  const antes = x.p.viewportSize();
  for (const [width, height] of tamanhos) {
    await x.p.setViewportSize({ width, height });
    for (const tema of ['claro', 'escuro']) {
      await x.p.evaluate((t) => (document.documentElement.dataset.tema = t), tema);
      await dormir(120);
      await x.p.screenshot({ path: join(fotos, `${nome}-${width}x${height}-${tema}.png`) });
    }
  }
  await x.p.evaluate(() => (document.documentElement.dataset.tema = 'claro'));
  await x.p.setViewportSize(antes);
  await dormir(100);
};

const diretas = JSON.parse(readFileSync(new URL('../src/data/duelos.json', import.meta.url), 'utf8'));
const segredoDe = (url) => /#dupla-\d\d-([\w-]{22})$/.exec(url)[1];
/** Casas brancas da grade de uma sala: [linha, coluna, letra]. */
const casasDe = (url) => diretas[Number(/#dupla-(\d\d)-/.exec(url)[1]) - 1].grade
  .flatMap((linha, l) => [...linha].flatMap((letra, c) => (letra === '#' ? [] : [[l, c, letra]])));
const tocar = (x, [l, c]) => x.T(`cell-${l}-${c}`).evaluate((e) => e.click());
/** Deixa o cursor na casa, sem virar a direção se ele já está lá. */
const irPara = async (x, casa) => {
  if ((await x.T(`cell-${casa[0]}-${casa[1]}`).getAttribute('aria-selected')) !== 'true') await tocar(x, casa);
};
const escrever = async (x, casa, letra = casa[2]) => {
  await irPara(x, casa);
  await x.p.keyboard.insertText(letra);
};
const letraEm = (x, [l, c]) => x.T(`cell-${l}-${c}`).locator('.letra').allInnerTexts().then((t) => t[0] ?? '');
const esperarLetra = (x, [l, c], letra) =>
  x.p.waitForFunction(([id, q]) => (document.querySelector(`[data-testid="${id}"] .letra`)?.textContent ?? '') === q, [`cell-${l}-${c}`, letra], prazo);
const grade = (x) => x.p.$$eval('[data-cel]', (cs) => cs.map((c) => c.querySelector('.letra')?.textContent ?? '.').join(''));
const iguais = async (a, b) => {
  for (let k = 0; ; k++) {
    const [x, y] = [await grade(a), await grade(b)];
    if (x === y) return x;
    assert.ok(k < 100, `grades diferentes:\n${x}\n${y}`);
    await dormir(200);
  }
};
const segredos = [];
const criar = async (x, nivel = 'm', nome = 'Zuleica') => {
  await x.T('duo-btn').tap();
  await x.T(`duo-level-${nivel}`).tap();
  await x.T('duel-name').fill(nome);
  await x.T('duo-create').tap();
  await x.T('duo-share').tap();
  await x.T('duo-notice').getByText('Link copiado').waitFor();
  const link = /https?:\S+/.exec(await x.p.evaluate(() => navigator.clipboard.readText()))[0];
  assert.ok(link.startsWith(`${URL_SITE}#dupla-`), link);
  segredos.push(segredoDe(link));
  return link;
};

try {
  const [ana, beto] = [await pessoa('ana', { viewport: { width: 360, height: 640 } }), await pessoa('beto')];
  let a = await ana.abrir(URL_SITE);
  await a.T('puzzle-card-1').waitFor();
  await foto(a, '01-inicio');
  await a.T('duo-btn').tap();
  await a.T('duo-create').tap();
  await a.T('duo-notice').getByText('Escreva seu nome').waitFor();
  await foto(a, '02-criar');
  await a.T('duel-back').tap();
  const link = await criar(a);
  const casas = casasDe(link);
  await foto(a, '03-sala-convite');

  // 1. Convite e entrada.
  let b = await beto.abrir(link);
  await b.p.getByRole('heading', { name: 'Zuleica te chamou' }).waitFor(prazo);
  await foto(b, '04-te-chamou');
  await b.T('duo-enter').tap();
  await b.T('duo-notice').getByText('Escreva seu nome').waitFor();
  await b.T('duel-name').fill('Wladimir');
  assert.match(await a.T('duo-people').innerText(), /Vaga aberta/, 'ainda não entrou');
  await b.T('duo-enter').tap();
  await a.T('duo-pair').getByText('Wladimir').waitFor(prazo);
  await a.T('duo-pair').getByText('aqui agora').waitFor(prazo);
  await b.T('duo-pair').getByText('aqui agora').waitFor(prazo);
  assert.equal(await a.p.title(), 'Em dupla | Entrelinhas');
  await foto(a, '05-sala-dois');
  console.log('ok  convite, entrada e presença nos dois');

  // 2. Um começa, a grade abre nos dois.
  await b.T('duo-play').tap();
  for (const x of [a, b]) await x.T('grid').waitFor(prazo);
  for (const [x, nome] of [[a, 'Wladimir'], [b, 'Zuleica']]) {
    await x.T('duo-bar').getByText(`${nome} está na grade`).waitFor(prazo);
    await x.p.locator('.celula.par').waitFor(prazo);
  }
  for (const x of [a, b])
    await x.p.evaluate(() => {
      window.avisos = [];
      new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.dataset?.testid === 'toast' && window.avisos.push(n.textContent))))
        .observe(document.querySelector('main'), { subtree: true, childList: true });
    });
  assert.ok(await b.p.evaluate(() => document.activeElement.classList.contains('campo-nativo')), 'o teclado já abre no toque');
  console.log('ok  um começa e a grade abre nos dois, com o cursor do outro');

  // 3. Demora letra a letra.
  {
    await b.p.evaluate(() => {
      window.chegou = {};
      new MutationObserver((ms) => ms.forEach((m) => {
        const c = m.target.parentElement?.closest('[data-cel]') ?? m.target.closest?.('[data-cel]');
        if (c?.querySelector('.letra')) window.chegou[c.dataset.testid] ??= Date.now();
      })).observe(document.querySelector('[data-testid=grid]'), { subtree: true, childList: true, characterData: true });
    });
    const saiu = [];
    for (const casa of casas.slice(0, 24)) {
      await irPara(a, casa);
      saiu.push([casa, Date.now()]);
      await a.p.keyboard.insertText(casa[2]);
      await dormir(180);
    }
    await esperarLetra(b, casas[23], casas[23][2]);
    const chegou = await b.p.evaluate(() => window.chegou);
    const demoras = saiu.map(([[l, c], t]) => chegou[`cell-${l}-${c}`] - t).sort((x, y) => x - y);
    assert.ok(demoras.every((d) => d >= 0), demoras.join());
    const em = (f) => demoras[Math.min(demoras.length - 1, Math.floor(f * demoras.length))];
    console.log(`    demora por letra (${demoras.length} letras, relays ${real ? 'de verdade' : `simulados com ${2 * atraso} ms de ida e volta`}): menor ${demoras[0]} ms, mediana ${em(0.5)} ms, 90% até ${em(0.9)} ms, maior ${demoras.at(-1)} ms`);
    if (!real) assert.ok(em(0.9) < 1000, `letra devagar: ${demoras.join()}`);
    console.log('ok  letras chegam uma a uma');
  }

  // 4. Os dois escrevendo ao mesmo tempo, em palavras diferentes, sem perder cursor nem foco.
  {
    const [de_a, de_b] = [casas.slice(24, 32), casas.slice(-8)];
    await Promise.all([
      (async () => { for (const c of de_a) await escrever(a, c); })(),
      (async () => { for (const c of de_b) await escrever(b, c); })(),
    ]);
    for (const c of [...de_a, ...de_b]) for (const x of [a, b]) await esperarLetra(x, c, c[2]);
    await iguais(a, b);
    await irPara(b, casas.at(-1));
    const antes = await b.p.evaluate(() => [document.querySelector('.celula.ativa').dataset.testid, document.activeElement.className]);
    await escrever(a, casas[32]);
    await esperarLetra(b, casas[32], casas[32][2]);
    assert.deepEqual(await b.p.evaluate(() => [document.querySelector('.celula.ativa').dataset.testid, document.activeElement.className]), antes);
    // Com o teclado do aparelho no meio de uma composição, a letra do outro não a desfaz.
    const cdp = await beto.ctx.newCDPSession(b.p);
    await irPara(b, casas[34]);
    await cdp.send('Input.imeSetComposition', { text: 'Q', selectionStart: 1, selectionEnd: 1 });
    await esperarLetra(b, casas[34], 'Q');
    await escrever(a, casas[33]);
    await esperarLetra(b, casas[33], casas[33][2]);
    await cdp.send('Input.imeSetComposition', { text: casas[34][2], selectionStart: 1, selectionEnd: 1 });
    await cdp.send('Input.insertText', { text: casas[34][2] });
    for (const x of [a, b]) await esperarLetra(x, casas[34], casas[34][2]);
    await iguais(a, b);
    console.log('ok  os dois escrevem juntos; cursor, foco e composição do teclado ficam no lugar');
  }

  // 5. Na mesma casa, ao mesmo tempo: as telas concordam. Cursor do outro por cima da minha célula ativa.
  {
    const casa = casas[4];
    await Promise.all([irPara(a, casa), irPara(b, casa)]);
    await a.p.locator('.celula.ativa.par').waitFor(prazo);
    const palavraDe = (x) => x.T('clue-text').getAttribute('data-palavra');
    if ((await palavraDe(a)) !== (await palavraDe(b))) await b.T('clue-text').tap();
    assert.equal(await palavraDe(a), await palavraDe(b));
    // Uma vez por palavra: pode já ter saído quando os dois se cruzaram antes.
    await a.p.waitForFunction(() => window.avisos.includes('Wladimir também está nesta palavra.'), null, prazo);
    await foto(a, '06-mesma-casa');
    await Promise.all([a.p.keyboard.insertText('X'), b.p.keyboard.insertText('K')]);
    await dormir(1500 + 4 * atraso);
    await iguais(a, b);
    assert.match(await letraEm(a, casa), /^[XK]$/);
    assert.ok((await a.p.evaluate(() => window.avisos)).filter((t) => t.includes('nesta palavra')).length <= 3, 'sem enxurrada de avisos');
    // Apagar vale nos dois.
    await irPara(a, casa);
    await a.p.keyboard.press('Backspace');
    await esperarLetra(b, casa, '');
    console.log('ok  mesma casa ao mesmo tempo converge, e apagar vale nos dois');
  }

  // 6. Verificar é só na minha tela; revelar vale para os dois.
  {
    const casa = casas[4];
    await escrever(a, casa, casa[2] === 'X' ? 'K' : 'X');
    await irPara(a, casa);
    await a.T('help-btn').tap();
    assert.equal(await a.T('clear-grid').count(), 0, 'limpar a grade não existe em dupla');
    await dormir(400);
    await foto(a, '07-ajuda');
    await a.T('check-cell').tap();
    await a.p.locator('.celula.errada').waitFor();
    await dormir(600 + 4 * atraso);
    assert.equal(await b.p.locator('.celula.errada').count(), 0);
    await a.T('help-btn').tap();
    await a.T('reveal-cell').tap();
    await esperarLetra(b, casa, casa[2]);
    await b.p.locator(`[data-testid=cell-${casa[0]}-${casa[1]}].revelada`).waitFor(prazo);
    await irPara(b, casas.at(-1));
    await a.p.locator(`[data-testid=cell-${casas.at(-1)[0]}-${casas.at(-1)[1]}].par`).waitFor(prazo);
    await foto(a, '08-grade');
    await foto(b, '09-grade-teclado', [[360, 360], [390, 500]]);
    await b.T('zoom-btn').tap();
    await foto(b, '10-grade-leitura', [[360, 640]]);
    await b.T('zoom-btn').tap();
    assert.equal(await b.T('pause-btn').isDisabled(), true, 'não tem pausa');
    console.log('ok  verificar é só meu, revelar é dos dois');
  }

  // 7. Fora do ar: os dois seguem, e na volta tudo se junta.
  {
    await beto.rede(false);
    await b.T('duo-bar').getByText('Sem conexão').waitFor(prazo);
    await foto(b, '11-sem-conexao', [[360, 640]]);
    await escrever(b, casas[40]);
    await escrever(a, casas[41]);
    await dormir(1000);
    assert.equal(await letraEm(a, casas[40]), '');
    await beto.rede(true);
    await esperarLetra(a, casas[40], casas[40][2]);
    await esperarLetra(b, casas[41], casas[41][2]);
    await iguais(a, b);
    console.log('ok  fora do ar cada um segue, e na volta tudo se junta');
  }

  // 8. Terceira pessoa.
  {
    const caio = await pessoa('caio');
    const c = await caio.abrir(link);
    await c.T('duo-full').waitFor(prazo);
    assert.equal(await c.T('duo-enter').count(), 0);
    await foto(c, '12-completa');
    await c.T('duo-new').tap();
    await c.T('duo-create').waitFor();
    assert.equal(new URL(c.p.url()).hash, '#dupla', 'sai da sala dos outros');
    await caio.ctx.close();
    console.log('ok  terceira pessoa é recusada');
  }

  // 9. Os dois fecham tudo e voltam: um pelo link, o outro pela lista.
  {
    const antes = await iguais(a, b);
    const tempo = await a.T('timer').innerText();
    await a.p.close();
    await b.p.close();
    await dormir(1200);
    b = await beto.abrir(link);
    await b.T('grid').waitFor(prazo);
    assert.equal(await grade(b), antes);
    await b.T('duo-bar').getByText('Zuleica saiu').waitFor(prazo);
    a = await ana.abrir(URL_SITE);
    await a.T('duo-btn').tap();
    await foto(a, '13-suas-duplas');
    await a.T('duo-item-0').getByText('Com Wladimir').waitFor();
    await a.T('duo-item-0').tap();
    await a.T('grid').waitFor(prazo);
    assert.equal(await grade(a), antes);
    assert.notEqual(await a.T('timer').innerText(), tempo, 'o relógio não parou');
    await b.T('duo-bar').getByText('Zuleica está na grade').waitFor(prazo);
    // Voltar leva à sala, e dela à lista.
    await a.T('back-btn').tap();
    await a.T('duo-play').getByText('Voltar para a grade').tap();
    await a.T('grid').waitFor();
    console.log('ok  recarregar os dois recupera a grade e o tempo');
  }

  // 10. A mesma direta num duelo não sabe de nada disto. Guardada de antes, segue igual depois.
  const chaves = () => a.p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => /quadro:|recordes|diarias|duelos|ultimo|placar/.test(k))));
  assert.deepEqual(await chaves(), {}, 'a dupla não grava progresso, recorde nem sequência');
  const quadroDoDuelo = `entrelinhas:v1:quadro:${1000 + Number(/#dupla-(\d\d)/.exec(link)[1])}`;
  await a.p.evaluate((k) => localStorage.setItem(k, '{"marca":"do duelo"}'), quadroDoDuelo);

  // 11. Fim: cada um com uma das duas últimas letras, juntos.
  {
    const faltam = [];
    const atual = [...(await grade(a))];
    casas.forEach((c, i) => atual[i] !== c[2] && faltam.push(c));
    const ultimas = faltam.splice(-2);
    for (const c of faltam) await escrever(a, c);
    await iguais(a, b);
    await irPara(a, ultimas[0]);
    await irPara(b, ultimas[1]);
    await Promise.all([a.p.keyboard.insertText(ultimas[0][2]), b.p.keyboard.insertText(ultimas[1][2])]);
    for (const x of [a, b]) await x.T('duo-win').waitFor(prazo);
    await dormir(2500 + 4 * atraso);
    const tempos = [await a.T('duo-time').innerText(), await b.T('duo-time').innerText()];
    assert.equal(...tempos);
    const guardado = (x) => x.p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('entrelinhas:v1:duplas')))[0].fim);
    assert.equal(await guardado(a), await guardado(b), 'o mesmo tempo, até o milissegundo');
    const nums = async (x) => (await x.T('duo-letters').locator('dd').allInnerTexts()).map(Number);
    const [na, nb] = [await nums(a), await nums(b)];
    assert.deepEqual([na[0], na[1], na[2]], [nb[1], nb[0], nb[2]]);
    assert.equal(na.reduce((s, n) => s + n), casas.length);
    for (const x of [a, b]) assert.equal(await x.T('duo-help').innerText(), '2 ajudas no total');
    await foto(a, '14-vitoria');
    await a.T('duo-share-result').tap();
    await a.T('duo-share-result').getByText('copiado').waitFor();
    const texto = await a.p.evaluate(() => navigator.clipboard.readText());
    assert.ok(texto.includes('Zuleica') && texto.includes(tempos[0]) && !texto.includes('#dupla'), texto);
    await a.T('modal-close').tap();
    assert.equal(await a.T('restart-btn').count(), 0);
    await a.T('back-btn').tap();
    await a.T('duo-play').getByText('Ver a grade').waitFor();
    await foto(a, '15-sala-fim');
    assert.deepEqual(await chaves(), { [quadroDoDuelo]: '{"marca":"do duelo"}' });
    console.log(`ok  concluem juntos com o mesmo tempo (${tempos[0]}); duelo, recordes e sequência intactos`);
    await b.T('duo-new').tap();
    await b.T('duo-create').waitFor();
    assert.equal(new URL(b.p.url()).hash, '#dupla');
    await b.T('duel-back').tap();
    await b.T('puzzle-card-1').waitFor();
    console.log('ok  outra direta leva à tela de criar, e voltar leva à lista');
  }

  // 12. Fácil: as letras dadas aparecem nos dois. Quem cria começa sem esperar.
  {
    await a.T('duel-back').tap();
    const outro = await criar(a, 'f');
    await a.T('duo-play').getByText('Começar sem esperar').tap();
    await a.T('grid').waitFor();
    await a.T('duo-bar').getByText('Esperando a outra pessoa').waitFor();
    await foto(a, '16-facil-sozinha', [[360, 640]]);
    const antes = await grade(a);
    assert.match(antes, /[A-Z]/);
    await b.p.goto('about:blank');
    await b.p.goto(outro);
    await b.p.getByText('O jogo já começou.').waitFor(prazo);
    await b.T('duo-enter').tap();
    await b.T('grid').waitFor(prazo);
    assert.equal(await iguais(a, b), antes);
    await a.T('duo-bar').getByText('Wladimir está na grade').waitFor(prazo);
    console.log('ok  fácil: letras dadas nos dois, e quem chega entra direto no jogo');
  }

  // 13. Link cortado.
  {
    const d = await (await pessoa('dora')).abrir(link.slice(0, -3));
    await d.T('duo-broken').waitFor();
    await foto(d, '17-cortado', [[360, 640]]);
    console.log('ok  link cortado avisa');
  }

  /** Ana cria e começa, Beto entra, cada um no seu aparelho novo. */
  const parNovo = async (opA, opB) => {
    const [A, B] = [await pessoa('ana2', opA), await pessoa('beto2', opB)];
    const x = await A.abrir(URL_SITE);
    const url = await criar(x, 'm', 'Zuleica');
    const y = await B.abrir(url);
    await y.T('duel-name').fill('Wladimir');
    return { A, B, x, y, url, grade: casasDe(url), fim: () => Promise.all([A.ctx.close(), B.ctx.close()]) };
  };
  const entrarOsDois = async ({ x, y }) => {
    await y.T('duo-enter').tap();
    await x.T('duo-pair').waitFor(prazo);
    await x.T('duo-play').tap();
    await y.T('grid').waitFor(prazo);
    await y.T('duo-bar').getByText('Zuleica está na grade').waitFor(prazo);
  };

  // 14. A letra que o outro põe à frente não desloca o que estou digitando, letra a letra ou compondo.
  {
    const s = await parNovo();
    const { A, x, y } = s;
    await entrarOsDois(s);
    /** Palavras deitadas sem casa em comum, da grade toda. */
    const palavras = Object.values(Object.groupBy(s.grade, ([l]) => l))
      .flatMap((linha) => linha.reduce((ps, c) => (ps.at(-1)?.at(-1)[1] === c[1] - 1 ? ps.at(-1).push(c) : ps.push([c]), ps), []))
      .filter((p) => p.length >= 5);
    const naLinha = async (quem, casa) => {
      await irPara(quem, casa);
      if (!(await quem.T('clue-text').getAttribute('data-palavra')).includes('H')) await quem.T('clue-text').tap();
    };
    const [p1, p2] = palavras;
    await naLinha(x, p1[0]);
    await naLinha(y, p1[2]);
    const digitar = async (quem, cs) => { for (const c of cs) { await quem.p.keyboard.insertText(c[2]); await dormir(250); } };
    await Promise.all([digitar(x, p1), digitar(y, p1.slice(2))]);
    for (const c of p1) for (const quem of [x, y]) await esperarLetra(quem, c, c[2]);

    const cdp = await A.ctx.newCDPSession(x.p);
    const palavra = p2.map((c) => c[2]).join('');
    await naLinha(x, p2[0]);
    for (let k = 1; k <= palavra.length; k++) {
      await cdp.send('Input.imeSetComposition', { text: palavra.slice(0, k), selectionStart: k, selectionEnd: k });
      if (k !== 2) continue;
      await escrever(y, p2[3], 'X');
      await esperarLetra(x, p2[3], 'X');
    }
    await cdp.send('Input.insertText', { text: palavra });
    for (const c of p2) for (const quem of [x, y]) await esperarLetra(quem, c, c[2]);
    console.log('ok  escrever na mesma palavra não desloca as letras, nem compondo');

    // Parado na palavra enquanto o outro escreve nela: depois, digito só as que faltam.
    const p3 = palavras[2];
    await naLinha(x, p3[0]);
    for (const c of [p3[1], p3[3]]) await escrever(y, c);
    await esperarLetra(x, p3[3], p3[3][2]);
    await dormir(1600);
    await digitar(x, p3.filter((_, i) => i !== 1 && i !== 3));
    for (const c of p3) for (const quem of [x, y]) await esperarLetra(quem, c, c[2]);
    console.log('ok  quem parou para pensar não troca as letras que o outro pôs na palavra');

    // 15. Quem recarrega procura, e não diz que o outro saiu.
    await x.p.addInitScript(() => {
      window.barras = [];
      const ver = () => {
        const t = document.querySelector('[data-testid=duo-bar]')?.textContent;
        if (t && window.barras.at(-1) !== t) window.barras.push(t);
      };
      new MutationObserver(ver).observe(document, { subtree: true, childList: true, characterData: true });
    });
    await x.p.reload();
    await x.T('duo-bar').getByText('Wladimir está na grade').waitFor({ timeout: 5000 });
    const barras = await x.p.evaluate(() => window.barras);
    assert.ok(barras.includes('Procurando Wladimir') && !barras.some((t) => t.includes('saiu')), barras.join(' > '));
    console.log(`ok  recarregar: ${barras.join(' > ')}`);

    // 16. Duas abas da mesma pessoa, cada uma com a sua ajuda: o mesmo total nas três telas.
    const x2 = await A.abrir(s.url);
    await x2.T('duo-bar').getByText('Wladimir está na grade').waitFor({ timeout: 5000 });
    for (const [quem, c] of [[x, p1[0]], [x2, p1[1]], [x, p2[0]]]) {
      await quem.p.bringToFront();
      await irPara(quem, c);
      await quem.T('help-btn').tap();
      await quem.T('check-cell').tap();
      await dormir(2500 + 4 * atraso);
    }
    for (const c of s.grade) if ((await letraEm(y, c)) !== c[2]) await escrever(y, c);
    for (const quem of [x, x2, y]) {
      await quem.p.bringToFront();
      await quem.T('duo-help').getByText('3 ajudas no total').waitFor(prazo);
    }
    console.log('ok  duas abas da mesma pessoa: o mesmo total de ajudas em todas as telas');
    await s.fim();
  }

  // 17. Relógio errado num dos aparelhos: o tempo sai certo nos dois.
  for (const [nome, minutos, comeca] of [['quem entrou adiantado, quem criou começa', 10, 'x'], ['quem entrou adiantado, quem entrou começa', 10, 'y'], ['quem entrou atrasado, quem criou começa', -10, 'x'], ['quem entrou atrasado, quem entrou começa', -10, 'y']]) {
    const s = await parNovo({}, {
      arg: minutos * 60_000,
      antes: (ms) => {
        const Certo = Date;
        window.Date = class extends Certo {
          constructor(...a) {
            super(...(a.length ? a : [Certo.now() + ms]));
          }
          static now() {
            return Certo.now() + ms;
          }
        };
      },
    });
    const { x, y } = s;
    await y.T('duo-enter').tap();
    await x.T('duo-pair').waitFor(prazo);
    await y.T('duo-pair').waitFor(prazo);
    await s[comeca].T('duo-play').tap();
    const t0 = Date.now();
    for (const quem of [x, y]) await quem.T('grid').waitFor(prazo);
    for (const c of s.grade) await escrever(x, c);
    const real = (Date.now() - t0) / 1000;
    for (const quem of [x, y]) await quem.T('duo-win').waitFor(prazo);
    await dormir(2500 + 4 * atraso);
    const tempos = [await x.T('duo-time').innerText(), await y.T('duo-time').innerText()];
    assert.equal(...tempos);
    const fim = await x.p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('entrelinhas:v1:duplas')))[0].fim / 1000);
    assert.ok(Math.abs(fim - real) <= 2, `${nome}: ${fim} em ${real} s`);
    console.log(`ok  relógio de ${nome}: ${tempos[0]} nos dois, em ${real.toFixed(1)} s`);
    await s.fim();
  }

  // 18. Navegador que não guarda nada: quem entra com o jogo já começado também é avisado.
  {
    const s = await parNovo({}, { antes: () => Object.defineProperty(window, 'localStorage', { get() { throw new Error('bloqueado'); } }) });
    await s.x.T('duo-play').tap();
    await s.y.p.getByText('O jogo já começou.').waitFor(prazo);
    await s.y.T('duo-unsaved').waitFor(prazo);
    await foto(s.y, '19-sem-guardar');
    await s.y.T('duo-enter').tap();
    await s.y.T('grid').waitFor(prazo);
    await s.fim();
    console.log('ok  armazenamento bloqueado avisa antes de entrar no jogo começado');
  }

  // 19. Nenhum botão anda enquanto a rede liga, o outro entra ou o título troca. Nem com o nome mais comprido.
  for (const nome of ['Zuleica', 'Maximiliano']) {
    const antes = () => {
      window.lugares = {};
      const ver = () => {
        for (const id of ['duo-enter', 'duo-share', 'duo-play']) {
          const e = document.querySelector(`[data-testid=${id}]`);
          if (e) (window.lugares[id] ??= new Set()).add(Math.round(e.getBoundingClientRect().top));
        }
        requestAnimationFrame(ver);
      };
      requestAnimationFrame(ver);
    };
    const conferir = async (x, onde, quais) => {
      // Dois quadros de animação: logo depois de zerar, a lista ainda pode estar vazia.
      await x.p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const lugares = await x.p.evaluate(() => {
        const l = Object.fromEntries(Object.entries(window.lugares).map(([k, v]) => [k, [...v]]));
        window.lugares = {};
        return l;
      });
      assert.deepEqual(Object.keys(lugares).sort(), quais, onde);
      for (const [id, ys] of Object.entries(lugares)) assert.equal(ys.length, 1, `${nome}, ${onde}: ${id} andou, ${ys.join(' > ')}`);
    };
    const [A, B] = [await pessoa('ana3', { antes, viewport: { width: 360, height: 640 } }), await pessoa('beto3', { antes, viewport: { width: 360, height: 640 } })];
    const x = await A.abrir(URL_SITE);
    const url = await criar(x, 'm', nome);
    const y = await B.abrir(url);
    await y.p.getByRole('heading', { name: `${nome} te chamou` }).waitFor(prazo);
    await dormir(300);
    await conferir(y, 'convite', ['duo-enter']);
    await y.T('duel-name').fill('Maximiliano');
    await conferir(y, 'convite com nome', ['duo-enter']);
    await y.T('duo-enter').tap();
    await x.T('duo-pair').getByText('aqui agora').waitFor(prazo);
    await dormir(300);
    await conferir(x, 'sala de quem criou', ['duo-play', 'duo-share']);
    await foto(x, '20-sala-depois-do-convite', [[360, 640]]);
    await x.p.reload();
    await x.T('duo-pair').getByText('aqui agora').waitFor(prazo);
    if (!real) {
      await A.rede(false);
      await x.T('duo-net').getByText('Sem conexão').waitFor(prazo);
    }
    await conferir(x, 'sala recarregada e fora do ar', ['duo-play']);
    await Promise.all([A.ctx.close(), B.ctx.close()]);
  }
  console.log('ok  os botões da sala e do convite não saem do lugar');

  // 20. Sem ninguém do outro lado: direta do tema que falta jogar, fim sozinha e o que a lista conta.
  {
    const dora = await pessoa('dora');
    const x = await dora.abrir(URL_SITE);
    // Sete das oito de Futebol (49 a 56) já foram jogadas em duelo.
    await x.p.evaluate(() => localStorage.setItem('entrelinhas:v1:duelos', JSON.stringify(Object.fromEntries(
      [49, 50, 51, 53, 54, 55, 56].map((n) => [`m2${n}gaaa`, { quando: n, marcas: ['x'], inicio: null, rivais: [], id: 'dora', aceito: true, criador: true }]),
    ))));
    await x.T('duo-btn').tap();
    await x.T('duel-theme-futebol').tap();
    assert.equal(await x.T('duo-level-d').count(), 0, 'tema não tem difícil');
    await x.p.getByText('O difícil só existe no misturado.').waitFor();
    await x.T('duel-name').fill('Zuleica');
    await x.T('duo-create').tap();
    await x.T('duo-status').getByText('Direta de Futebol').waitFor();
    const url = x.p.url();
    segredos.push(segredoDe(url));
    assert.match(url, /#dupla-52-/, 'vem a única que falta');
    const lista = async () => {
      await x.p.goto(`${URL_SITE}#dupla`);
      return x.T('duo-item-0');
    };
    await (await lista()).getByText('Ninguém entrou ainda').waitFor();
    await x.T('duo-item-0').getByText('Não começou').waitFor();
    await x.T('duo-item-0').tap();
    await x.T('duo-play').tap();
    const cs = casasDe(url);
    for (const c of cs) await escrever(x, c);
    await x.T('duo-win').waitFor(prazo);
    assert.deepEqual(await x.T('duo-letters').locator('dd').allInnerTexts(), [String(cs.length)], 'só as letras dela');
    assert.equal(await x.T('duo-help').innerText(), 'Sem nenhuma ajuda');
    await x.T('duo-share-result').tap();
    await x.T('duo-share-result').getByText('copiado').waitFor();
    const texto = await x.p.evaluate(() => navigator.clipboard.readText());
    assert.equal(texto.split('\n')[1], `Zuleica: ${cs.length} letras`);
    const tempo = await x.T('duo-time').innerText();
    await (await lista()).getByText(tempo, { exact: true }).waitFor();
    // Guardada sem o tempo do fim: a lista ainda diz que acabou.
    await x.p.evaluate(() => {
      const k = 'entrelinhas:v1:duplas';
      localStorage.setItem(k, JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(k))).map(([c, g]) => [c, { ...g, fim: null }]))));
    });
    await x.p.reload();
    await x.T('duo-item-0').getByText('Concluída').waitFor();

    // Apagou o nome depois de criar: a sala segue, sem nome nenhum nas duas telas.
    await x.T('duo-create').tap();
    await x.p.waitForURL(/#dupla-\d/);
    const outra = x.p.url();
    segredos.push(segredoDe(outra));
    await lista();
    await x.T('duel-name').fill('');
    await x.T('duo-item-0').tap();
    await x.T('duo-people').getByText('Você', { exact: true }).waitFor();
    const y = await (await pessoa('eva')).abrir(outra);
    await y.p.getByRole('heading', { name: 'Alguém te chamou' }).waitFor(prazo);
    for (const g of [x, y]) await g.p.context().close();
    console.log('ok  tema sem repetir direta, fim sozinha, lista e sala sem nome');
  }

  // 21. A cifra não existe, ou a pessoa sai antes de a sala abrir.
  {
    const sem = await (await pessoa('fabio', { antes: () => Object.defineProperty(Crypto.prototype, 'subtle', { value: undefined }) })).abrir(link);
    await sem.T('duo-off').getByText('não consegue cifrar').waitFor(prazo);
    await sem.T('duo-off-back').tap();
    await sem.T('puzzle-card-1').waitFor();
    await sem.p.context().close();

    const x = await (await pessoa('gil', {
      antes: () => {
        const original = SubtleCrypto.prototype.importKey;
        const espera = new Promise((r) => (window.soltar = r));
        SubtleCrypto.prototype.importKey = async function (...a) {
          await espera;
          return original.apply(this, a);
        };
        window.ligacoes = 0;
        const Original = WebSocket;
        window.WebSocket = class extends Original {
          constructor(...a) {
            super(...a);
            window.ligacoes++;
          }
        };
      },
    })).abrir(link);
    await x.p.getByText('Abrindo a sala...').waitFor();
    await x.T('duel-back').tap();
    await x.T('puzzle-card-1').waitFor();
    await x.p.evaluate(() => window.soltar());
    await dormir(500);
    assert.equal(await x.p.evaluate(() => window.ligacoes), 0, 'quem já saiu não liga a relay nenhum');
    await x.p.context().close();
    console.log('ok  sem cifra a sala não abre, e quem sai antes não se liga');
  }

  // 22. Depois de sair da tela não sobra conexão.
  if (!real) {
    await a.T('back-btn').tap();
    await a.T('duel-back').tap();
    await b.T('back-btn').tap();
    await b.T('duel-back').tap();
    await dormir(4000);
    const vivos = () => [...relays.values()].reduce((n, r) => n + r.fios.size, 0);
    const [n, trafego] = [vivos(), quadros.length];
    assert.equal(n, 0, `${n} conexões abertas`);
    await dormir(1500);
    assert.equal(quadros.length, trafego);
    console.log('ok  sair fecha tudo');
  }

  // 23. O que passou na rede.
  assert.ok(quadros.length > 100);
  const claro = [...segredos, 'zuleica', 'wladimir', '"doc"', 'criador', '"cel"', '"nome"'];
  for (const q of quadros) for (const s of claro) assert.ok(!q.toLowerCase().includes(s.toLowerCase()), `"${s}" em claro: ${q.slice(0, 200)}`);
  for (const q of quadros.filter((q) => q.startsWith('["EVENT"'))) assert.match(JSON.parse(q).at(-1).content, /^[A-Za-z0-9+/]+=*$/);
  for (const e of enderecos) for (const s of segredos) assert.ok(!e.includes(s), `segredo no pedido: ${e}`);
  for (const x of [a, b]) assert.equal(await x.p.evaluate(() => window.pares), 0, 'nenhum RTCPeerConnection');
  console.log(`ok  ${quadros.length} mensagens nos relays, nenhuma com letra, nome ou segredo em claro; nenhum RTCPeerConnection`);

  // 24. Builds sem relays: sem botão, e o link explica.
  if (!op('url'))
    for (const qual of ['dist', 'artefato']) {
      if (!existsSync(join(raiz, PASTAS[qual], 'index.html'))) {
        console.log(`--  ${PASTAS[qual]} não existe: não conferido`);
        continue;
      }
      const s = await (await pessoa(qual)).abrir(`${LOCAL}/${qual}/#dupla-${link.split('#dupla-')[1]}`);
      await s.T('duo-off').getByText('A dupla só funciona no site').waitFor(prazo);
      await foto(s, `18-${qual}`, [[360, 640]]);
      await s.T('duo-off-back').tap();
      await s.T('puzzle-card-1').waitFor();
      assert.equal(await s.T('duel-btn').count(), 1);
      assert.equal(await s.T('duo-btn').count(), 0);
      console.log(`ok  ${PASTAS[qual]}: sem botão, e o link avisa`);
    }

  assert.deepEqual(erros, []);
  console.log('ok  sem erros no console');
  for (const c of nav.contexts()) await c.close();
  gravarCobertura('dupla');
} catch (e) {
  await fotografar(nav.contexts(), 'dupla');
  throw e;
} finally {
  await nav.close();
  srv.close();
}
