import { describe, expect, it } from 'vitest';
import { Armazenamento } from '../lib/armazenamento';
import { BANCO, bancoDe } from '../lib/banco';
import { diaDe, ehDia, faltaParaProxima, somarDias } from '../lib/dia';
import { ajudaUsada, edicaoDe, nomeDaEdicao, posicaoDe, quadradinhos, quadroDoDia, sequencias, textoDiaria, TOTAL_DIARIAS } from '../lib/diaria';
import { estadoInicial, reduzir, type Estado } from '../lib/jogo';
import { normalizar } from '../lib/normalizar';
import type { QuadroCru } from '../lib/quadro';
import { QUADROS } from '../lib/quadros';

const cruas = Object.values(import.meta.glob<Pick<QuadroCru, 'grade' | 'pistas'>[]>('../data/diarias.json', { eager: true, import: 'default' }))[0]!;
const duelos = Object.values(import.meta.glob<Pick<QuadroCru, 'grade' | 'pistas'>[]>('../data/duelos.json', { eager: true, import: 'default' }))[0]!;
const pistasDe = (q: Pick<QuadroCru, 'pistas'>) => [...q.pistas.h, ...q.pistas.v];
const resolvido = (dia: string): Estado => {
  const q = quadroDoDia(dia);
  return { ...estadoInicial(q), letras: [...q.solucao], concluido: true };
};
class Memoria {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, v);
  removeItem = (k: string) => void this.m.delete(k);
}

describe('dia', () => {
  const em = (iso: string) => diaDe(Date.parse(iso));
  it('vira à meia-noite de Brasília, seja qual for o fuso do instante', () => {
    expect(em('2027-01-02T02:59:59Z')).toBe('2027-01-01');
    expect(em('2027-01-02T03:00:00Z')).toBe('2027-01-02');
    expect(em('2027-01-02T12:00:00+09:00')).toBe('2027-01-02');
    expect(em('2027-01-01T18:59:59-08:00')).toBe('2027-01-01');
  });
  it('vira de ano e passa por 29 de fevereiro', () => {
    expect(em('2027-01-01T02:59:59Z')).toBe('2026-12-31');
    expect(em('2027-01-01T03:00:00Z')).toBe('2027-01-01');
    expect(somarDias('2028-02-28', 1)).toBe('2028-02-29');
    expect(somarDias('2028-01-01', -1)).toBe('2027-12-31');
  });
  it('não depende do fuso do aparelho', () => {
    const { env } = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process;
    const antes = env.TZ;
    try {
      for (const tz of ['Asia/Tokyo', 'Pacific/Honolulu', 'Pacific/Kiritimati', 'UTC']) {
        env.TZ = tz;
        expect(em('2027-03-10T02:30:00Z'), tz).toBe('2027-03-09');
        expect(edicaoDe(em('2027-03-10T03:30:00Z')), tz).toBe(69);
      }
    } finally {
      if (antes === undefined) delete env.TZ;
      else env.TZ = antes;
    }
  });
  it('conta o que falta para a próxima', () => {
    const falta = (iso: string) => faltaParaProxima(Date.parse(iso));
    expect([falta('2027-01-01T22:00:00Z'), falta('2027-01-02T02:00:00Z'), falta('2027-01-02T02:48:10Z'), falta('2027-01-02T02:59:59Z')]).toEqual(['5 h', '1 h', '12 min', '1 min']);
  });
  it('só aceita dia que existe', () => {
    expect(['2027-01-01', '2027-02-30', '2027-1-1', 'ontem', '__proto__'].map(ehDia)).toEqual([true, false, false, false, false]);
  });
});

describe('edição', () => {
  it('nº 1 em 1º de janeiro de 2027; a véspera é a estreia, com a última da lista', () => {
    expect(edicaoDe('2027-01-01')).toBe(1);
    expect(nomeDaEdicao('2026-12-31')).toBe('edição de estreia');
    expect(quadroDoDia('2026-12-31').id).toBe(2000 + TOTAL_DIARIAS);
    expect(quadroDoDia('2027-01-01')).toMatchObject({ id: 2001, titulo: 'Direta do dia, nº\u00a01', dia: '2027-01-01' });
  });
  it('depois da última recomeça, e o número continua', () => {
    const volta = somarDias('2027-01-01', TOTAL_DIARIAS);
    expect(nomeDaEdicao(volta)).toBe(`nº ${TOTAL_DIARIAS + 1}`);
    expect(quadroDoDia(volta).hash).toBe(quadroDoDia('2027-01-01').hash);
    expect([1, 31, 32, 62, 63, 0, -31].map((n) => posicaoDe(n, 31))).toEqual([0, 30, 0, 30, 0, 30, 30]);
  });
});

