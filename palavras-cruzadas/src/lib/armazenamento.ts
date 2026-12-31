import { ehDia, numeroDo } from './dia';
import { lerDuelo, limparNome, type Duelo } from './duelo';
import { estadoInicial, type Estado } from './jogo';
import { palavraEm, type Faixa, type Quadro } from './quadro';

const PREFIXO = 'entrelinhas:v1:';

export interface Salvo {
  estado: Estado;
  ms: number;
}

/** Histórico que sobrevive ao "recomeçar". */
export interface Recorde {
  hash: string;
  /** Tempo da última conclusão. */
  ms: number;
  /** Melhor tempo sem revelar nada; null se sempre revelou. */
  melhor: number | null;
  /** Já concluiu alguma vez sem verificar nem revelar. */
  semAjuda: boolean;
}

/** Uma direta do dia concluída: tempo, verificações e revelações. */
export interface Diaria {
  ms: number;
  v: number;
  r: number;
}

type Deposito = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function depositoPadrao(): Deposito | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // cookies bloqueados fazem o próprio acesso lançar
  }
}

const numero = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
const objeto = (x: unknown): Record<string, unknown> | null =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null;

/** Só a semana mais recente fica com as letras; o resultado de cada dia está em "diarias", que não se apaga. */
const chaveDoQuadro = (q: Quadro) => (q.dia ? `diaria:${numeroDo(q.dia) % 7}` : `quadro:${q.id}`);

const bits = (v: boolean[]) => v.map((b) => (b ? '1' : '0')).join('');
const deBits = (x: unknown, letras: string[]) =>
  letras.map((l, i) => l !== '' && typeof x === 'string' && x[i] === '1');

export class Armazenamento {
  private readonly dep: Deposito | null;
  /** O que o navegador não quis gravar vale até a página fechar. */
  private readonly memoria = new Map<string, string>();

  constructor(dep: Deposito | null = depositoPadrao()) {
    this.dep = dep;
  }

  private ler(chave: string): unknown {
    try {
      return JSON.parse(this.memoria.get(chave) ?? this.dep?.getItem(PREFIXO + chave) ?? 'null');
    } catch {
      return null;
    }
  }

  private gravar(chave: string, valor: unknown): boolean {
    const texto = JSON.stringify(valor);
    try {
      if (!this.dep) throw new Error('sem armazenamento');
      this.dep.setItem(PREFIXO + chave, texto);
      this.memoria.delete(chave);
      return true;
    } catch {
      this.memoria.set(chave, texto); // cota estourada ou armazenamento bloqueado: o jogo segue em memória
      return false;
    }
  }

  /** O navegador aceita gravar? */
  disponivel(): boolean {
    return this.gravar('teste', 1);
  }

  salvarQuadro(q: Quadro, e: Estado, ms: number): boolean {
    return this.gravar(chaveDoQuadro(q), {
      dia: q.dia,
      hash: q.hash,
      letras: q.solucao.map((_, i) => e.letras[i] || '.').join(''),
      lapis: bits(e.lapis),
      verificadas: bits(e.verificadas),
      erradas: bits(e.erradas),
      reveladas: bits(e.reveladas),
      cursor: e.cursor,
      dir: e.dir,
      modoLapis: e.modoLapis,
      verificacoes: e.verificacoes,
      revelacoes: e.revelacoes,
      ms: Math.round(ms),
    });
  }

  /** null quando não há progresso, está corrompido ou é de outra versão da grade. */
  lerQuadro(q: Quadro): Salvo | null {
    const s = objeto(this.ler(chaveDoQuadro(q)));
    if (!s || s.hash !== q.hash || s.dia !== q.dia || typeof s.letras !== 'string') return null;
    const texto = s.letras;
    const letras = q.solucao.map((sol, i) => (sol && /^[A-Z]$/.test(texto[i] ?? '') ? texto[i]! : ''));
    const reveladas = deBits(s.reveladas, letras).map((r, i) => r && letras[i] === q.solucao[i]);
    const cursor = typeof s.cursor === 'number' && q.solucao[s.cursor] ? s.cursor : null;
    const base = estadoInicial(q);
    return {
      ms: numero(s.ms),
      estado: {
        ...base,
        letras,
        reveladas,
        lapis: deBits(s.lapis, letras),
        verificadas: deBits(s.verificadas, letras),
        erradas: deBits(s.erradas, letras),
        cursor: cursor ?? base.cursor,
        dir: palavraEm(q, cursor ?? base.cursor, s.dir === 'v' ? 'v' : 'h').dir,
        modoLapis: s.modoLapis === true,
        verificacoes: numero(s.verificacoes),
        revelacoes: numero(s.revelacoes),
        // Derivado das letras: não dá para o arquivo dizer "concluído" com grade errada.
        concluido: letras.every((l, i) => l === q.solucao[i]),
      },
    };
  }

