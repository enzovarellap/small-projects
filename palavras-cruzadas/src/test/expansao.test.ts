import { describe, expect, it } from 'vitest';
import { Armazenamento } from '../lib/armazenamento';
import { estadoInicial, reduzir } from '../lib/jogo';
import { montarQuadro, type QuadroCru } from '../lib/quadro';
import { hifenizar } from '../lib/silabas';
import { ladosDaCelula, rolagemPara } from '../lib/visao';
import { cruDireta, cruTeste } from './fixtures';

const reais = import.meta.glob<QuadroCru>('../data/puzzles/*.json', { eager: true, import: 'default' });

// Versão publicada em 31/12/2026, quando 12 quadros ainda não abertos trocaram palavras repetidas. Se este teste falhar, há progresso de jogador em risco.
const HASHES = ['1pgpdv6', 'ynyof8', '10anweo', 'ww58np', 'ta4h2n', '1kkpsxe', '14109jw', 'vvf746', '19d7smt', 'jxnkya', '2653qp', 'eunnaw', '6d3983', '1hznldt', '1d0iexi', '1iwxmfk', '1yilq0x', '1ftrfmo', 'myxfq7', '7q5ueg', 'd80z1x', '1glgg94', 'hw64e3', '1cunxpl', '1jn2egf', 'op33e3', 'jzjy6z', '2dn7ym', '1aewxk1', '31ytez', 'qwh8le', 'ewfz9o', '1hs1pir', 'bh7fd6', 'h8ymdi', '1qefop0', '15vcnno', '1tdqcew', 'jmwzgm', '1xank1o', '1vd4b16', '18jjmkt', 'x2diir', '1yctckt', '1ppbkgn', '802cyl', 'p36ah1', '1cr2sry', 'o55zo9', 'fcmmpa', '1u0r8xn', 'n4xgaw', '1m5fr68', '72k1oq', 'eh7fc1', '1evgiw6', 'fsx69x', '14g2t1g', '1xmpr1z', 'kh77s4', '1yxrmb5', 'g1k901', '7d45cy', '1pxm0z', '1txwsml', '1nh72hz', '1drw2cu', 'zaevzl', 'hycucl', 'b7qbl', 'rf46dw', '1120oq7', '1g9kg61', 'zkkj4d', 'nje495', '1nwa7wt', '16ew5cc', '19sint3', '131ukst', 'btciro', '1h5s14z', '12odbo3', '1u80tj4', 'c7hxrm', '1tumb9a', 'qzkm06', 'mxko1j', '1ielbml', '10pc9iq', 'ax0419', '11vreo2', 'u7f0ft', '16ttuyo', '1qnvtyn', '1clv6ea', '1gxwui7', '10gpcrn', '1chw4y4', 'huj5p4', 's9ukni', '1210lgt', 'y4yqgj', 'g2jw9s', '1gal7gs', 'i11zyv', '15utpx8', 'myaio4', 'o56d0c', 'bbe7cw', '3czwr', '4y4qxe', '1e1egrc', '1rqrd62', '8xdrq3', '5ansbi', 'q94jx', '1ohy6r5', '1toj5xi', 'gkuy56', '8o9ld0'];

describe('progresso de quem já joga', () => {
  it('o hash dos quadros 1 a 120 não muda: é ele que liga o salvo à grade', () => {
    const hashes = Object.values(reais).map(montarQuadro).sort((a, b) => a.id - b.id).map((q) => q.hash);
    expect(hashes).toEqual(HASHES);
  });

  it('lê um salvo e um recorde gravados pela versão de 20 quadros', () => {
    const q = montarQuadro(cruTeste);
    const banco = new Map([
      ['entrelinhas:v1:quadro:1', '{"hash":"bi42d3","letras":"CX...................SA..","lapis":"0100000000000000000000000","verificadas":"1000000000000000000000000","erradas":"0100000000000000000000000","reveladas":"0000000000000000000000000","cursor":2,"dir":"h","modoLapis":true,"verificacoes":1,"revelacoes":0,"ms":83500}'],
      ['entrelinhas:v1:recordes', '{"1":{"hash":"bi42d3","ms":91000,"melhor":83000,"semAjuda":true}}'],
      ['entrelinhas:v1:ultimo', '1'],
    ]);
    const antes = JSON.stringify([...banco]);
    const a = new Armazenamento({
      getItem: (k) => banco.get(k) ?? null,
      setItem: (k, v) => void banco.set(k, v),
      removeItem: (k) => void banco.delete(k),
    });
    const s = a.lerQuadro(q)!;
    expect(s.ms).toBe(83500);
    expect(s.estado).toMatchObject({ cursor: 2, dir: 'h', modoLapis: true, verificacoes: 1, concluido: false });
    expect(s.estado.letras.slice(0, 2)).toEqual(['C', 'X']);
    expect([s.estado.lapis[1], s.estado.verificadas[0], s.estado.erradas[1]]).toEqual([true, true, true]);
    expect(a.lerRecordes([q]).get(1)).toEqual({ hash: q.hash, ms: 91000, melhor: 83000, semAjuda: true });
    expect(a.lerUltimo()).toBe(1);
    expect(JSON.stringify([...banco]), 'ler não pode alterar o que está salvo').toBe(antes);
    // Concluir um quadro novo não mexe nos recordes antigos.
    const d = montarQuadro(cruDireta);
    a.registrarConclusao(d, estadoInicial(d), 1000);
    expect(a.lerRecordes([q, d]).size).toBe(2);
  });
});