describe('sequência', () => {
  const s = (hoje: string, ...dias: string[]) => sequencias(dias, hoje);
  it('conta até hoje e atravessa o ano', () => {
    expect(s('2027-01-01', '2026-12-31', '2027-01-01')).toEqual({ atual: 2, recorde: 2 });
    expect(s('2027-01-01')).toEqual({ atual: 0, recorde: 0 });
  });
  it('sem jogar hoje ainda vale; só zera quando o dia seguinte acaba', () => {
    const feitas = ['2027-01-04', '2027-01-05', '2027-01-06'];
    expect(s('2027-01-07', ...feitas).atual).toBe(3);
    expect(s('2027-01-08', ...feitas)).toEqual({ atual: 0, recorde: 3 });
    expect(s('2027-01-08', ...feitas, '2027-01-08')).toEqual({ atual: 1, recorde: 3 });
  });
});

describe('texto para compartilhar', () => {
  const dia = '2027-01-12';
  const q = quadroDoDia(dia);
  const link = 'https://exemplo.com/#/diaria';
  const letras = q.solucao.flatMap((x, i) => (x ? [i] : []));
  const revelar = (n: number) => ({ reveladas: q.solucao.map((_, i) => letras.slice(0, n).includes(i)) });
  it('traz edição, tempo, ajuda, sequência e link', () => {
    expect(textoDiaria(q, resolvido(dia), 252_000, 5, link)).toBe(
      `Entrelinhas: direta do dia, nº 12\n4:12, sem ajuda\n${'🟩'.repeat(10)}\nSequência: 5 dias\n${link}`,
    );
    const comAjuda = textoDiaria(q, { ...resolvido(dia), verificacoes: 1, revelacoes: 2, ...revelar(2) }, 252_000, 1, link);
    expect(comAjuda).toContain('4:12, com ajuda (1 verificação e 2 revelações)');
    expect(comAjuda).not.toContain('Sequência');
  });
  it('não entrega nenhuma resposta nem pista', () => {
    for (let i = 0; i < TOTAL_DIARIAS; i++) {
      const d = somarDias('2027-01-01', i);
      const texto = textoDiaria(quadroDoDia(d), resolvido(d), 1000, 3, 'x').split('\n').slice(1).join('\n');
      for (const p of quadroDoDia(d).palavras) expect(texto).not.toContain(p.pista);
      expect(texto).not.toMatch(/[A-Z]{2,}/);
    }
  });
  it('os quadradinhos dizem quanto foi revelado', () => {
    const amarelos = (n: number) => [...quadradinhos(q, revelar(n))].filter((x) => x === '🟨').length;
    expect([0, 1, Math.round(letras.length / 2), letras.length - 1, letras.length].map(amarelos)).toEqual([0, 1, 5, 9, 10]);
    expect([...quadradinhos(q, revelar(7))]).toHaveLength(10);
  });
  it('ajuda no singular e no plural', () => {
    expect([ajudaUsada({ v: 0, r: 0 }), ajudaUsada({ v: 0, r: 1 }), ajudaUsada({ v: 3, r: 0 })]).toEqual(['sem ajuda', 'com ajuda (1 revelação)', 'com ajuda (3 verificações)']);
  });
});

