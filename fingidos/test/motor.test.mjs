import test from 'node:test';
import assert from 'node:assert/strict';
import { criar, enviar, vencedor, problemaCfg, LIMITES, cfgPadrao } from '../src/motor.js';
import { GRAFOS } from '../src/grafo.js';
import { PAPEIS, PALAVRAS } from '../src/dados.js';
import * as M from '../src/motor.js';

// ---------- grafo ----------
for (const [nome, g] of Object.entries(GRAFOS)) {
  test(`grafo ${nome}: toda aresta liga nós reais e usa funções reais`, () => {
    for (const a of g.arestas) {
      assert.ok(g.nos[a.de] && g.nos[a.para], `${a.de}->${a.para}`);
      if (a.se) assert.equal(typeof M._interno.GUARDAS[a.se], 'function', a.se);
      if (a.faz) assert.equal(typeof M._interno.FAZ[a.faz], 'function', a.faz);
      if (a.valida) assert.equal(typeof M._interno.VALIDAS[a.valida], 'function', a.valida);
    }
  });
  test(`grafo ${nome}: todo nó é alcançável e chega ao fim`, () => {
    const alcance = (ini, viz) => { const v = new Set(ini), f = [...ini]; while (f.length) for (const x of viz(f.pop())) if (!v.has(x)) { v.add(x); f.push(x); } return v; };
    const ida = alcance([g.inicio], (n) => g.arestas.filter((a) => a.de === n).map((a) => a.para));
    const volta = alcance(g.fim, (n) => g.arestas.filter((a) => a.para === n).map((a) => a.de));
    for (const n of Object.keys(g.nos)) { assert.ok(ida.has(n), `inalcançável: ${n}`); assert.ok(volta.has(n), `beco: ${n}`); }
  });
  test(`grafo ${nome}: SEGREDO. Entre uma tela privada e outra pessoa há sempre uma cobertura`, () => {
    const tipo = (n) => g.nos[n].tipo;
    // sai do nó privado, atravessa nós de sistema, e vê onde cai
    const quedas = (n) => g.arestas.filter((a) => a.de === n).flatMap((a) => tipo(a.para) === 'sistema' ? quedas(a.para) : [a.para]);
    for (const n of Object.keys(g.nos)) if (tipo(n) === 'privado') {
      assert.ok(g.arestas.some((a) => a.de === n && a.evento === 'COBRIR' && tipo(a.para) === 'cobertura'), `${n} sem COBRIR`);
      for (const d of quedas(n)) assert.ok(tipo(d) !== 'publico' || (n === 'bilhete' && d === 'debate'), `${n} cai em ${d}`);
    }
    for (const a of g.arestas) if (tipo(a.para) === 'privado') assert.ok(['cobertura', 'privado'].includes(tipo(a.de)), `${a.de}->${a.para}`);
  });
}

// ---------- noite ----------
// Monta uma mesa com papéis fixos. spec: 'medico', 'faxineiro', 'medico!' (louco), 'policia*' (impostor)
function mesa(spec, extra = {}) {
  const s = criar('noite', spec.map((_, i) => 'ABCDEFGHIJKL'[i]), { impostores: 1, neutros: 0, louco: 'nunca', noiteCalma: false }, 7);
  spec.forEach((x, i) => {
    const papel = x.replace(/[!*]/g, '');
    Object.assign(s.jogadores[i], { papel, time: x.endsWith('*') ? 'impostor' : PAPEIS[papel].time, louco: x.endsWith('!'), usos: PAPEIS[papel].usos ?? null });
  });
  return Object.assign(s, extra);
}
// jogadas: {id: [poder, mira|palpite]}
function noite(s, jogadas) {
  const vai = (e, d) => { const r = enviar(s, e, d); assert.equal(r.erro, null, r.erro); s = r.estado; };
  while (s.no === 'passar') {
    const [poder = null, mira = null] = jogadas[s.vez] || [];
    vai('REVELAR'); vai('SEGUIR'); vai('ESCOLHER', { alvo: poder });
    vai('ESCOLHER', typeof mira === 'string' ? { palpite: mira } : { alvo: mira });
  }
  assert.equal(s.no, 'mesa');
  return s;
}
const N = (s, i) => (s.notas[i] || []).join(' ');

