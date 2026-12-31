import { describe, expect, it } from 'vitest';
import { Armazenamento } from '../lib/armazenamento';
import { diretaDuelo, TEMAS, TEMAS_DAS_DIRETAS, TOTAL_DIRETAS } from '../lib/diretasDuelo';
import {
  acharConvite, descreverRegras, juntarDuelo, juntarRival, lerCodigo, lerConvite, lerDuelo, limparNome, montarCodigo, montarConvite, novoDuelo, placar,
  nivelCom, sortearDiretas, temaDoDuelo, vencedorDa, type Marca,
} from '../lib/duelo';
import { custoPalavra, estadoComIniciais, estadoInicial, reduzir } from '../lib/jogo';
import { BANCO, bancoDe } from '../lib/banco';
import { Cronometro } from '../lib/cronometro';
import { normalizar } from '../lib/normalizar';
import { QUADROS } from '../lib/quadros';

const j = (nome: string, ...marcas: Marca[]) => ({ nome, marcas });

describe('diretas do duelo', () => {
  const todas = Array.from({ length: TOTAL_DIRETAS }, (_, i) => diretaDuelo(i + 1));
  it('30 normais, 10 difíceis e 8 de cada tema, nesta ordem', () => {
    expect(TOTAL_DIRETAS).toBe(64);
    expect(TEMAS).toEqual(['Música BR', 'Futebol', 'Anime e Games']);
    expect(TEMAS_DAS_DIRETAS).toEqual([...Array(40).fill(null), ...TEMAS.flatMap((t) => Array(8).fill(t))]);
    for (const q of todas.slice(40)) expect([q.larg, q.alt]).toEqual([8, 10]);
  });
  it('dentro de um tema, resposta de 4 letras ou mais não se repete', () => {
    for (const t of TEMAS) {
      const r = todas.filter((q) => q.tema === t).flatMap((q) => q.palavras.map((p) => p.resposta)).filter((x) => x.length > 3);
      expect(r.filter((x, i) => r.indexOf(x) !== i), t).toEqual([]);
    }
  });
  it('toda palavra tem pista curta, casa e seta, e nenhuma casa fica vazia', () => {
    for (const q of todas) {
      for (const p of q.palavras) {
        expect(p.pista, `${q.titulo} ${p.resposta}`).not.toMatch(/indispon/);
        expect(p.pista.length, p.pista).toBeLessThanOrEqual(42);
        expect(p.casa, `${q.titulo} ${p.resposta}`).toBeDefined();
        const palavras = normalizar(p.pista).toUpperCase().split(/[^A-Z]+/);
        if (p.resposta.length > 2) expect(palavras, `${p.resposta}: ${p.pista}`).not.toContain(p.resposta);
      }
      expect(q.casas.size, q.titulo).toBe(q.solucao.filter((s) => !s).length);
      expect(new Set(q.palavras.map((p) => p.resposta)).size, `${q.titulo} repete palavra`).toBe(q.palavras.length);
    }
  });
  it('palavras de 4 letras ou mais quase não se repetem entre duelos', () => {
    const r = todas.flatMap((q) => q.palavras.map((p) => p.resposta)).filter((x) => x.length > 3);
    expect(1 - new Set(r).size / r.length).toBeLessThan(0.06);
  });
  it('os ids não colidem com os quadros da lista', () => {
    expect(QUADROS.some((q) => q.id > 1000)).toBe(false);
  });
});

const M = 'm2010203abc';
const jid = (id: string, nome: string, ...marcas: Marca[]) => ({ id, nome, marcas });
const lido = (texto: string) => {
  const c = lerConvite(texto, TOTAL_DIRETAS);
  return c && c !== 'incompleto' ? c : null;
};

