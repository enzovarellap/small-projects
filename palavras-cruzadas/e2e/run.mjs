// Testes no navegador, contra o build de produção. Uso: npm run test:e2e [-- filtro] [--build] [--fotos=pasta]
// Toda expectativa de conteúdo vem dos JSON em src/data/puzzles, nunca de texto fixo.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { acompanhar, gravarCobertura } from '../cobertura/navegador.mjs';
import { fotografar } from './apoio/falhas.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const VITE = join(RAIZ, 'node_modules/vite/bin/vite.js');
const args = process.argv.slice(2);
const filtro = args.find((a) => !a.startsWith('--'));
/** --parte=1/3: roda só um terço dos testes. */
const [parte, partes] = (args.find((a) => a.startsWith('--parte='))?.slice(8) ?? '1/1').split('/').map(Number);
const fotos = args.find((a) => a.startsWith('--fotos='))?.slice(8);
/** --pasta=dist-site: testa um build já pronto, sem gerar outro. */
const pronta = args.find((a) => a.startsWith('--pasta='))?.slice(8);

function carregarPlaywright() {
  const require = createRequire(import.meta.url);
  const global = join(dirname(process.execPath), '../lib/node_modules/playwright');
  for (const alvo of ['playwright', global]) {
    try {
      return require(alvo);
    } catch (e) {
      if (e.code !== 'MODULE_NOT_FOUND') throw e;
    }
  }
  console.error('Playwright não encontrado. Instale-o fora do projeto (npm i -g playwright && npx playwright install chromium) e tente de novo.');
  process.exit(2);
}
const { chromium } = carregarPlaywright();

// ---------- build e quadros ----------
const arquivos = (p) => {
  const c = join(RAIZ, p);
  if (!existsSync(c)) return [];
  return statSync(c).isFile() ? [c] : readdirSync(c, { recursive: true }).map((f) => join(c, f)).filter((f) => statSync(f).isFile());
};
const maisNovo = () =>
  Math.max(...['src', 'pwa', 'public', 'index.html', 'vite.config.ts', 'package.json'].flatMap(arquivos).map((f) => statSync(f).mtimeMs));
const lerQuadros = () =>
  readdirSync(join(RAIZ, 'src/data/puzzles')).filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(RAIZ, 'src/data/puzzles', f), 'utf8')))
    .sort((a, b) => a.faixa - b.faixa || a.id - b.id); // a ordem da lista do app

/** Uma cópia do dist, para um build concorrente não trocar os arquivos no meio dos testes. */
function prepararBuild() {
  if (pronta) {
    const copia = mkdtempSync(join(tmpdir(), 'entrelinhas-e2e-'));
    cpSync(join(RAIZ, pronta), copia, { recursive: true });
    return { copia, lidos: lerQuadros() };
  }
  const dist = join(RAIZ, 'dist');
  for (let i = 0; i < 4; i++) {
    const antes = maisNovo();
    const sw = join(dist, 'sw.js');
    if ((i === 0 && args.includes('--build')) || !existsSync(sw) || statSync(sw).mtimeMs < antes) {
      console.log('Gerando o build...');
      const r = spawnSync('npm', ['run', 'build'], { cwd: RAIZ, encoding: 'utf8' });
      if (r.status !== 0) {
        console.error(r.stdout + r.stderr);
        process.exit(1);
      }
    }
    const lidos = lerQuadros();
    const copia = mkdtempSync(join(tmpdir(), 'entrelinhas-e2e-'));
    cpSync(dist, copia, { recursive: true });
    if (maisNovo() === antes) return { copia, lidos };
    rmSync(copia, { recursive: true });
  }
  console.error('Os fontes não param de mudar: não deu para casar o build com os JSON.');
  process.exit(1);
}

/** Palavras e numeração recalculadas aqui, sem usar o código do app. */
function montar(j) {
  const alt = j.grade.length;
  const larg = j.grade[0].length;
  const sol = (l, c) => (j.grade[l]?.[c] ?? '#');
  const h = [];
  const v = [];
  let n = 0;
  for (let l = 0; l < alt; l++)
    for (let c = 0; c < larg; c++) {
      if (sol(l, c) === '#') continue;
      const ini = { h: sol(l, c - 1) === '#' && sol(l, c + 1) !== '#', v: sol(l - 1, c) === '#' && sol(l + 1, c) !== '#' };
      if (ini.h || ini.v) n++;
      for (const [dir, dl, dc, lista] of [['h', 0, 1, h], ['v', 1, 0, v]]) {
        if (!ini[dir]) continue;
        const cels = [];
        for (let a = l, b = c; sol(a, b) !== '#'; a += dl, b += dc) cels.push([a, b]);
        const r = cels.map(([a, b]) => sol(a, b)).join('');
        const pista = j.pistas[dir].find((p) => p.n === n);
        assert.equal(pista?.r, r, `quadro ${j.id}: pista ${n}${dir} não bate com a grade`);
        lista.push({ dir, n, cels, r, pista: pista.p, casa: pista.c, seta: pista.s });
      }
    }
  return { ...j, alt, larg, sol, direta: j.tipo === 'direta', palavras: [...h, ...v] };
}

const portaLivre = () =>
  new Promise((ok, erro) => {
    const s = createServer().once('error', erro).listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

async function servir(pasta) {
  const porta = await portaLivre();
  const proc = spawn(process.execPath, [VITE, 'preview', '--bypass-lock', '--host', '127.0.0.1', '--port', String(porta), '--strictPort', '--outDir', pasta], { cwd: RAIZ });
  let log = '';
  proc.stdout.on('data', (d) => (log += d));
  proc.stderr.on('data', (d) => (log += d));
  const url = `http://127.0.0.1:${porta}/`;
  for (let i = 0; i < 100; i++) {
    if (proc.exitCode !== null) break;
    try {
      if ((await fetch(url)).ok) return { proc, url };
    } catch {
      /* ainda subindo */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  proc.kill();
  throw new Error(`vite preview não subiu:\n${log}`);
}

const { copia, lidos } = prepararBuild();
process.on('exit', () => rmSync(copia, { recursive: true, force: true }));
const Q = lidos.map(montar);
const quadro = (id) => Q.find((q) => q.id === id);
const FAIXAS = [...new Set(Q.map((q) => q.faixa))].sort();
const maiores = Q.filter((q) => !q.direta && q.larg >= 13 && q.alt >= 13);
const diretas = Q.filter((q) => q.direta);
/** Horizontal com pelo menos `min` letras, em quadro de qualquer tamanho. */
const palavraLonga = (min) => {
  for (const q of Q.filter((x) => !x.direta)) {
    const p = q.palavras.find((x) => x.dir === 'h' && x.cels.length >= min);
    if (p) return { q, p };
  }
  throw new Error(`nenhuma horizontal com ${min}+ letras`);
};
const outraLetra = (certa) => (certa === 'X' ? 'Z' : 'X');

const { proc, url: URL_APP } = await servir(copia);
process.on('exit', () => proc.kill());
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
const navegador = await chromium.launch();

// ---------- ferramentas ----------
/** A área de transferência é uma só para todos os testes em paralelo: um copia e lê por vez. */
let vezDeCopiar = Promise.resolve();

async function novaTela({ largura = 360, altura = 640, tema = 'light', toque = true } = {}) {
  const ctx = await navegador.newContext({
    viewport: { width: largura, height: altura }, hasTouch: toque, isMobile: toque, deviceScaleFactor: 2,
    colorScheme: tema, locale: 'pt-BR',
  });
  await acompanhar(ctx);
  // Na versão site os relays ficam fora do ar aqui: quem os testa é o site.mjs.
  await ctx.routeWebSocket(/^wss:/, (ws) => ws.close());
  ctx.setDefaultTimeout(6000);
  const problemas = [];
  const p = await ctx.newPage();
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && problemas.push(`console.${m.type()}: ${m.text()}`));
  p.on('pageerror', (e) => problemas.push(`pageerror: ${e.message}`));
  const cdp = await ctx.newCDPSession(p);
  const T = (id) => p.getByTestId(id);

  const u = {
    ctx, p, cdp, T, problemas,
    toque: (id) => T(id).tap(),
    /** Espera a condição valer; a mensagem traz o último valor visto. */
    async ate(oque, ler, esperado, prazo = 3000) {
      const fim = Date.now() + prazo;
      let visto;
      do {
        visto = await ler();
        if (JSON.stringify(visto) === JSON.stringify(esperado)) return;
        await p.waitForTimeout(25);
      } while (Date.now() < fim);
      assert.deepEqual(visto, esperado, oque);
    },
    home: () => p.goto(URL_APP),
    /** Toca no botão que copia, espera o aviso e devolve o que foi copiado. */
    copiar(botao, aviso, onde = botao) {
      const vez = vezDeCopiar.then(async () => {
        await u.toque(botao);
        await u.ate('copiou', () => T(onde).textContent(), aviso);
        return p.evaluate(() => navigator.clipboard.readText());
      });
      vezDeCopiar = vez.catch(() => {}); // a falha é de quem copiou; a fila anda
      return vez;
    },
    /** O "load" da página pode vir antes de o React montar a tela, e a tecla apertada nesse vão se perde. */
    async recarregar() {
      await p.reload();
      await p.locator('#root > *').first().waitFor();
      if (await T('native-input').count()) await u.ate('campo pronto', () => T('native-input').evaluate((e) => e.readOnly || e === document.activeElement), true);
    },
    async abrir(id) {
      await p.goto(URL_APP);
      await T(`puzzle-card-${id}`).tap();
      await T('grid').waitFor();
    },
    ativa: () => p.evaluate(() => {
      const d = document.querySelector('.celula.ativa').dataset;
      return [Number(d.l), Number(d.c)];
    }),
    rotulo: () => T('clue-text').getAttribute('data-palavra'),
    /** Letras de uma lista de células; "." é vazia. */
    letras: (cels) => p.evaluate((cs) =>
      cs.map(([l, c]) => document.querySelector(`[data-testid="cell-${l}-${c}"] .letra`)?.textContent || '.').join(''), cels),
    marca: (cel, classe) => p.evaluate(([l, c, k]) =>
      document.querySelector(`[data-testid="cell-${l}-${c}"]`).classList.contains(k), [...cel, classe]),
    foco: () => p.evaluate(() => document.activeElement?.dataset?.testid ?? null),
    cel: ([l, c]) => T(`cell-${l}-${c}`).tap(),
    async irPara(w, k = 0) {
      const nome = `${w.n}${w.dir.toUpperCase()}`;
      for (let i = 0; i < 3; i++) {
        await u.cel(w.cels[k]);
        if ((await u.rotulo()) === nome) return;
      }
      assert.fail(`não consegui selecionar ${nome}`);
    },
    inserir: (text) => cdp.send('Input.insertText', { text }),
    compor: (text) => cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length }),
    async auxilio(id) {
      await u.toque('help-btn');
      await u.toque(id);
      if (id === 'clear-grid') await u.toque('confirm-yes');
      await T('help-menu').waitFor({ state: 'detached' });
    },
    /** Resolve do ponto em que está, só digitando: o cursor tem que achar sozinho cada vazia. */
    async resolver(q, escrever = (l) => p.keyboard.press(l), parar = 0) {
      const feitas = new Set();
      const fila = [];
      for (const w of q.palavras)
        w.cels.forEach(([l, c], k) => {
          if (feitas.has(`${l},${c}`)) return;
          feitas.add(`${l},${c}`);
          // Fechar um buraco no meio da palavra só anda uma célula: quem joga toca na próxima pista.
          const fechouNoMeio = k < w.cels.length - 1 && w.cels.slice(k + 1).every((x) => feitas.has(`${x}`));
          fila.push({ letra: q.sol(l, c), w, k, fechouNoMeio });
        });
      const usar = parar ? fila.slice(0, -parar) : fila;
      for (const [i, { letra, w, k }] of usar.entries()) {
        if (usar[i - 1]?.fechouNoMeio) await u.irPara(w, k);
        await escrever(letra);
      }
      return fila.map((x) => x.letra);
    },
    caixas: () => p.evaluate(() => {
      const r = (s) => {
        const b = document.querySelector(s).getBoundingClientRect();
        return { x: b.x, topo: b.top, base: b.bottom, dir: b.right };
      };
      return { ativa: r('.celula.ativa'), barra: r('[data-testid=clue-bar]'), campo: r('[data-testid=native-input]'), cabecalho: r('header'), alt: innerHeight, larg: innerWidth };
    }),
    segundos: async (id = 'timer') => {
      const partes = (await T(id).textContent()).split(':').map(Number);
      return partes.reduce((a, b) => a * 60 + b, 0);
    },
  };
  return u;
}

const testes = [];
const teste = (nome, corpo) => testes.push({ nome, corpo });

// ---------- lista ----------
teste('lista: todos os cards nas suas faixas, com título, dimensões e filtros', async (u) => {
  const { p, T } = u;
  await u.home();
  assert.equal(await p.locator('[data-testid^=puzzle-card-]').count(), Q.length);
  assert.equal(await p.locator('section[aria-labelledby^=faixa-]').count(), FAIXAS.length);
  for (const f of FAIXAS)
    assert.deepEqual(
      await p.locator(`section[aria-labelledby=faixa-${f}] [data-testid^=puzzle-card-]`).evaluateAll((x) => x.map((e) => Number(e.dataset.testid.slice(12)))),
      Q.filter((q) => q.faixa === f).map((q) => q.id), `faixa ${f}`);
  for (const q of Q) {
    const texto = await T(`puzzle-card-${q.id}`).textContent();
    for (const parte of [`Nº ${q.id} `, `${q.larg}×${q.alt}`, q.titulo, 'Não iniciado']) assert.ok(texto.includes(parte), `card ${q.id} sem "${parte}"`);
  }
  const contar = () => p.locator('[data-testid^=puzzle-card-]').count();
  for (const f of FAIXAS) {
    await u.toque(`filter-level-${f}`);
    assert.equal(await contar(), Q.filter((q) => q.faixa === f).length, `filtro nível ${f}`);
  }
  await u.toque('filter-level-all');
  await u.toque('filter-status-done');
  assert.equal(await contar(), 0);
  await u.toque('filter-status-new');
  assert.equal(await contar(), Q.length);
  await u.toque('filter-status-all');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'rolagem horizontal na lista');
});

teste('lista: progresso, tempo e filtros de situação acompanham o jogo', async (u) => {
  const { p, T } = u;
  await u.abrir(1);
  const q = quadro(1);
  await u.resolver(q, undefined, 3);
  await p.waitForTimeout(2300);
  const s = await u.segundos();
  assert.ok(s >= 2, `cronômetro em ${s}s`);
  await u.toque('back-btn');
  const card = T('puzzle-card-1');
  await card.waitFor();
  const total = new Set(q.palavras.flatMap((w) => w.cels.map(String))).size;
  const texto = await card.textContent();
  assert.ok(texto.includes(`${Math.round(((total - 3) / total) * 100)}%`), texto);
  const m = /(\d+):(\d\d)$/.exec(texto);
  assert.ok(m && Number(m[1]) * 60 + Number(m[2]) >= s, `card mostra tempo atrasado: "${texto}", jogo estava em ${s}s`);
  await u.toque('filter-status-progress');
  assert.equal(await p.locator('[data-testid^=puzzle-card-]').count(), 1);
  await u.toque('filter-status-all');
  await u.toque('continue-btn');
  await T('grid').waitFor();
  assert.ok(p.url().endsWith('#/quadro/1'));
});

