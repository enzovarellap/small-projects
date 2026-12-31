import { describe, expect, it } from 'vitest';
import { Armazenamento, calcularEstatisticas } from '../lib/armazenamento';
import { Cronometro, formatarTempo } from '../lib/cronometro';
import { estadoInicial, palavraAtiva, preenchimento, reduzir, type Acao, type Estado, errosDaGrade } from '../lib/jogo';
import { normalizar } from '../lib/normalizar';
import { montarQuadro } from '../lib/quadro';
import { cruTeste } from './fixtures';

const q = montarQuadro(cruTeste);
const jogar = (e: Estado, ...acoes: Acao[]) => acoes.reduce((x, a) => reduzir(q, x, a), e);
const digitar = (texto: string): Acao[] => [...texto].map((t) => ({ tipo: 'digitar', texto: t }));
const linha = (e: Estado, l: number) => e.letras.slice(l * 5, l * 5 + 5).map((x) => x || '.').join('');
const inicio = estadoInicial(q);

describe('normalizar', () => {
  it('tira acento, cedilha e o que não é letra', () => {
    expect(normalizar('ação é PÃO-duro 7!')).toBe('ACAOEPAODURO');
    expect(normalizar(' ´~')).toBe('');
  });
});

describe('montarQuadro', () => {
  it('numera no padrão NYT a partir da grade', () => {
    expect(q.palavras.map((p) => `${p.n}${p.dir}${p.resposta}`)).toEqual([
      '1hCASA', '4hLULAR', '5hPER', '1vCALO', '2vSOL', '3vMRE',
    ]);
    expect(q.numeros.filter(Boolean)).toEqual([1, 2, 3, 4, 5]);
  });
  it('casa a pista pela resposta quando o n do arquivo está errado', () => {
    expect(q.palavras[1]!.pista).toBe('Inventada');
  });
  it('recusa grade torta', () => {
    expect(() => montarQuadro({ ...cruTeste, grade: ['AB', 'A'] })).toThrow();
  });
});

describe('navegação', () => {
  it('tocar de novo gira; célula sem palavra na outra direção não gira', () => {
    const e = jogar(inicio, { tipo: 'tocar', cel: 0 });
    expect(e.dir).toBe('v');
    expect(jogar(e, { tipo: 'tocar', cel: 0 }).dir).toBe('h');
    const semVertical = jogar(e, { tipo: 'tocar', cel: 1 });
    expect(semVertical).toMatchObject({ cursor: 1, dir: 'h' });
    expect(jogar(semVertical, { tipo: 'tocar', cel: 1 }).dir).toBe('h');
  });
  it('ignora célula preta', () => {
    expect(jogar(inicio, { tipo: 'tocar', cel: 4 })).toBe(inicio);
  });
  it('seta gira primeiro, anda depois e pula célula preta', () => {
    const gira = jogar(inicio, { tipo: 'seta', dl: 1, dc: 0 });
    expect(gira).toMatchObject({ cursor: 0, dir: 'v' });
    expect(jogar(gira, { tipo: 'seta', dl: 1, dc: 0 }).cursor).toBe(5);
    // (1,0) não tem horizontal: anda direto para (1,2), saltando a preta.
    expect(jogar(gira, { tipo: 'tocar', cel: 5 }, { tipo: 'seta', dl: 0, dc: 1 }).cursor).toBe(7);
  });
  it('seta na borda fica parada', () => {
    expect(jogar(inicio, { tipo: 'seta', dl: 0, dc: -1 }).cursor).toBe(0);
  });
  it('próxima e anterior dão a volta e caem na primeira vazia', () => {
    const e = jogar(inicio, ...digitar('CA'), { tipo: 'pista', passo: -1 });
    expect(palavraAtiva(q, e).resposta).toBe('MRE');
    expect(jogar(e, { tipo: 'pista', passo: 1 })).toMatchObject({ cursor: 2, dir: 'h' });
  });
  it('Home e End', () => {
    const fim = jogar(inicio, { tipo: 'borda', fim: true });
    expect(fim.cursor).toBe(3);
    expect(jogar(fim, { tipo: 'borda', fim: false }).cursor).toBe(0);
  });
});