describe('convite', () => {
  it('código leva nível, pessoas e de 1 a 5 diretas', () => {
    for (const regras of [{ diretas: [7], nivel: 'f', pessoas: 6, dica: 0, banco: false }, { diretas: [31, 32, 33, 34, 35], nivel: 'd', pessoas: 2, dica: 30, banco: true }] as const) {
      const c = montarCodigo({ ...regras, diretas: [...regras.diretas] });
      expect(c).toMatch(/^[a-z0-9]{7,}$/);
      expect(lerCodigo(c, TOTAL_DIRETAS)).toEqual(regras);
    }
    expect(montarCodigo({ diretas: [1], nivel: 'm', pessoas: 2, dica: 20, banco: true })).not.toBe(montarCodigo({ diretas: [1], nivel: 'm', pessoas: 2, dica: 20, banco: true }));
  });
  it('link de antes das ajudas abre sem dica e sem banco', () => {
    expect(lerCodigo(M, TOTAL_DIRETAS)).toEqual({ diretas: [1, 2, 3], nivel: 'm', pessoas: 2, dica: 0, banco: false });
    expect(lerCodigo('m2010203gabc', TOTAL_DIRETAS)).toMatchObject({ dica: 20, banco: true });
  });
  it('aceite de quem ainda não jogou passa pelo link', () => {
    const texto = montarConvite(M, [jid('kfzq', 'beto', null, null, null)]);
    expect(texto).toMatch(/^duelo-[a-z0-9-]+$/);
    expect(lido(`#${texto}`)?.jogadores).toEqual([jid('kfzq', 'beto', null, null, null)]);
  });
  it('leva todo mundo de uma vez, com desistência e tempo que parece desistência', () => {
    const gente = [jid('aaaa', 'ana', 201_400, 'x', null), jid('bbbb', '', 3300, null, null), jid('cccc', 'ana', 'x', 'x', 'x')];
    expect(lido(montarConvite(M, gente))?.jogadores).toEqual(gente);
  });
  it('link da primeira versão continua valendo', () => {
    const texto = montarConvite('010230', [j('ana', 201_440, 'x', null)]);
    expect(lido(`#${texto}`)).toEqual({ codigo: '010230', regras: { diretas: [1, 2, 30], nivel: 'm', pessoas: 2, dica: 0, banco: false }, jogadores: [j('ana', 201_400, 'x', null)] });
    expect(montarConvite('010203', [j('ana', null, null, null)])).toBe('duelo-010203');
  });
  it('recusa link cortado, adulterado sem querer ou de direta que não existe', () => {
    const inteiro = montarConvite(M, [jid('kfzq', 'ana', 90_000, 80_000, 70_000), jid('bbbb', 'beto', 90_000, null, 'x')]);
    for (let n = 7; n < inteiro.length; n++) {
      const r = lerConvite(inteiro.slice(0, n), TOTAL_DIRETAS);
      if (r !== 'incompleto') expect(r).toMatchObject({ codigo: M, jogadores: [] });
    }
    for (const ruim of ['duelo-010199', 'duelo-010101', 'duelo-0102', 'duelo-010203-ana-1-2-3-zz', 'duelo-abc', 'duelo-m1010203abc', 'duelo-m201', 'duelo-z20102abc'])
      expect(lerConvite(ruim, TOTAL_DIRETAS)).toBe('incompleto');
    expect(lerConvite('#quadro-3', TOTAL_DIRETAS)).toBeNull();
  });
  it('acha o link no meio da mensagem colada', () => {
    const c = montarConvite(M, [jid('kfzq', 'beto', null, null, null)]);
    expect(acharConvite(`Aceitei o duelo de diretas! Toque:\nhttps://claude.ai/artifact/abc#${c}\n`)).toBe(c.slice(6));
    expect(acharConvite('oi, bora jogar duelo?')).toBeNull();
  });
  it('nome vira só letras e números', () => expect(limparNome(' José-Ç <b>')).toBe('josecb'));
});

describe('placar', () => {
  it('cada direta tem seu vencedor; quem ganha mais, leva', () => {
    const a = j('a', 1000, 5000, 9000);
    const b = j('b', 2000, 4000, 'x');
    expect([0, 1, 2].map((r) => vencedorDa([a, b], r))).toEqual([0, 1, 0]);
    expect(placar([a, b])).toEqual({ pontos: [2, 1], campeao: 0, noTempo: false });
  });
  it('sem vencedor enquanto alguém não terminou', () => {
    expect(placar([j('a', 1000, 2000, 3000), j('b', 900, null, null)])).toEqual({ pontos: [0, 1], campeao: null, noTempo: false });
    expect(placar([j('a', 1000, 2000, 3000)]).campeao).toBeNull();
  });
  it('vitórias iguais: soma dos tempos; tudo igual: empate', () => {
    expect(placar([j('a', 1000, 5000, 3000), j('b', 2000, 3000, 3000)])).toMatchObject({ campeao: 1, noTempo: true });
    expect(placar([j('a', 1000, 'x', 'x'), j('b', 'x', 1000, 'x')]).campeao).toBe('empate');
    expect(vencedorDa([j('a', 1000), j('b', 1040)], 0)).toBe('empate');
  });
  it('com três vagas, ninguém ganha até o terceiro jogar', () => {
    const dois = [j('a', 1000), j('b', 2000)];
    expect(placar(dois, 3)).toEqual({ pontos: [0, 0], campeao: null, noTempo: false });
    expect(placar([...dois, j('c', 500)], 3)).toEqual({ pontos: [0, 0, 1], campeao: 2, noTempo: false });
  });
});