teste('lista: volta na mesma altura da rolagem', async (u) => {
  await u.home();
  await u.T('puzzle-card-18').scrollIntoViewIfNeeded();
  await u.p.waitForTimeout(100);
  const y = await u.p.evaluate(() => scrollY);
  assert.ok(y > 500);
  await u.toque('puzzle-card-18');
  await u.toque('back-btn');
  await u.ate('rolagem', async () => Math.abs((await u.p.evaluate(() => scrollY)) - y) < 3, true);
});

// ---------- todos os quadros, em blocos para rodarem em paralelo ----------
const BLOCO = 5;
for (let k = 0; k < Q.length; k += BLOCO) {
  const bloco = Q.slice(k, k + BLOCO);
  teste(`quadros ${bloco[0].id} a ${bloco.at(-1).id}: pistas do arquivo na lista, resolve digitando, vitória, próximo e card concluído`, async (u) => {
  const { p, T } = u;
  await u.abrir(bloco[0].id);
  for (const q of bloco) {
    await u.ate('rota', () => p.url().split('#')[1], `/quadro/${q.id}`);
    await T('grid').waitFor();
    assert.equal(await p.locator('[data-cel]').count(), new Set(q.palavras.flatMap((w) => w.cels.map(String))).size);
    await u.toque('clue-list-btn');
    for (const dir of ['h', 'v']) {
      await u.toque(`clue-tab-${dir}`);
      const vistas = await p.locator(`[data-testid^=clue-item-${dir}-]`).evaluateAll((x) =>
        x.map((e) => [Number(e.dataset.testid.split('-').at(-1)), e.lastElementChild.textContent]));
      assert.deepEqual(vistas, q.palavras.filter((w) => w.dir === dir).map((w) => [w.n, w.pista || '(pista indisponível)']), `pistas ${dir} do ${q.id}`);
    }
    await p.goBack();
    await T('clue-drawer').waitFor({ state: 'detached' });
    // Metade como teclado físico, metade como teclado do Android (texto sem tecla).
    await u.resolver(q, q.id % 2 ? undefined : u.inserir);
    await T('win-modal').waitFor().catch(() => assert.fail(`quadro ${q.id}: digitou tudo e a vitória não apareceu`));
    assert.match(await T('win-help').textContent(), /Sem nenhuma ajuda/);
    assert.equal(await T('win-time').textContent(), await T('timer').textContent());
    await u.toque(q === bloco.at(-1) ? 'win-home' : 'win-next');
  }
  await T('puzzle-card-1').waitFor();
  for (const q of bloco) {
    assert.equal(await T(`puzzle-card-${q.id}`).getAttribute('data-status'), 'concluido', `card ${q.id}`);
    assert.ok((await T(`puzzle-card-${q.id}`).textContent()).includes('Concluído'));
  }
  await u.toque('filter-status-done');
  assert.equal(await p.locator('[data-testid^=puzzle-card-]').count(), bloco.length);
  assert.equal(await T('continue-btn').count(), 0);
});
}

// ---------- grade e cursor ----------
teste('toque alterna H/V e célula preta não faz nada', async (u) => {
  const q = quadro(1);
  await u.abrir(1);
  // Uma célula que cruza duas palavras.
  const h = q.palavras.find((w) => w.dir === 'h' && w.cels.some((c) => q.palavras.some((x) => x.dir === 'v' && x.cels.some((d) => `${d}` === `${c}`))));
  const cel = h.cels.find((c) => q.palavras.some((x) => x.dir === 'v' && x.cels.some((d) => `${d}` === `${c}`)));
  const v = q.palavras.find((x) => x.dir === 'v' && x.cels.some((d) => `${d}` === `${cel}`));
  await u.irPara(h, h.cels.indexOf(cel));
  for (const w of [v, h, v]) {
    await u.cel(cel);
    assert.equal(await u.rotulo(), `${w.n}${w.dir.toUpperCase()}`);
    assert.equal(await u.p.locator('.na-palavra, .ativa').count(), w.cels.length);
  }
  const antes = await u.ativa();
  await u.p.locator('.preta').first().tap();
  assert.deepEqual(await u.ativa(), antes);
});

teste('auto-avanço pula preenchidas, backspace em cheia e em vazia', async (u) => {
  const { q, p: w } = palavraLonga(6);
  await u.abrir(q.id);
  await u.irPara(w, 1);
  await u.p.keyboard.press('Q');
  await u.irPara(w, 0);
  await u.p.keyboard.press('W');
  assert.deepEqual(await u.ativa(), w.cels[2], 'deveria pular a célula 1, já preenchida');
  await u.p.keyboard.press('Backspace');
  assert.deepEqual([await u.letras(w.cels), await u.ativa()], ['W' + '.'.repeat(w.cels.length - 1), w.cels[1]], 'vazia: recua e apaga');
  await u.p.keyboard.press('Backspace');
  await u.p.keyboard.press('Backspace');
  assert.deepEqual([await u.letras(w.cels), await u.ativa()], ['.'.repeat(w.cels.length), w.cels[0]], 'para no começo');
  await u.inserir('ABC');
  await u.irPara(w, 1);
  await u.p.keyboard.press('Backspace');
  assert.deepEqual([(await u.letras(w.cels)).slice(0, 4), await u.ativa()], ['A.C.', w.cels[1]], 'cheia: apaga e fica');
});

teste('acentos e cedilha normalizados; números, símbolos e emoji ignorados', async (u) => {
  const { q, p: w } = palavraLonga(6);
  await u.abrir(q.id);
  await u.irPara(w);
  for (const t of ['1', 'ç', '7', '!', 'ã', '😀', 'é', 'ü']) await u.inserir(t);
  assert.equal((await u.letras(w.cels)).slice(0, 5), 'CAEU.');
  await u.p.keyboard.press('5');
  assert.equal((await u.letras(w.cels)).slice(0, 5), 'CAEU.');
  await u.p.keyboard.press('b');
  assert.equal((await u.letras(w.cels)).slice(0, 5), 'CAEUB');
});

teste('composição do IME: não duplica, não perde, corrige e desfaz', async (u) => {
  const { q, p: w } = palavraLonga(7);
  const inicio = async () => (await u.letras(w.cels)).slice(0, 7);
  await u.abrir(q.id);
  await u.irPara(w);
  for (const t of ['c', 'ca', 'cás']) await u.compor(t);
  assert.equal(await inicio(), 'CAS....');
  await u.inserir('cás');
  await u.p.waitForTimeout(90);
  assert.equal(await inicio(), 'CAS....', 'o commit não pode repetir a composição');
  await u.compor('a');
  await u.compor('ab');
  await u.compor('a');
  assert.equal(await inicio(), 'CASA...', 'backspace dentro da composição');
  await u.inserir('a');
  await u.inserir('m');
  await u.p.waitForTimeout(90);
  assert.equal(await inicio(), 'CASAM..');
  await u.auxilio('clear-word');
  await u.compor('caso');
  await u.compor('casa');
  await u.inserir('casa');
  await u.p.waitForTimeout(90);
  assert.equal(await inicio(), 'CASA...', 'corretor troca só o final');
  // Tocar em outra célula no meio de uma composição.
  await u.compor('x');
  await u.cel(w.cels[6]);
  await u.compor('z');
  await u.inserir('z');
  await u.p.waitForTimeout(90);
  assert.equal((await inicio()).replace(/\./g, '-'), 'CASAX-Z');
  assert.equal(await u.foco(), 'native-input');
});

teste('palavra deslizada (swipe) entra em sequência e não vaza da palavra', async (u) => {
  const { q, p: w } = palavraLonga(6);
  await u.abrir(q.id);
  await u.irPara(w);
  const texto = 'QWERTYQWERTYQWERTY';
  await u.inserir(texto);
  assert.equal(await u.letras(w.cels), texto.slice(0, w.cels.length));
  assert.equal(await u.p.locator('.letra').count(), w.cels.length);
});

teste('setas do teclado, Tab, Enter e espaço', async (u) => {
  const { q, p: w } = palavraLonga(6);
  await u.abrir(q.id);
  await u.irPara(w);
  await u.p.keyboard.press('ArrowRight');
  assert.deepEqual(await u.ativa(), w.cels[1]);
  await u.p.keyboard.press('End');
  assert.deepEqual(await u.ativa(), w.cels.at(-1));
  await u.p.keyboard.press('Home');
  const i = q.palavras.indexOf(w);
  const nome = (k) => `${q.palavras[(k + q.palavras.length) % q.palavras.length].n}${q.palavras[(k + q.palavras.length) % q.palavras.length].dir.toUpperCase()}`;
  await u.p.keyboard.press('Tab');
  assert.equal(await u.rotulo(), nome(i + 1));
  await u.p.keyboard.press('Shift+Tab');
  await u.p.keyboard.press('Enter');
  assert.equal(await u.rotulo(), nome(i + 1));
  assert.equal(await u.foco(), 'native-input');
});

// ---------- pistas ----------
teste('setas de pista dão a volta por todas, com o texto do arquivo e o foco no campo', async (u) => {
  for (const q of [maiores[0], diretas[0]].filter(Boolean)) {
  await u.abrir(q.id);
  const vistas = await u.p.evaluate(async (n) => {
    const lidas = [];
    for (let k = 0; k <= n; k++) {
      const t = document.querySelector('[data-testid=clue-text]');
      const a = document.querySelector('.ativa').dataset;
      lidas.push([t.dataset.palavra, t.lastElementChild.textContent, [Number(a.l), Number(a.c)]]);
      document.querySelector('[data-testid=clue-next]').click();
      await new Promise((ok) => setTimeout(ok));
    }
    return lidas;
  }, q.palavras.length);
  assert.deepEqual(vistas, [...q.palavras, q.palavras[0]].map((w) =>
    [`${w.n}${w.dir.toUpperCase()}`, w.pista || '(pista indisponível)', w.cels[0]]));
  await u.toque('clue-prev');
  await u.toque('clue-prev');
  assert.equal(await u.rotulo(), `${q.palavras.at(-1).n}V`);
  assert.equal(await u.foco(), 'native-input');
  }
});

teste('nenhuma pista é cortada na barra em 360px', async (u) => {
  await u.home();
  const cortadas = [];
  for (const q of Q) {
    await u.p.goto(`${URL_APP}#/quadro/${q.id}`);
    await u.T('grid').waitFor();
    cortadas.push(...await u.p.evaluate(async (n) => {
      const ruins = [];
      for (let i = 0; i < n; i++) {
        const e = document.querySelector('[data-testid=clue-text]');
        if (e.scrollHeight - e.clientHeight > 1) ruins.push(`${location.hash} ${e.dataset.palavra}`);
        document.querySelector('[data-testid=clue-next]').click();
        await new Promise((ok) => setTimeout(ok));
      }
      return ruins;
    }, q.palavras.length));
  }
  assert.deepEqual(cortadas, []);
});

teste('lista de pistas: abre, voltar fecha, escolher leva à palavra', async (u) => {
  const { p, T } = u;
  const q = quadro(7);
  await u.abrir(7);
  await u.toque('clue-list-btn');
  await T('clue-drawer').waitFor();
  await p.goBack();
  await T('clue-drawer').waitFor({ state: 'detached' });
  assert.ok(p.url().endsWith('#/quadro/7'));
  await u.ate('foco após voltar', u.foco, 'native-input');
  await u.toque('clue-list-btn');
  await u.toque('clue-tab-v');
  const w = q.palavras.filter((x) => x.dir === 'v').at(-1);
  await u.toque(`clue-item-v-${w.n}`);
  await T('clue-drawer').waitFor({ state: 'detached' });
  assert.equal(await u.rotulo(), `${w.n}V`);
  assert.deepEqual(await u.ativa(), w.cels[0]);
  await u.ate('foco após escolher', u.foco, 'native-input');
  await p.goBack();
  await T('puzzle-card-1').waitFor();
});

teste('toque duplo em fechar ou voltar não sai da tela errada', async (u) => {
  const { p, T } = u;
  const dois = (id) => T(id).evaluate((b) => {
    b.click();
    b.click();
  });
  await u.home();
  await u.toque('puzzle-card-3');
  await u.toque('pause-btn');
  await dois('resume-btn');
  await p.waitForTimeout(250);
  assert.ok(p.url().endsWith('#/quadro/3'), `fechar duas vezes foi para ${p.url()}`);
  assert.equal(await T('pause-modal').count(), 0);
  await dois('back-btn');
  await p.waitForTimeout(250);
  assert.ok(p.url().startsWith(URL_APP), `voltar duas vezes saiu do app: ${p.url()}`);
  assert.equal(await T('puzzle-card-3').count(), 1);
  // E a navegação continua viva depois disso.
  await u.toque('puzzle-card-4');
  await u.toque('clue-list-btn');
  await p.goBack();
  await T('clue-drawer').waitFor({ state: 'detached' });
  await u.toque('back-btn');
  await T('puzzle-card-4').waitFor();
});

// ---------- lápis e auxílio ----------
teste('lápis marca, e a caneta por cima desmarca', async (u) => {
  const { q, p: w } = palavraLonga(5);
  await u.abrir(q.id);
  await u.irPara(w);
  await u.toque('pencil-btn');
  assert.equal(await u.T('pencil-btn').getAttribute('aria-pressed'), 'true');
  await u.p.keyboard.type('ab');
  assert.equal(await u.p.locator('.lapis').count(), 2);
  await u.toque('pencil-btn');
  await u.irPara(w);
  await u.p.keyboard.type('a');
  assert.equal(await u.p.locator('.lapis').count(), 1);
});

teste('verificar letra, palavra e grade', async (u) => {
  const { q, p: w } = palavraLonga(5);
  await u.abrir(q.id);
  await u.irPara(w);
  const errada = outraLetra(w.r[1]);
  await u.p.keyboard.type(w.r[0] + errada);
  await u.irPara(w, 1);
  await u.auxilio('check-cell');
  assert.deepEqual([await u.marca(w.cels[0], 'verificada'), await u.marca(w.cels[1], 'errada')], [false, true]);
  await u.auxilio('check-word');
  assert.equal(await u.marca(w.cels[0], 'verificada'), true);
  assert.equal(await u.marca(w.cels[2], 'errada'), false, 'vazia não é erro');
  await u.irPara(w, 1);
  await u.p.keyboard.type(w.r[1]);
  assert.equal(await u.marca(w.cels[1], 'errada'), false, 'trocar a letra tira a marca');
  await u.auxilio('check-grid');
  assert.equal(await u.p.locator('.verificada').count(), 2);
});

teste('revelar letra, palavra e grade; limpar palavra e grade preservam reveladas', async (u) => {
  const { p, T } = u;
  const { q, p: w } = palavraLonga(5);
  await u.abrir(q.id);
  await u.irPara(w);
  await u.auxilio('reveal-cell');
  assert.equal(await u.letras([w.cels[0]]), w.r[0]);
  assert.equal(await u.marca(w.cels[0], 'revelada'), true);
  await u.irPara(w, 1);
  await p.keyboard.type(outraLetra(w.r[1]).repeat(2));
  await u.auxilio('clear-word');
  assert.equal(await u.letras(w.cels), w.r[0] + '.'.repeat(w.cels.length - 1));
  await u.auxilio('reveal-word');
  assert.equal(await u.letras(w.cels), w.r);
  await u.toque('clue-next');
  await p.keyboard.type('k');
  await u.auxilio('clear-grid');
  await T('confirm-modal').waitFor({ state: 'detached' });
  assert.equal(await p.locator('.letra').count(), w.cels.length);
  await u.auxilio('reveal-grid');
  await T('win-modal').waitFor();
  assert.equal(await T('win-help').textContent(), 'Desta vez a resposta veio pronta');
});