  lerUltimo(): number | null {
    return numero(this.ler('ultimo')) || null;
  }

  gravarUltimo(id: number) {
    this.gravar('ultimo', id);
  }

  lerRecordes(quadros: Quadro[]): Map<number, Recorde> {
    const cru = objeto(this.ler('recordes')) ?? {};
    const mapa = new Map<number, Recorde>();
    for (const q of quadros) {
      const r = objeto(cru[q.id]);
      if (!r || r.hash !== q.hash) continue;
      mapa.set(q.id, {
        hash: q.hash,
        ms: numero(r.ms),
        melhor: typeof r.melhor === 'number' ? numero(r.melhor) : null,
        semAjuda: r.semAjuda === true,
      });
    }
    return mapa;
  }

  /** Diretas do dia concluídas, por dia. */
  lerDiarias(): Map<string, Diaria> {
    return new Map(Object.entries(objeto(this.ler('diarias')) ?? {}).flatMap(([dia, x]): [string, Diaria][] => {
      const d = objeto(x);
      return d && ehDia(dia) ? [[dia, { ms: numero(d.ms), v: numero(d.v), r: numero(d.r) }]] : [];
    }));
  }

  registrarConclusao(q: Quadro, e: Estado, ms: number) {
    if (q.dia) {
      // Vale o primeiro resultado do dia, e nada disso entra nos recordes da lista.
      const feitas = this.lerDiarias();
      if (!feitas.has(q.dia)) this.gravar('diarias', { ...Object.fromEntries(feitas), [q.dia]: { ms: Math.round(ms), v: e.verificacoes, r: e.revelacoes } });
      return;
    }
    const todos = objeto(this.ler('recordes')) ?? {};
    const antes = this.lerRecordes([q]).get(q.id);
    const valido = e.revelacoes === 0 ? Math.round(ms) : null;
    const melhores = [antes?.melhor, valido].filter((x) => x != null);
    const novo: Recorde = {
      hash: q.hash,
      ms: Math.round(ms),
      melhor: melhores.length ? Math.min(...melhores) : null,
      semAjuda: (antes?.semAjuda ?? false) || e.verificacoes + e.revelacoes === 0,
    };
    this.gravar('recordes', { ...todos, [q.id]: novo });
  }

  /** Duelos por código, do mais recente para o mais antigo. */
  lerDuelos(): [string, Duelo][] {
    return Object.entries(objeto(this.ler('duelos')) ?? {})
      .flatMap(([c, x]): [string, Duelo][] => {
        const d = lerDuelo(x);
        return d ? [[c, d]] : [];
      })
      .sort((a, b) => b[1].quando - a[1].quando);
  }

  gravarDuelo(codigo: string, d: Duelo) {
    this.gravar('duelos', Object.fromEntries([[codigo, d], ...this.lerDuelos().filter(([c]) => c !== codigo)].slice(0, 40)));
  }

  lerNome(): string {
    return limparNome(String(this.ler('nome') ?? ''));
  }

  gravarNome(nome: string) {
    this.gravar('nome', nome);
  }

  lerTema(): 'claro' | 'escuro' | null {
    const t = this.ler('tema');
    return t === 'claro' || t === 'escuro' ? t : null;
  }

  gravarTema(t: 'claro' | 'escuro' | null) {
    this.gravar('tema', t);
  }
}

export interface Estatisticas {
  concluidos: number;
  semAjuda: number;
  medio: number | null;
  melhorPorFaixa: Record<Faixa, number | null>;
}

export function calcularEstatisticas(quadros: Quadro[], recordes: Map<number, Recorde>): Estatisticas {
  const melhorPorFaixa: Estatisticas['melhorPorFaixa'] = { 1: null, 2: null, 3: null, 4: null, 5: null, 6: null };
  let soma = 0;
  let semAjuda = 0;
  let concluidos = 0;
  for (const q of quadros) {
    const r = recordes.get(q.id);
    if (!r) continue;
    concluidos++;
    soma += r.ms;
    if (r.semAjuda) semAjuda++;
    const atual = melhorPorFaixa[q.faixa];
    if (r.melhor !== null) melhorPorFaixa[q.faixa] = atual === null ? r.melhor : Math.min(atual, r.melhor);
  }
  return { concluidos, semAjuda, medio: concluidos ? soma / concluidos : null, melhorPorFaixa };
}
