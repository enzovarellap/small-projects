// O que os workflows usam para publicar, conferir e voltar, contra servidores locais e um `gh` falso que acertam e que erram.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { schnorr } from '@noble/curves/secp256k1';
import { WebSocketServer } from 'ws';
import { diferentes, esperar } from './no-ar.mjs';
import { conferirRelay, recado } from './relays.mjs';

/** Relay local; `tratar` decide a resposta de cada mensagem. */
async function comRelay(tratar, corpo) {
  const s = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise((r) => s.once('listening', r));
  const guardados = [];
  s.on('connection', (ws) => ws.on('message', (m) => tratar(JSON.parse(String(m)), (...r) => ws.send(JSON.stringify(r)), guardados, ws)));
  try {
    return await corpo(`ws://127.0.0.1:${s.address().port}`);
  } finally {
    s.clients.forEach((c) => c.terminate());
    await new Promise((r) => s.close(r));
  }
}
const certo = ([tipo, a, b], responder, guardados) => {
  if (tipo === 'REQ') {
    guardados.filter((e) => b['#t'].includes(e.tags[1][1])).forEach((e) => responder('EVENT', a, e));
    return responder('EOSE', a);
  }
  const bom = a.content === '{"teste":true}';
  if (bom) guardados.push(a);
  responder('OK', a.id, bom, bom ? '' : 'invalid: id');
};

test('recado do teste é assinado de verdade e descartável', () => {
  const [a, b] = [recado(100), recado(100)];
  assert.ok(schnorr.verify(a.sig, a.id, a.pubkey));
  assert.notEqual(a.pubkey, b.pubkey);
  assert.deepEqual(a.tags[2], ['expiration', '700']);
});
test('relay que guarda e devolve passa', async () => {
  assert.equal(await comRelay(certo, conferirRelay), null);
});
for (const [nome, tratar, defeito] of [
  ['recusa por excesso', ([t, a], r) => t === 'EVENT' && r('OK', a.id, false, 'rate-limited: calma'), /^recusou: rate-limited/],
  ['aceita recado adulterado', ([t, a], r) => t === 'EVENT' && r('OK', a.id, true, ''), /adulterado/],
  ['diz que guardou e não guardou', (m, r) => certo(m, r, []), /não devolveu/],
  ['devolve outro', (m, r, g) => (m[0] === 'REQ' ? r('EVENT', m[1], { ...g[0], content: 'x' }) : certo(m, r, g)), /devolveu outro/],
  ['cai no meio', (m, r, g, ws) => ws.terminate(), /caiu no meio/],
  ['fica mudo', () => {}, /sem resposta/],
])
  test(`relay que ${nome} é apontado`, async () => {
    assert.match(await comRelay(tratar, (url) => conferirRelay(url, 700)), defeito);
  });
test('relay fora do ar é apontado', async () => {
  assert.equal(await conferirRelay('ws://127.0.0.1:1'), 'não conecta');
});