teste('grade cheia com erro avisa; corrigir conclui', async (u) => {
  const { T } = u;
  const q = quadro(2);
  await u.abrir(2);
  const fila = await u.resolver(q, undefined, 1);
  const alvo = await u.ativa();
  await u.p.keyboard.press(outraLetra(fila.at(-1)));
  await T('toast').waitFor();
  assert.equal(await T('win-modal').count(), 0);
  if (`${await u.ativa()}` !== `${alvo}`) await u.cel(alvo);
  await u.p.keyboard.press(fila.at(-1));
  await T('win-modal').waitFor();
  assert.equal(await T('toast').count(), 0);
});

// ---------- persistência e tempo ----------
teste('persistência: letras, lápis, marcas, cursor, direção e tempo após recarregar', async (u) => {
  const { q, p: w } = palavraLonga(6);
  await u.abrir(q.id);
  await u.irPara(w);
  await u.p.keyboard.type(w.r[0] + outraLetra(w.r[1]));
  await u.auxilio('check-word');
  await u.toque('pencil-btn');
  await u.p.keyboard.type('z');
  await u.p.waitForTimeout(1200);
  const foto = async () => [
    await u.letras(w.cels), await u.ativa(), await u.rotulo(), await u.p.locator('.lapis').count(),
    await u.p.locator('.errada').count(), await u.p.locator('.verificada').count(), await u.T('pencil-btn').getAttribute('aria-pressed'),
  ];
  const antes = await foto();
  const s = await u.segundos();
  assert.ok(s >= 1);
  await u.recarregar();
  await u.T('grid').waitFor();
  assert.deepEqual(await foto(), antes);
  assert.ok((await u.segundos()) >= s);
});

teste('cronômetro: anda, para na pausa e com a página escondida', async (u) => {
  const { p, T } = u;
  await u.abrir(1);
  await u.ate('anda', async () => (await u.segundos()) >= 1, true);
  await u.toque('pause-btn');
  await T('pause-modal').waitFor();
  const parado = await u.segundos();
  await p.waitForTimeout(1500);
  assert.equal(await u.segundos(), parado);
  assert.equal(await p.evaluate(() => {
    const c = document.querySelector('.grade').getBoundingClientRect();
    return Boolean(document.elementFromPoint(c.x + c.width / 2, c.y + 5)?.closest('.grade'));
  }), false, 'a pausa deve esconder a grade');
  await u.toque('resume-btn');
  await T('pause-modal').waitFor({ state: 'detached' });
  await u.ate('volta a andar', async () => (await u.segundos()) > parado, true);
  const esconder = (sim) => p.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, sim);
  await esconder(true);
  const oculto = await u.segundos();
  await p.waitForTimeout(1500);
  assert.equal(await u.segundos(), oculto);
  await esconder(false);
  await u.ate('retoma', async () => (await u.segundos()) > oculto, true);
});

// ---------- teclado do aparelho ----------
/** Roda na página: passa por todas as pistas e devolve o que ficou fora da área visível. */
const PERCORRER = async ({ n, casa }) => {
  const ruins = [];
  const dentro = (e) => {
    const r = e.getBoundingClientRect();
    const v = document.querySelector('.grade').parentElement.getBoundingClientRect();
    return r.top >= v.top - 1 && r.bottom <= v.bottom + 1 && r.left >= v.left - 1 && r.right <= v.right + 1;
  };
  for (let i = 0; i < n; i++) {
    await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)));
    const onde = document.querySelector('[data-testid=clue-text]').dataset.palavra;
    if (!dentro(document.querySelector('.ativa'))) ruins.push(`${onde}: célula`);
    if (casa && !dentro(document.querySelector('.pista-ativa'))) ruins.push(`${onde}: casa`);
    const [a, c] = ['.ativa', '.campo-nativo'].map((s) => document.querySelector(s).getBoundingClientRect());
    if (Math.abs(a.x - c.x) > 1.5 || Math.abs(a.y - c.y) > 1.5) ruins.push(`${onde}: campo`);
    document.querySelector('[data-testid=clue-next]').click();
  }
  return ruins;
};

teste('campo nativo: atributos, foco ao abrir e nenhum teclado virtual', async (u) => {
  const { p, T } = u;
  await u.abrir(1);
  assert.equal(await u.foco(), 'native-input');
  const a = await T('native-input').evaluate((e) => Object.fromEntries([...e.attributes].map((x) => [x.name, x.value])));
  assert.deepEqual(
    [a.type, a.inputmode, a.autocomplete, a.autocorrect, a.autocapitalize, a.spellcheck, 'readonly' in a, 'disabled' in a],
    ['text', 'text', 'off', 'off', 'characters', 'false', false, false]);
  assert.ok((await T('native-input').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))) >= 16, 'fonte < 16px dá zoom no iOS');
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /^[A-ZÇ]$/i.test(b.textContent.trim())).length), 0);
  assert.ok(await p.evaluate(() => document.querySelector('meta[name=viewport]').content.includes('interactive-widget=resizes-content')));
});

teste('foco segue no campo depois de tocar em qualquer botão', async (u) => {
  await u.abrir(3);
  for (const id of ['clue-next', 'clue-prev', 'pencil-btn', 'clue-text', 'cell-2-2']) {
    await u.toque(id);
    assert.equal(await u.foco(), 'native-input', id);
  }
  for (const [abre, fecha] of [['help-btn', 'modal-close'], ['clue-list-btn', 'modal-close'], ['pause-btn', 'resume-btn'], ['help-btn', 'check-grid']]) {
    await u.toque(abre);
    await u.toque(fecha);
    await u.ate(`foco após ${abre}/${fecha}`, u.foco, 'native-input');
    await u.p.locator('[role=dialog]').waitFor({ state: 'detached' });
  }
});

assert.ok(maiores.length, 'não há grade 13x13 ou maior');
for (const q of maiores)
  teste(`teclado aberto (360x360) no quadro ${q.id}, ${q.larg}x${q.alt}: barra visível e célula ativa acima dela em qualquer canto`, async (u) => {
    const { p } = u;
    await p.setViewportSize({ width: 360, height: 640 });
    await u.abrir(q.id);
    await p.setViewportSize({ width: 360, height: 360 });
    const brancas = q.palavras.flatMap((w) => w.cels);
    const canto = (l, c) => brancas.toSorted((a, b) => Math.hypot(a[0] - l, a[1] - c) - Math.hypot(b[0] - l, b[1] - c))[0];
    const conferir = async (onde) => {
      // Mede até a tela parar: em máquina lenta ela leva mais que uma espera fixa para se acomodar.
      let k = null;
      for (let antes, i = 0; i < 40 && (!k || JSON.stringify(k) !== antes); i++) {
        antes = JSON.stringify(k);
        await p.waitForTimeout(50);
        k = await u.caixas();
      }
      const m = `quadro ${q.id}, ${onde}: ${JSON.stringify(k)}`;
      assert.ok(k.barra.topo >= 0 && Math.round(k.barra.base) === k.alt, m);
      assert.ok(k.ativa.topo >= k.cabecalho.base - 1 && k.ativa.base <= k.barra.topo + 1, m);
      assert.ok(k.ativa.x >= 0 && k.ativa.dir <= k.larg, m);
      assert.ok(Math.abs(k.campo.x - k.ativa.x) < 1.5 && Math.abs(k.campo.topo - k.ativa.topo) < 1.5, `campo fora da célula: ${m}`);
      assert.equal(await p.evaluate(() => scrollY), 0);
    };
    await conferir('ao abrir o teclado');
    for (const [l, c] of [[0, 0], [0, q.larg - 1], [q.alt - 1, q.larg - 1], [q.alt - 1, 0], [q.alt >> 1, q.larg >> 1]]) {
      await u.cel(canto(l, c));
      await conferir(`canto ${l},${c}`);
    }
    // Sem toque: o app é que tem que rolar.
    assert.deepEqual(await p.evaluate(PERCORRER, { n: q.palavras.length, casa: false }), [], `quadro ${q.id}`);
  });

// ---------- superdiretas ----------
const slot = (w) => `clue-slot-${w.dir}-${w.n}`;

teste('direta: tocar na casa seleciona a palavra, e de novo alterna', async (u) => {
  for (const q of diretas) {
    await u.abrir(q.id);
    const porCasa = Map.groupBy(q.palavras, (w) => `${w.casa}`);
    const dupla = [...porCasa.values()].find((x) => x.length === 2);
    const unica = [...porCasa.values()].find((x) => x.length === 1);
    const conferir = async (w) => {
      assert.equal(await u.rotulo(), `${w.n}${w.dir.toUpperCase()}`);
      assert.deepEqual(await u.ativa(), w.cels[0]);
      assert.deepEqual(await u.p.locator('.pista-ativa').evaluateAll((x) => x.map((e) => e.dataset.testid)), [slot(w)]);
      assert.equal(await u.foco(), 'native-input');
    };
    if (dupla) {
      const [a, b] = dupla;
      await u.toque(slot(b));
      await conferir(b);
      await u.toque(slot(b));
      await conferir(a);
      await u.toque(slot(b));
      await conferir(b);
    }
    if (unica) {
      await u.toque(slot(unica[0]));
      await u.toque(slot(unica[0]));
      await conferir(unica[0]);
    }
  }
});

/** Cada casa da direta aberta traz as pistas do arquivo, inteiras e em corpo legível. */
async function conferirCasas(u, q) {
  if (await u.p.locator('.reduzida').count()) await u.toque('zoom-btn');
  await u.p.evaluate(() => document.fonts.ready);
  await u.p.waitForTimeout(100);
  const casas = await u.p.locator('.casa').evaluateAll((x) => x.map((e) => ({
    id: e.dataset.testid,
    corpo: parseFloat(getComputedStyle(e).fontSize),
    estoura: e.scrollHeight > e.clientHeight || [...e.children].some((k) => k.scrollWidth > k.clientWidth
      || k.firstElementChild.getBoundingClientRect().height > k.getBoundingClientRect().height + 0.5),
    pistas: [...e.children].map((k) => [k.dataset.testid, k.firstElementChild.textContent.replaceAll('\u00ad', '')]),
  })));
  assert.equal(casas.length, q.grade.join('').split('#').length - 1);
  for (const k of casas) {
    assert.ok(!k.estoura, `quadro ${q.id}: texto não cabe em ${k.id} ${JSON.stringify(k.pistas)}`);
    assert.ok(k.corpo >= 9, `quadro ${q.id}: letra de ${k.corpo}px em ${k.id} ${JSON.stringify(k.pistas)}`);
    const daCasa = q.palavras.filter((w) => `clue-cell-${w.casa?.join('-')}` === k.id).map((w) => [slot(w), w.pista || '(pista indisponível)']);
    assert.deepEqual(k.pistas.toSorted(), daCasa.toSorted(), `quadro ${q.id}, ${k.id}`);
  }
}

teste('direta: casas certas, com o texto do arquivo inteiro e legível em 360 e 412px', async (u) => {
  for (const largura of [360, 412]) {
    await u.p.setViewportSize({ width: largura, height: 740 });
    for (const q of diretas) {
      await u.abrir(q.id);
      await conferirCasas(u, q);
    }
  }
});

teste('direta: palavra só quebra com hífen onde a letra ficaria pequena demais sem ele', async (u) => {
  await u.p.setViewportSize({ width: 360, height: 740 });
  const vistos = { none: 0, manual: 0 };
  for (const q of diretas) {
    await u.abrir(q.id);
    await conferirCasas(u, q);
    const casas = await u.p.locator('.casa').evaluateAll((x) => x.map((e) => {
      const hifen = e.style.hyphens;
      const corpo = e.style.getPropertyValue('--corpo');
      const cabe = () => e.scrollHeight <= e.clientHeight && [...e.children].every((k) => k.scrollWidth <= k.clientWidth);
      e.style.hyphens = 'none';
      let inteira = false;
      for (let c = 13; c >= 11 && !inteira; c -= 0.5) {
        e.style.setProperty('--corpo', `${c}px`);
        inteira = cabe();
      }
      e.style.hyphens = hifen;
      e.style.setProperty('--corpo', corpo);
      return { id: e.dataset.testid, hifen, certo: inteira ? 'none' : 'manual' };
    }));
    for (const { id, hifen, certo } of casas) {
      assert.equal(hifen, certo, `quadro ${q.id}, ${id}`);
      vistos[hifen]++;
    }
  }
  assert.ok(vistos.none && vistos.manual, `os dois casos aparecem: ${JSON.stringify(vistos)}`);
});

teste('direta com teclado aberto: célula ativa e casa da pista à vista em todas as pistas', async (u) => {
  const { p } = u;
  for (const q of diretas) {
    await p.setViewportSize({ width: 360, height: 640 });
    await u.abrir(q.id);
    await p.setViewportSize({ width: 360, height: 400 });
    // Nos dois tamanhos: primeiro com a pista na casa, depois o compacto, em que se joga.
    for (const reduzida of [0, 1]) {
      if ((await p.locator('.reduzida').count()) !== reduzida) await u.toque('zoom-btn');
      await p.waitForTimeout(150);
      const fora = await p.evaluate(PERCORRER, { n: q.palavras.length, casa: true });
      assert.deepEqual(fora, [], `quadro ${q.id}, reduzida ${reduzida}`);
    }
    // Digitando a palavra mais comprida, a célula ativa nunca some.
    const longa = q.palavras.toSorted((a, b) => b.cels.length - a.cels.length)[0];
    await u.toque(slot(longa));
    for (const l of longa.r.slice(0, -1)) {
      await u.inserir(l);
      await p.waitForTimeout(40);
      const k = await u.caixas();
      assert.ok(k.ativa.topo >= k.cabecalho.base - 1 && k.ativa.base <= k.barra.topo + 1 && k.ativa.x >= -1 && k.ativa.dir <= k.larg + 1,
        `quadro ${q.id}, ${longa.r}: ${JSON.stringify(k)}`);
    }
  }
});

teste('visão geral: grade inteira na tela, lembrada na partida, joga e volta', async (u) => {
  const { p, T } = u;
  for (const q of [maiores.find((x) => x.larg === 15)].filter(Boolean)) {
    await u.abrir(q.id);
    const lado = () => p.locator('.ativa').evaluate((e) => e.offsetWidth);
    const antes = await lado();
    await u.toque('zoom-btn');
    await u.ate('grade inteira', () => p.evaluate(() => {
      const g = document.querySelector('.grade').getBoundingClientRect();
      const v = document.querySelector('.grade').parentElement.getBoundingClientRect();
      return g.top >= v.top && g.bottom <= v.bottom && g.left >= v.left && g.right <= v.right;
    }), true);
    const menor = await lado();
    assert.ok(menor < antes, `${menor} deveria ser menor que ${antes}`);
    const w = q.palavras.at(-1);
    await u.irPara(w);
    await u.inserir(w.r[0]);
    assert.equal(await u.letras([w.cels[0]]), w.r[0]);
    await u.toque('back-btn');
    await u.toque(`puzzle-card-${q.id}`);
    assert.equal(await lado(), menor, 'a visão geral deveria ser lembrada');
    await u.toque('zoom-btn');
    assert.equal(await lado(), antes);
    assert.equal(await u.foco(), 'native-input');
  }
});

