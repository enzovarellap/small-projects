import { describe, expect, it } from 'vitest';
import { Armazenamento } from '../lib/armazenamento';
import { ajudaUsada, quadroDoDia, TOTAL_DIARIAS } from '../lib/diaria';
import type { Dia } from '../lib/dia';
import { custoDaDica, DICAS_DAS_PALAVRAS, dicasDe } from '../lib/dicas';
import { diretaDuelo, TOTAL_DIRETAS } from '../lib/diretasDuelo';
import { estadoInicial, reduzir } from '../lib/jogo';
import { normalizar } from '../lib/normalizar';
import { montarQuadro } from '../lib/quadro';
import { QUADROS } from '../lib/quadros';
import { cruTeste } from './fixtures';

const todos = [
  ...QUADROS,
  ...Array.from({ length: TOTAL_DIRETAS }, (_, i) => diretaDuelo(i + 1)),
  ...Array.from({ length: TOTAL_DIARIAS }, (_, i) => quadroDoDia(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10) as Dia)),
];
const palavras = todos.flatMap((q) => q.palavras.map((p) => ({ q: q.titulo, ...p })));

describe('dicas da palavra', () => {
  it('toda palavra de todo quadro tem outra definição, que não entrega nem repete a pista', () => {
    const ruins = palavras.flatMap(({ q, resposta, pista }) => {
      const d = dicasDe({ resposta, pista })[0];
      const soltas = d.split(/[^\p{L}]+/u).map(normalizar);
      const falha = !DICAS_DAS_PALAVRAS[resposta] || /^Tem \d+ letras$/.test(d) ? 'falta'
        : normalizar(d) === normalizar(pista) ? 'repete'
        : soltas.includes(resposta) || (resposta.length > 4 && soltas.some((s) => s.includes(resposta))) ? 'entrega'
        : d.length > 100 ? 'longa' : /\d-(Hor|Ver)/.test(d) ? 'remete a outra' : '';
      return falha ? [`${q} ${resposta}: ${falha} "${d}"`] : [];
    });
    expect(ruins).toEqual([]);
  });
  it('não sobra dica de palavra que saiu', () => {
    const usadas = new Set(palavras.map((p) => p.resposta));
    expect(Object.keys(DICAS_DAS_PALAVRAS).filter((r) => !usadas.has(r))).toEqual([]);
  });
  it('a segunda dá as pontas, menos nas curtas', () => {
    expect(dicasDe({ resposta: 'PIANO', pista: '' })[1]).toBe('Começa com P e termina com O');
    expect(dicasDe({ resposta: 'SOL', pista: '' })[1]).toBe('Termina com L');
  });
  it('no duelo, meia letra e depois uma letra', () => {
    expect([custoDaDica(0, 30_000), custoDaDica(1, 30_000), custoDaDica(0, 0)]).toEqual([15_000, 30_000, 0]);
  });
});

describe('dicas abertas', () => {
  const q = montarQuadro(cruTeste);
  const abrir = (e = estadoInicial(q), n = 1) => Array.from({ length: n }).reduce<typeof e>((x) => reduzir(q, x, { tipo: 'dica' }), e);

  it('no máximo duas por palavra, cada palavra com a sua conta', () => {
    const e = abrir(undefined, 5);
    expect(e.dicas).toEqual([2, 0, 0, 0, 0, 0]);
    expect(abrir(reduzir(q, e, { tipo: 'pista', passo: 1 })).dicas).toEqual([2, 1, 0, 0, 0, 0]);
    expect(reduzir(q, e, { tipo: 'recomecar' }).dicas).toEqual([0, 0, 0, 0, 0, 0]);
    expect(reduzir(q, e, { tipo: 'limpar', alcance: 'grade' }).dicas).toEqual(e.dicas);
  });
  it('quadro concluído não abre mais', () => {
    const fim = reduzir(q, estadoInicial(q), { tipo: 'revelar', alcance: 'grade' });
    expect(abrir(fim).dicas).toEqual(fim.dicas);
  });
  it('ficam salvas, e o que vier estragado ou de antes vira zero', () => {
    const m = new Map<string, string>();
    const a = new Armazenamento({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) });
    a.salvarQuadro(q, abrir(undefined, 2), 1);
    expect(a.lerQuadro(q)!.estado.dicas).toEqual([2, 0, 0, 0, 0, 0]);
    const [chave, texto] = [...m][0]!;
    for (const [dicas, lidas] of [['19x', [1, 0, 0, 0, 0, 0]], [undefined, [0, 0, 0, 0, 0, 0]], [7, [0, 0, 0, 0, 0, 0]]] as const) {
      m.set(chave, JSON.stringify({ ...JSON.parse(texto), dicas }));
      expect(a.lerQuadro(q)!.estado.dicas).toEqual(lidas);
    }
  });
  it('contam como ajuda, mas não tiram o melhor tempo', () => {
    const m = new Map<string, string>();
    const a = new Armazenamento({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) });
    a.registrarConclusao(q, abrir(), 500);
    expect(a.lerRecordes([q]).get(q.id)).toMatchObject({ melhor: 500, semAjuda: false });
    const d = quadroDoDia('2027-01-01');
    a.registrarConclusao(d, reduzir(d, estadoInicial(d), { tipo: 'dica' }), 900);
    expect(a.lerDiarias().get('2027-01-01')).toEqual({ ms: 900, v: 0, r: 0, d: 1 });
    expect([ajudaUsada({ v: 0, r: 0 }), ajudaUsada({ v: 0, r: 0, d: 1 }), ajudaUsada({ v: 1, r: 2, d: 3 })])
      .toEqual(['sem ajuda', 'com ajuda (1 dica)', 'com ajuda (1 verificação, 2 revelações e 3 dicas)']);
  });
});
