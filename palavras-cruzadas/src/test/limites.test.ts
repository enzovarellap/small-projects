// Casos que só o valor exato separa: cada um caiu numa troca de sinal que os outros testes deixavam passar.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Armazenamento, calcularEstatisticas } from '../lib/armazenamento';
import { formatarMarca, juntarDuelo, lerConvite, lerDuelo, montarConvite, novoDuelo, placar, type Duelo } from '../lib/duelo';
import { estadoInicial, palavraAtiva, reduzir } from '../lib/jogo';
import { abrirMural, type NoMural } from '../lib/mural';
import { montarQuadro } from '../lib/quadro';
import { comecou, meuIdCom } from '../lib/revanche';
import { entrarNaSala, NINGUEM, type Presentes } from '../lib/sala';
import { cruTeste } from './fixtures';

const semDonos = () => new Map<string, string>();
const duelo = (mais: Partial<Duelo>): Duelo => ({ ...novoDuelo(1, 2, false), id: 'eueu', ...mais });

describe('duelo', () => {
  it('guarda e lê de volta quem criou e quem já avisou', () => {
    for (const [criador, avisou] of [[true, true], [false, undefined]] as const) {
      const lido = lerDuelo(JSON.parse(JSON.stringify(duelo({ criador, ...(avisou && { avisou }) }))))!;
      expect([lido.criador, lido.avisou]).toEqual([criador, avisou]);
    }
    expect(lerDuelo({ marcas: [null], criador: 'sim', avisou: 1 })).toMatchObject({ criador: false });
    expect(lerDuelo({ marcas: [null], avisou: 1 })).not.toHaveProperty('avisou');
  });
  it('dos dois lados, vale o início de quem jogou mais; empatado, o do guardado', () => {
    const [um, nada] = [duelo({ marcas: [100, null], inicio: 50 }), duelo({ marcas: [null, null], inicio: 9 })];
    expect(juntarDuelo(nada, um)).toMatchObject({ marcas: [100, null], inicio: 50 });
    expect(juntarDuelo(um, nada)).toMatchObject({ marcas: [100, null], inicio: 50 });
    expect(juntarDuelo(duelo({ inicio: 7 }), duelo({ inicio: 9 })).inicio).toBe(7);
  });
  it('empate até no tempo não foi decidido no tempo', () => {
    const j = (nome: string, ...marcas: number[]) => ({ nome, marcas });
    expect(placar([j('a', 100, 300), j('b', 200, 200)])).toEqual({ pontos: [1, 1], campeao: 'empate', noTempo: false });
  });
  it('marca vazia, desistência e tempo', () => {
    expect([null, 'x' as const, 65_000].map(formatarMarca)).toEqual(['-', 'desistiu', '1:05']);
  });
  it('começou com uma direta aberta ou qualquer uma feita', () => {
    expect([duelo({}), duelo({ inicio: 1 }), duelo({ marcas: [100, null] })].map(comecou)).toEqual([false, true, true]);
  });
  it('reconhece o duelo antigo por qualquer um dos jogadores', () => {
    const antigo = duelo({ rivais: [{ id: 'beto', nome: 'beto', marcas: [1, 1] }, { id: 'caio', nome: 'caio', marcas: [1, 1] }] });
    expect(meuIdCom([{ id: 'zeca' }, { id: 'caio' }], [['m201gabc', antigo]])).toBe('eueu');
    expect(meuIdCom([{ id: 'zeca' }, {}], [['m201gabc', antigo]])).toBeUndefined();
  });
});

it('convite com um tempo bom e outro comprido demais é incompleto, mesmo com a conferência certa', () => {
  const link = (ms: number) => /duelo-.*/.exec(montarConvite('m20102gabc', [{ id: 'anaa', nome: 'ana', marcas: [1000, ms] }]))![0];
  expect(lerConvite(link(2000), 64)).toMatchObject({ jogadores: [{ nome: 'ana', marcas: [1000, 2000] }] });
  expect(lerConvite(link(36 ** 7 * 100), 64)).toBe('incompleto');
});