teste('direta no celular: todas as colunas à vista, contagem do que falta e palavra na barra', async (u) => {
  const { p, T } = u;
  await p.setViewportSize({ width: 390, height: 460 });
  for (const q of [diretas[0], diretas.at(-1)]) {
    await u.abrir(q.id);
    const larguras = await p.evaluate(() => {
      const a = document.querySelector('.grade').parentElement;
      return [a.scrollWidth, a.clientWidth];
    });
    assert.ok(larguras[0] <= larguras[1], `quadro ${q.id} rola para o lado: ${larguras}`);
    const w = q.palavras[0];
    const falta = () => T(slot(w)).locator('.falta').getAttribute('data-n');
    const tira = () => T('word-strip').locator('span').allTextContents();
    assert.equal(await u.rotulo(), `${w.n}${w.dir.toUpperCase()}`);
    assert.equal(await falta(), String(w.r.length));
    await u.inserir(w.r[0]);
    assert.equal(await falta(), String(w.r.length - 1));
    assert.deepEqual(await tira(), [w.r[0], ...Array(w.r.length - 1).fill('')]);
    // Tocar na tira leva à letra sem trocar de palavra nem fechar o teclado.
    await T('word-strip').locator('span').last().tap();
    assert.deepEqual(await u.ativa(), w.cels.at(-1));
    assert.equal(await u.rotulo(), `${w.n}${w.dir.toUpperCase()}`);
    assert.equal(await u.foco(), 'native-input');
    await T('word-strip').locator('span').nth(1).tap();
    await u.inserir(w.r.slice(1));
    assert.equal(await falta(), '✓');
    if (fotos) await p.screenshot({ path: join(fotos, `direta-compacta-${q.id}.png`) });
  }
  // O tamanho escolhido vale para as outras diretas.
  await u.toque('zoom-btn');
  assert.equal(await p.locator('.reduzida').count(), 0);
  await u.toque('back-btn');
  await u.toque(`puzzle-card-${diretas[1].id}`);
  assert.equal(await p.locator('.reduzida').count(), 0);
});

// ---------- fim de jogo ----------
teste('após a vitória: grade travada, compartilhar, recomeçar', async (u) => {
  const { p, T } = u;
  const q = quadro(1);
  await u.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
  await u.abrir(1);
  await u.resolver(q);
  await T('win-modal').waitFor();
  const copiado = await u.copiar('win-share', 'Resultado copiado!');
  assert.ok(copiado.includes(q.titulo) && copiado.includes(URL_APP), copiado);
  await u.toque('modal-close');
  await T('win-modal').waitFor({ state: 'detached' });
  const antes = await u.letras(q.palavras[0].cels);
  await u.cel(q.palavras[0].cels[0]);
  await p.keyboard.type('zz');
  assert.equal(await u.letras(q.palavras[0].cels), antes);
  await u.toque('restart-btn');
  await T('native-input').evaluate((e) => e.addEventListener('focus', () => (window.focoSomenteLeitura = e.readOnly), { once: true }));
  await u.toque('confirm-yes');
  await p.locator('[role=dialog]').waitFor({ state: 'detached' });
  assert.equal(await p.locator('.letra').count(), 0);
  assert.equal(await p.evaluate(() => window.focoSomenteLeitura), false, 'focou ainda readOnly: o teclado não abriria');
  assert.ok((await u.segundos()) <= 1);
  await u.resolver(q);
  await T('win-modal').waitFor();
});

// ---------- duelo ----------
const diretasDuelo = JSON.parse(readFileSync(join(RAIZ, 'src/data/duelos.json'), 'utf8')).map((d, i) => montar({ ...d, id: 1001 + i, tipo: 'direta', faixa: 6 }));
const soTexto = (u) => u.p.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
const copiarLink = async (u) => /https?:\S+/.exec(await u.copiar('duel-share', 'Link copiado. Cole na conversa.', 'duel-notice'))[0];

teste('duelo: cria, joga, manda o link, o rival responde e os dois veem o mesmo vencedor', async (a) => {
  const b = await novaTela({ largura: 412, altura: 915 });
  try {
    for (const u of [a, b]) {
      await u.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
      await soTexto(u);
    }
    await a.home();
    await a.toque('duel-btn');
    await a.T('duel-name').fill('Ana');
    await a.toque('duel-create');
    const codigo = /#duelo-(m2\d{6}g[a-z]{3})$/.exec(a.p.url())[1];
    const jogo = codigo.slice(2, 8).match(/\d\d/g).map((n) => diretasDuelo[n - 1]);
    assert.equal(await a.T('duel-joined').textContent(), 'Entraram 1 de 2');
    const rodada = async (u, i) => {
      await u.toque('duel-play');
      await u.T('grid').waitFor();
      assert.equal(await u.foco(), 'native-input', 'o toque em Começar já abre o teclado');
      assert.equal(await u.T('help-btn').count(), 0, 'duelo não tem o auxílio grátis');
      await u.resolver(jogo[i]);
      await u.T('duel-table').waitFor();
    };
    const convite = await copiarLink(a);
    assert.ok(convite.includes(`#duelo-${codigo}-ana-`), convite);

    // Beto aceita sem jogar; a resposta dele faz Ana ver que ele entrou.
    await b.p.goto(convite);
    assert.equal(await b.T('duel-screen').locator('h1').textContent(), 'Ana te chamou');
    if (fotos) await b.p.screenshot({ path: join(fotos, 'duelo-convite.png') });
    await b.toque('duel-accept');
    assert.match(await b.T('duel-notice').textContent(), /Escreva seu nome/);
    await b.T('duel-name').fill('Beto');
    await b.toque('duel-accept');
    assert.match(await b.T('duel-warn').textContent(), /Ana ainda não sabe/);
    assert.match(await b.T('duel-whats').getAttribute('href'), /^https:\/\/wa\.me\/\?text=Aceitei.*%23duelo-/);
    if (fotos) await b.p.screenshot({ path: join(fotos, 'duelo-falta.png') });
    const resposta = await b.copiar('duel-reply', 'Link copiado. Cole na conversa.', 'duel-notice');
    assert.match(resposta, /^Aceitei o duelo/);
    await a.T('duel-paste').fill('oi');
    assert.match(await a.T('duel-screen').innerText(), /Não achei um link/);
    await a.T('duel-paste').fill(resposta);
    await a.ate('entrou', () => a.T('duel-joined').textContent(), 'Todos entraram (2)');
    assert.match(await a.T('duel-person-0').innerText(), /Beto\s+entrou/);
    if (fotos) await a.p.screenshot({ path: join(fotos, 'duelo-entrou.png') });

    // Ana: sai no meio da primeira e recarrega; o relógio não perdoa.
    await a.toque('duel-play');
    await a.T('grid').waitFor();
    await a.p.keyboard.press(jogo[0].palavras[0].r[0]);
    await a.toque('back-btn');
    await a.T('duel-play').waitFor();
    await a.p.waitForTimeout(1500);
    await a.recarregar();
    await a.toque('duel-play');
    await a.T('grid').waitFor();
    assert.equal(await a.p.locator('.letra').count(), 1, 'a letra digitada continua lá');
    assert.ok((await a.segundos()) >= 1, 'o tempo correu fora da tela');
    await a.p.waitForTimeout(2500);
    await a.irPara(jogo[0].palavras[0]);
    await a.resolver(jogo[0]);
    await a.T('duel-table').waitFor();
    await rodada(a, 1);
    await rodada(a, 2);
    const linkAna = await copiarLink(a);

    // Beto: mais rápido na primeira, desiste da segunda.
    await b.p.goto(linkAna);
    assert.match(await b.T('duel-table').innerText(), /Ana/);
    await b.toque('duel-play');
    await b.T('grid').waitFor();
    assert.match(await b.T('rival-bar').textContent(), /^Ana fez em 0:\d\d$/);
    await b.resolver(jogo[0]);
    await b.T('duel-table').waitFor();
    await b.toque('duel-play');
    await b.toque('give-up-btn');
    await b.toque('confirm-yes');
    await b.T('duel-table').waitFor();
    await b.toque('duel-play');
    await b.T('grid').waitFor();
    await b.p.waitForTimeout(6000);
    await b.resolver(jogo[2]);
    await b.T('duel-table').waitFor();
    assert.equal(await b.T('duel-screen').locator('h1').textContent(), 'Ana venceu');
    assert.deepEqual([await b.T('duel-points-0').textContent(), await b.T('duel-points-1').textContent()], ['1', '2']);
    const linkBeto = await copiarLink(b);

    // Com o app aberto, só muda o hash.
    await a.p.goto(linkBeto);
    await a.ate('título', () => a.T('duel-screen').locator('h1').textContent(), 'Você venceu!');
    assert.deepEqual([await a.T('duel-points-0').textContent(), await a.T('duel-points-1').textContent()], ['2', '1']);
    if (fotos) await a.p.screenshot({ path: join(fotos, 'duelo-placar.png') });

    // Nada disso conta como quadro da lista.
    await a.home();
    assert.match(await a.T('home-summary').textContent(), /^0 de /);
    assert.equal(await a.T('continue-btn').count(), 0);
    await a.toque('duel-btn');
    assert.match(await a.T(`duel-item-${codigo}`).textContent(), /Contra Beto.*Você venceu/);
    assert.deepEqual(b.problemas, []);
  } finally {
    await b.ctx.close();
  }
});

teste('duelo: sair ou recarregar logo depois da última letra não perde o resultado', async (u) => {
  for (const [codigo, sair] of [['m201eabc', (x) => x.toque('back-btn')], ['m202eabd', (x) => x.recarregar()]]) {
    const q = diretasDuelo[Number(codigo.slice(2, 4)) - 1];
    await u.p.goto('about:blank');
    await u.p.goto(`${URL_APP}#duelo-${codigo}`);
    if (await u.T('duel-name').count()) await u.T('duel-name').fill('Ana');
    await u.toque('duel-accept');
    await u.toque('duel-later');
    await u.toque('duel-play');
    await u.T('grid').waitFor();
    await u.resolver(q);
    await sair(u);
    await u.T('duel-table').waitFor();
    assert.match(await u.T('duel-table').innerText(), /\d:\d\d/);
    await u.p.waitForTimeout(1200);
    assert.equal(await u.T('duel-play').count(), 0, 'não sobra direta por jogar');
  }
});

teste('grade cheia com 1 a 4 letras erradas pisca as palavras; com 5 só avisa', async (u) => {
  const { p, T } = u;
  const q = diretasDuelo[0];
  await p.goto(`${URL_APP}#duelo-m201eabc`);
  await T('duel-name').fill('Ana');
  await u.toque('duel-accept');
  await u.toque('duel-later');
  await u.toque('duel-play');
  await T('grid').waitFor();
  const cels = [...new Map(q.palavras.flatMap((x) => x.cels.map((c) => [`${c}`, c]))).values()];
  const por = async ([l, k], letra) => {
    await T(`cell-${l}-${k}`).evaluate((e) => e.click());
    await p.keyboard.press(letra);
  };
  const certa = ([l, k]) => q.sol(l, k);
  const ruins = cels.slice(-5);
  for (const c of cels) await por(c, ruins.includes(c) ? outraLetra(certa(c)) : certa(c));
  await T('toast').getByText(/mais de 4/).waitFor();
  assert.equal(await p.locator('.suspeita').count(), 0);
  const piscando = async (erradas) => {
    const espera = new Set(q.palavras.filter((x) => x.cels.some((c) => erradas.some((e) => `${e}` === `${c}`))).flatMap((x) => x.cels.map(String)));
    const vistas = await p.locator('.suspeita').evaluateAll((es) => es.map((e) => `${e.dataset.l},${e.dataset.c}`));
    assert.deepEqual(vistas.sort(), [...espera].sort());
  };
  for (let n = 4; n > 0; n--) {
    await por(ruins[n], certa(ruins[n]));
    await piscando(ruins.slice(0, n));
    await T('toast').getByText(n === 1 ? /^1 letra errada/ : new RegExp(`^${n} letras erradas`)).waitFor();
  }
  assert.equal(await p.locator('.suspeita:not(.ativa)').first().evaluate((e) => getComputedStyle(e).animationName), 'pisca');
  await p.waitForTimeout(400);
  if (fotos) await p.screenshot({ path: join(fotos, 'pisca.png') });
  await por(ruins[0], certa(ruins[0]));
  await T('duel-table').waitFor();
});

teste('duelo: link cortado avisa, e abrir o próprio link não cria rival', async (u) => {
  const { p, T } = u;
  await u.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await soTexto(u);
  await p.goto(`${URL_APP}#duelo-010203-ana-1k-2`);
  await T('duel-broken').waitFor();
  await p.goto(`${URL_APP}#duelo-010203`);
  await T('duel-name').fill('Ana');
  await u.toque('duel-accept');
  await u.toque('duel-play');
  await u.toque('give-up-btn');
  await p.goBack();
  await T('confirm-modal').waitFor({ state: 'detached' });
  await u.toque('give-up-btn');
  await u.toque('confirm-yes');
  const meu = await copiarLink(u);
  await p.goto(URL_APP);
  await p.goto(meu);
  await T('duel-table').waitFor();
  assert.equal(await T('duel-person-0').count(), 0);
  await u.toque('duel-back');
  await T('puzzle-card-1').waitFor();
});

teste('duelo: escolhe quantidade, dificuldade e pessoas; no fácil as iniciais já vêm', async (u) => {
  const { p, T } = u;
  await u.home();
  await u.toque('duel-btn');
  for (const id of ['duel-count-1', 'duel-level-f', 'duel-people-3', 'duel-hint-10', 'duel-bank-nao']) await u.toque(id);
  if (fotos) await p.screenshot({ path: join(fotos, 'duelo-criar.png') });
  await T('duel-name').fill('Ana');
  await u.toque('duel-create');
  const [, n] = /#duelo-f3(\d\d)b[a-z]{3}$/.exec(p.url());
  const q = diretasDuelo[n - 1];
  assert.equal(await T('duel-joined').textContent(), 'Entraram 1 de 3');
  await u.toque('duel-play');
  await T('grid').waitFor();
  for (const w of q.palavras) assert.equal(await u.letras([w.cels[0]]), w.r[0]);
  assert.equal(await T('bank-btn').count(), 0, 'duelo criado sem banco');
  if (fotos) await p.screenshot({ path: join(fotos, 'duelo-facil.png') });
  for (const [l, k] of new Map(q.palavras.flatMap((w) => w.cels.map((c) => [`${c}`, c]))).values()) {
    if (await T(`cell-${l}-${k}`).locator('.letra').count()) continue;
    await T(`cell-${l}-${k}`).evaluate((e) => e.click());
    await p.keyboard.press(q.sol(l, k));
  }
  await T('duel-table').waitFor();
  assert.equal(await T('duel-play').count(), 0);
  assert.equal(await T('duel-screen').locator('h1').textContent(), 'Duelo', 'sem vencedor enquanto há vaga');
  // Difícil com cinco: só as maiores.
  await u.toque('duel-new');
  for (const id of ['duel-count-5', 'duel-level-d', 'duel-people-6', 'duel-create']) await u.toque(id);
  const ns = /#duelo-d6(\d{10})g[a-z]{3}$/.exec(p.url())[1].match(/\d\d/g).map(Number);
  assert.ok(new Set(ns).size === 5 && ns.every((x) => x > 30), String(ns));
});