test('impostor mata e médico salva', () => {
  const base = ['medico', 'faxineiro', 'vigia', 'rastreador', 'policia'];
  let s = noite(mesa(base), { 1: [null, 2] });
  assert.equal(s.jogadores[2].vivo, false);
  s = noite(mesa(base), { 0: [2], 1: [null, 2] });
  assert.equal(s.jogadores[2].vivo, true);
  assert.match(N(s, 0), /salvou/);
});
test('médico Louco não salva', () => {
  const s = noite(mesa(['medico!', 'faxineiro', 'vigia', 'rastreador', 'policia']), { 0: [2], 1: [null, 2] });
  assert.equal(s.jogadores[2].vivo, false);
  assert.match(N(s, 0), /não adiantou/);
});
test('polícia trancando o impostor impede a morte', () => {
  const s = noite(mesa(['policia', 'faxineiro', 'vigia', 'medico', 'rastreador']), { 0: [1], 1: [null, 2] });
  assert.ok(s.jogadores[2].vivo); assert.match(N(s, 1), /trancou/);
});
test('armadilha na casa da vítima para o ataque e avisa os dois lados', () => {
  const s = noite(mesa(['armadilheiro', 'faxineiro', 'vigia', 'medico', 'rastreador']), { 0: [2], 1: [null, 2] });
  assert.ok(s.jogadores[2].vivo); assert.match(N(s, 1), /armadilha/); assert.match(N(s, 0), /pegou alguém/);
});
test('vigia conta visitas, inclusive de Louco, e não conta poder de impostor', () => {
  const s = noite(mesa(['vigia', 'faxineiro', 'medico!', 'rastreador', 'provocador']), { 0: [3], 1: [3, 4], 2: [3] });
  assert.match(N(s, 0), /Uma pessoa visitou/);
});
test('rastreador acha a casa que o impostor atacou', () => {
  const s = noite(mesa(['rastreador', 'faxineiro', 'medico', 'vigia', 'provocador']), { 0: [1], 1: [null, 3] });
  assert.match(N(s, 0), /foi até a casa de D/);
});
test('investigador real sempre inclui o papel verdadeiro', () => {
  for (let i = 0; i < 40; i++) {
    const s = noite(mesa(['investigador', 'culpador', 'medico', 'vigia', 'policia'], { semente: i }), { 0: [1] });
    assert.match(N(s, 0), /Culpador/);
  }
});
test('faxineiro esconde papel e culpador incrimina', () => {
  let s = noite(mesa(['medico', 'faxineiro', 'vigia', 'policia', 'rastreador']), { 1: [2, 2] });
  assert.equal(s.jogadores[2].exibido, null);
  s = noite(mesa(['medico', 'culpador', 'vigia', 'policia', 'rastreador']), { 1: [2, 2] });
  assert.equal(s.jogadores[2].exibido.time, 'impostor');
});
test('Louco morto aparece com o papel que achava ter', () => {
  const s = noite(mesa(['medico', 'culpador', 'vigia!', 'policia', 'rastreador']), { 1: [null, 2] });
  assert.deepEqual(s.jogadores[2].exibido, { papel: 'vigia', time: 'inocente' });
  assert.ok(!JSON.stringify(s.noticias).includes('ouco'));
});
test('dedo-duro e provocador agem uma vez; versões Loucas não fazem nada em público', () => {
  let s = noite(mesa(['dedoduro', 'culpador', 'vigia', 'provocador', 'rastreador']), { 0: [1], 3: [2] });
  assert.equal(s.noticias[0].tipo, 'dedo'); assert.equal(s.jogadores[0].usos, 0); assert.equal(s.votosExtra[2], 2);
  s = noite(mesa(['dedoduro!', 'culpador', 'vigia', 'provocador!', 'rastreador']), { 0: [1], 3: [2] });
  assert.equal(s.noticias.length, 0); assert.equal(s.jogadores[0].usos, 0); assert.deepEqual(s.votosExtra, {});
});
test('polícia não gasta o uso de quem foi trancado', () => {
  const s = noite(mesa(['policia', 'culpador', 'dedoduro', 'vigia', 'medico']), { 0: [2], 2: [1] });
  assert.equal(s.jogadores[2].usos, 1); assert.equal(s.noticias.length, 0);
});
test('ladrão vira a vítima', () => {
  const s = noite(mesa(['ladrao', 'culpador', 'vigia', 'medico', 'policia']), { 0: [1] });
  assert.equal(s.jogadores[0].papel, 'culpador'); assert.equal(s.jogadores[0].time, 'impostor'); assert.equal(s.jogadores[1].vivo, false);
  assert.equal(s.jogadores[1].exibido, null);
});
test('feiticeiro: acerto mata, erro volta, médico não segura', () => {
  const b = ['feiticeiro', 'culpador', 'vigia', 'medico', 'policia'];
  let s = noite(mesa(b), { 0: [2, 'vigia'], 3: [2] });
  assert.ok(!s.jogadores[2].vivo); assert.equal(s.jogadores[0].acertos, 1);
  s = noite(mesa(b), { 0: [2, 'medico'] });
  assert.ok(!s.jogadores[0].vivo);
});
test('bombardeiro planta e detona tocando no próprio nome', () => {
  let s = mesa(['bombardeiro', 'culpador', 'vigia', 'medico', 'policia', 'rastreador']);
  s = noite(s, { 0: [2] }); assert.deepEqual(s.bombas, [2]);
  Object.assign(s, { no: 'passar', vez: 0, acoes: {}, noite: 2 });
  s = noite(s, { 0: [0] }); assert.ok(!s.jogadores[2].vivo);
});
test('colete para faca e gasta', () => {
  const s = noite(mesa(['sobrevivente', 'culpador', 'vigia', 'medico', 'policia']), { 0: [0], 1: [null, 0] });
  assert.ok(s.jogadores[0].vivo); assert.equal(s.jogadores[0].usos, 2);
});
test('assombrador votado vence e a vela mata na noite seguinte', () => {
  let s = noite(mesa(['assombrador', 'culpador', 'vigia', 'medico', 'policia', 'rastreador', 'provocador']), { 0: [2] });
  s.no = 'votacao'; s = enviar(s, 'VOTAR', { votos: { 0: 5 } }).estado;
  s = enviar(s, 'SEGUIR').estado; assert.equal(s.no, 'passar');
  s = noite(s, {}); assert.ok(!s.jogadores[2].vivo);
});
test('primeira noite calma não mata', () => {
  const s = mesa(['serial', 'culpador', 'vigia', 'medico', 'policia']); s.cfg.noiteCalma = true;
  assert.equal(noite(s, { 0: [2], 1: [null, 3] }).jogadores.filter((p) => !p.vivo).length, 0);
});
test('impostor não mira em parceiro; ninguém se escolhe', () => {
  let s = mesa(['faxineiro', 'culpador', 'vigia', 'medico', 'policia', 'rastreador', 'provocador']);
  for (const e of ['REVELAR', 'SEGUIR']) s = enviar(s, e).estado;
  assert.ok(enviar(s, 'ESCOLHER', { alvo: 0 }).erro);
  s = enviar(s, 'ESCOLHER', { alvo: null }).estado;
  assert.match(enviar(s, 'ESCOLHER', { alvo: 1 }).erro, /seu time/);
});
test('votação: empate não tira ninguém, limite de votos e fantasma usado uma vez', () => {
  let s = mesa(['medico', 'culpador', 'vigia', 'policia', 'rastreador'], { no: 'votacao' });
  assert.equal(enviar(s, 'VOTAR', { votos: { 0: 2, 1: 2 } }).estado.veredito.id, null);
  assert.ok(enviar(s, 'VOTAR', { votos: { 0: 6 } }).erro);
  s.jogadores[4].vivo = false;
  assert.ok(enviar(s, 'VOTAR', { votos: { 0: 5 } }).erro);
  const r = enviar(s, 'VOTAR', { votos: { 1: 5 }, fantasmas: [4] }).estado;
  assert.equal(r.jogadores[4].fantasma, false); assert.equal(r.veredito.id, 1);
  assert.ok(enviar(s, 'VOTAR', { votos: { 1: 3 }, fantasmas: [0] }).erro);
});
test('vitória: paridade, limpeza e assassino solo', () => {
  // completa a mesa com gente que já saiu
  const so = (...papeis) => { const s = mesa([...papeis, 'vigia', 'vigia', 'vigia']); s.jogadores.slice(papeis.length).forEach((p) => (p.vivo = false)); return vencedor(s); };
  assert.equal(so('medico', 'vigia').time, 'inocente');
  assert.equal(so('medico', 'culpador').time, 'impostor');
  assert.equal(so('serial', 'culpador').time, 'solo');
  assert.equal(so('medico', 'vigia', 'culpador'), null);
});
test('evento fora do grafo é recusado sem mudar o estado', () => {
  const s = mesa(['medico', 'culpador', 'vigia', 'policia']);
  const r = enviar(s, 'VOTAR', { votos: {} }); assert.ok(r.erro); assert.equal(r.estado, s);
});
// ---------- palavra e desenho ----------
test('todas as palavras têm par diferente e sem repetição', () => {
  for (const [c, l] of Object.entries(PALAVRAS)) { assert.ok(l.length >= 12, c); for (const p of l) { assert.equal(p.length, 2); assert.notEqual(p[0], p[1]); } assert.equal(new Set(l.map((p) => p[0])).size, l.length); }
});
function ateDebate(s) {
  const vai = (e, d) => { const r = enviar(s, e, d); assert.equal(r.erro, null); s = r.estado; };
  while (s.no === 'passar') { vai('REVELAR'); vai('SEGUIR'); }
  vai('SEGUIR');
  while (s.no === 'desenhar') vai('TRACO', { pontos: [[0, 0], [1, 1]] });
  if (s.no === 'dicas') vai('SEGUIR');
  assert.equal(s.no, 'debate'); vai('SEGUIR'); return s;
}
test('palavra: um impostor sem palavra, um Louco com a parecida', () => {
  const s = criar('palavra', [...'ABCDEF'], {}, 3), c = s.jogadores.map((p) => p.carta);
  assert.equal(c.filter((x) => x === null).length, 1); assert.equal(c.filter((x) => x === s.parecida).length, 1); assert.equal(c.filter((x) => x === s.palavra).length, 4);
});
test('palavra: pego e errou = inocentes pontuam; pego e acertou = impostor pontua; escapou idem', () => {
  let s = ateDebate(criar('palavra', [...'ABCDE'], {}, 5));
  const imp = s.jogadores.find((p) => p.time === 'impostor').id;
  const chute = enviar(s, 'ACUSAR', { alvo: imp }).estado; assert.equal(chute.no, 'chute');
  assert.equal(enviar(chute, 'CHUTE', { acertou: false }).estado.jogadores[imp].pontos, 0);
  assert.equal(enviar(chute, 'CHUTE', { acertou: true }).estado.jogadores[imp].pontos, 2);
  const fuga = enviar(s, 'ACUSAR', { alvo: (imp + 1) % 5 }).estado; assert.equal(fuga.no, 'placar'); assert.equal(fuga.jogadores[imp].pontos, 2);
  const nova = enviar(fuga, 'REVANCHE').estado; assert.equal(nova.rodada, 2); assert.equal(nova.no, 'passar'); assert.equal(nova.jogadores[imp].pontos, 2);
});
test('desenho: cada pessoa faz exatamente `voltas` traços', () => {
  const s = ateDebate(criar('desenho', [...'ABCD'], { voltas: 2 }, 9));
  assert.equal(s.tracos.length, 8); for (let i = 0; i < 4; i++) assert.equal(s.tracos.filter((t) => t.id === i).length, 2);
});
test('configuração inválida é explicada', () => {
  for (const m of Object.keys(LIMITES)) for (let n = LIMITES[m][0]; n <= LIMITES[m][1]; n++) assert.equal(problemaCfg(m, n, cfgPadrao(m, n)), null, `${m} ${n}`);
  assert.match(problemaCfg('noite', 3, cfgPadrao('noite', 3)), /Falta/);
  assert.match(problemaCfg('noite', 6, { ...cfgPadrao('noite', 6), impostores: 3 }), /demais/);
});