describe('armazenamento da diária', () => {
  const dia = '2027-01-01';
  const q = quadroDoDia(dia);
  it('quando a grade se repete, a edição nova começa limpa e o histórico fica', () => {
    const a = new Armazenamento(new Memoria());
    a.salvarQuadro(q, resolvido(dia), 9000);
    a.registrarConclusao(q, resolvido(dia), 9000);
    expect(a.lerQuadro(q)).toMatchObject({ ms: 9000, estado: { concluido: true } });
    // Os 7 lugares de progresso são reaproveitados: nem a mesma grade no mesmo lugar traz letras velhas.
    for (const n of [TOTAL_DIARIAS, TOTAL_DIARIAS * 7]) expect(a.lerQuadro(quadroDoDia(somarDias(dia, n)))).toBeNull();
    expect([...a.lerDiarias()]).toEqual([[dia, { ms: 9000, v: 0, r: 0 }]]);
  });
  it('vale o primeiro resultado do dia, e os recordes da lista não mudam', () => {
    const a = new Armazenamento(new Memoria());
    a.registrarConclusao(q, { ...resolvido(dia), revelacoes: 2 }, 5000);
    a.registrarConclusao(q, resolvido(dia), 100);
    expect(a.lerDiarias().get(dia)).toEqual({ ms: 5000, v: 0, r: 2 });
    expect(a.lerRecordes([...QUADROS, q]).size).toBe(0);
  });
  it('desconfia do que está gravado', () => {
    const m = new Memoria();
    const a = new Armazenamento(m);
    for (const ruim of ['{quebrado', '[]', '7', 'null', '"x"']) {
      m.setItem('entrelinhas:v1:diarias', ruim);
      expect(a.lerDiarias().size, ruim).toBe(0);
    }
    m.setItem('entrelinhas:v1:diarias', '{"2027-02-30":{"ms":1},"x":{"ms":1},"2027-01-01":7,"2027-01-02":{"ms":"9","v":-1,"r":null},"2027-01-03":{"ms":5,"v":1,"r":0}}');
    expect(Object.fromEntries(a.lerDiarias())).toEqual({ '2027-01-02': { ms: 0, v: 0, r: 0 }, '2027-01-03': { ms: 5, v: 1, r: 0 } });
  });
  it('com armazenamento bloqueado, progresso e sequência valem até fechar', () => {
    const cheio = new Memoria();
    cheio.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    for (const dep of [null, cheio]) {
      const a = new Armazenamento(dep);
      const e = reduzir(q, estadoInicial(q), { tipo: 'digitar', texto: 'A' });
      expect(a.salvarQuadro(q, e, 10)).toBe(false);
      expect(a.lerQuadro(q)!.estado.letras).toEqual(e.letras);
      a.registrarConclusao(q, resolvido(dia), 100);
      expect(sequencias(a.lerDiarias().keys(), dia).atual).toBe(1);
    }
  });
});

describe('conteúdo', () => {
  it('31 diretas 8x10 com casa, seta e pista em toda palavra', () => {
    expect(TOTAL_DIARIAS).toBeGreaterThanOrEqual(31);
    for (let i = 0; i < TOTAL_DIARIAS; i++) {
      const q = quadroDoDia(somarDias('2027-01-01', i));
      expect([q.larg, q.alt], `${q.id}`).toEqual([8, 10]);
      const rs = q.palavras.map((p) => p.resposta);
      expect(new Set(rs).size, `${q.id}: resposta repetida`).toBe(rs.length);
      expect([...q.casas.values()].every((c) => c.length <= 2)).toBe(true);
      expect(q.casas.size, `${q.id}: casa sem pista`).toBe(q.solucao.filter((x) => !x).length);
      for (const p of q.palavras) {
        expect(p.casa, `${q.id} ${p.resposta}`).toBeDefined();
        expect(p.pista.length, p.pista).toBeLessThanOrEqual(42);
        expect(normalizar(p.pista).split(/[^A-Z]+/), p.pista).not.toContain(p.resposta);
      }
    }
  });
  it('desenho e pista não repetem os do duelo nem entre si', () => {
    const desenho = (q: { grade: string[] }) => q.grade.join('/').replace(/[A-Z]/g, '.');
    const todas = [...cruas, ...duelos];
    const vistos = new Set(duelos.map(desenho));
    for (const q of cruas) {
      expect(vistos.has(desenho(q))).toBe(false);
      vistos.add(desenho(q));
    }
    const pistas = todas.slice(0, cruas.length).flatMap(pistasDe).map((p) => normalizar(p.p));
    expect(new Set(pistas).size).toBe(pistas.length);
    const doDuelo = new Set(duelos.flatMap(pistasDe).map((p) => normalizar(p.p)));
    expect(pistas.filter((p) => doDuelo.has(p))).toEqual([]);
  });
  it('resposta de 5 letras ou mais não volta em menos de 7 dias', () => {
    const ultima = new Map<string, number>();
    const perto: string[] = [];
    // Uma volta e mais uma semana, porque a lista se repete.
    for (let n = 0; n < cruas.length + 7; n++)
      for (const { r } of pistasDe(cruas[n % cruas.length]!)) {
        if (r.length < 5) continue;
        if (n - (ultima.get(r) ?? -9) < 7) perto.push(`${r} ${n + 1}`);
        ultima.set(r, n);
      }
    expect(perto).toEqual([]);
  });
  it('banco: de 2 a 9 respostas, todas do quadro', () => {
    for (let i = 0; i < TOTAL_DIARIAS; i++) {
      const rs = new Set(pistasDe(cruas[i]!).map((p) => p.r));
      const b = BANCO[2001 + i] ?? [];
      expect(b.length, `${2001 + i}`).toBeGreaterThanOrEqual(2);
      expect(b.length).toBeLessThanOrEqual(9);
      expect(b.filter((p) => !rs.has(normalizar(p)))).toEqual([]);
      expect(bancoDe(2001 + i).flatMap(([, p]) => p)).toHaveLength(b.length);
    }
  });
});