teste('duelo por tema: escolhe, some o difícil, o rival vê o tema no convite e a direta vai até o fim', async (a) => {
  const b = await novaTela({ largura: 360, altura: 740 });
  try {
    for (const u of [a, b]) {
      await u.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
      await soTexto(u);
    }
    await a.p.setViewportSize({ width: 360, height: 740 });
    await a.home();
    await a.toque('duel-btn');
    assert.equal(await a.T('duel-theme-misturado').getAttribute('aria-pressed'), 'true', 'o padrão é misturado');
    await a.toque('duel-level-d');
    for (const t of ['musicabr', 'futebol', 'animeegames', 'misturado']) {
      const { sobra, alto } = await a.T(`duel-theme-${t}`).evaluate((e) => ({ sobra: e.scrollWidth - e.clientWidth, alto: e.getBoundingClientRect().height }));
      assert.ok(sobra <= 0 && alto >= 44, `${t} cabe em 360px`);
    }
    await a.toque('duel-theme-futebol');
    assert.equal(await a.T('duel-level-d').count(), 0, 'tema não tem difícil');
    assert.equal(await a.T('duel-level-m').getAttribute('aria-pressed'), 'true');
    await a.toque('duel-theme-misturado');
    assert.equal(await a.T('duel-level-d').getAttribute('aria-pressed'), 'true', 'voltar ao misturado devolve a escolha');
    await a.toque('duel-theme-futebol');
    if (fotos) await a.p.screenshot({ path: join(fotos, 'duelo-tema-criar.png') });
    await a.toque('duel-count-1');
    await a.T('duel-name').fill('Ana');
    await a.toque('duel-create');
    const codigo = /#duelo-(m2(\d\d)g[a-z]{3})$/.exec(a.p.url());
    const n = Number(codigo[2]);
    assert.equal(diretasDuelo[n - 1].tema, 'Futebol');
    const descricao = '1 direta de Futebol, nível médio, 2 pessoas';
    assert.ok((await a.T('duel-screen').innerText()).includes(descricao));
    assert.ok(decodeURIComponent(await a.T('duel-whats').getAttribute('href')).includes(`Te desafio num duelo: ${descricao}.`));
    const convite = await copiarLink(a);

    await b.p.goto(convite);
    assert.ok((await b.T('duel-status').textContent()).startsWith(descricao));
    if (fotos) await b.p.screenshot({ path: join(fotos, 'duelo-tema-convite.png') });
    await b.T('duel-name').fill('Beto');
    await b.toque('duel-accept');
    await b.toque('duel-later');
    await b.toque('duel-play');
    await b.T('grid').waitFor();
    if (fotos) await b.p.screenshot({ path: join(fotos, 'duelo-tema-jogo.png') });
    await b.resolver(diretasDuelo[n - 1]);
    await b.T('duel-table').waitFor();
    assert.equal(await b.T('duel-play').count(), 0);

    await a.home();
    await a.toque('duel-btn');
    assert.ok((await a.T(`duel-item-${codigo[1]}`).innerText()).includes(descricao));
    assert.deepEqual(b.problemas, []);
  } finally {
    await b.ctx.close();
  }
});

const bancos = JSON.parse(readFileSync(join(RAIZ, 'src/data/banco.json'), 'utf8'));
teste('banco: um toque mostra as palavras difíceis no formato das revistas, em todo tipo de quadro', async (u) => {
  const { p, T } = u;
  const ver = async (id) => {
    await u.toque('bank-btn');
    const texto = await T('bank-text').innerText();
    assert.match(texto.trim(), /^(\d+\/[^\d/]+\. ?)+$/);
    assert.deepEqual(texto.replace(/\d+\//g, '').split(/ — |\. ?/).map((x) => x.trim()).filter(Boolean), bancos[id]);
    const { sobra } = await T('word-bank').evaluate((e) => ({ sobra: e.scrollWidth - e.clientWidth }));
    assert.ok(sobra <= 0, 'cabe na largura');
    await p.waitForTimeout(300);
    if (fotos) await p.screenshot({ path: join(fotos, `banco-${id}.png`) });
    await p.goBack();
    await T('word-bank').waitFor({ state: 'detached' });
  };
  for (const id of [1, 20, 105, diretas.at(-1).id]) {
    await u.abrir(id);
    await ver(id);
  }
  await p.goto(`${URL_APP}#duelo-m201eabc`);
  await T('duel-name').fill('Ana');
  await u.toque('duel-accept');
  await u.toque('duel-later');
  await u.toque('duel-play');
  await ver(1001);
});

teste('dicas da palavra: até duas, ficam guardadas e contam como ajuda', async (u) => {
  const { p, T } = u;
  for (const id of [1, 105]) {
    await u.abrir(id);
    const [w, x] = quadro(id).palavras;
    await u.irPara(w);
    await u.toque('clue-hint-btn');
    assert.equal(await T('clue-hint-1').count(), 0, 'abrir o menu ainda não gasta');
    await u.toque('clue-hint-open');
    const primeira = await T('clue-hint-1').innerText();
    assert.ok(!primeira.includes(w.pista));
    assert.match(await T('clue-hint-open').innerText(), /^Ver a 2ª dica$/);
    await u.toque('clue-hint-open');
    assert.match(await T('clue-hint-2').innerText(), w.r.length > 3 ? new RegExp(`Começa com ${w.r[0]} e termina com ${w.r.at(-1)}`) : /Termina com/);
    assert.equal(await T('clue-hint-open').count(), 0, 'não há terceira');
    await p.waitForTimeout(300);
    if (fotos) await p.screenshot({ path: join(fotos, `dicas-${id}.png`) });
    await u.toque('clue-hint-done');
    await T('clue-hint-menu').waitFor({ state: 'detached' });
    if (fotos) await p.screenshot({ path: join(fotos, `dicas-barra-${id}.png`) });
    for (const b of ['clue-hint-btn', 'clue-prev']) {
      const { height, width } = await T(b).boundingBox();
      assert.ok(height >= 35 && width >= 40, `${b}: ${width}x${height}`);
    }
    await u.irPara(x);
    await u.toque('clue-hint-btn');
    assert.equal(await T('clue-hint-1').count(), 0, 'cada palavra tem as suas');
    await p.goBack();
    await T('clue-hint-menu').waitFor({ state: 'detached' });
    await u.recarregar();
    await u.irPara(w);
    await u.toque('clue-hint-btn');
    assert.equal(await T('clue-hint-1').innerText(), primeira);
    assert.equal(await T('clue-hint-2').count(), 1);
    await u.toque('clue-hint-done');
    await T('clue-hint-menu').waitFor({ state: 'detached' });
  }
  await u.abrir(1);
  for (const w of quadro(1).palavras.filter((w) => w.dir === 'h')) {
    await u.irPara(w);
    await p.keyboard.type(w.r);
  }
  await T('win-modal').waitFor();
  assert.match(await T('win-help').innerText(), /e 2 dicas$/);
  await u.toque('modal-close');
  assert.equal(await T('clue-hint-btn').count(), 0, 'concluído não tem mais dica');
});

teste('duelo: dicas da palavra custam meia letra e uma letra, só uma vez, e somem sem dica', async (u) => {
  const { p, T } = u;
  const entrar = async (codigo) => {
    await p.goto(`${URL_APP}#duelo-${codigo}`);
    await T('duel-accept').waitFor();
    if (codigo === 'm201habc') assert.match(await T('duel-status').textContent(), /As duas dicas sobre a palavra somam 15 s e 30 s/);
    await T('duel-name').fill('Ana');
    await u.toque('duel-accept');
    await u.toque('duel-later');
    await u.toque('duel-play');
    await T('grid').waitFor();
  };
  await entrar('m201habc');
  await u.toque('clue-hint-btn');
  assert.match(await T('clue-hint-open').innerText(), /1ª dica \(\+0:15\)/);
  await u.toque('clue-hint-open');
  assert.match(await T('clue-hint-open').innerText(), /2ª dica \(\+0:30\)/);
  if (fotos) await p.screenshot({ path: join(fotos, 'dicas-duelo.png') });
  await u.toque('clue-hint-open');
  await u.toque('clue-hint-done');
  await p.waitForTimeout(400);
  const s1 = await u.segundos();
  assert.ok(s1 >= 45 && s1 < 60, `${s1}s`);
  await u.recarregar();
  await u.toque('duel-play');
  await T('grid').waitFor();
  await u.toque('clue-hint-btn');
  assert.equal(await T('clue-hint-2').count(), 1, 'a já paga segue aberta');
  await u.toque('clue-hint-done');
  await p.waitForTimeout(400);
  const s2 = await u.segundos();
  assert.ok(s2 >= 45 && s2 < 75, `${s2}s`);
  await entrar('m201eabd');
  assert.equal(await T('clue-hint-btn').count(), 0);
});

teste('duelo: dica de letra e de palavra somam no relógio, e o tempo fica depois de recarregar', async (u) => {
  const { p, T } = u;
  await p.goto(`${URL_APP}#duelo-m201habc`);
  await T('duel-accept').waitFor();
  assert.match(await T('duel-status').textContent(), /Cada letra de dica soma 30 s; a palavra toda, até 90 s/);
  await T('duel-name').fill('Ana');
  await u.toque('duel-accept');
  await u.toque('duel-later');
  await u.toque('duel-play');
  await T('grid').waitFor();
  const q = diretasDuelo[0];
  const w = q.palavras.find((x) => x.cels.length > 4);
  await u.irPara(w);
  await u.toque('hint-btn');
  if (fotos) await p.screenshot({ path: join(fotos, 'duelo-dica.png') });
  await u.toque('hint-cell');
  await T('hint-menu').waitFor({ state: 'detached' });
  assert.equal(await u.letras([w.cels[0]]), w.r[0]);
  await p.waitForTimeout(400); // o relógio repinta a cada 250 ms
  const s1 = await u.segundos();
  assert.ok(s1 >= 30 && s1 < 45, `letra: ${s1}s`);
  if (fotos) await p.screenshot({ path: join(fotos, 'duelo-dica-depois.png') });
  await u.irPara(w);
  await u.toque('hint-btn');
  assert.equal(await T('hint-cell').isDisabled(), true, 'letra já revelada não se paga de novo');
  await u.toque('hint-word');
  await T('hint-menu').waitFor({ state: 'detached' });
  assert.equal(await u.letras(w.cels), w.r);
  await u.recarregar();
  await u.toque('duel-play');
  await T('grid').waitFor();
  const s2 = await u.segundos();
  assert.ok(s2 >= 120 && s2 < 145, `letra e palavra: ${s2}s`);
  // A dica que fecha a grade também conta.
  for (const [l, k] of new Map(q.palavras.slice(0, -1).flatMap((x) => x.cels.map((c) => [`${c}`, c]))).values()) {
    if (await T(`cell-${l}-${k}`).locator('.letra').count()) continue;
    await T(`cell-${l}-${k}`).evaluate((e) => e.click());
    await p.keyboard.press(q.sol(l, k));
  }
  if (!(await T('duel-table').count()) && (await u.letras(q.palavras.at(-1).cels)) !== q.palavras.at(-1).r) {
    await u.irPara(q.palavras.at(-1));
    await u.toque('hint-btn');
    await u.toque('hint-word');
  }
  await T('duel-table').waitFor();
  assert.match(await T('duel-table').innerText(), /[2-9]:\d\d/);
});

teste('duelo: revanche por link, com as mesmas regras, diretas novas e placar geral', async (a) => {
  const b = await novaTela({ largura: 390, altura: 844 });
  try {
    for (const u of [a, b]) {
      await u.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
      await soTexto(u);
    }
    // Direta que já saiu num duelo antigo, terminado antes de existir placar geral.
    await a.home();
    await a.p.evaluate(() => localStorage.setItem('entrelinhas:v1:duelos', JSON.stringify({ m205gzzz: { quando: 1, marcas: [100], rivais: [{ nome: 'beto', marcas: [200] }], id: 'aaaa' } })));
    await a.toque('duel-btn');
    assert.match(await a.T('rival-0').innerText(), /Beto\s+1 x 0/);
    for (const id of ['duel-count-1', 'duel-hint-10', 'duel-bank-nao']) await a.toque(id);
    await a.T('duel-name').fill('Ana');
    await a.toque('duel-create');
    const desistir = async (u) => {
      await u.toque('duel-play');
      await u.toque('give-up-btn');
      await u.toque('confirm-yes');
      await u.T('duel-table').waitFor();
    };
    const vencer = async (u) => {
      const n = Number(/#duelo-m2(\d\d)/.exec(u.p.url())[1]);
      await u.toque('duel-play');
      await u.T('grid').waitFor();
      await u.resolver(diretasDuelo[n - 1]);
      await u.T('duel-table').waitFor();
      return n;
    };
    const n1 = await vencer(a);
    assert.equal(await a.T('duel-rematch').count(), 0, 'sem rival não há revanche');
    await b.p.goto(await copiarLink(a));
    await b.T('duel-name').fill('Beto');
    await b.toque('duel-accept');
    assert.equal(await b.T('duel-rematch').count(), 0, 'só depois de terminar');
    await b.toque('duel-later');
    await desistir(b);
    assert.equal(await b.T('duel-overall').textContent(), 'Placar geral: você 0 x 1 Ana');
    await a.p.goto(await copiarLink(b));
    await a.ate('placar geral', () => a.T('duel-overall').textContent(), 'Placar geral: você 2 x 0 Beto');
    if (fotos) await a.p.screenshot({ path: join(fotos, 'revanche-botao.png') });

    await a.toque('duel-rematch');
    await a.T('duel-joined').getByText('Entraram 1 de 2').waitFor();
    const novo = /#duelo-(m2(\d\d)b[a-z]{3})$/.exec(a.p.url());
    assert.ok(![n1, 5].includes(Number(novo[2])), `direta repetida: ${novo[2]}`);
    assert.match(decodeURIComponent(await a.T('duel-whats').getAttribute('href')), /text=Quero revanche: 1 direta/);
    if (fotos) await a.p.screenshot({ path: join(fotos, 'revanche-convite.png') });
    // Pelo antigo, volta para a mesma, sem criar outra.
    await a.home();
    await a.toque('duel-btn');
    await a.p.locator(`[data-testid^="duel-item-m2${String(n1).padStart(2, '0')}"]`).tap();
    await a.T('duel-rematch').getByText('Ir para a revanche').tap();
    assert.ok(a.p.url().includes(novo[1]));

    await b.p.goto(await copiarLink(a));
    await b.T('duel-screen').getByText('Ana te chamou').waitFor();
    assert.equal(await b.T('duel-name').inputValue(), 'Beto');
    await b.toque('duel-accept');
    await b.toque('duel-later');
    await vencer(b);
    await desistir(a);
    await a.p.goto(await copiarLink(b));
    await a.ate('placar geral', () => a.T('duel-overall').textContent(), 'Placar geral: você 2 x 1 Beto');
    await a.recarregar();
    assert.equal(await a.T('duel-overall').textContent(), 'Placar geral: você 2 x 1 Beto', 'recarregar não soma de novo');
    await a.toque('duel-new');
    assert.match(await a.T('rival-0').innerText(), /Beto\s+2 x 1/);
    assert.equal(await a.p.evaluate(() => document.documentElement.scrollWidth), 360);
    assert.deepEqual(b.problemas, []);
  } finally {
    await b.ctx.close();
  }
});

for (let de = 1; de <= diretasDuelo.length; de += 10)
  teste(`duelo: pistas inteiras e legíveis em 360px, diretas ${de} a ${Math.min(de + 9, diretasDuelo.length)}`, async (u) => {
    const { p, T } = u;
    for (const n of [de, de + 5].filter((x) => x <= diretasDuelo.length).map((x) => Math.min(x, diretasDuelo.length - 4))) {
      await p.goto(`${URL_APP}#duelo-m2${Array.from({ length: 5 }, (_, i) => String(n + i).padStart(2, '0')).join('')}abc`);
      await T('duel-accept').waitFor();
      await T('duel-name').fill('Ana');
      await u.toque('duel-accept');
      await u.toque('duel-later');
      for (let i = 0; i < 5; i++) {
        await u.toque('duel-play');
        await T('grid').waitFor();
        await conferirCasas(u, diretasDuelo[n - 1 + i]);
        if (fotos && n === 1 && !i) await p.screenshot({ path: join(fotos, 'duelo-jogo.png') });
        await u.toque('give-up-btn');
        await u.toque('confirm-yes');
        await T('duel-table').waitFor();
      }
    }
  });

teste('tema: alterna e persiste', async (u) => {
  await u.home();
  const tema = () => u.p.evaluate(() => document.documentElement.dataset.tema);
  assert.equal(await tema(), 'claro');
  await u.toque('theme-btn');
  assert.equal(await tema(), 'escuro');
  await u.recarregar();
  assert.equal(await tema(), 'escuro');
});

// ---------- PWA ----------
teste('PWA: manifest e ícones válidos', async (u) => {
  await u.home();
  const href = await u.p.locator('link[rel=manifest]').getAttribute('href');
  const base = new URL(href, URL_APP);
  const m = await (await fetch(base)).json();
  for (const k of ['name', 'short_name', 'start_url', 'display', 'theme_color', 'background_color']) assert.ok(m[k], `manifest sem ${k}`);
  assert.equal(m.display, 'standalone');
  for (const t of ['192x192', '512x512']) assert.ok(m.icons.some((i) => i.sizes === t && i.type === 'image/png'), `sem PNG ${t}`);
  assert.ok(m.icons.some((i) => i.purpose?.includes('maskable')));
  for (const i of m.icons) {
    const r = await fetch(new URL(i.src, base));
    assert.ok(r.ok && r.headers.get('content-type').startsWith(i.type), i.src);
    if (i.type !== 'image/png') continue;
    const b = Buffer.from(await r.arrayBuffer());
    assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes, i.src);
  }
  const { errors } = await u.cdp.send('Page.getAppManifest');
  assert.deepEqual(errors, []);
  const { installabilityErrors } = await u.cdp.send('Page.getInstallabilityErrors');
  // Contexto anônimo do Playwright nunca é instalável; qualquer outro motivo é defeito nosso.
  assert.deepEqual(installabilityErrors.filter((e) => e.errorId !== 'in-incognito'), []);
});

teste('PWA: offline recarrega, abre quadro nunca visitado e salva', async (u) => {
  const { p, T, ctx } = u;
  await u.home();
  await p.evaluate(() => navigator.serviceWorker.ready);
  await u.ate('SW no controle', () => p.evaluate(() => navigator.serviceWorker.controller?.state), 'activated');
  await ctx.setOffline(true);
  await u.recarregar();
  assert.equal(await p.locator('[data-testid^=puzzle-card-]').count(), Q.length);
  const q = Q.at(-1);
  await u.toque(`puzzle-card-${q.id}`);
  await T('grid').waitFor();
  await p.keyboard.type(q.palavras[0].r);
  await u.recarregar();
  assert.equal(await u.letras(q.palavras[0].cels), q.palavras[0].r);
  assert.equal(await p.evaluate(async () => {
    await document.fonts.load('20px "Young Serif"');
    return document.fonts.check('20px "Young Serif"');
  }), true, 'fonte offline');
  await ctx.setOffline(false);
});

// ---------- direta do dia ----------
const diarias = JSON.parse(readFileSync(join(RAIZ, 'src/data/diarias.json'), 'utf8')).map((d, i) => montar({ ...d, id: 2001 + i, tipo: 'direta', faixa: 6 }));
const vaiPara = async (u, iso) => {
  await u.p.clock.setSystemTime(new Date(iso));
  await u.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
};
const cartaoDia = (u) => u.T('daily-btn').evaluate((e) => [e.dataset.dia, e.dataset.status]);
const sequencia = (u) => u.T('win-streak').locator('dd').allTextContents();

teste('diária: vence, compartilha, recarrega, vira o dia, faz sequência, pula um dia e zera; a lista não muda', async (u) => {
  const { p, T } = u;
  await u.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await soTexto(u);
  // 23h30 de 5 de janeiro em Brasília já é dia 6 em UTC.
  await p.clock.install({ time: new Date('2027-01-05T23:30:00-03:00') });
  await u.home();
  const lista = () => p.evaluate(() => [document.querySelector('[data-testid=home-summary]').textContent, document.querySelectorAll('[data-testid^=puzzle-card-]').length,
    [...document.querySelectorAll('[data-testid^=puzzle-card-]')].filter((e) => e.dataset.status !== 'novo').length, !!document.querySelector('[data-testid=continue-btn]')]);
  const antes = await lista();
  assert.deepEqual(await cartaoDia(u), ['2027-01-05', 'novo']);
  assert.match(await T('daily-btn').innerText(), /Nº 5 · 5 de jan/);
  await u.toque('daily-btn');
  assert.equal(await p.evaluate(() => location.hash), '#/diaria');
  assert.equal(await u.foco(), 'native-input');
  await p.keyboard.press(diarias[4].palavras[0].r[0]);
  await u.toque('pause-btn');
  assert.match(await T('pause-modal').innerText(), /Direta do dia, nº\s5\./);
  await p.goBack();
  await T('pause-modal').waitFor({ state: 'detached' });
  await p.goBack();
  await T('daily-btn').waitFor();
  assert.deepEqual(await cartaoDia(u), ['2027-01-05', 'andamento']);
  assert.deepEqual(await lista(), antes, 'nem "continuar" nem contadores');
  await u.toque('daily-btn');
  // Retoma com a primeira letra no lugar: revela uma e digita o resto.
  await u.auxilio('reveal-cell');
  for (const w of diarias[4].palavras) {
    if ((await u.letras(w.cels)) === w.r) continue;
    await u.irPara(w);
    await p.keyboard.type(w.r);
  }
  await T('win-modal').waitFor();
  assert.deepEqual(await sequencia(u), ['1', '1', '1']);
  assert.equal(await T('win-help').textContent(), 'Com ajuda (1 revelação)');
  const tempo = await T('win-time').textContent();
  assert.equal(await u.copiar('win-share', 'Resultado copiado!'),
    `Entrelinhas: direta do dia, nº 5\n${tempo}, com ajuda (1 revelação)\n${'🟩'.repeat(9)}🟨\n${URL_APP}#/diaria`);
  if (fotos) await p.screenshot({ path: join(fotos, 'diaria-vitoria.png') });

  await u.recarregar();
  assert.match(await T('done-strip').innerText(), new RegExp(`Concluído em ${tempo}`));
  assert.equal(await T('restart-btn').count(), 0);
  await u.toque('back-btn');
  assert.deepEqual(await cartaoDia(u), ['2027-01-05', 'concluido']);
  assert.match(await T('daily-done').innerText(), new RegExp(`Feita em ${tempo}, próxima em \\d+ min`));
  assert.deepEqual(await lista(), antes);

  // Vira com a lista aberta: cartão novo, sequência mantida.
  await vaiPara(u, '2027-01-06T00:00:05-03:00');
  await u.ate('cartão virou', () => cartaoDia(u), ['2027-01-06', 'novo']);
  assert.equal(await T('daily-streak').innerText(), 'Sequência: 1 dia');
  await u.toque('daily-btn');
  await u.resolver(diarias[5]);
  await T('win-modal').waitFor();
  assert.deepEqual(await sequencia(u), ['2', '2', '2']);
  assert.equal(await T('win-help').textContent(), 'Sem ajuda');
  assert.match(await u.copiar('win-share', 'Resultado copiado!'), /nº 6\n[\d:]+, sem ajuda\n🟩{10}\nSequência: 2 dias\n/u);
  await u.toque('win-home');

  // Dia 7 inteiro sem jogar ainda segura a sequência; no 8 ela zera, e o recorde fica.
  await vaiPara(u, '2027-01-07T23:59:00-03:00');
  await u.ate('segura', () => T('daily-streak').innerText(), 'Sequência: 2 dias');
  await vaiPara(u, '2027-01-08T00:01:00-03:00');
  await u.ate('zerou', () => T('daily-streak').count(), 0);
  await u.toque('daily-btn');
  await u.resolver(diarias[7]);
  await T('win-modal').waitFor();
  assert.deepEqual(await sequencia(u), ['1', '2', '3']);
  await u.toque('win-home');
  assert.deepEqual(await lista(), antes);
  await u.abrir(1);
  await u.resolver(quadro(1));
  await T('win-modal').waitFor();
  assert.match(await T('win-modal').innerText(), new RegExp(`1/${Q.length}`), 'as estatísticas da lista só contam a lista');
});

teste('diária: link abre direto na primeira visita, funciona offline e atravessa a meia-noite', async (u) => {
  const { p, T, ctx } = u;
  // Fuso do aparelho diferente não muda a edição: o relógio marca 1º de fevereiro só em Brasília.
  await p.clock.install({ time: new Date('2027-02-01T03:30:00Z') });
  await p.goto(`${URL_APP}#/diaria`);
  await T('grid').waitFor();
  assert.equal(await p.locator('h1').innerText(), 'Direta do dia, nº\u00a032');
  assert.ok((await T('clue-text').innerText()).replaceAll('\u00ad', '').includes(diarias[0].palavras[0].pista), 'deu a volta na lista');
  await p.evaluate(() => navigator.serviceWorker.ready);
  await u.ate('SW no controle', () => p.evaluate(() => navigator.serviceWorker.controller?.state), 'activated');
  await ctx.setOffline(true);
  await u.recarregar();
  const [w] = diarias[0].palavras;
  await p.keyboard.type(w.r);
  assert.equal(await u.letras(w.cels), w.r);
  await u.toque('bank-btn');
  await T('bank-text').waitFor();
  await p.goBack();
  await T('word-bank').waitFor({ state: 'detached' });
  // Vira o dia com a página aberta, e o Android ainda a recarrega: continua a de ontem, e conta para ontem.
  await vaiPara(u, '2027-02-02T00:20:00-03:00');
  assert.equal(await u.letras(w.cels), w.r);
  await u.recarregar();
  assert.equal(await p.locator('h1').innerText(), 'Direta do dia, nº\u00a032');
  for (const x of diarias[0].palavras) {
    if ((await u.letras(x.cels)) === x.r) continue;
    await u.irPara(x);
    await p.keyboard.type(x.r);
  }
  await T('win-modal').waitFor();
  assert.deepEqual(await sequencia(u), ['1', '1', '1']);
  await u.toque('win-today');
  await T('win-modal').waitFor({ state: 'detached' });
  await u.ate('edição de hoje', () => p.locator('h1').innerText(), 'Direta do dia, nº\u00a033');
  assert.equal(await p.locator('.letra').count(), 0);
  // Aberta e não começada: quem volta no dia seguinte já encontra a nova.
  await vaiPara(u, '2027-02-03T08:00:00-03:00');
  await u.ate('trocou sozinha', () => p.locator('h1').innerText(), 'Direta do dia, nº\u00a034');
  await u.toque('back-btn');
  await T('daily-btn').waitFor();
  assert.deepEqual(await p.evaluate(() => Object.keys(JSON.parse(localStorage['entrelinhas:v1:diarias']))), ['2027-02-01']);
  await ctx.setOffline(false);
});

teste('diária: com o armazenamento bloqueado joga, vence e lembra enquanto a página está aberta', async (u) => {
  const { p, T } = u;
  await p.clock.install({ time: new Date('2026-12-31T12:00:00-03:00') });
  await p.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('bloqueado', 'SecurityError'); } }));
  await u.home();
  assert.match(await T('daily-btn').innerText(), /Edição de estreia · 31 de dez/);
  await u.toque('daily-btn');
  await u.resolver(diarias.at(-1));
  await T('win-modal').waitFor();
  assert.deepEqual(await sequencia(u), ['1', '1', '1']);
  await u.toque('win-home');
  await u.ate('feita', () => cartaoDia(u), ['2026-12-31', 'concluido']);
});

