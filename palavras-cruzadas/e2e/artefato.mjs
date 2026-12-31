// Testa dist-artefato num iframe isolado de outra origem, sem localStorage e com um banco falso.
// Uso: npm run build:artefato && node e2e/artefato.mjs [pasta-de-fotos]
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require(join(dirname(process.execPath), '../lib/node_modules/playwright'));
}
const fotos = process.argv[2];
const raiz = new URL('..', import.meta.url);
const app = readFileSync(new URL('dist-artefato/index.html', raiz), 'utf8');
const quadros = readdirSync(new URL('src/data/puzzles', raiz)).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(new URL(`src/data/puzzles/${f}`, raiz), 'utf8')))
  .sort((a, b) => a.faixa - b.faixa || a.id - b.id);
const q1 = JSON.parse(readFileSync(new URL('src/data/puzzles/01.json', raiz), 'utf8'));

// O banco vive no servidor, para sobreviver ao recarregar.
const banco = new Map();
// Progresso de quem já jogava antes das superdiretas, no formato e com o hash publicados então.
const antigo = quadros.find((q) => q.id === 2);
const total = antigo.grade.join('').length;
const nada = '0'.repeat(total);
const primeira = antigo.grade.join('').search(/[A-Z]/);
banco.set('data/users/eu/quadro-2', { t: 1, v: JSON.stringify({
  hash: 'ynyof8', letras: antigo.grade.join('').replace(/./g, (l, i) => (i === primeira ? l : '.')), lapis: nada, verificadas: nada,
  erradas: nada, reveladas: nada, cursor: primeira, dir: 'h', modoLapis: false, verificacoes: 0, revelacoes: 0, ms: 61000,
}) });
const falso = `<script>
  const ver = async () => (await fetch('/db')).json();
  const col = (c) => ({
    doc: (id) => ({ set: (d) => quem === 'fora' || (quem === 'beto' && c.startsWith('duelos/')) ? Promise.reject({ code: 'permission_denied' }) : fetch('/db', { method: 'POST', body: JSON.stringify([c + '/' + id, d]) }).then(() => {}) }),
    onSnapshot(ok) {
      ok({ docs: [], metadata: { fromCache: true } });
      const ler = () => ver().then((t) => ok({ metadata: { fromCache: false },
        docs: Object.entries(t).filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }));
      ler();
      const t = c.startsWith('duelos/') ? setInterval(ler, 300) : 0;
      return () => clearInterval(t);
    },
  });
  // ?beto: convidado sem permissão de gravar o que é de todos. ?leo: Editor. ?fora: link público, só lê o banco e não tem sala.
  const quem = location.search.slice(1) || 'eu';
  const sala = { join: async (nome) => {
    const url = '/sala/' + nome;
    let f = () => {};
    const ler = async () => f({ peers: Object.entries(await (await fetch(url)).json()).map(([k, v]) => ({ peer: k, isMe: k === quem, sameTab: k === quem, kind: 'viewer', presence: v })) });
    const t = setInterval(ler, 200);
    return {
      presence: (d) => fetch(url, { method: 'POST', body: JSON.stringify([quem, d]) }).then(() => {}),
      onPeers(g) { f = g; ler(); return () => (f = () => {}); },
      leave: async () => { clearInterval(t); await fetch(url, { method: 'POST', body: JSON.stringify([quem, null]) }); },
    };
  } };
  window.claude = { use: async (n) => (quem === 'fora' && n !== 'db' ? null : n === 'db' ? { collection: col } : n === 'room' ? sala : { id: async () => quem }) };
</script>`;
const salas = new Map();
const srv = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url === '/db') {
    if (req.method === 'POST') {
      let b = '';
      for await (const p of req) b += p;
      const [k, v] = JSON.parse(b);
      banco.set(k, v);
    }
    return res.end(JSON.stringify(Object.fromEntries(banco)));
  }
  if (req.url.startsWith('/sala/')) {
    const gente = salas.get(req.url) ?? {};
    salas.set(req.url, gente);
    if (req.method === 'POST') {
      let b = '';
      for await (const p of req) b += p;
      const [k, v] = JSON.parse(b);
      if (v) gente[k] = v;
      else delete gente[k];
    }
    return res.end(JSON.stringify(gente));
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (req.url.startsWith('/app')) return res.end(app.replace('<head>', `<head>${falso}`));
  res.end(`<!doctype html><meta name=viewport content="width=device-width"><body style="margin:0">
    <iframe src="http://localhost:${srv.address().port}/app${req.url.slice(1)}" sandbox="allow-scripts allow-forms" style="border:0;width:100%;height:100vh;display:block"></iframe>
    <script>const f = document.querySelector('iframe'); if (location.hash) f.src += location.hash;</script>`);
});
await new Promise((r) => srv.listen(0, r));
const nav = await pw.chromium.launch();
const erros = [];
try {
  const ctx = await nav.newContext({ viewport: { width: 412, height: 780 }, hasTouch: true, isMobile: true });
  const pag = await ctx.newPage();
  pag.on('pageerror', (e) => erros.push(String(e)));
  pag.on('console', (m) => ['error', 'warning'].includes(m.type()) && erros.push(m.text()));
  const abrir = async () => {
    await pag.goto(`http://127.0.0.1:${srv.address().port}/`);
    const f = pag.frameLocator('iframe');
    await f.getByTestId('puzzle-card-1').waitFor();
    return f;
  };
  const foto = (n) => fotos && pag.screenshot({ path: join(fotos, `${n}.png`) });
  const caixa = (l) => l.boundingBox();

  let f = await abrir();
  await foto('artefato-lista');
  assert.equal(await f.locator('[data-testid^="puzzle-card-"]').count(), quadros.length);
  assert.equal(await f.getByTestId('puzzle-card-2').getAttribute('data-status'), 'andamento');
  assert.match(await f.getByTestId('puzzle-card-2').innerText(), /1:01/);
  console.log('ok  progresso salvo antes da expansão continua valendo');
  await f.getByTestId('puzzle-card-20').tap();
  await pag.waitForTimeout(800);
  // Teclado presumido: dica no alto e última linha alcançável acima da metade de baixo.
  const barra = await caixa(f.getByTestId('clue-bar'));
  assert.ok(barra.y < 80, `dica no alto (y=${barra.y})`);
  for (let i = 0; i < 40; i++) await f.getByTestId('clue-next').tap();
  await pag.waitForTimeout(700);
  const campo = await caixa(f.getByTestId('native-input'));
  assert.ok(campo.y + campo.height < 780 - 300, `célula ativa acima do teclado (${campo.y + campo.height})`);
  await foto('artefato-13x13-teclado');
  await f.getByTestId('clue-list-btn').tap();
  await f.getByTestId('clue-drawer').waitFor();
  await foto('artefato-pistas');
  await f.getByTestId('modal-close').tap();
  await f.getByTestId('clue-drawer').waitFor({ state: 'detached' });
  await f.getByTestId('back-btn').tap();
  console.log('ok  lista, 13x13 com teclado presumido, modal e voltar');

  const direta = quadros.findLast((q) => q.tipo === 'direta');
  if (direta) {
    await f.getByTestId(`puzzle-card-${direta.id}`).tap();
    await pag.waitForTimeout(800);
    await foto('artefato-direta');
    const { height: tela } = pag.viewportSize();
    const aVista = async (onde) => {
      const [topo, cel, casa] = await Promise.all(['clue-bar', 'native-input'].map((t) => caixa(f.getByTestId(t))).concat(caixa(f.locator('.pista-ativa'))));
      for (const [nome, b] of [['célula', cel], ['casa', casa]])
        assert.ok(b.y >= topo.y + topo.height - 1 && b.y + b.height < tela - 300 && b.x >= 0 && b.x + b.width <= 412, `${nome} fora em ${onde}: ${JSON.stringify(b)}`);
    };
    await aVista('abertura');
    for (const w of [direta.pistas.h.at(-1), direta.pistas.v.at(-1), direta.pistas.h[0]]) {
      const dir = direta.pistas.h.includes(w) ? 'h' : 'v';
      await f.getByTestId(`clue-slot-${dir}-${w.n}`).tap();
      await pag.waitForTimeout(700);
      assert.equal(await f.getByTestId('clue-text').getAttribute('data-palavra'), `${w.n}${dir.toUpperCase()}`);
      await aVista(`${w.n}${dir}`);
    }
    await pag.keyboard.insertText(direta.pistas.h[0].r);
    await foto('artefato-direta-digitada');
    const grade = await caixa(f.getByTestId('grid'));
    assert.ok(grade.x >= 0 && grade.x + grade.width <= 412, 'todas as colunas à vista');
    await f.getByTestId('zoom-btn').tap();
    await pag.waitForTimeout(500);
    assert.ok((await caixa(f.getByTestId('grid'))).width > 412, 'tamanho de leitura');
    await foto('artefato-direta-leitura');
    await f.getByTestId('back-btn').tap();
    console.log('ok  superdireta: casa, célula ativa acima do teclado e os dois tamanhos');
  }

  await f.getByTestId('puzzle-card-1').tap();
  const letras = q1.pistas.h.map((p) => p.r).join('');
  await pag.keyboard.insertText(letras.slice(0, 3));
  await pag.waitForTimeout(2500);
  assert.ok(banco.has('data/users/eu/quadro-1'), 'progresso subiu para o banco');
  f = await abrir();
  assert.match(await f.getByTestId('puzzle-card-1').innerText(), /14%/);
  console.log('ok  progresso volta do banco depois de recarregar, sem localStorage');

  await f.getByTestId('continue-btn').tap();
  for (const l of letras.slice(3)) await pag.keyboard.insertText(l);
  await f.getByTestId('win-modal').waitFor();
  await foto('artefato-vitoria');
  await f.getByTestId('win-next').tap();
  await f.getByTestId('native-input').waitFor({ state: 'attached' });
  await pag.waitForTimeout(2500);
  f = await abrir();
  assert.equal(await f.getByTestId('puzzle-card-1').getAttribute('data-status'), 'concluido');
  console.log('ok  vitória, próximo quadro e conclusão persistida');

  // Duelo: ao vivo entre convidados, e só pelo link para quem está de fora.
  const novaPagina = async (quem, hash, espera = 'duel-people') => {
    const c = await nav.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 412, height: 780 }, hasTouch: true, isMobile: true });
    const p = await c.newPage();
    p.on('pageerror', (e) => erros.push(`${quem}: ${e}`));
    await p.goto(`http://127.0.0.1:${srv.address().port}/?${quem}#${hash}`);
    const g = p.frameLocator('iframe');
    await g.getByTestId(espera).waitFor();
    return { p, g };
  };
  const diretas = JSON.parse(readFileSync(new URL('src/data/duelos.json', raiz), 'utf8'));
  /** Resolve célula por célula, em ordem de leitura das horizontais e depois das verticais. */
  const resolver = async ({ p, g }, n) => {
    const { grade } = diretas[n - 1];
    await g.getByTestId('grid').waitFor();
    for (const [l, linha] of grade.entries())
      for (const [k, letra] of [...linha].entries()) {
        if (letra === '#') continue;
        await g.getByTestId(`cell-${l}-${k}`).evaluate((e) => e.click());
        await p.keyboard.insertText(letra);
      }
    await g.getByTestId('duel-table').waitFor();
  };
  // Direta do dia: rota na memória, progresso por dia no banco e link do artifact no texto.
  const diaria = await novaPagina('dora', 'diaria', 'grid');
  assert.match(await diaria.g.locator('h1').innerText(), /^Direta do dia/);
  await diaria.g.getByTestId('back-btn').tap();
  await diaria.g.getByTestId('daily-btn').tap();
  await diaria.g.getByTestId('help-btn').tap();
  await diaria.g.getByTestId('reveal-grid').tap();
  await diaria.g.getByTestId('win-modal').waitFor();
  assert.deepEqual(await diaria.g.getByTestId('win-streak').locator('dd').allTextContents(), ['1', '1', '1']);
  await diaria.g.getByTestId('win-share').tap();
  await diaria.g.getByTestId('win-share').getByText('Resultado copiado!').waitFor();
  assert.ok((await diaria.p.evaluate(() => navigator.clipboard.readText())).endsWith('\nhttps://claude.ai/artifact/RbxnLsZJuQimzTYLYCYmnA#diaria'));
  await diaria.p.waitForTimeout(2500);
  assert.ok(banco.has('data/users/dora/diarias') && [...banco.keys()].some((k) => /dora\/diaria-\d$/.test(k)), 'subiu para o banco');
  await diaria.p.close();
  const depois = await novaPagina('dora', 'lista', 'daily-btn');
  assert.equal(await depois.g.getByTestId('daily-btn').getAttribute('data-status'), 'concluido');
  assert.match(await depois.g.getByTestId('daily-btn').innerText(), /Sequência: 1 dia/);
  await depois.p.close();
  console.log('ok  direta do dia: link, voltar, resultado e sequência guardados no banco');

  const ana = await novaPagina('ana', 'duelo-m3040506gabc');
  await ana.g.getByTestId('duel-name').fill('Ana');
  await ana.g.getByTestId('duel-accept').tap();
  await ana.g.getByTestId('duel-later').tap();
  const beto = await novaPagina('beto', 'duelo-m3040506gabc');
  await ana.g.getByText('Alguém abriu o convite e ainda não aceitou').waitFor();
  await beto.g.getByText('Ana te chamou').waitFor();
  await beto.g.getByTestId('duel-name').fill('Beto');
  await beto.g.getByTestId('duel-accept').tap();
  await ana.g.getByTestId('duel-joined').getByText('Entraram 2 de 3').waitFor();
  await ana.g.getByTestId('duel-person-0').getByText('entrou, aqui agora').waitFor();
  if (fotos) await ana.p.screenshot({ path: join(fotos, 'duelo-ao-vivo-entrou.png') });
  await ana.g.getByTestId('duel-play').tap();
  await beto.g.getByTestId('duel-play').tap();
  await ana.g.getByTestId('rival-bar').getByText('Beto: 0%').waitFor();
  await resolver(ana, 4);
  await beto.g.getByTestId('rival-bar').getByText(/Ana fez em/).waitFor();
  await foto('duelo-ao-vivo');
  await resolver(beto, 4);
  await pag.waitForTimeout(2000);
  assert.ok(banco.has('data/users/ana/duelos') && banco.has('data/users/beto/duelos'), 'cada um guarda o duelo na própria área');
  // Link público: sem sala, o aceite sai por mensagem, e Ana cola a resposta.
  const fora = await novaPagina('fora', 'duelo-m3040506gabc');
  await fora.g.getByTestId('duel-name').fill('Caio');
  await fora.g.getByText('Ana te chamou').waitFor(); // o banco conta quem já está, mesmo sem o nome no link
  await fora.g.getByTestId('duel-accept').tap();
  await fora.g.getByTestId('duel-warn').getByText('Ana ainda não sabe').waitFor();
  await fora.g.getByTestId('duel-reply').tap();
  await fora.g.getByTestId('duel-notice').getByText(/Link copiado|Copie daqui/).waitFor();
  await fora.p.bringToFront();
  const copiado = await fora.p.evaluate(() => navigator.clipboard.readText());
  assert.ok(copiado.includes(`https://claude.ai/artifact/RbxnLsZJuQimzTYLYCYmnA#duelo-m3040506gabc-caio-`), copiado);
  await ana.g.getByTestId('duel-paste').fill(copiado);
  await ana.g.getByTestId('duel-joined').getByText('Todos entraram (3)').waitFor();
  assert.match(await ana.g.getByTestId('duel-table').innerText(), /Beto[\s\S]*Caio/);
  await fora.g.getByTestId('duel-seen').getByText('Ana já vê você no placar').waitFor();
  // Quem chega depois não tem vaga.
  const dani = await novaPagina('dani', copiado.split('#')[1]);
  await dani.g.getByTestId('duel-full').waitFor();
  // Abrir de novo o link da resposta, em página nova, não apaga os tempos de Ana.
  await ana.p.waitForTimeout(2000);
  const volta = await novaPagina('ana', copiado.split('#')[1]);
  await volta.g.getByTestId('duel-table').waitFor();
  assert.match(await volta.g.getByTestId('duel-table').innerText(), /\d:\d\d/);
  await fora.g.getByTestId('duel-play').tap();
  await fora.g.getByTestId('grid').waitFor();
  console.log('ok  duelo: aceite ao vivo, aceite por link público, lotação e tempos preservados');

  // Os dois nunca juntos: Leo aceita com Ana fora, sai, e ela o encontra ao abrir.
  const cria = await novaPagina('ana', 'duelo-m2070809gxyz');
  await cria.g.getByTestId('duel-accept').tap();
  await cria.g.getByTestId('duel-play').waitFor();
  await cria.p.waitForTimeout(1500);
  await cria.p.close();
  const leo = await novaPagina('leo', 'duelo-m2070809gxyz');
  await leo.g.getByText('Ana te chamou').waitFor();
  await leo.g.getByTestId('duel-name').fill('Leo');
  await leo.g.getByTestId('duel-accept').tap();
  await leo.g.getByTestId('duel-play').waitFor(); // não pede mensagem: o banco guardou
  await leo.p.waitForTimeout(1200);
  await leo.p.close();
  const reabre = await novaPagina('ana', 'duelo-m2070809gxyz');
  await reabre.g.getByTestId('duel-joined').getByText('Todos entraram (2)').waitFor();
  await reabre.g.getByTestId('duel-person-0').getByText('Leo').waitFor();
  console.log('ok  duelo: aceite com quem criou fora do ar');

  // Revanche: Ana pede e sai; Leo, com o duelo antigo aberto, entra num toque.
  const desistir = async ({ g }) => {
    await g.getByTestId('duel-play').tap();
    await g.getByTestId('give-up-btn').tap();
    await g.getByTestId('confirm-yes').tap();
    await g.getByTestId('duel-table').waitFor();
  };
  const [r1, r2] = [await novaPagina('ana', 'duelo-m211gxyz'), await novaPagina('leo', 'duelo-m211gxyz')];
  for (const [x, nome] of [[r1, 'Ana'], [r2, 'Leo']]) {
    await x.g.getByTestId('duel-name').fill(nome);
    await x.g.getByTestId('duel-accept').tap();
    await x.g.getByTestId('duel-play').waitFor();
  }
  for (const x of [r1, r2]) await x.g.getByTestId('duel-joined').getByText('Todos entraram (2)').waitFor();
  await desistir(r1);
  await desistir(r2);
  await r1.g.getByTestId('duel-overall').getByText('você 0 x 0 Leo, 1 empate').waitFor();
  await r1.g.getByTestId('duel-rematch').tap();
  await r1.g.getByTestId('duel-joined').getByText('Entraram 1 de 2').waitFor();
  await r2.g.getByTestId('rematch-ask').getByText('Ana quer revanche').waitFor();
  await r2.g.getByTestId('duel-rematch').tap();
  for (const x of [r1, r2]) await x.g.getByTestId('duel-joined').getByText('Todos entraram (2)').waitFor();
  await r1.p.waitForTimeout(2000);
  assert.ok(JSON.parse(banco.get('data/users/ana/placar').v).m211gxyz, 'placar geral vai para a área de cada um');
  // Só com o link: quem não tem banco nem sala cria a revanche do mesmo jeito.
  await fora.g.getByTestId('give-up-btn').tap();
  await fora.g.getByTestId('confirm-yes').tap();
  await desistir(fora);
  await desistir(fora);
  await fora.g.getByTestId('duel-rematch').tap();
  await fora.g.getByTestId('duel-joined').getByText('Entraram 1 de 3').waitFor();
  assert.match(decodeURIComponent(await fora.g.getByTestId('duel-whats').getAttribute('href')), /text=Quero revanche[\s\S]*#duelo-m3\d{6}g/);
  console.log('ok  revanche: pela conta e só pelo link');

  const ruins = erros.filter((e) => !/favicon/.test(e));
  assert.deepEqual(ruins, []);
  console.log('ok  sem erros no console');
} finally {
  await nav.close();
  srv.close();
}
