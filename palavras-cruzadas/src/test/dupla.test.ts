import { describe, expect, it } from 'vitest';
import {
  aplicarDoc, diferenca, juntar, lerDoc, lerDupla, lerMensagem, maior, montarDupla, novoSegredo, relogioDe,
  MAX_RELOGIO, type Casa, type Doc,
} from '../lib/dupla';
import { estadoInicial, type Estado } from '../lib/jogo';
import { montarQuadro } from '../lib/quadro';
import { cruTeste } from './fixtures';

const q = montarQuadro(cruTeste);
/** mulberry32: sorteio repetível, para uma falha de propriedade poder ser refeita pela semente. */
function sorteio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const casa = (l: string, r = 1, a = 'ana', v?: 1): Casa => ({ l, r, a, ...(v && { v }) });
const brancas = q.solucao.flatMap((s, i) => (s ? [i] : []));
const cheio = (): Doc => Object.fromEntries(brancas.map((i) => [i, casa(q.solucao[i]!)]));

/** Domínios pequenos de propósito: empate de relógio, de autor e de letra precisa acontecer. */
function docAoAcaso(s: () => number): Doc {
  const d: Doc = {};
  for (let k = Math.floor(s() * 8); k > 0; k--)
    d[Math.floor(s() * 4)] = casa(['', 'A', 'B'][Math.floor(s() * 3)]!, Math.floor(s() * 3), s() < 0.5 ? 'a' : 'b', s() < 0.15 ? 1 : undefined);
  return d;
}

describe('ordem entre versões', () => {
  it('revelada ganha, depois relógio, autor e letra', () => {
    const pares: [Casa, Casa][] = [
      [casa('A', 1, 'a', 1), casa('B', 99, 'z')],
      [casa('', 3, 'a'), casa('Z', 2, 'z')],
      [casa('A', 2, 'b'), casa('Z', 2, 'a')],
      [casa('B', 2, 'a'), casa('A', 2, 'a')],
      [casa('A', 2, 'a'), casa('', 2, 'a')],
    ];
    for (const [ganha, perde] of pares) {
      expect(maior(ganha, perde)).toBe(ganha);
      expect(maior(perde, ganha)).toBe(ganha);
    }
  });
});

describe('juntar', () => {
  it('é comutativo, associativo e idempotente', () => {
    const s = sorteio(7);
    for (let i = 0; i < 2000; i++) {
      const [a, b, c] = [docAoAcaso(s), docAoAcaso(s), docAoAcaso(s)];
      expect(juntar(a, b)).toEqual(juntar(b, a));
      expect(juntar(juntar(a, b), c)).toEqual(juntar(a, juntar(b, c)));
      const ab = juntar(a, b);
      expect(juntar(ab, b)).toBe(ab);
      expect(juntar(a, a)).toBe(a);
    }
  });
  it('devolve o mesmo objeto se nada mudou e não altera o original', () => {
    const d = { 0: casa('A', 2) };
    expect(juntar(d, {})).toBe(d);
    expect(juntar(d, { 0: casa('B', 1) })).toBe(d);
    expect(juntar(d, { 0: casa('A', 2) })).toBe(d);
    expect(juntar(d, { 0: casa('B', 3) })).toEqual({ 0: casa('B', 3) });
    expect(d).toEqual({ 0: casa('A', 2) });
  });
  it('relogioDe pega o maior', () => {
    expect(relogioDe({})).toBe(0);
    expect(relogioDe({ 0: casa('A', 4), 1: casa('', 9), 2: casa('B', 2) })).toBe(9);
  });
});