it('melhor tempo de cada faixa é o menor dela', () => {
  const quadros = [[1, 1], [2, 1], [3, 2]].map(([id, faixa]) => montarQuadro({ ...cruTeste, id: id!, faixa: faixa as 1 | 2 }));
  const r = (melhor: number) => ({ hash: '', ms: 1, melhor, semAjuda: false });
  const { melhorPorFaixa } = calcularEstatisticas(quadros, new Map([[1, r(300)], [2, r(200)], [3, r(900)]]));
  expect(melhorPorFaixa).toMatchObject({ 1: 200, 2: 900, 3: null });
});

it('o guardado de outra pessoa, ou com outro número de diretas, não entra no meu duelo', () => {
  const disco = new Map<string, string>();
  const a = new Armazenamento({ getItem: (k: string) => disco.get(k) ?? null, setItem: (k: string, v: string) => void disco.set(k, v), removeItem: (k: string) => void disco.delete(k) });
  a.gravarDuelo('m20102gabc', duelo({ marcas: [100, null] }));
  for (const outro of [duelo({ id: 'zeca' }), duelo({ marcas: [null] })]) expect(a.comGuardado('m20102gabc', outro)).toBe(outro);
  expect(a.comGuardado('m20102gabc', duelo({})).marcas).toEqual([100, null]);
});

it('a aba parada não apaga o aviso, a origem nem a chave do rival que a outra guardou', () => {
  const disco = new Map<string, string>();
  const a = new Armazenamento({ getItem: (k: string) => disco.get(k) ?? null, setItem: (k: string, v: string) => void disco.set(k, v), removeItem: (k: string) => void disco.delete(k) });
  const beto = { id: 'beto', nome: 'beto', marcas: [null, null] };
  const chave = 'ab'.repeat(32);
  const [cheio, vazio] = [duelo({ avisou: true, de: 'm20304gabc', rivais: [{ ...beto, chave }] }), duelo({ rivais: [beto] })];
  a.gravarDuelo('m20102gabc', cheio);
  expect(a.comGuardado('m20102gabc', vazio)).toEqual(cheio);
  a.gravarDuelo('m20102gabc', vazio);
  expect(a.lerDuelo('m20102gabc')).toEqual(cheio);
  // Só a origem é novidade.
  a.gravarDuelo('m20910gabc', duelo({ de: 'm20304gabc' }));
  expect(a.comGuardado('m20910gabc', duelo({}))).toEqual(duelo({ de: 'm20304gabc' }));
  a.gravarDuelo('m21112gabc', duelo({ avisou: true }));
  expect(a.comGuardado('m21112gabc', duelo({}))).toEqual(duelo({ avisou: true }));
  const so = (mais: Partial<Duelo>) => {
    a.gravarDuelo('m20506gabc', duelo({}));
    return a.comGuardado('m20506gabc', duelo(mais));
  };
  for (const mais of [{}, { avisou: true }, { de: 'm20304gabc' }]) expect(so(mais)).toEqual(duelo(mais));
  expect([...a.lerDonos('m20102gabc')]).toEqual([['beto', chave]]);
  expect(a.lerDonos('m20708gabc').size).toBe(0);
  // Chave torta, ou sem id a que pertença, não prende ninguém.
  const lido = lerDuelo({ marcas: [null], rivais: [{ id: 'beto', chave: 'zz' }, { id: 'caio', chave: 7 }, { nome: 'x', chave }] })!;
  expect(lido.rivais.some((r) => 'chave' in r)).toBe(false);
});