test('todo tema: cor de papel e textos têm contraste de pelo menos 4,5:1 com o preto dos textos', async () => {
  const { TEMAS } = await import('../src/temas.js');
  const lum = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  assert.equal(Object.keys(TEMAS).length, 4);
  for (const [n, t] of Object.entries(TEMAS)) {
    assert.equal(new Set(t.papeis).size, 12, n);
    for (const c of [...t.papeis, t.acento, t.ink]) assert.ok(cr(c, t.k) >= 4.5, `${n} ${c}`);
    for (const [a, b] of [[t.ink, t.bg], [t.ink, t.chao], [t.fraco, t.bg], [t.fraco, t.chao], [t.acento, t.bg]]) assert.ok(cr(a, b) >= 4.5, `${n} ${a} em ${b}`);
  }
});

// ---------- urna ----------
function urna(s, votos) {
  s = enviar({ ...s, no: 'debate' }, 'SEGUIR').estado;
  while (s.no === 'urna_passar') { s = enviar(s, 'REVELAR').estado; const r = enviar(s, 'ESCOLHER', { alvo: votos[s.vez] ?? null }); assert.equal(r.erro, null, r.erro); s = r.estado; }
  assert.equal(s.no, 'urna_mesa'); return s;
}
const comVoto = (voto, spec = ['medico', 'culpador', 'vigia', 'policia', 'rastreador']) => { const s = mesa(spec); s.cfg.voto = voto; return s; };
test('urna secreta: apura certo e não guarda quem votou em quem em lugar nenhum', () => {
  const s = enviar(urna(comVoto('secreto'), { 0: 1, 1: 0, 2: 1, 3: 1 }), 'SEGUIR').estado;
  assert.equal(s.no, 'veredito'); assert.equal(s.veredito.id, 1); assert.equal(s.veredito.brancos, 1);
  assert.equal(s.urna, undefined); assert.equal(s.veredito.cedulas, null);
  assert.ok(!/votou/.test(JSON.stringify(s.historia)));
});
test('urna revelada guarda as cédulas', () => {
  const s = enviar(urna(comVoto('revelado'), { 0: 1, 1: 0 }), 'SEGUIR').estado;
  assert.deepEqual(s.veredito.cedulas, [{ de: 0, para: 1 }, { de: 1, para: 0 }]); assert.equal(s.veredito.id, null);
});
test('urna: fantasma vota uma vez, guardar não gasta, provocador soma, ninguém vota em si', () => {
  const b = comVoto('secreto'); Object.assign(b.jogadores[4], { vivo: false }); b.votosExtra = { 2: 2 };
  let s = enviar(urna(b, { 0: 1 }), 'SEGUIR').estado; assert.equal(s.jogadores[4].fantasma, true); assert.equal(s.veredito.id, 2);
  s = enviar(urna(b, { 0: 1, 2: 1, 4: 1 }), 'SEGUIR').estado; assert.equal(s.jogadores[4].fantasma, false); assert.equal(s.veredito.id, 1);
  s = { ...b, jogadores: s.jogadores.map((p) => ({ ...p, vivo: p.id < 4 })) };
  s = enviar({ ...s, no: 'debate' }, 'SEGUIR').estado; s = enviar(s, 'REVELAR').estado;
  assert.match(enviar(s, 'ESCOLHER', { alvo: 0 }).erro, /em você/);
});
test('urna no modo palavra: maioria acusa, empate solta', () => {
  const b = criar('palavra', [...'ABCDE'], { voto: 'secreto' }, 5), imp = b.jogadores.find((p) => p.time === 'impostor').id;
  const todos = Object.fromEntries([0, 1, 2, 3, 4].map((i) => [i, i === imp ? null : imp]));
  assert.equal(enviar(urna(b, todos), 'SEGUIR').estado.no, 'chute');
  assert.equal(enviar(urna(b, {}), 'SEGUIR').estado.no, 'placar');
});