describe('lerDoc', () => {
  const boa = casa('C');
  it('aceita documento válido e devolve cópia sem campos a mais', () => {
    const entrada = JSON.parse('{"0":{"l":"C","r":0,"a":"ana","x":1},"1":{"l":"","r":1000000000,"a":"B_-9"},"2":{"l":"S","r":3,"a":"b","v":1}}');
    expect(lerDoc(q, entrada)).toEqual({ 0: casa('C', 0), 1: casa('', MAX_RELOGIO, 'B_-9'), 2: casa('S', 3, 'b', 1) });
    expect(lerDoc(q, {})).toEqual({});
  });
  const ruins: [string, unknown][] = [
    ['nada', null], ['indefinido', undefined], ['número', 3], ['texto', 'x'], ['lista', [boa]], ['data', new Date()], ['mapa', new Map()],
    ['chave com zero à esquerda', { '01': boa }], ['chave em notação científica', { '1e1': boa }], ['chave negativa', { '-0': boa }],
    ['chave com espaço', { ' 1': boa }], ['chave vazia', { '': boa }], ['chave que não é número', { constructor: boa }],
    ['__proto__', JSON.parse('{"__proto__":{"l":"C","r":1,"a":"ana"}}')], ['casa preta', { 4: boa }], ['fora da grade', { 25: boa }],
    ['casa nula', { 0: null }], ['casa que é lista', { 0: ['C', 1, 'ana'] }], ['casa que é texto', { 0: 'C' }],
    ['letra minúscula', { 0: casa('c') }], ['duas letras', { 0: casa('CA') }], ['letra com acento', { 0: casa('Ç') }],
    ['letra com quebra', { 0: casa('C\n') }], ['letra ausente', { 0: { r: 1, a: 'ana' } }], ['letra em lista', { 0: { l: ['C'], r: 1, a: 'ana' } }],
    ['relógio negativo', { 0: casa('C', -1) }], ['relógio fracionário', { 0: casa('C', 1.5) }], ['relógio grande demais', { 0: casa('C', MAX_RELOGIO + 1) }],
    ['relógio NaN', { 0: casa('C', NaN) }], ['relógio infinito', { 0: casa('C', Infinity) }], ['relógio em texto', { 0: { l: 'C', r: '1', a: 'ana' } }],
    ['autor vazio', { 0: casa('C', 1, '') }], ['autor enorme', { 0: casa('C', 1, 'a'.repeat(33)) }], ['autor com espaço', { 0: casa('C', 1, 'a b') }],
    ['autor numérico', { 0: { l: 'C', r: 1, a: 7 } }], ['revelada falsa', { 0: { ...boa, v: false } }], ['revelada 0', { 0: { ...boa, v: 0 } }],
    ['revelada true', { 0: { ...boa, v: true } }], ['revelada com letra errada', { 0: casa('X', 1, 'ana', 1) }], ['revelada apagada', { 0: casa('', 1, 'ana', 1) }],
    ['uma boa e uma ruim', { 0: boa, 1: casa('?') }],
  ];
  it.each(ruins)('recusa %s', (_, x) => expect(lerDoc(q, x)).toBeNull());
  it('não polui o protótipo', () => {
    lerDoc(q, JSON.parse('{"__proto__":{"sujo":1}}'));
    expect(({} as Record<string, unknown>).sujo).toBeUndefined();
  });
});

describe('diferenca', () => {
  const antes = estadoInicial(q);
  const com = (e: Estado, i: number, l: string, v = false): Estado => ({
    ...e, letras: e.letras.map((x, k) => (k === i ? l : x)), reveladas: e.reveladas.map((x, k) => (k === i ? v : x)),
  });
  it('só as casas que mudaram, com o relógio seguinte', () => {
    const d = { 5: casa('A', 7) };
    expect(diferenca(antes, antes, d, 'eu')).toEqual({});
    expect(diferenca(antes, com(com(antes, 0, 'C'), 2, 'S', true), d, 'eu')).toEqual({ 0: casa('C', 8, 'eu'), 2: casa('S', 8, 'eu', 1) });
    const cheia = com(antes, 0, 'C');
    expect(diferenca(cheia, com(cheia, 0, ''), {}, 'eu')).toEqual({ 0: casa('', 1, 'eu') });
    expect(diferenca(cheia, com(cheia, 0, 'C', true), {}, 'eu')).toEqual({ 0: casa('C', 1, 'eu', 1) });
  });
  it('o relógio não passa do teto que o outro lado aceita', () => {
    const d = diferenca(antes, com(antes, 0, 'C'), { 1: casa('A', MAX_RELOGIO) }, 'eu');
    expect(d[0]!.r).toBe(MAX_RELOGIO);
    expect(lerDoc(q, d)).not.toBeNull();
  });
});