describe('digitação', () => {
  it('avança e salta para a próxima pista incompleta ao fechar a palavra', () => {
    const e = jogar(inicio, ...digitar('casa'));
    expect(linha(e, 0)).toBe('CASA.');
    expect(palavraAtiva(q, e).resposta).toBe('LULAR');
  });
  it('pula células já preenchidas pelo cruzamento', () => {
    const e = jogar(inicio, { tipo: 'irPara', cel: 2, dir: 'v' }, ...digitar('S'), { tipo: 'irPara', cel: 0, dir: 'h' });
    expect(jogar(e, ...digitar('CAA')).letras.slice(0, 4).join('')).toBe('CASA');
  });
  it('no fim da palavra volta para o buraco que ficou', () => {
    const e = jogar(inicio, { tipo: 'tocar', cel: 2 }, ...digitar('SA'));
    expect(e.cursor).toBe(0);
  });
  it('sobrescrever anda só uma célula', () => {
    const e = jogar(inicio, ...digitar('XY'), { tipo: 'irPara', cel: 0, dir: 'h' }, ...digitar('C'));
    expect(e.cursor).toBe(1);
    expect(linha(e, 0)).toBe('CY...');
  });
  it('várias letras de uma vez entram em sequência e o excesso é descartado', () => {
    const e = jogar(inicio, { tipo: 'irPara', cel: 2, dir: 'h' }, ...digitar('X'), { tipo: 'irPara', cel: 0, dir: 'h' });
    const colado = jogar(e, { tipo: 'digitar', texto: 'cásarão' });
    expect(linha(colado, 0)).toBe('CASA.');
    expect(linha(colado, 2)).toBe('.....');
  });
  it('retificar troca as últimas letras (corretor e swipe)', () => {
    const e = jogar(inicio, ...digitar('CO'), { tipo: 'retificar', manter: 1, texto: 'ASA' });
    expect(linha(e, 0)).toBe('CASA.');
  });
});

describe('apagar', () => {
  it('com letra apaga e fica; vazia recua e apaga', () => {
    let e = jogar(inicio, ...digitar('CA'), { tipo: 'irPara', cel: 1, dir: 'h' }, { tipo: 'apagar' });
    expect(e.cursor).toBe(1);
    expect(linha(e, 0)).toBe('C....');
    e = jogar(e, { tipo: 'apagar' });
    expect(e.cursor).toBe(0);
    expect(linha(e, 0)).toBe('.....');
    expect(jogar(e, { tipo: 'apagar' }).cursor).toBe(0);
  });
  it('não apaga revelada: pula por cima', () => {
    const e = jogar(
      inicio, ...digitar('C'), { tipo: 'revelar', alcance: 'letra' }, { tipo: 'irPara', cel: 2, dir: 'h' }, { tipo: 'apagar' },
    );
    expect(e.cursor).toBe(0);
    expect(linha(e, 0)).toBe('.A...');
  });
  it('logo após o salto de pista desfaz a última letra', () => {
    const e = jogar(inicio, ...digitar('CASO'), { tipo: 'apagar' });
    expect(e).toMatchObject({ cursor: 3, dir: 'h' });
    expect(linha(e, 0)).toBe('CAS..');
  });
});

describe('auxílio', () => {
  it('verificar marca sem apagar e a marca some ao trocar a letra', () => {
    let e = jogar(inicio, ...digitar('CX'), { tipo: 'verificar', alcance: 'palavra' });
    expect(e.erradas[1]).toBe(true);
    expect(e.verificadas[0]).toBe(true);
    expect(e.letras[1]).toBe('X');
    e = jogar(e, { tipo: 'irPara', cel: 1, dir: 'h' }, ...digitar('A'));
    expect(e.erradas[1]).toBe(false);
  });
  it('verificar sem nada preenchido não conta uso', () => {
    expect(jogar(inicio, { tipo: 'verificar', alcance: 'grade' }).verificacoes).toBe(0);
  });
  it('limpar grade preserva reveladas', () => {
    const e = jogar(inicio, { tipo: 'revelar', alcance: 'letra' }, { tipo: 'irPara', cel: 1, dir: 'h' }, ...digitar('AS'), {
      tipo: 'limpar', alcance: 'grade',
    });
    expect(linha(e, 0)).toBe('C....');
  });
  it('lápis marca só o que foi escrito no modo lápis', () => {
    const e = jogar(inicio, ...digitar('C'), { tipo: 'alternarLapis' }, ...digitar('A'));
    expect(e.lapis.slice(0, 2)).toEqual([false, true]);
  });
});