// ---------- guia ----------
test('guia: toda função tem ficha completa e a mesma promessa das regras', async () => {
  const { FICHAS, PASSOS } = await import('../src/guia.js');
  assert.deepEqual(Object.keys(FICHAS).sort(), [...Object.keys(PAPEIS), 'louco'].sort());
  for (const [k, f] of Object.entries(FICHAS)) for (const c of ['como', 'bilhete', 'dica']) assert.ok(f[c]?.length > 10, `${k}.${c}`);
  assert.deepEqual(Object.keys(PASSOS).sort(), Object.keys(LIMITES).sort());
});
test('guia: Polícia e outro Armadilheiro atravessam armadilha; Médico não', () => {
  const s = noite(mesa(['armadilheiro', 'culpador', 'policia', 'armadilheiro', 'medico', 'vigia']), { 0: [5], 2: [5], 3: [5], 4: [5] });
  assert.match(N(s, 2), /trancou F/); assert.match(N(s, 3), /Sua armadilha/); assert.match(N(s, 4), /caiu numa armadilha/);
});
test('guia: ladrão que rouba a vida de um Louco não é avisado', () => {
  const s = noite(mesa(['ladrao', 'culpador', 'vigia!', 'medico', 'policia']), { 0: [2] });
  assert.equal(s.jogadores[0].louco, true); assert.match(N(s, 0), /Agora você é Vigia/); assert.ok(!/ouco/.test(N(s, 0)));
});