it('a aba que só repete o que já está guardado não grava a lista velha dela por cima', () => {
  const disco = new Map<string, string>();
  const gravar = vi.fn((k: string, v: string) => void disco.set(k, v));
  const a = new Armazenamento({ getItem: (k) => disco.get(k) ?? null, setItem: gravar, removeItem: (k) => void disco.delete(k) });
  const pedido = duelo({ marcas: [100, 200], revanche: 'm20304gabc' });
  a.gravarDuelo('m20102gabc', pedido);
  gravar.mockClear();
  const { revanche, ...resto } = pedido;
  a.gravarDuelo('m20102gabc', { revanche: revanche!, ...resto }); // outra ordem, mesmo conteúdo
  a.gravarDuelo('m20102gabc', a.comGuardado('m20102gabc', { ...resto, quando: 0 })); // a outra aba, que ainda tinha o antigo
  expect(gravar).not.toHaveBeenCalled();
  a.gravarDuelo('m20102gabc', { ...pedido, quando: 2 });
  expect(a.lerDuelo('m20102gabc')!.quando).toBe(2);
});

it('pista com o número de uma e a resposta de outra não rouba o lugar da certa', () => {
  const h = [{ n: 1, r: 'LULAR', p: 'De LULAR', o: 'BR' as const }, { n: 1, r: 'CASA', p: 'De CASA', o: 'BR' as const }];
  const q = montarQuadro({ ...cruTeste, pistas: { ...cruTeste.pistas, h } });
  expect(q.palavras.slice(0, 2).map((p) => p.pista)).toEqual(['De CASA', 'De LULAR']);
});

it('limpar a palavra volta ao começo dela; limpar a grade, à primeira', () => {
  const q = montarQuadro(cruTeste);
  const lular = q.palavras.findIndex((p) => p.resposta === 'LULAR');
  const e = reduzir(q, reduzir(q, estadoInicial(q), { tipo: 'irParaPalavra', indice: lular }), { tipo: 'digitar', texto: 'LU' });
  const ativa = (alcance: 'palavra' | 'grade') => {
    const n = reduzir(q, e, { tipo: 'limpar', alcance });
    return [palavraAtiva(q, n).resposta, n.cursor === palavraAtiva(q, n).celulas[0], n.letras.join('')];
  };
  expect(ativa('palavra')).toEqual(['LULAR', true, '']);
  expect(ativa('grade')).toEqual(['CASA', true, '']);
});

describe('artifact', () => {
  it('ninguém na sala é ninguém mesmo', () => expect(NINGUEM).toEqual({ ligada: false, gente: [], outraAba: false }));
  beforeEach(() => void vi.stubGlobal('window', globalThis));
  afterEach(() => vi.unstubAllGlobals());
  it('mural: a direta em jogo só vale entre a primeira e a última', async () => {
    const docs = [0, 1, 2, -1, '0'].map((rodada, i) => ({ id: `id${'abcde'[i]}a`, data: () => ({ nome: 'x', rodada }) }));
    const col = { doc: () => ({ set: async () => {} }), onSnapshot: (ok: (s: unknown) => void) => (ok({ docs }), () => {}) };
    vi.stubGlobal('claude', { use: async () => ({ collection: () => col }) });
    const gente = await new Promise<NoMural[]>((fim) => void abrirMural('m20102gabc', 2, fim, () => {}, semDonos));
    expect(gente.map((g) => g.rodada)).toEqual([0, 1, -1, -1, -1]);
  });
  it('sala: a minha conta em outro lugar é vista mesmo com mais gente', async () => {
    const p = (isMe: boolean, sameTab: boolean) => ({ peer: 'x', isMe, sameTab, kind: 'viewer', presence: {} });
    const sala = { presence: async () => {}, leave: async () => {}, onPeers: (f: (m: unknown) => void) => (f({ peers: [p(true, true), p(false, false), p(true, false)] }), () => {}) };
    vi.stubGlobal('claude', { use: async () => ({ join: async () => sala }) });
    const visto = await new Promise<Presentes>((fim) => void entrarNaSala('m201gabc', 1, fim));
    expect(visto.outraAba).toBe(true);
  });
});