test('no ar: aponta o que falta ou difere e espera até ficar igual', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'no-ar-'));
  mkdirSync(join(pasta, 'jogo'));
  writeFileSync(join(pasta, 'index.html'), 'novo');
  writeFileSync(join(pasta, 'jogo/a.js'), 'a');
  let velho = true;
  const srv = createServer((req, res) => {
    const nome = new URL(req.url, 'http://x').pathname.slice('/base/'.length);
    if (velho && nome === 'jogo/a.js') return res.writeHead(404).end();
    res.end(velho ? 'velho' : readFileSync(join(pasta, nome)));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/base/`;
  try {
    assert.deepEqual(await diferentes(url, pasta), ['index.html', 'jogo/a.js']);
    assert.deepEqual(await esperar(url, pasta, 0.1, 50), ['index.html', 'jogo/a.js']);
    setTimeout(() => (velho = false), 150);
    assert.deepEqual(await esperar(url, pasta, 5, 50), []);
    await assert.rejects(diferentes(url, mkdtempSync(join(tmpdir(), 'no-ar-vazio-'))), /vazio/);
  } finally {
    srv.close();
    rmSync(pasta, { recursive: true });
  }
});

/** `gh` de mentira: a release é uma pasta. `falhas` diz quantas vezes cada comando ainda falha. */
const GH = `#!${process.execPath}
const fs = require('node:fs');
const { join, basename } = require('node:path');
const casa = process.env.CASA;
const a = process.argv.slice(2);
const comando = a[0] === 'api' ? 'api' : a[1];
fs.appendFileSync(join(casa, 'chamadas'), comando + '\\n');
const falhas = JSON.parse(fs.readFileSync(join(casa, 'falhas'), 'utf8'));
if (falhas[comando] > 0) {
  falhas[comando]--;
  fs.writeFileSync(join(casa, 'falhas'), JSON.stringify(falhas));
  console.log('site-99999999T999999Z-lixo.tgz');
  console.error('HTTP 502');
  process.exit(1);
}
const release = join(casa, 'release');
const op = (n) => a[a.indexOf(n) + 1];
if (comando === 'api') {
  const nomes = !fs.existsSync(release) ? [] : op('--jq').includes('.assets') ? fs.readdirSync(release).reverse() : ['site-no-ar'];
  nomes.concat(op('--jq').includes('.assets') ? [] : ['v1']).forEach((n) => console.log(n));
} else if (comando === 'create') fs.mkdirSync(release);
else if (comando === 'upload') fs.copyFileSync(a[3], join(release, basename(a[3])));
else if (comando === 'download') fs.copyFileSync(join(release, op('--pattern')), join(op('--dir'), op('--pattern')));
else if (comando === 'delete-asset') fs.rmSync(join(release, a[3]));
else process.exit(2);
`;
function comGh(corpo) {
  const casa = mkdtempSync(join(tmpdir(), 'guardadas-'));
  const release = join(casa, 'release');
  mkdirSync(join(casa, 'bin'));
  writeFileSync(join(casa, 'bin/gh'), GH, { mode: 0o755 });
  const rodar = (falhas, ...args) => {
    writeFileSync(join(casa, 'falhas'), JSON.stringify(falhas));
    writeFileSync(join(casa, 'chamadas'), '');
    const r = spawnSync('bash', [fileURLToPath(new URL('guardadas.sh', import.meta.url)), ...args], {
      encoding: 'utf8', env: { ...process.env, PATH: `${join(casa, 'bin')}${delimiter}${process.env.PATH}`, CASA: casa, GH_REPO: 'dono/repo', GITHUB_SHA: 'abcdef1234567', PAUSA: '0' },
    });
    return { codigo: r.status, saida: r.stdout, chamadas: readFileSync(join(casa, 'chamadas'), 'utf8').trim().split('\n') };
  };
  /** Um pacote guardado com este nome. */
  const pacote = (nome, texto) => {
    const pasta = mkdtempSync(join(casa, 'pacote-'));
    writeFileSync(join(pasta, 'index.html'), texto);
    mkdirSync(release, { recursive: true });
    assert.equal(spawnSync('tar', ['-czf', join(release, nome), '-C', pasta, '.']).status, 0);
    return pasta;
  };
  try {
    return corpo({ casa, release, rodar, pacote });
  } finally {
    rmSync(casa, { recursive: true });
  }
}
test('guardar cria a release, põe a hora no nome, tenta de novo quando a API falha e deixa só três', () => {
  comGh(({ casa, release, rodar, pacote }) => {
    const site = join(casa, 'site');
    mkdirSync(site);
    writeFileSync(join(site, 'index.html'), 'novo');
    const r = rodar({ api: 1, create: 1, upload: 4 }, 'guardar', site);
    assert.equal(r.codigo, 0, r.saida);
    const [nova] = readdirSync(release);
    assert.match(nova, /^site-20\d{6}T\d{6}Z-abcdef1\.tgz$/);
    ['site-20200101T000000Z-a.tgz', 'site-20200103T000000Z-c.tgz', 'site-20200102T000000Z-b.tgz'].forEach((n) => pacote(n, n));
    rmSync(join(release, nova));
    assert.equal(rodar({}, 'guardar', site).codigo, 0);
    const ficou = readdirSync(release).sort();
    assert.deepEqual(ficou.slice(0, 2), ['site-20200102T000000Z-b.tgz', 'site-20200103T000000Z-c.tgz']);
    assert.equal(ficou.length, 3);
    // Não deu para guardar: falha, e nenhuma antiga some.
    const ruim = rodar({ upload: 5 }, 'guardar', site);
    assert.equal(ruim.codigo, 1);
    assert.ok(!ruim.chamadas.includes('delete-asset'));
    assert.deepEqual(readdirSync(release).sort(), ficou);
    // Guardou, mas não apagou a antiga: avisa e segue.
    pacote('site-20200101T000000Z-a.tgz', 'a');
    const sobra = rodar({ 'delete-asset': 9 }, 'guardar', site);
    assert.equal(sobra.codigo, 0);
    assert.match(sobra.saida, /::warning::Não deu para apagar site-20200101/);
  });
});
test('baixar pega a guardada por último, mesmo com falhas passageiras', () => {
  comGh(({ casa, rodar, pacote }) => {
    // A de nome menor no commit foi guardada depois: rodada antiga que alguém rodou de novo.
    pacote('site-20270102T000000Z-aaaaaaa.tgz', 'boa');
    pacote('site-20270101T235959Z-fffffff.tgz', 'velha');
    const r = rodar({ api: 4, download: 4 }, 'baixar', join(casa, 'volta'));
    assert.equal(r.codigo, 0, r.saida);
    assert.equal(readFileSync(join(casa, 'volta/index.html'), 'utf8'), 'boa');
    assert.deepEqual(r.chamadas, [...Array(5).fill('api'), ...Array(5).fill('download')]);
  });
});
test('baixar separa API fora do ar, lista vazia e anexo estragado', () => {
  comGh(({ casa, release, rodar, pacote }) => {
    const volta = join(casa, 'volta');
    const conferir = (falhas, chamadas, mensagem) => {
      const r = rodar(falhas, 'baixar', volta);
      assert.equal(r.codigo, 1);
      assert.match(r.saida, mensagem);
      assert.deepEqual(r.chamadas, chamadas);
      assert.ok(!existsSync(volta));
    };
    conferir({}, ['api'], /::error::Não há versão boa guardada/);
    conferir({ api: 5 }, Array(5).fill('api'), /::error::A API do GitHub falhou 5 vezes/);
    pacote('site-20270101T000000Z-aaaaaaa.tgz', 'boa');
    conferir({ download: 5 }, ['api', ...Array(5).fill('download')], /::error::Não deu para baixar site-20270101/);
    writeFileSync(join(release, 'site-20270102T000000Z-bbbbbbb.tgz'), 'cortado');
    conferir({}, ['api', ...Array(5).fill('download')], /::error::Não deu para baixar site-20270102/);
  });
});