describe('duelo por tema', () => {
  const sortear = (nivel: 'f' | 'm' | 'd', tema: string | null, quantas = 5, jogados: string[] = []) => sortearDiretas(TEMAS_DAS_DIRETAS, { nivel, quantas, tema }, jogados);
  it('com tema, só saem diretas dele, no fácil e no médio', () => {
    for (const t of TEMAS) for (const n of ['f', 'm'] as const) {
      const ds = sortear(n, t);
      expect(new Set(ds).size).toBe(5);
      expect(ds.map((d) => diretaDuelo(d).tema)).toEqual(Array(5).fill(t));
      expect(temaDoDuelo(ds, TEMAS_DAS_DIRETAS)).toBe(t);
    }
  });
  it('misturado e difícil nunca trazem direta temática', () => {
    for (const n of ['f', 'm', 'd'] as const) {
      const ds = sortear(n, null, TOTAL_DIRETAS);
      expect(ds).toHaveLength(n === 'd' ? 10 : 30);
      expect(ds.every((d) => TEMAS_DAS_DIRETAS[d - 1] === null)).toBe(true);
    }
  });
  it('dentro do tema, saem primeiro as que ainda não foram jogadas', () => {
    const jogado = montarCodigo({ diretas: [49, 50, 51, 52, 53], nivel: 'm', pessoas: 2, dica: 0, banco: false });
    expect(sortear('m', 'Futebol', 3, [jogado]).sort((a, b) => a - b)).toEqual([54, 55, 56]);
  });
  it('o tema aparece na descrição, sai das diretas e não muda o link', () => {
    const regras = { nivel: 'm', pessoas: 2, dica: 20, banco: true } as const;
    expect(descreverRegras({ ...regras, diretas: [49, 50, 51] }, TEMAS_DAS_DIRETAS)).toBe('3 diretas de Futebol, nível médio, 2 pessoas');
    expect(descreverRegras({ ...regras, diretas: [64] }, TEMAS_DAS_DIRETAS)).toBe('1 direta de Anime e Games, nível médio, 2 pessoas');
    expect(descreverRegras({ ...regras, diretas: [1, 2, 3] }, TEMAS_DAS_DIRETAS)).toBe('3 diretas, nível médio, 2 pessoas');
    expect(descreverRegras({ ...regras, diretas: [1, 49] }, TEMAS_DAS_DIRETAS)).toBe('2 diretas, nível médio, 2 pessoas');
    expect(montarCodigo({ ...regras, diretas: [49, 50, 51] }, 'abc')).toBe('m2495051gabc');
  });
  it('tema não tem difícil: o pedido vira médio', () => {
    expect((['f', 'm', 'd'] as const).map((n) => nivelCom('Futebol', n))).toEqual(['f', 'm', 'm']);
    expect(nivelCom(null, 'd')).toBe('d');
  });
});