teste('diária: pistas inteiras e legíveis em 360px, em todas as edições', async (u) => {
  const { p, T } = u;
  await p.clock.install({ time: new Date('2027-01-01T12:00:00-03:00') });
  for (const [i, q] of diarias.entries()) {
    await p.clock.setSystemTime(Date.UTC(2027, 0, 1 + i, 15));
    await u.home();
    await u.toque('daily-btn');
    await T('grid').waitFor();
    await conferirCasas(u, q);
  }
});

// ---------- teclado físico, foco e computador ----------
teste('modal pelo teclado: Tab dá a volta, Esc fecha, e tocar no véu também fecha', async (u) => {
  const { p, T } = u;
  await u.abrir(1);
  const focado = () => p.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);
  await u.toque('help-btn');
  await T('help-menu').waitFor();
  assert.equal(await u.foco(), 'help-menu', 'a janela recebe o foco ao abrir');
  await p.keyboard.press('Shift+Tab');
  assert.equal(await focado(), 'Limpar grade', 'da janela, Shift+Tab vai ao último botão');
  await p.keyboard.press('Tab');
  assert.equal(await focado(), 'Fechar', 'do último volta ao primeiro');
  await p.keyboard.press('Tab');
  assert.equal(await focado(), 'Verificar letra', 'no meio, segue a ordem do navegador');
  await p.keyboard.press('Shift+Tab');
  await p.keyboard.press('Shift+Tab');
  assert.equal(await focado(), 'Limpar grade', 'do primeiro volta ao último');
  await p.keyboard.press('a'); // letra solta não fecha nem escreve na grade
  assert.equal(await p.locator('.letra').count(), 0);
  await p.keyboard.press('Escape');
  await T('help-menu').waitFor({ state: 'detached' });
  await u.ate('foco volta ao campo', u.foco, 'native-input');
  await u.toque('help-btn');
  const caixa = await T('help-menu').boundingBox();
  await T('help-menu').locator('h2').tap();
  assert.equal(await T('help-menu').count(), 1, 'tocar dentro não fecha');
  await p.touchscreen.tap(caixa.x + 20, caixa.y / 2);
  await T('help-menu').waitFor({ state: 'detached' });
});

teste('teclado físico com o foco solto: letra, Backspace e setas voltam ao campo; atalhos e botões ficam em paz', async (u) => {
  const { q, p: w } = palavraLonga(6);
  const { p, T } = u;
  await u.abrir(q.id);
  await u.irPara(w);
  await p.keyboard.press('Escape');
  assert.equal(await u.foco(), null, 'Esc solta o foco');
  await p.keyboard.press('Shift'); // tecla sem letra não puxa o foco
  assert.equal(await u.foco(), null);
  await p.keyboard.press('q');
  assert.deepEqual([await u.foco(), (await u.letras(w.cels)).slice(0, 2)], ['native-input', 'Q.']);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Backspace');
  assert.deepEqual([await u.foco(), (await u.letras(w.cels)).slice(0, 2)], ['native-input', '..']);
  await p.keyboard.press('Escape');
  await p.keyboard.press('ArrowRight');
  assert.deepEqual([await u.foco(), await u.ativa()], ['native-input', w.cels[1]]);
  // Atalho do navegador não vira jogada.
  await p.keyboard.press('Control+ArrowRight');
  await p.keyboard.press('Control+b');
  assert.deepEqual([await u.ativa(), await p.locator('.letra').count()], [w.cels[1], 0]);
  // Com um botão em foco, a tecla é do botão.
  await T('pencil-btn').focus();
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('x');
  assert.deepEqual([await u.foco(), await u.ativa(), await p.locator('.letra').count()], ['pencil-btn', w.cels[1], 0]);
});

teste('Delete limpa a célula sem andar; espaço gira, venha da tecla ou do teclado do aparelho', async (u) => {
  const { p } = u;
  const q = quadro(1);
  await u.abrir(1);
  const h = q.palavras.find((w) => w.dir === 'h');
  const v = q.palavras.find((w) => w.dir === 'v' && `${w.cels[0]}` === `${h.cels[0]}`);
  await u.irPara(h);
  await p.keyboard.type('qwe');
  await u.irPara(h, 1);
  await p.keyboard.press('Delete');
  assert.deepEqual([(await u.letras(h.cels)).slice(0, 3), await u.ativa()], ['Q.E', h.cels[1]]);
  await u.irPara(h);
  await p.keyboard.press(' ');
  assert.equal(await u.rotulo(), `${v.n}V`);
  await u.inserir(' ');
  assert.equal(await u.rotulo(), `${h.n}H`);
});