// ---------- achados do guarda-segredo ----------
test('Assombrador culpado sai como Impostor sem aviso de vela, mas a vela ainda mata', () => {
  let s = noite(mesa(['assombrador', 'culpador', 'vigia', 'medico', 'policia', 'rastreador', 'provocador']), { 0: [2], 1: [0] });
  s.no = 'votacao'; s = enviar(s, 'VOTAR', { votos: { 0: 5 } }).estado;
  assert.equal(s.jogadores[0].exibido.time, 'impostor'); assert.equal(s.veredito.maldicao, false); assert.equal(s.maldicao, 2);
});
test('Feiticeiro que desiste não lê que o raio acertou', () => {
  const s = noite(mesa(['feiticeiro', 'culpador', 'vigia', 'medico', 'policia']), { 0: [2] });
  assert.ok(s.jogadores[2].vivo); assert.match(N(s, 0), /segurou o raio/);
});

// ---------- sorteio ----------
// joga n partidas seguidas com a mesma mesa e mede quem cai como Impostor ou Louco
function serie(modo, n, comMemoria, N = 6000) {
  const nomes = Array.from({ length: n }, (_, i) => 'J' + i), imp = Array(n).fill(0), lou = Array(n).fill(0);
  let rec = [], ant = [], repete = 0, ambos = 0;
  for (let i = 0; i < N; i++) {
    const s = criar(modo, nomes, { impostores: 1, louco: 'sempre', ...(modo === 'noite' ? { neutros: 0 } : {}) }, i * 48271 + 11, comMemoria ? rec : []);
    rec = s.recentes; const I = s.jogadores.find((p) => p.time === 'impostor').id, L = s.jogadores.find((p) => p.louco).id;
    assert.notEqual(I, L); imp[I]++; lou[L]++; if (ant.includes(I)) repete++; if (ant.includes(I) || ant.includes(L)) ambos++; ant = [I, L];
  }
  return { imp: imp.map((x) => x / N), lou: lou.map((x) => x / N), repete: repete / N, ambos: ambos / N };
}
for (const modo of ['noite', 'palavra']) test(`sorteio ${modo}: justo por cadeira, repete menos, mas ainda pode repetir`, () => {
  const com = serie(modo, 5, true), sem = serie(modo, 5, false);
  for (const x of [...com.imp, ...com.lou, ...sem.imp, ...sem.lou]) assert.ok(Math.abs(x - 0.2) < 0.025, String(x));
  assert.ok(com.ambos < sem.ambos * 0.65, `${com.ambos} x ${sem.ambos}`); assert.ok(com.repete > 0.03, 'repetir tem que seguir possível');
});
test('sorteio: a memória vale entre rodadas e funciona em partida salva antiga', () => {
  let s = criar('palavra', [...'ABCDE'], {}, 4); assert.equal(s.recentes.length, 1);
  s = enviar({ ...s, no: 'placar' }, 'REVANCHE').estado; assert.equal(s.recentes.length, 1);
  assert.ok(enviar({ ...s, no: 'placar', recentes: [['a'], ['b']] }, 'REVANCHE').estado.jogadores.some((p) => p.time === 'impostor'));
  delete s.recentes; assert.equal(enviar({ ...s, no: 'placar' }, 'REVANCHE').estado.recentes.length, 1);
});