describe('duelo guardado', () => {
  const novo = (quando: number) => ({ ...novoDuelo(quando, 3, true), id: 'eueu' });
  it('sorteia primeiro as diretas que ainda não saíram, só do nível pedido', () => {
    const jogados = Array.from({ length: 9 }, (_, i) => montarCodigo({ diretas: [i * 3 + 1, i * 3 + 2, i * 3 + 3], nivel: 'm', pessoas: 2, dica: 20, banco: true }));
    expect(sortearDiretas(TEMAS_DAS_DIRETAS, { nivel: 'f', quantas: 3 }, jogados).sort((a, b) => a - b)).toEqual([28, 29, 30]);
    const dificeis = sortearDiretas(TEMAS_DAS_DIRETAS, { nivel: 'd', quantas: 5 }, jogados);
    expect(dificeis).toHaveLength(5);
    expect(Math.min(...dificeis)).toBeGreaterThan(30);
  });
  it('quem aceitou entra no placar antes de jogar, e os tempos chegam aos poucos', () => {
    const d = juntarRival(novo(1), jid('anaa', 'ana', null, null, null));
    expect(d.rivais).toHaveLength(1);
    const e = juntarRival(juntarRival(d, jid('anaa', 'ana', 1000, null, null)), jid('anaa', 'ana', 500, 2000, null));
    expect(e.rivais).toEqual([jid('anaa', 'ana', 1000, 2000, null)]);
    expect(juntarRival(e, jid('anaa', 'ana', 1000, null, null))).toBe(e);
  });
  it('não entra gente além das vagas, nem eu mesmo; apelidos iguais não se misturam', () => {
    const d = juntarRival(novo(1), jid('anaa', 'ana', null, null, null), 3);
    expect(juntarRival(d, jid('eueu', 'enzo', null, null, null), 3)).toBe(d);
    const e = juntarRival(d, jid('outr', 'ana', null, null, null), 3);
    expect(e.rivais).toHaveLength(2);
    expect(juntarRival(e, jid('mais', 'bia', null, null, null), 3)).toBe(e);
  });
  it('o duelo aberto agora não apaga os tempos que estavam no banco', () => {
    const banco = { ...novo(1), marcas: [1000, 2000, null] as Marca[] };
    const aqui = { ...novoDuelo(9, 3, false), rivais: [jid('eueu', 'enzo', null, null, null), jid('beto', 'beto', 900, null, null)] };
    expect(juntarDuelo(banco, aqui)).toEqual({ ...banco, quando: 9, rivais: [jid('beto', 'beto', 900, null, null)] });
  });
  it('grava e lê, e dado estranho não derruba', () => {
    const banco = new Map<string, string>();
    const a = new Armazenamento({ getItem: (k) => banco.get(k) ?? null, setItem: (k, v) => void banco.set(k, v), removeItem: (k) => void banco.delete(k) });
    const d = { ...novo(5), marcas: [1000, 'x', null] as Marca[], rivais: [jid('anaa', 'ana', null, 7, 8)] };
    a.gravarDuelo(M, d);
    a.gravarDuelo('040506', novo(9));
    expect(a.lerDuelos().map(([c]) => c)).toEqual(['040506', M]);
    expect(a.lerDuelos()[1]![1]).toEqual(d);
    expect(lerDuelo({ marcas: [NaN, -1, 'y'], rivais: [null, { marcas: [NaN, -1, 'y'] }] })).toMatchObject({ marcas: [null, null, null], aceito: true });
    expect(lerDuelo(3)).toBeNull();
  });
  it('no fácil a primeira letra de cada palavra já vem, e a grade não vem pronta', () => {
    for (let n = 1; n <= TOTAL_DIRETAS; n++) {
      if (n > 30 && n <= 40) continue; // as difíceis não têm o nível fácil
      const q = diretaDuelo(n);
      const e = estadoComIniciais(q);
      expect(q.palavras.every((p) => e.letras[p.celulas[0]!] === p.resposta[0])).toBe(true);
      expect(e.letras.filter((l, i) => q.solucao[i] && !l).length, q.titulo).toBeGreaterThan(15);
      expect(e.letras[e.cursor], q.titulo).toBe('');
    }
  });
});

describe('ajudas', () => {
  const q = diretaDuelo(1);
  it('banco: poucas respostas, todas do quadro, no formato das revistas', () => {
    const todos = [...QUADROS, ...Array.from({ length: TOTAL_DIRETAS }, (_, i) => diretaDuelo(i + 1))];
    for (const x of todos) {
      const respostas = new Set(x.palavras.map((p) => p.resposta));
      const grupos = bancoDe(x.id);
      const palavras = grupos.flatMap(([, ps]) => ps);
      expect(palavras.length, x.titulo).toBeGreaterThanOrEqual(2);
      expect(palavras.length, x.titulo).toBeLessThanOrEqual(Math.min(9, Math.ceil(respostas.size / 4)));
      expect(new Set(palavras.map(normalizar)).size).toBe(palavras.length);
      for (const [n, ps] of grupos) {
        for (const p of ps) {
          expect(respostas.has(normalizar(p)), `${x.titulo}: ${p}`).toBe(true);
          expect(p).toBe(p.toLowerCase());
          expect(normalizar(p)).toHaveLength(n);
        }
        expect(ps.map(normalizar)).toEqual(ps.map(normalizar).sort());
      }
      expect(grupos.map(([n]) => n)).toEqual(grupos.map(([n]) => n).sort((a, b) => a - b));
    }
    // De 2001 em diante são as diretas do dia, conferidas em diaria.test.ts.
    expect(Object.keys(BANCO).filter((id) => Number(id) <= 2000)).toHaveLength(todos.length);
  });
  it('a palavra custa no máximo três letras, e menos quando falta menos', () => {
    const p = q.palavras.find((x) => x.celulas.length > 4)!;
    let e = reduzir(q, estadoInicial(q), { tipo: 'irPara', cel: p.celulas[0]!, dir: p.dir });
    expect(custoPalavra(e, p)).toBe(3);
    for (const c of p.celulas.slice(1)) e = reduzir(q, reduzir(q, e, { tipo: 'irPara', cel: c, dir: p.dir }), { tipo: 'revelar', alcance: 'letra' });
    expect(custoPalavra(e, p)).toBe(1);
  });
  it('a dica soma no relógio parado ou andando', () => {
    let agora = 0;
    const c = new Cronometro(0, () => agora);
    c.rodar(true);
    agora = 5000;
    c.somar(20_000);
    expect(c.ms).toBe(25_000);
    c.rodar(false);
    c.somar(1000);
    expect(c.ms).toBe(26_000);
  });
});
