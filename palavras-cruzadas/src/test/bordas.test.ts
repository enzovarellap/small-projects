import { describe, expect, it, vi } from 'vitest';
import { Armazenamento, calcularEstatisticas } from '../lib/armazenamento';
import { bancoDe } from '../lib/banco';
import { Cronometro } from '../lib/cronometro';
import { dicasDe } from '../lib/dicas';
import { juntarDuelo, juntarRival, lerConvite, lerDuelo, montarConvite, novoDuelo, sortearDiretas, type Duelo } from '../lib/duelo';
import { errosDaGrade, estadoInicial, reduzir, type Acao, type Estado } from '../lib/jogo';
import { lerRegistro, somar } from '../lib/placarGeral';
import { montarQuadro, palavraEm } from '../lib/quadro';
import { criarRevanche } from '../lib/revanche';
import { hifenizar } from '../lib/silabas';
import { cruTeste } from './fixtures';

const q = montarQuadro(cruTeste);
const inicio = estadoInicial(q);
const jogar = (e: Estado, ...acoes: Acao[]) => acoes.reduce((x, a) => reduzir(q, x, a), e);
const cheia = (e: Estado): Estado => ({ ...e, letras: [...q.solucao] });

describe('quadro com arquivo incompleto', () => {
  const recusa = (grade: string[]) => () => montarQuadro({ ...cruTeste, grade });
  it('recusa grade vazia e grade sem nenhuma palavra', () => {
    expect(recusa([])).toThrow('Quadro 1: grade inválida');
    expect(recusa(['A#', '#B'])).toThrow('Quadro 1: sem palavras');
  });
  it('sem pistas nem título, joga assim mesmo e diz o que falta', () => {
    const semNada = montarQuadro({ ...cruTeste, titulo: '', pistas: undefined as never });
    expect(semNada.titulo).toBe('Quadro 1');
    expect(new Set(semNada.palavras.map((p) => p.pista))).toEqual(new Set(['(pista indisponível)']));
  });
  it('célula preta ou de fora da grade cai na primeira palavra', () => {
    for (const cel of [4, 999]) expect(palavraEm(q, cel, 'h')).toBe(q.palavras[0]);
  });
});

describe('jogadas que não têm o que fazer devolvem o mesmo estado', () => {
  it.each<[string, Acao]>([
    ['ir para célula preta', { tipo: 'irPara', cel: 4, dir: 'h' }],
    ['ir para palavra que não existe', { tipo: 'irParaPalavra', indice: 99 }],
    ['digitar só símbolos', { tipo: 'digitar', texto: '7!' }],
    ['corrigir o que não foi digitado', { tipo: 'retificar', manter: 3, texto: 'A' }],
  ])('%s', (_, acao) => expect(jogar(inicio, acao)).toBe(inicio));
  it('revelar de novo a mesma letra não conta outra ajuda', () => {
    const e = jogar(inicio, { tipo: 'revelar', alcance: 'letra' });
    expect(e.revelacoes).toBe(1);
    expect(jogar(e, { tipo: 'revelar', alcance: 'letra' })).toBe(e);
  });
});

it('corretor que apaga tudo o que digitou volta ao começo da palavra', () => {
  const e = jogar(inicio, { tipo: 'digitar', texto: 'CA' }, { tipo: 'retificar', manter: 0, texto: '' });
  expect(e.letras.join('')).toBe('');
  expect(e).toMatchObject({ cursor: 0, dir: 'h', rastro: [] });
});
it('limpar a célula apaga só ela e deixa o cursor parado', () => {
  const e = jogar(inicio, { tipo: 'digitar', texto: 'CAS' }, { tipo: 'tocar', cel: 1 }, { tipo: 'limparCelula' });
  expect(e.letras.slice(0, 4)).toEqual(['C', '', 'S', '']);
  expect(e.cursor).toBe(1);
});
it('grade cheia e certa não tem erro a mostrar, mesmo antes de ser dada por concluída', () => {
  expect(errosDaGrade(q, cheia(inicio))).toBeNull();
  expect(errosDaGrade(q, { ...cheia(inicio), concluido: true })).toBeNull();
});

describe('cronômetro', () => {
  it('sem relógio dado, usa o do aparelho', () => {
    const agora = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const c = new Cronometro();
    c.rodar(true);
    agora.mockReturnValue(3500);
    expect(c.ms).toBe(2500);
    agora.mockRestore();
  });
  it('zerar enquanto anda recomeça do zero e segue andando', () => {
    let t = 0;
    const c = new Cronometro(500, () => t);
    c.rodar(true);
    t = 1000;
    c.zerar();
    expect(c.ms).toBe(0);
    t = 1200;
    expect(c.ms).toBe(200);
  });
});

it('quadro sem linha no banco devolve lista vazia', () => expect(bancoDe(99_999)).toEqual([]));
it('resposta sem dica escrita ainda tem duas dicas', () => {
  expect(dicasDe({ resposta: 'XQZW', pista: 'nada' })).toEqual(['Tem 4 letras', 'Começa com X e termina com W']);
});
it('hifeniza palavra que termina em "gu" sem ler além do fim', () => {
  expect(hifenizar('caracagu').replaceAll('\u00ad', '-')).toBe('ca-ra-ca-gu');
});