// ---------- cenas do bilhete ----------
test('cena: todo bilhete de 600 partidas tem cena própria, com a pessoa certa', async () => {
  const { lerCena, cena } = await import('../src/cenas.js'), { jogarNoite } = await import('../tools/robo.mjs'), { TEMAS } = await import('../src/temas.js');
  const tipos = new Set(), cores = TEMAS.cordel.papeis;
  for (let i = 0; i < 600; i++) jogarNoite(5 + (i % 8), { neutros: i % 3, louco: 'sempre', noiteCalma: i % 2 === 0 }, i * 97 + 5, 2, (s) => {
    if (s.no !== 'bilhete') return;
    const nomes = s.jogadores.map((p) => p.nome);
    for (const t of s.notas[s.vez] || []) {
      const c = lerCena(t, nomes); tipos.add(c.tipo); assert.notEqual(c.tipo, 'carta', `sem cena: ${t}`);
      for (const q of [c.a, c.b]) if (q !== null) assert.ok(t.includes(nomes[q]), t);
      const html = cena(c, { eu: s.vez, cores, tema: 'cordel' }); assert.ok(!/undefined|NaN|null/.test(html), t);
    }
  });
  assert.ok(tipos.size >= 27, [...tipos].join());
  assert.equal(lerCena('Você segurou o raio.', []).tipo, 'segurou'); // o robô sempre chuta, então este não aparece acima
});
test('cena: sai só do texto, então o bilhete do Louco e o verdadeiro animam igual', async () => {
  const { lerCena, cena } = await import('../src/cenas.js'), { readFileSync } = await import('node:fs');
  assert.equal(lerCena.length, 2);
  const codigo = readFileSync(new URL('../src/cenas.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!/jogo|louco|motor|noite\.js|estado/i.test(codigo), 'cenas.js não pode conhecer a partida');
  const v = lerCena('2 pessoas visitaram Bia.', ['Ana', 'Bia']); assert.deepEqual([v.tipo, v.a, v.n], ['visitas', 1, 2]);
  for (const n of [1, 3, 6, 9]) for (const [t, q] of [[`${n} pessoas visitaram Bia.`, 'chega'], [`Sua armadilha na casa de Bia pegou ${n} pessoas.`, 'tropeca']]) {
    const html = cena(lerCena(t, ['Ana', 'Bia']), { eu: 0, cores: ['#fff', '#eee'], tema: 'cordel' });
    assert.equal(html.split(`class="${q}"`).length - 1, n, 'sombras = número do texto');
  }
  assert.equal(lerCena('Bia ou Zé é Vigia ou Ladrão.', ['Ana']).tipo, 'carta');
});