describe('aplicarDoc', () => {
  const base: Estado = {
    ...estadoInicial(q), cursor: 6, dir: 'v', modoLapis: true, dicas: [1, 0, 0, 0, 0, 0],
    rastro: [{ cursor: 0, dir: 'h' }], volta: { cursor: 3, dir: 'h' },
  };
  const marcado: Estado = {
    ...base,
    letras: base.letras.map((_, i) => (i === 1 ? 'X' : '')),
    lapis: base.lapis.map((_, i) => i === 1),
    erradas: base.erradas.map((_, i) => i === 1),
    verificadas: base.verificadas.map((_, i) => i === 1),
  };
  it('devolve o mesmo objeto se nada mudou', () => {
    expect(aplicarDoc(q, marcado, {})).toBe(marcado);
    expect(aplicarDoc(q, marcado, { 1: casa('X'), 2: casa(''), 4: casa('A'), 99: casa('A') })).toBe(marcado);
  });
  it('troca a letra, limpa as marcas e não mexe no que é só daqui', () => {
    const e = aplicarDoc(q, marcado, { 1: casa('A') });
    expect(e.letras[1]).toBe('A');
    expect([e.lapis[1], e.erradas[1], e.verificadas[1]]).toEqual([false, false, false]);
    for (const k of ['cursor', 'dir', 'modoLapis', 'rastro', 'volta', 'dicas'] as const) expect(e[k]).toBe(marcado[k]);
    expect(e.concluido).toBe(false);
    expect(marcado.letras[1]).toBe('X');
  });
  it('revelar a letra que já estava lá também limpa as marcas', () => {
    const e = aplicarDoc(q, marcado, { 1: casa('X', 1, 'b', 1) });
    expect([e.reveladas[1], e.lapis[1], e.erradas[1]]).toEqual([true, false, false]);
  });
  it('casa revelada não muda mais', () => {
    const e = aplicarDoc(q, base, { 0: casa('C', 1, 'b', 1) });
    expect(aplicarDoc(q, e, { 0: casa('Z', 50) })).toBe(e);
  });
  it('o rastro fica: quem corrige pelo teclado precisa das posições', () => {
    expect(aplicarDoc(q, base, { 1: casa('A') }).rastro).toBe(base.rastro);
    expect(aplicarDoc(q, base, { 0: casa('C') }).rastro).toBe(base.rastro);
  });
  it('conclui quando a grade junta está certa, e não regride com letra atrasada', () => {
    const e = aplicarDoc(q, estadoInicial(q), cheio());
    expect(e.concluido).toBe(true);
    expect(aplicarDoc(q, e, { 0: casa('Z', 50), 1: casa('', 50) })).toBe(e);
    const r = aplicarDoc(q, e, { 0: casa('C', 50, 'b', 1) });
    expect([r.concluido, r.reveladas[0]]).toEqual([true, true]);
  });
});