describe('armazenamento', () => {
  it('sem localStorage, guarda em memória e diz que não é para valer', () => {
    vi.stubGlobal('localStorage', undefined);
    const a = new Armazenamento();
    expect(a.disponivel()).toBe(false);
    a.gravarNome('ana');
    expect(a.lerNome()).toBe('ana');
    vi.unstubAllGlobals();
  });
  it('duelo e registro estragados somem sem levar os outros', () => {
    const m = new Map([
      ['entrelinhas:v1:duelos', JSON.stringify({ m201gabc: null, m202gabc: { quando: 5, marcas: [100], id: 'abcd' }, zzz: { quando: 4, marcas: [100], rivais: [{ nome: 'beto', marcas: [200] }] } })],
      ['entrelinhas:v1:placar', JSON.stringify({ m203gabc: { rivais: 3 }, m204gabc: { quando: 1, rivais: [{ nome: 'bia', r: 'd' }] } })],
    ]);
    const a = new Armazenamento({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) });
    expect(a.lerDuelos().map(([c]) => c)).toEqual(['m202gabc', 'zzz']);
    // Código que esta versão não lê conta como duelo de duas pessoas.
    expect(a.lerPlacar()).toEqual({
      m204gabc: { quando: 1, rivais: [{ nome: 'bia', r: 'd' }] },
      zzz: { quando: 4, rivais: [{ nome: 'beto', r: 'v' }] },
    });
  });
  it('sem nenhum quadro feito não há tempo médio', () => {
    expect(calcularEstatisticas([q], new Map())).toMatchObject({ concluidos: 0, semAjuda: 0, medio: null });
  });
});

describe('duelo', () => {
  const d = (id: string, marcas: Duelo['marcas'], mais: Partial<Duelo> = {}): Duelo => ({ ...novoDuelo(1, marcas.length, false), id, marcas, ...mais });
  it('código ilegível no histórico não atrapalha o sorteio', () => {
    expect(sortearDiretas([null, null], { nivel: 'm', quantas: 2 }, ['nada']).sort()).toEqual([1, 2]);
  });
  it('convite sem ninguém leva só o código, e jogador sem nome nem id vira zeros', () => {
    expect(montarConvite('m201gabc')).toBe('duelo-m201gabc');
    const link = montarConvite('m201gabc', [{ nome: '', marcas: [null] }]);
    expect(link).toMatch(/^duelo-m201gabc-0-0-0-[a-z0-9]{2}$/);
    expect(lerConvite(link, 10)).toMatchObject({ jogadores: [{ nome: '', marcas: [null] }] });
  });
  it('tempo com letra maiúscula é recusado mesmo com a conferência certa', () => {
    const corpo = 'm201gabc-ana-abcd-1K';
    let h = 7;
    for (const c of corpo) h = (h * 31 + c.charCodeAt(0)) % 1296;
    expect(lerConvite(`duelo-${corpo}-${h.toString(36).padStart(2, '0')}`, 10)).toBe('incompleto');
  });
  it('duelo guardado sem tempos é lido como o de três diretas da primeira versão', () => {
    expect(lerDuelo({})).toMatchObject({ quando: 0, inicio: null, marcas: [null, null, null], rivais: [], aceito: true });
  });
  it('rival sem id é achado pelo nome; só ele muda, e nada muda se não há novidade', () => {
    const antes = d('eueu', [null], { rivais: [{ id: 'aaaa', nome: 'ana', marcas: [null] }, { nome: 'beto', marcas: [null] }] });
    const depois = juntarRival(antes, { nome: 'beto', marcas: [300] }, 3);
    expect(depois.rivais).toEqual([antes.rivais[0], { nome: 'beto', marcas: [300] }]);
    expect(juntarRival(depois, { nome: 'beto', marcas: [300] }, 3)).toBe(depois);
  });
  it('juntar dois aparelhos fica com o mais adiantado e soma aceite, criador, aviso e revanche', () => {
    const la = d('eueu', [100, null], { quando: 5, aceito: false, criador: false, avisou: true, de: 'm203gabc', rivais: [{ id: 'aaaa', nome: 'ana', marcas: [null, null] }] });
    const aqui = d('outr', [100, 200], { quando: 9, aceito: true, criador: true, revanche: 'm204gabc', rivais: [{ id: 'eueu', nome: 'eu', marcas: [100, null] }] });
    const junto = juntarDuelo(la, aqui);
    expect(junto).toMatchObject({ id: 'eueu', quando: 9, marcas: [100, 200], aceito: true, criador: true, avisou: true, revanche: 'm204gabc', de: 'm203gabc' });
    expect(junto.rivais.map((r) => r.id)).toEqual(['aaaa']);
    // Do outro lado, a revanche e a origem também valem.
    expect(juntarDuelo({ ...aqui, de: undefined }, { ...la, avisou: undefined })).toMatchObject({ id: 'outr', marcas: [100, 200], revanche: 'm204gabc', de: 'm203gabc' });
  });
  it('revanche que cairia num código já jogado sorteia outro', () => {
    const primeiro = criarRevanche('m201gabc', [null], []);
    const segundo = criarRevanche('m201gabc', [null], [primeiro]);
    expect(segundo).toMatch(/^m201g[a-z]{3}$/);
    expect(segundo).not.toBe(primeiro);
  });
});

describe('placar geral', () => {
  it('registro sem nome não derruba a leitura', () => {
    expect(lerRegistro({ quando: 1, rivais: [{ r: 'v' }] })).toEqual({ quando: 1, rivais: [{ nome: '', r: 'v' }] });
  });
  it('rival que apagou o apelido continua com o nome já conhecido', () => {
    expect(somar({
      a: { quando: 1, rivais: [{ id: 'aaaa', nome: 'ana', r: 'v' }] },
      b: { quando: 2, rivais: [{ id: 'aaaa', nome: '', r: 'd' }] },
    })).toEqual([{ nome: 'ana', v: 1, d: 1, e: 0 }]);
  });
});