teste('teclado do aparelho: Enter vai à próxima pista, e apagar funciona com o campo vazio ou o cursor no começo', async (u) => {
  const { p, T } = u;
  const { q, p: w } = palavraLonga(6);
  await u.abrir(q.id);
  await u.irPara(w);
  // Alguns teclados do Android só mandam o beforeinput, sem tecla.
  const antes = (inputType) => T('native-input').evaluate((e, t) => e.dispatchEvent(new InputEvent('beforeinput', { inputType: t, bubbles: true, cancelable: true })), inputType);
  assert.equal(await antes('insertLineBreak'), false, 'o Enter não pode chegar ao campo');
  const seguinte = q.palavras[q.palavras.indexOf(w) + 1];
  assert.equal(await u.rotulo(), `${seguinte.n}${seguinte.dir.toUpperCase()}`);
  await u.irPara(w);
  await p.keyboard.type('qw');
  await T('native-input').evaluate((e) => (e.value = ''));
  await antes('deleteContentBackward');
  assert.equal((await u.letras(w.cels)).slice(0, 3), 'Q..');
  await u.irPara(w);
  await T('native-input').evaluate((e) => e.setSelectionRange(0, 0));
  await u.ate('cursor depois da sentinela', () => T('native-input').evaluate((e) => [e.selectionStart, e.selectionEnd]), [1, 1]);
  await p.keyboard.press('Backspace');
  assert.equal((await u.letras(w.cels)).slice(0, 3), '...');
});

teste('computador: pistas ao lado levam à palavra e a visão geral não tira o foco', async () => {
  const u = await novaTela({ largura: 1280, altura: 620, toque: false });
  try {
    const { p, T } = u;
    const q = maiores[0];
    await p.goto(URL_APP);
    await T(`puzzle-card-${q.id}`).click();
    const w = q.palavras.filter((x) => x.dir === 'v').at(-1);
    await T(`side-clue-v-${w.n}`).click();
    assert.deepEqual([await u.rotulo(), await u.ativa(), await u.foco()], [`${w.n}V`, w.cels[0], 'native-input']);
    const lado = () => p.locator('.ativa').evaluate((e) => e.offsetWidth);
    const d = diretas.at(-1);
    await T('back-btn').click();
    await T(`puzzle-card-${d.id}`).click();
    const antes = await lado();
    await T('zoom-btn').click();
    assert.notEqual(await lado(), antes);
    assert.equal(await u.foco(), 'native-input', 'com mouse não há teclado a esconder');
    await p.keyboard.press(d.palavras[0].r[0]);
    assert.equal(await p.locator('.letra').count(), 1);
    await T('zoom-btn').click();
    assert.equal(await lado(), antes);
    // Janela estreita com mouse: a visão geral encolhe a grade e o foco fica.
    await p.setViewportSize({ width: 320, height: 620 });
    await T('back-btn').click();
    await T(`puzzle-card-${maiores.at(-1).id}`).click();
    const cheio = await lado();
    await T('zoom-btn').click();
    assert.ok((await lado()) < cheio);
    assert.equal(await u.foco(), 'native-input');
    assert.deepEqual(u.problemas, []);
  } finally {
    await u.ctx.close();
  }
});

teste('janela sem foco para o relógio, e ele retoma quando ela volta', async (u) => {
  await u.abrir(1);
  await u.ate('anda', async () => (await u.segundos()) >= 1, true);
  await u.p.evaluate(() => dispatchEvent(new Event('blur')));
  const parado = await u.segundos();
  await u.p.waitForTimeout(1400);
  assert.equal(await u.segundos(), parado);
  await u.p.evaluate(() => dispatchEvent(new Event('focus')));
  await u.ate('retoma', async () => (await u.segundos()) > parado, true);
});

teste('fechar a página salva o tempo até o último instante', async (u) => {
  await u.abrir(1);
  await u.ate('anda', async () => (await u.segundos()) >= 2, true);
  const guardado = () => u.p.evaluate(() => JSON.parse(localStorage['entrelinhas:v1:quadro:1'] ?? '{"ms":0}').ms);
  assert.ok((await guardado()) < 1500);
  await u.p.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
  assert.ok((await guardado()) >= 1900);
});

// ---------- lista, estatísticas e compartilhar ----------
teste('filtros que não deixam nada oferecem mostrar todos', async (u) => {
  await u.home();
  await u.toque('filter-status-done');
  await u.p.getByRole('button', { name: 'Mostrar todos' }).tap();
  assert.equal(await u.p.locator('[data-testid^=puzzle-card-]').count(), Q.length);
  assert.equal(await u.T('filter-status-all').getAttribute('aria-pressed'), 'true');
});

/** O mesmo hash que o app guarda com o progresso, refeito aqui. */
const hashDe = (q) => {
  let h = 0x811c9dc5;
  for (const c of q.grade.join('/')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(36);
};
const guardar = (p, chave, valor) => p.evaluate(([k, v]) => localStorage.setItem(`entrelinhas:v1:${k}`, JSON.stringify(v)), [chave, valor]);
const resolvido = (q) => ({ hash: hashDe(q), letras: q.grade.join('').replaceAll('#', '.'), ms: 65_000, verificacoes: 1, revelacoes: 0 });

teste('estatísticas: contam, tiram a média e, com tudo feito, "Próximo" segue a ordem da lista', async (u) => {
  const { p, T } = u;
  await u.home();
  const [a, b] = Q;
  await guardar(p, `quadro:${a.id}`, resolvido(a));
  await u.recarregar();
  await u.toque(`puzzle-card-${a.id}`);
  const dados = () => T('win-modal').locator('dl').first().locator('dd').allTextContents();
  await u.toque('result-btn');
  assert.equal(await T('win-time').textContent(), '1:05');
  assert.equal(await T('win-help').textContent(), '1 verificação e 0 revelações');
  assert.deepEqual(await dados(), [`0/${Q.length}`, '-', '0'], 'progresso sem recorde não inventa média');
  await guardar(p, 'recordes', Object.fromEntries(Q.map((q, i) => [q.id, { hash: hashDe(q), ms: i ? 60_000 : 60_000 + 10_000 * Q.length, melhor: 60_000, semAjuda: i < 3 }])));
  await u.home();
  await u.toque(`puzzle-card-${a.id}`);
  await u.toque('result-btn');
  assert.deepEqual(await dados(), [`${Q.length}/${Q.length}`, '1:10', '3']);
  await u.toque('win-next');
  await u.ate('rota', () => p.url().split('#')[1], `/quadro/${b.id}`);
  await T('win-modal').waitFor({ state: 'detached' });
  await u.toque('back-btn');
  await T(`puzzle-card-${a.id}`).waitFor();
});

teste('compartilhar: painel do aparelho, desistência, painel com defeito, cópia recusada e nenhum jeito', async (u) => {
  const { p, T } = u;
  await p.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: async (d) => {
      window.enviados = [...(window.enviados ?? []), d.text];
      if (window.modo === 'desiste') throw new DOMException('', 'AbortError');
      if (window.modo) throw new Error('painel quebrado');
    } });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => {
      if (window.modo !== 'quebrado') throw new DOMException('', 'NotAllowedError');
      window.copiado = t;
    } } });
    document.execCommand = (c) => {
      if (window.modo === 'nada') return false;
      if (window.modo === 'estoura') throw new Error('sem execCommand');
      window.antigo = [c, document.activeElement.value, !!document.activeElement.closest('[role=dialog]')];
      return true;
    };
  });
  await u.home();
  const q = Q[0];
  await guardar(p, `quadro:${q.id}`, resolvido(q));
  await u.recarregar();
  await u.toque(`puzzle-card-${q.id}`);
  await u.toque('result-btn');
  const tentar = async (modo, espera) => {
    await p.evaluate((m) => (window.modo = m), modo);
    await u.toque('win-share');
    await u.ate(modo || 'painel', () => T('win-share').textContent(), espera);
  };
  await tentar('', 'Compartilhado!');
  const texto = (await p.evaluate(() => window.enviados))[0];
  assert.equal(texto, `Entrelinhas nº ${q.id}: ${q.titulo}\nFácil, ${q.larg}×${q.alt}, em 1:05\n1 verificação e 0 revelações\n${URL_APP}`);
  await tentar('desiste', 'Compartilhar');
  await tentar('quebrado', 'Resultado copiado!');
  assert.equal(await p.evaluate(() => window.copiado), texto);
  await tentar('desiste', 'Compartilhar');
  await tentar('recusada', 'Resultado copiado!');
  assert.deepEqual(await p.evaluate(() => window.antigo), ['copy', texto, true], 'cópia antiga, de dentro da janela');
  assert.equal(await u.foco(), 'win-share', 'o foco volta ao botão');
  await tentar('nada', 'Não deu para copiar');
  await tentar('', 'Compartilhado!');
  await tentar('estoura', 'Não deu para copiar');
  assert.equal(await p.locator('textarea').count(), 0);
});

// ---------- tela e tema ----------
teste('tema: escolher o mesmo do aparelho volta a acompanhá-lo', async (u) => {
  const { p } = u;
  await u.home();
  const tema = () => p.evaluate(() => [document.documentElement.dataset.tema, JSON.parse(localStorage['entrelinhas:v1:tema'] ?? 'null'), document.querySelector('meta[name=theme-color]').content]);
  await u.toque('theme-btn');
  assert.deepEqual(await tema(), ['escuro', 'escuro', '#141513']);
  await p.emulateMedia({ colorScheme: 'dark' });
  await u.toque('theme-btn');
  assert.deepEqual(await tema(), ['claro', 'claro', '#ffffff']);
  await u.toque('theme-btn');
  assert.deepEqual(await tema(), ['escuro', null, '#141513'], 'igual ao aparelho: não fica preso');
  await p.emulateMedia({ colorScheme: 'light' });
  await u.ate('acompanha', tema, ['claro', null, '#ffffff']);
});

teste('tela: zoom de pinça não encolhe o jogo, e sem visualViewport vale a altura da janela', async (u) => {
  const { p, cdp } = u;
  const medidas = () => p.evaluate(() => ['--tela-altura', '--tela-topo'].map((v) => parseFloat(document.documentElement.style.getPropertyValue(v))));
  await u.abrir(1);
  const [altura] = await medidas();
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  await u.ate('ampliou', () => p.evaluate(() => visualViewport.scale), 2);
  await p.waitForTimeout(100);
  const [ampliada, topo] = await medidas();
  assert.ok(Math.abs(ampliada - altura) <= 2, `${altura} virou ${ampliada}`);
  assert.equal(topo, 0);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await p.addInitScript(() => Object.defineProperty(window, 'visualViewport', { value: undefined }));
  await u.recarregar();
  await u.T('grid').waitFor();
  assert.deepEqual(await medidas(), [640, 0]);
  await p.setViewportSize({ width: 360, height: 400 });
  await u.ate('teclado abriu', medidas, [400, 0]);
  assert.equal(await p.evaluate(() => document.documentElement.classList.contains('teclado-aberto')), true);
});

teste('direta deitada com teclado: a célula ativa fica à vista mesmo sem caber a casa toda', async (u) => {
  const { p } = u;
  await p.setViewportSize({ width: 740, height: 360 });
  const q = diretas[0];
  await u.abrir(q.id);
  await p.setViewportSize({ width: 740, height: 215 });
  await p.waitForTimeout(100);
  assert.deepEqual(await p.evaluate(PERCORRER, { n: q.palavras.length, casa: false }), []);
});

teste('pista muito comprida diminui a letra e segue legível até o fim', async (u) => {
  const { p, T } = u;
  const original = quadro(1).palavras[0].pista;
  const longa = `${'Pista bem comprida para um dia de muita inspiração, '.repeat(2)}e fim`.slice(0, 120);
  await p.route('**/assets/*.js', async (r) => {
    const resposta = await r.fetch();
    await r.fulfill({ response: resposta, body: (await resposta.text()).replaceAll(original, longa) });
  });
  await u.abrir(1);
  const e = T('clue-text');
  assert.match(await e.textContent(), new RegExp(`${longa}$`));
  assert.deepEqual(await e.evaluate((x) => [getComputedStyle(x).fontSize, x.scrollHeight - x.clientHeight > 1]), ['13px', false]);
});

teste('direta: letra errada aparece riscada também na barra; tocar no vão da tira não anda', async (u) => {
  const { p, T } = u;
  const q = diretas[0];
  await u.abrir(q.id);
  const w = q.palavras[0];
  await p.keyboard.press(outraLetra(w.r[0]));
  await u.auxilio('check-word');
  assert.deepEqual(await T('word-strip').locator('span').evaluateAll((s) => s.map((x) => x.classList.contains('text-erro'))), w.cels.map((_, i) => i === 0));
  const antes = await u.ativa();
  await T('word-strip').evaluate((e) => e.click());
  assert.deepEqual(await u.ativa(), antes);
});

teste('voltar que o navegador ignora não deixa o botão morto', async (u) => {
  const { p, T } = u;
  await u.home();
  await u.toque('puzzle-card-1');
  await p.evaluate(() => (history.back = () => { delete history.back; }));
  await u.toque('back-btn');
  await p.waitForTimeout(600);
  assert.equal(await T('grid').count(), 1);
  await u.toque('back-btn');
  await T('puzzle-card-1').waitFor();
});

// ---------- instalação e atualização ----------
teste('PWA: o convite de instalar aparece só na nossa tela, uma vez, e some depois de instalado', async (u) => {
  const { p } = u;
  await u.home();
  const convidar = () => p.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = async () => (window.pedidos = (window.pedidos ?? 0) + 1);
    dispatchEvent(e);
    return e.defaultPrevented;
  });
  const botao = p.getByRole('button', { name: 'Instalar o app' });
  assert.equal(await botao.count(), 0);
  assert.equal(await convidar(), true, 'segura o aviso do navegador');
  await botao.tap();
  assert.equal(await p.evaluate(() => window.pedidos), 1);
  assert.equal(await botao.count(), 0);
  await convidar();
  await botao.waitFor();
  await p.evaluate(() => dispatchEvent(new Event('appinstalled')));
  await botao.waitFor({ state: 'detached' });
});

teste('PWA: versão nova espera a partida acabar, entra na lista e limpa o cache velho', async (u) => {
  const pasta = mkdtempSync(join(tmpdir(), 'entrelinhas-e2e-'));
  cpSync(copia, pasta, { recursive: true });
  const { proc: servidor, url } = await servir(pasta);
  try {
    const { p, T } = u;
    const caches_ = () => p.evaluate(() => caches.keys());
    const esconder = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.goto(url);
    await u.ate('SW no controle', () => p.evaluate(() => navigator.serviceWorker.controller?.state), 'activated');
    const [velho] = await caches_();
    await u.toque('puzzle-card-1');
    await p.keyboard.press('q');
    await p.evaluate(() => (window.mesmaPagina = true));
    const sw = readFileSync(join(pasta, 'sw.js'), 'utf8');
    const versao = velho.replace('entrelinhas-', '');
    writeFileSync(join(pasta, 'sw.js'), sw.replace(versao, 'versaonova'));
    writeFileSync(join(pasta, 'index.html'), readFileSync(join(pasta, 'index.html'), 'utf8').replace('<body>', '<body data-versao="nova">'));
    await esconder();
    await u.ate('baixou e espera', () => p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).waiting?.state), 'installed', 8000);
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => window.mesmaPagina), true, 'não recarrega no meio da partida');
    assert.equal(await p.locator('.letra').count(), 1);
    await u.toque('back-btn');
    await p.locator('body[data-versao=nova]').waitFor();
    await T('puzzle-card-1').waitFor();
    assert.equal(await T('puzzle-card-1').getAttribute('data-status'), 'andamento', 'o progresso atravessa a troca');
    await u.ate('só o cache novo', caches_, ['entrelinhas-versaonova']);
    // Servidor fora do ar: procurar versão nova falha calado, e o app segue abrindo.
    servidor.kill();
    await u.ate('servidor caiu', () => fetch(url).then(() => 'de pé', () => 'fora'), 'fora');
    await esconder();
    await p.waitForTimeout(300);
    await u.recarregar();
    await T('puzzle-card-1').waitFor();
    for (const x of u.problemas.splice(0)) assert.match(x, /ERR_CONNECTION_REFUSED|sw\.js/);
  } finally {
    servidor.kill();
    rmSync(pasta, { recursive: true, force: true });
  }
});