describe('conclusão', () => {
  const preencher = (e: Estado, troca: Record<number, string> = {}) =>
    q.solucao.reduce((x, s, i) => (s ? jogar(x, { tipo: 'irPara', cel: i, dir: 'h' }, ...digitar(troca[i] ?? s)) : x), e);

  it('grade cheia com erro aponta as palavras erradas, e corrigir conclui', () => {
    expect(errosDaGrade(q, inicio)).toBeNull();
    let e = preencher(inicio, { 1: 'X' });
    expect(e.concluido).toBe(false);
    const comErro = q.palavras.flatMap((p, i) => (p.celulas.includes(1) ? [i] : []));
    expect(errosDaGrade(q, e)).toEqual({ letras: 1, palavras: comErro });
    expect(comErro).toContain(q.palavras.indexOf(palavraAtiva(q, e)));
    e = jogar(e, { tipo: 'irPara', cel: 1, dir: 'h' }, ...digitar('A'));
    expect(e.concluido).toBe(true);
    expect(errosDaGrade(q, e)).toBeNull();
  });
  it('aponta até 4 letras erradas; com 5 só diz que há erro', () => {
    const cels = q.solucao.flatMap((s, i) => (s ? [i] : []));
    const errar = (n: number) => errosDaGrade(q, preencher(inicio, Object.fromEntries(cels.slice(0, n).map((c) => [c, q.solucao[c] === 'X' ? 'Y' : 'X']))))!;
    expect(errar(4).letras).toBe(4);
    expect(errar(4).palavras.length).toBeGreaterThan(0);
    expect(errar(5)).toEqual({ letras: 5, palavras: [] });
  });
  it('revelar a grade conclui; depois só navega ou recomeça', () => {
    const e = jogar(inicio, { tipo: 'revelar', alcance: 'grade' });
    expect(e).toMatchObject({ concluido: true, revelacoes: 1 });
    expect(jogar(e, { tipo: 'limpar', alcance: 'grade' })).toBe(e);
    expect(jogar(e, { tipo: 'pista', passo: 1 }).cursor).toBe(10);
    expect(jogar(e, { tipo: 'recomecar' })).toEqual(inicio);
  });
  it('preenchimento não arredonda para 100', () => {
    expect(preenchimento(q, inicio.letras)).toBe(0);
    expect(preenchimento(q, q.solucao)).toBe(100);
  });
});

class Memoria {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem = (k: string) => void this.m.delete(k);
}

describe('armazenamento', () => {
  it('salva e restaura tudo', () => {
    const a = new Armazenamento(new Memoria());
    const e = jogar(inicio, ...digitar('CX'), { tipo: 'verificar', alcance: 'palavra' }, { tipo: 'alternarLapis' }, ...digitar('S'));
    a.salvarQuadro(q, e, 1234.5);
    expect(a.lerQuadro(q)).toEqual({ ms: 1235, estado: { ...e, rastro: [], volta: null } });
  });
  it('tolera JSON corrompido, campos estranhos e grade alterada', () => {
    const m = new Memoria();
    const a = new Armazenamento(m);
    m.setItem('entrelinhas:v1:quadro:1', '{quebrado');
    expect(a.lerQuadro(q)).toBeNull();
    m.setItem('entrelinhas:v1:quadro:1', JSON.stringify({ hash: q.hash, letras: 'Cé', cursor: 4, ms: 'x', dir: 9 }));
    expect(a.lerQuadro(q)).toMatchObject({ ms: 0, estado: { cursor: 0, dir: 'h' } });
    a.salvarQuadro(q, inicio, 1);
    expect(a.lerQuadro(montarQuadro({ ...cruTeste, grade: ['CASO#', ...cruTeste.grade.slice(1)] }))).toBeNull();
  });
  it('sobrevive a cota estourada e a armazenamento ausente', () => {
    const cheio = new Memoria();
    cheio.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(new Armazenamento(cheio).salvarQuadro(q, inicio, 0)).toBe(false);
    expect(new Armazenamento(null).lerQuadro(q)).toBeNull();
    expect(new Armazenamento(null).disponivel()).toBe(false);
  });
  it('recordes: revelar não vale melhor tempo, e o melhor não piora', () => {
    const a = new Armazenamento(new Memoria());
    a.registrarConclusao(q, { ...inicio, revelacoes: 1 }, 10);
    expect(a.lerRecordes([q]).get(1)).toMatchObject({ melhor: null, semAjuda: false });
    a.registrarConclusao(q, inicio, 500);
    a.registrarConclusao(q, inicio, 900);
    const r = a.lerRecordes([q]);
    expect(r.get(1)).toMatchObject({ melhor: 500, ms: 900, semAjuda: true });
    expect(calcularEstatisticas([q], r)).toMatchObject({ concluidos: 1, semAjuda: 1, medio: 900 });
  });
});

describe('cronômetro', () => {
  it('só conta rodando', () => {
    let t = 0;
    const c = new Cronometro(1000, () => t);
    t = 500;
    expect(c.ms).toBe(1000);
    c.rodar(true);
    t = 1500;
    c.rodar(false);
    t = 9000;
    expect(c.ms).toBe(2000);
  });
  it('formata', () => {
    expect([0, 65_000, 3_661_000].map(formatarTempo)).toEqual(['0:00', '1:05', '1:01:01']);
  });
});