describe('direta', () => {
  const q = montarQuadro(cruDireta);
  const palavra = (r: string) => q.palavras.find((p) => p.resposta === r)!;

  it('liga cada pista à sua casa e seta, e no máximo duas por casa', () => {
    expect([palavra('SOL').casa, palavra('SOL').seta]).toEqual([0, 'd']);
    expect(palavra('LAR')).toMatchObject({ casa: 8, seta: 'd' });
    expect(Math.max(...[...q.casas.values()].map((c) => c.length))).toBe(2);
  });
  it('a seta reta fica em cima da dobrada', () => {
    expect(q.casas.get(0)!.map((i) => q.palavras[i]!.seta)).toEqual(['d', 'db']);
  });
  it('sem casa possível a palavra continua jogável', () => {
    expect(palavra('PAR').casa).toBeUndefined();
    const e = reduzir(q, estadoInicial(q), { tipo: 'irParaPalavra', indice: q.palavras.indexOf(palavra('PAR')) });
    expect(e).toMatchObject({ cursor: 4, dir: 'h' });
  });
  it('cruzada comum não tem casas', () => {
    expect(montarQuadro(cruTeste)).toMatchObject({ direta: false, casas: new Map() });
  });
});

describe('hifenizar', () => {
  const ver = (t: string) => hifenizar(t).replaceAll('\u00ad', '-');
  it('divide pelas sílabas e deixa as curtas inteiras', () => {
    expect(ver('Personagem de Machado')).toBe('Per-so-na-gem de Ma-cha-do');
    expect(ver('instrumento brasileiro')).toBe('ins-tru-men-to bra-si-lei-ro');
    expect(ver('Previdência, carro, qualquer')).toBe('Pre-vi-dên-cia, carro, qual-quer');
  });
  it('não deixa a primeira letra sozinha', () => {
    expect(ver('abacaxi igreja alegria')).toBe('aba-ca-xi igre-ja ale-gria');
  });
  it('só acrescenta hífen opcional', () => {
    const t = 'Aplicativo de mensagens "instantâneas" (2 palavras)?';
    expect(hifenizar(t).replaceAll('\u00ad', '')).toBe(t);
  });
});

describe('tamanho e rolagem', () => {
  const grade = (larg: number, alt: number) => ({ ...montarQuadro(cruTeste), larg, alt });
  it('13x13 cabe em 360px; 15x15 mantém o mínimo legível e oferece visão geral', () => {
    const m = { larg: 352, alt: 480 };
    expect(ladosDaCelula(grade(13, 13), m)).toEqual({ leitura: 25, geral: 25, compacta: false });
    expect(ladosDaCelula(grade(15, 15), m)).toEqual({ leitura: 25, geral: 22, compacta: false });
  });
  it('direta: no celular abre com todas as colunas à vista; em tela larga, com a pista na casa', () => {
    const q = { ...montarQuadro(cruDireta), larg: 11, alt: 15 };
    const { leitura, geral, compacta } = ladosDaCelula(q, { larg: 352, alt: 300 });
    expect(leitura).toBeGreaterThanOrEqual(66);
    expect(geral).toBeGreaterThanOrEqual(30);
    expect(geral * 11 + 14).toBeLessThanOrEqual(352);
    expect(compacta).toBe(true);
    expect(ladosDaCelula(q, { larg: 1000, alt: 700 }).compacta).toBe(false);
  });
  it('rola o mínimo e desiste da casa quando ela não cabe junto', () => {
    expect(rolagemPara(0, 300, [100, 170], [30, 170], 20)).toBe(0);
    expect(rolagemPara(0, 300, [400, 470], [330, 470], 20)).toBe(190);
    expect(rolagemPara(0, 300, [600, 670], [0, 670], 20)).toBe(390);
    expect(rolagemPara(500, 300, [10, 80], [10, 80], 20)).toBe(0);
  });
});