for (const [nome, preparar, avisos] of [
  ['não existe (http na rede local)', () => delete Navigator.prototype.serviceWorker, 0],
  ['não devolve registro', () => (ServiceWorkerContainer.prototype.register = async () => undefined), 0],
  ['é recusado', () => (ServiceWorkerContainer.prototype.register = async () => { throw new Error('recusado'); }), 1],
])
  teste(`PWA: joga normalmente quando o service worker ${nome}`, async (u) => {
    await u.p.addInitScript(preparar);
    await u.abrir(1);
    await u.resolver(quadro(1));
    await u.T('win-modal').waitFor();
    assert.equal(u.problemas.length, avisos);
    assert.ok(u.problemas.every((x) => /Service worker indisponível/.test(x)));
    u.problemas.length = 0;
  });

// ---------- duelo: casos de borda ----------
const jogador = (nome, marcas, id) => ({ nome, marcas, ...(id && { id }) });
const guardado = (marcas, rivais, mais = {}) => ({ quando: 1, marcas, inicio: null, rivais, id: 'eueu', aceito: true, criador: true, ...mais });

teste('duelo: a lista diz a situação de cada um, e o placar geral mostra cinco e depois todos', async (u) => {
  const { p, T } = u;
  await u.home();
  const r = (nome, ...marcas) => jogador(nome, marcas);
  const casos = {
    m201gaaa: [guardado([null], [r('ana', null)], { aceito: false }), 'Convite por aceitar'],
    m202gaaa: [guardado([null], []), 'Não começou'],
    m20304gaaa: [guardado([100, null], []), 'Em andamento'],
    m205gaaa: [guardado([null], [], { inicio: 1 }), 'Em andamento'],
    m206gaaa: [guardado([100], []), 'Esperando gente'],
    m207gaaa: [guardado([100], [r('bia', null)]), 'Rival ainda jogando'],
    m208gaaa: [guardado([100], [r('caio', 100)], { quando: 8 }), 'Empate'],
    m209gaaa: [guardado([100], [r('caio', 100)], { quando: 9 }), 'Empate'],
    m210gaaa: [guardado([100], [r('dora', 100)], { quando: 7 }), 'Empate'],
    m211gaaa: [guardado([100], [r('edu', 200)], { quando: 6 }), 'Você venceu'],
    m212gaaa: [guardado([300], [r('fabi', 200)], { quando: 5 }), 'Fabi venceu'],
    m213gaaa: [guardado([300], [r('gil', 200)], { quando: 4 }), 'Gil venceu'],
    m214gaaa: [guardado([300], [r('hugo', 200)], { quando: 3 }), 'Hugo venceu'],
    // Direta que esta versão não conhece: some da lista em vez de quebrar.
    m299gaaa: [guardado([null], []), null],
  };
  await guardar(p, 'duelos', Object.fromEntries(Object.entries(casos).map(([c, [d]]) => [c, d])));
  await u.toque('duel-btn');
  for (const [codigo, [, situacao]] of Object.entries(casos)) {
    if (situacao === null) assert.equal(await T(`duel-item-${codigo}`).count(), 0);
    else assert.ok((await T(`duel-item-${codigo}`).textContent()).endsWith(situacao), `${codigo}: ${await T(`duel-item-${codigo}`).textContent()}`);
  }
  const rivais = () => T('rivals').locator('li').allInnerTexts().then((x) => x.map((t) => t.replace(/\s+/g, ' ')));
  const cinco = ['Você contra Caio 0 x 0 (2 empates)', 'Você contra Dora 0 x 0 (1 empate)', 'Você contra Edu 1 x 0', 'Você contra Fabi 0 x 1', 'Você contra Gil 0 x 1'];
  assert.deepEqual(await rivais(), cinco);
  await u.toque('rivals-all');
  assert.deepEqual(await rivais(), [...cinco, 'Você contra Hugo 0 x 1']);
  assert.equal(await T('rivals-all').count(), 0);
  await u.toque('duel-item-m208gaaa');
  assert.equal(await T('duel-screen').locator('h1').textContent(), 'Empate!');
  assert.equal(await T('duel-overall').textContent(), 'Placar geral: você 0 x 0 Caio, 2 empates');
});

teste('duelo: sem dica avisa ao criar; empate em vitórias se decide no tempo; em trio mostra a parcial', async (u) => {
  const { p, T } = u;
  await u.home();
  await u.toque('duel-btn');
  await u.toque('duel-hint-0');
  await T('duel-screen').getByText('Ninguém pode pedir dica.').waitFor();
  await guardar(p, 'duelos', {
    m20102gaaa: guardado([1000, 5000], [jogador('ana', [2000, 1000], 'anaa')]),
    m301gaaa: guardado([1000], [jogador('ana', [2000], 'anaa')]),
    m302gaaa: guardado([3000], [jogador('ana', [2000], 'anaa')]),
    m303gaaa: guardado([3000], [jogador('ana', [null], 'anaa')]),
  });
  const ver = async (codigo) => {
    await p.goto('about:blank');
    await p.goto(`${URL_APP}#duelo-${codigo}`);
    return [await T('duel-screen').locator('h1').textContent(), await T('duel-status').textContent()];
  };
  assert.deepEqual(await ver('m20102gaaa'), ['Ana venceu', 'Vitórias iguais: decidiu a soma dos tempos.']);
  assert.deepEqual(await ver('m301gaaa'), ['Duelo', 'Falta gente entrar. Por enquanto, você está na frente.']);
  assert.deepEqual(await ver('m302gaaa'), ['Duelo', 'Falta gente entrar. Por enquanto, Ana está na frente.']);
  assert.deepEqual(await ver('m303gaaa'), ['Duelo', 'Você terminou. Mande seus tempos e peça os dos outros.']);
});

teste('duelo: fechou depois da última letra da segunda direta, e só ela ganha o tempo', async (u) => {
  const { p, T } = u;
  await u.home();
  const q = diretasDuelo[1];
  await guardar(p, 'duelos', { m2010203gaaa: guardado([4000, null, null], [], { inicio: Date.now() - 90_000 }) });
  await guardar(p, `quadro:${q.id}`, { ...resolvido(q), ms: 7000 });
  await p.goto(`${URL_APP}#duelo-m2010203gaaa`);
  assert.deepEqual(await T('duel-table').locator('tbody td').allInnerTexts(), ['0:04', '0:07', '-']);
  await T('duel-play').getByText('Começar a direta 3').waitFor();
});

teste('duelo: link antigo com o meu próprio tempo não vira rival; com o tempo de outra pessoa, vira', async (u) => {
  const { p, T } = u;
  await u.home();
  await guardar(p, 'nome', 'ana');
  await guardar(p, 'duelos', { '010203': guardado([12_340, null, null], []) });
  const conferir = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1296, 7).toString(36).padStart(2, '0');
  const link = (corpo) => `${URL_APP}#duelo-${corpo}-${conferir(corpo)}`;
  await p.goto(link(`010203-ana-${(123).toString(36)}-0-0`));
  await T('duel-table').waitFor();
  assert.equal(await T('duel-person-0').count(), 0);
  await p.goto(link(`010203-ana-${(99).toString(36)}-0-0`));
  await T('duel-person-0').getByText('fez 1 de 3').waitFor();
});

teste('duelo: mandar o convite pelo painel, desistir dele e não ter como copiar', async (u) => {
  const { p, T } = u;
  await p.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: async () => { if (window.desiste) throw new DOMException('', 'AbortError'); } });
  });
  await p.goto(`${URL_APP}#duelo-m201gabc`);
  await T('duel-name').fill('Ana');
  await u.toque('duel-accept');
  await p.evaluate(() => (window.desiste = true));
  await u.toque('duel-reply');
  await p.waitForTimeout(150);
  assert.equal(await T('duel-warn').count(), 1, 'desistiu de mandar: o aviso continua');
  assert.equal(await T('duel-notice').textContent(), '');
  await p.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    document.execCommand = () => false;
    window.matchMedia = () => ({ matches: false });
  });
  await u.toque('duel-reply');
  await T('duel-notice').getByText(/^Copie daqui: http.*#duelo-m201gabc-ana-/).waitFor();
  assert.equal(await T('duel-warn').count(), 1);
  // Abrir o WhatsApp vale como ter avisado.
  await T('duel-whats').evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await u.toque('duel-whats');
  await T('duel-play').waitFor();
});

teste('duelo: aviso da dica some em 2 s e toma o lugar do aviso de erro', async (u) => {
  const { p, T } = u;
  await p.goto(`${URL_APP}#duelo-m201gabc`);
  await T('duel-name').fill('Ana');
  await u.toque('duel-accept');
  await u.toque('duel-later');
  await u.toque('duel-play');
  await T('grid').waitFor();
  const q = diretasDuelo[0];
  const cels = [...new Map(q.palavras.flatMap((x) => x.cels.map((c) => [`${c}`, c]))).values()];
  const ruins = cels.slice(-2);
  for (const c of cels) {
    await T(`cell-${c[0]}-${c[1]}`).evaluate((e) => e.click());
    await p.keyboard.press(ruins.includes(c) ? outraLetra(q.sol(...c)) : q.sol(...c));
  }
  await T('toast').getByText(/^2 letras erradas/).waitFor();
  await T(`cell-${ruins[0][0]}-${ruins[0][1]}`).evaluate((e) => e.click());
  await u.toque('hint-btn');
  await u.toque('hint-cell');
  await T('toast').getByText(/^1 letra errada/).waitFor();
  await T(`cell-${cels[0][0]}-${cels[0][1]}`).evaluate((e) => e.click());
  await u.toque('hint-btn');
  await u.toque('hint-cell');
  await T('toast').getByText('Dica: +0:20').waitFor();
  await T('toast').waitFor({ state: 'detached', timeout: 2800 });
});

teste('duelo: a outra aba termina a direta no instante em que esta pede dica, e nada se perde', async (u) => {
  const { p, T } = u;
  await p.goto(`${URL_APP}#duelo-m201gabc`);
  await T('duel-name').fill('Ana');
  await u.toque('duel-accept');
  await u.toque('duel-later');
  await u.toque('duel-play');
  await u.toque('hint-btn');
  await T('hint-cell').evaluate((b) => {
    const k = 'entrelinhas:v1:duelos';
    const d = JSON.parse(localStorage[k]);
    Object.assign(d.m201gabc, { marcas: [4200], inicio: null });
    localStorage[k] = JSON.stringify(d);
    dispatchEvent(new StorageEvent('storage', { key: k }));
    b.click();
  });
  await T('duel-table').waitFor();
  assert.deepEqual(await T('duel-table').locator('tbody td').allInnerTexts(), ['0:04']);
});

teste('duelo: tecla apertada no instante em que a direta fecha não quebra a tela', async (u) => {
  const { p, T } = u;
  await p.goto(`${URL_APP}#duelo-m201gabc`);
  await T('duel-name').fill('Ana');
  await u.toque('duel-accept');
  await u.toque('duel-later');
  await u.toque('duel-play');
  await T('grid').waitFor();
  await p.evaluate(() => new MutationObserver((_, o) => {
    if (document.querySelector('.tela-jogo')) return;
    o.disconnect();
    for (const key of ['ArrowRight', 'a']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    window.apertou = true;
  }).observe(document.getElementById('root'), { childList: true, subtree: true }));
  await u.resolver(diretasDuelo[0]);
  await T('duel-table').waitFor();
  assert.equal(await p.evaluate(() => window.apertou), true);
});

teste('diária: resultado perdido, mas grade completa, ainda aparece como feita', async (u) => {
  const { p, T } = u;
  await p.clock.install({ time: new Date('2027-01-05T12:00:00-03:00') });
  await u.home();
  await u.toque('daily-btn');
  await u.resolver(diarias[4]);
  await T('win-modal').waitFor();
  await p.evaluate(() => localStorage.removeItem('entrelinhas:v1:diarias'));
  await u.home();
  assert.deepEqual(await cartaoDia(u), ['2027-01-05', 'concluido']);
  assert.match(await T('daily-done').textContent(), /^Feita em \d+:\d\d/);
  assert.equal(await T('daily-streak').count(), 0);
});

// ---------- execução ----------
const PARALELOS = 3;
let falhas = 0;
let rodados = 0;
const fila = testes.filter(({ nome }, i) => i % partes === parte - 1 && (!filtro || new RegExp(filtro, 'i').test(nome)))
  // Os mais demorados primeiro, para os três terminarem juntos.
  .sort((a, b) => Number(/^(quadros|teclado)/.test(b.nome)) - Number(/^(quadros|teclado)/.test(a.nome)));

async function rodar({ nome, corpo }) {
  rodados++;
  const t0 = Date.now();
  let u;
  try {
    u = await novaTela();
    await corpo(u);
    assert.deepEqual(u.problemas, [], 'mensagens no console');
    console.log(`ok     ${nome} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    falhas++;
    if (u) await fotografar([u.ctx], nome);
    console.log(`FALHA  ${nome}\n       ${String(e.message).split('\n').slice(0, 14).join('\n       ')}`);
    if (u?.problemas.length) console.log(`       console: ${u.problemas.slice(0, 5).join(' | ')}`);
  } finally {
    await u?.ctx.close();
  }
}
const inicio = Date.now();
await Promise.all(Array.from({ length: PARALELOS }, async () => {
  for (let t; (t = fila.shift()); ) await rodar(t);
}));

if (fotos) {
  mkdirSync(fotos, { recursive: true });
  // As fotos são para olho humano: bastam os quadros mais novos. Os testes acima cobrem todos.
  const alvos = [Q.find((q) => q.larg === 5 && q.alt === 5)?.id ?? 1, ...maiores.slice(-5).map((q) => q.id), ...diretas.slice(-5).map((q) => q.id)];
  await Promise.all([[360, 640, 'light'], [360, 640, 'dark'], [412, 915, 'light'], [412, 915, 'dark']].map(async ([largura, altura, tema]) => {
    const u = await novaTela({ largura, altura, tema });
    const tirar = async (nome) => {
      await u.p.waitForTimeout(300);
      await u.p.screenshot({ path: join(fotos, `${largura}-${tema === 'dark' ? 'escuro' : 'claro'}-${nome}.png`) });
    };
    for (const id of alvos) {
      await u.abrir(id);
      await u.resolver(quadro(id), undefined, id > 5 ? 60 : 8);
      await tirar(`quadro-${id}`);
    }
    await u.home();
    await tirar('lista');
    await u.ctx.close();
  }));
}

await navegador.close();
proc.kill();
gravarCobertura('e2e');
console.log(`\n${rodados - falhas} de ${rodados} testes passaram em ${((Date.now() - inicio) / 1000).toFixed(0)}s.`);
process.exit(falhas || !rodados ? 1 : 0);