describe('mensagens', () => {
  const agora = Date.UTC(2026, 5, 15);
  const dia = 24 * 60 * 60 * 1000;
  const primeiro = Date.UTC(2026, 0, 1);
  const retrato = {
    t: 'r', hash: q.hash, nome: 'João 2!', criador: true, inicio: agora - 1000, fim: 90_000, par: 'ab-1',
    doc: { 0: casa('C') }, cel: 0, dir: 'h', ajudas: 2,
  };
  const vivo = { t: 'v', hash: q.hash, doc: {}, cel: 1, dir: 'v' };
  const ler = (x: unknown) => lerMensagem(q, x, agora);
  it('aceita retrato e vivo, limpando o nome e os campos a mais', () => {
    expect(ler({ ...retrato, extra: 1 })).toEqual({ ...retrato, nome: 'joao2' });
    expect(ler({ ...retrato, inicio: null, fim: null, par: null, criador: false })).toMatchObject({ inicio: null, fim: null, par: null, criador: false });
    expect(ler({ ...vivo, extra: 1 })).toEqual(vivo);
    for (const m of [{ ...vivo, ms: 0 }, { ...vivo, ms: 30 * dia, pede: 1 }, { ...retrato, nome: 'ze', dono: 1 }]) expect(ler(m)).toEqual(m);
  });
  it('aceita os limites de início e de duração', () => {
    for (const inicio of [primeiro, agora + dia]) expect(ler({ ...retrato, inicio })).toMatchObject({ inicio });
    for (const fim of [0, 30 * dia]) expect(ler({ ...retrato, fim })).toMatchObject({ fim });
  });
  it('sem o relógio de fora, usa o de agora', () => {
    expect(lerMensagem(q, { ...retrato, inicio: primeiro })).not.toBeNull();
    expect(lerMensagem(q, { ...retrato, inicio: Date.now() + 2 * dia })).toBeNull();
  });
  it('outra grade é avisada antes de o documento ser conferido contra esta', () => {
    const fora = { 4: casa('A'), 99: casa('Z', 1, 'ana', 1) };
    for (const m of [retrato, vivo]) expect(ler({ ...m, hash: 'outra1', doc: fora, cel: 200 })).toBe('outra-grade');
    expect(ler({ ...vivo, doc: fora })).toBeNull();
  });
  const ruins: [string, unknown][] = [
    ['nada', null], ['texto', 'r'], ['lista', [vivo]], ['sem tipo', { ...vivo, t: undefined }], ['tipo estranho', { ...vivo, t: 'x' }],
    ['sem hash', { ...vivo, hash: undefined }], ['hash numérico', { ...vivo, hash: 7 }], ['hash vazio', { ...vivo, hash: '' }],
    ['hash enorme', { ...vivo, hash: 'a'.repeat(17) }], ['hash estranho', { ...retrato, hash: 'A b' }],
    ['doc ruim', { ...vivo, doc: { 0: casa('??') } }], ['sem doc', { ...vivo, doc: undefined }], ['doc em lista, outra grade', { ...vivo, hash: 'outra1', doc: [] }],
    ['cursor em casa preta', { ...vivo, cel: 4 }], ['cursor fora', { ...vivo, cel: 25 }], ['cursor negativo', { ...vivo, cel: -1 }],
    ['cursor em texto', { ...vivo, cel: '1' }], ['cursor fracionário', { ...vivo, cel: 0.5 }], ['cursor length', { ...vivo, cel: 'length' }],
    ['cursor absurdo, outra grade', { ...vivo, hash: 'outra1', cel: 1e9 }],
    ['direção', { ...vivo, dir: 'x' }], ['direção, outra grade', { ...vivo, hash: 'outra1', dir: 'x' }],
    ['nome que não é texto', { ...retrato, nome: 3 }], ['nome enorme', { ...retrato, nome: 'a'.repeat(101) }],
    ['criador', { ...retrato, criador: 1 }], ['início zero', { ...retrato, inicio: 0 }], ['início antes de 2026', { ...retrato, inicio: primeiro - 1 }],
    ['início no futuro', { ...retrato, inicio: agora + dia + 1 }], ['início fracionário', { ...retrato, inicio: agora + 0.5 }],
    ['início em texto', { ...retrato, inicio: String(agora) }], ['início ausente', { ...retrato, inicio: undefined }],
    ['fim negativo', { ...retrato, fim: -1 }], ['fim fracionário', { ...retrato, fim: 1.5 }], ['fim longo demais', { ...retrato, fim: 30 * dia + 1 }],
    ['fim em texto', { ...retrato, fim: '1' }], ['fim ausente', { ...retrato, fim: undefined }],
    ['par vazio', { ...retrato, par: '' }], ['par ausente', { ...retrato, par: undefined }], ['par enorme', { ...retrato, par: 'a'.repeat(33) }],
    ['ajudas negativas', { ...retrato, ajudas: -1 }], ['ajudas em texto', { ...retrato, ajudas: '1' }], ['ajudas demais', { ...retrato, ajudas: MAX_RELOGIO + 1 }],
    ['decorrido negativo', { ...vivo, ms: -1 }], ['decorrido fracionário', { ...vivo, ms: 1.5 }], ['decorrido longo demais', { ...vivo, ms: 30 * dia + 1 }],
    ['decorrido em texto', { ...vivo, ms: '1' }], ['decorrido nulo', { ...vivo, ms: null }], ['pedido estranho', { ...vivo, pede: true }],
    ['dono estranho', { ...retrato, dono: true }],
    ['retrato sem casa válida', { ...retrato, cel: 4 }],
  ];
  it.each(ruins)('recusa %s', (_, x) => expect(ler(x)).toBeNull());
});

describe('convite', () => {
  it('monta e lê de volta', () => {
    for (let i = 0; i < 200; i++) {
      const segredo = novoSegredo();
      expect(segredo).toMatch(/^[A-Za-z0-9_-]{21}[AQgw]$/);
      expect(lerDupla(montarDupla(7, segredo), 54)).toEqual({ n: 7, segredo });
    }
    expect(montarDupla(54, 'x')).toBe('54-x');
    expect(novoSegredo()).not.toBe(novoSegredo());
  });
  const s = 'abcdefghij_-KLMNOPQRSA';
  it.each([
    ['direta zero', `00-${s}`], ['além do total', `55-${s}`], ['um dígito', `7-${s}`], ['três dígitos', `007-${s}`],
    ['segredo curto', `07-${s.slice(1)}`], ['segredo longo', `07-A${s}`], ['último com bits sobrando', `07-${s.slice(0, -1)}B`],
    ['caractere de fora', `07-${s.slice(1, -1)}+A`], ['lixo depois', `07-${s}\n`], ['sem traço', `07${s}`], ['vazio', ''],
  ])('recusa %s', (_, t) => expect(lerDupla(t, 54)).toBeNull());
});
