import { ehDia, numeroDo } from './dia';
import { juntarRival, lerCodigo, lerDuelo, limparNome, terminou, type Duelo } from './duelo';
import { lerRegistro, registroDe, type Registros } from './placarGeral';
import { dicasAbertas, estadoInicial, type Estado } from './jogo';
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
  /** Dicas sobre a palavra; ausente quando não houve. */
  d?: number;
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

const MAX_DUELOS = 40;
const maisNovo = (a: [string, Duelo], b: [string, Duelo]) => b[1].quando - a[1].quando;
const duelosDe = (x: unknown): [string, Duelo][] =>
  Object.entries(objeto(x) ?? {}).flatMap(([c, y]): [string, Duelo][] => {
    const d = lerDuelo(y);
    return d ? [[c, d]] : [];
  });
function lerJson(texto: string | null | undefined): unknown {
  try {
    return JSON.parse(texto ?? 'null');
  } catch {
    return null;
  }
}

/** Só a semana mais recente fica com as letras; o resultado de cada dia está em "diarias", que não se apaga. */
const chaveDoQuadro = (q: Quadro) => (q.dia ? `diaria:${numeroDo(q.dia) % 7}` : `quadro:${q.id}`);

const bits = (v: boolean[]) => v.map((b) => (b ? '1' : '0')).join('');
const deBits = (x: unknown, letras: string[]) =>
  letras.map((l, i) => l !== '' && typeof x === 'string' && x[i] === '1');

export class Armazenamento {
  private readonly dep: Deposito | null;
  /** O que o navegador recusou guardar: vale até a página fechar. */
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
    this.memoria.set(chave, texto);
    try {
      if (!this.dep) return false;
      this.dep.setItem(PREFIXO + chave, texto);
      this.memoria.delete(chave);
      return true;
    } catch {
      return false; // cota estourada ou armazenamento bloqueado: o jogo segue em memória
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
      dicas: e.dicas.join(''),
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
        dicas: base.dicas.map((_, i) => (typeof s.dicas === 'string' && /[12]/.test(s.dicas[i] ?? '') ? Number(s.dicas[i]) : 0)),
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
      return d && ehDia(dia) ? [[dia, { ms: numero(d.ms), v: numero(d.v), r: numero(d.r), ...(numero(d.d) && { d: numero(d.d) }) }]] : [];
    }));
  }

  registrarConclusao(q: Quadro, e: Estado, ms: number) {
    if (q.dia) {
      // Vale o primeiro resultado do dia, e nada disso entra nos recordes da lista.
      const feitas = this.lerDiarias();
      if (!feitas.has(q.dia)) this.gravar('diarias', { ...Object.fromEntries(feitas), [q.dia]: { ms: Math.round(ms), v: e.verificacoes, r: e.revelacoes, ...(dicasAbertas(e) && { d: dicasAbertas(e) }) } });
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
      semAjuda: (antes?.semAjuda ?? false) || e.verificacoes + e.revelacoes + dicasAbertas(e) === 0,
    };
    this.gravar('recordes', { ...todos, [q.id]: novo });
  }

  /** Duelos por código, do mais recente para o mais antigo. */
  lerDuelos(): [string, Duelo][] {
    return duelosDe(this.ler('duelos')).sort(maisNovo);
  }

  /** `d` com o que outra aba já guardou: sem isso, a aba parada apagaria tempos, relógio, aviso e revanche. O mesmo objeto se nada muda. */
  comGuardado(codigo: string, d: Duelo): Duelo {
    const antes = this.lerDuelo(codigo);
    if (!antes || antes.id !== d.id || antes.marcas.length !== d.marcas.length) return d;
    const falta = d.marcas.some((m, i) => m === null && antes.marcas[i] !== null);
    const sobra = d.marcas.some((m, i) => m !== null && antes.marcas[i] === null);
    const marcas = falta ? d.marcas.map((m, i) => m ?? antes.marcas[i]!) : d.marcas;
    // O relógio só para quando a direta ganha marca.
    const inicio = falta ? antes.inicio : sobra ? d.inicio : (d.inicio ?? antes.inicio);
    const revanche = (terminou(marcas) ? antes.revanche : undefined) ?? d.revanche;
    const aceito = d.aceito || antes.aceito;
    const avisou = d.avisou || antes.avisou;
    const de = d.de ?? antes.de;
    const quando = Math.max(d.quando, antes.quando);
    const mudou = falta || quando !== d.quando || inicio !== d.inicio || revanche !== d.revanche || aceito !== d.aceito || avisou !== d.avisou || de !== d.de;
    const pessoas = lerCodigo(codigo, 99)?.pessoas;
    return antes.rivais.reduce((x, r) => juntarRival(x, r, pessoas), mudou ? { ...d, quando, marcas, inicio, aceito, ...(avisou && { avisou }), ...(revanche && { revanche }), ...(de && { de }) } : d);
  }

  gravarDuelo(codigo: string, novo: Duelo) {
    const d = { ...this.comGuardado(codigo, novo), ...(novo.revanche && { revanche: novo.revanche }) };
    const todos: [string, Duelo][] = [[codigo, d], ...this.lerDuelos().filter(([c]) => c !== codigo)];
    this.registrar(todos); // antes de os mais velhos saírem
    // A aba que só soube de uma mudança feita em outra não grava de volta: por cima iria a lista dela, talvez já velha,
    // e sumiria o duelo que a outra acabou de criar.
    if (JSON.stringify(this.lerDuelo(codigo)) === JSON.stringify(lerDuelo(d))) return;
    this.gravar('duelos', Object.fromEntries(todos.slice(0, MAX_DUELOS)));
  }

  lerDuelo(codigo: string): Duelo | null {
    return this.lerDuelos().find(([c]) => c === codigo)?.[1] ?? null;
  }

  /** A chave já presa a cada rival do duelo, por id. */
  lerDonos(codigo: string): Map<string, string> {
    return new Map(this.lerDuelo(codigo)?.rivais.flatMap(({ id, chave }): [string, string][] => (id && chave ? [[id, chave]] : [])));
  }

  /**
   * `texto`: a lista que outra aba acabou de gravar. Se esta gravou no mesmo instante, com uma cópia de antes, o duelo
   * novo da outra sumiu; quem ficou aberta o devolve.
   */
  devolverDuelos(texto: string | null) {
    const aqui = this.lerDuelos();
    const todos = [...aqui, ...duelosDe(lerJson(texto)).filter(([c]) => !aqui.some(([x]) => x === c))].sort(maisNovo).slice(0, MAX_DUELOS);
    if (todos.some((d) => !aqui.includes(d))) this.gravar('duelos', Object.fromEntries(todos));
  }

  /** Um registro por código, que não muda mais: contar o mesmo duelo de novo não soma. */
  private registrar(duelos: [string, Duelo][]): Registros {
    const antes: Registros = {};
    for (const [c, x] of Object.entries(objeto(this.ler('placar')) ?? {})) {
      const r = lerRegistro(x);
      if (r) antes[c] = r;
    }
    const novos: Registros = {};
    for (const [c, d] of duelos) {
      const r = !(c in antes) && registroDe(d, lerCodigo(c, 99)?.pessoas ?? 2);
      if (r) novos[c] = r;
    }
    if (!Object.keys(novos).length) return antes;
    const todos = { ...antes, ...novos };
    this.gravar('placar', todos);
    return todos;
  }

  /** Resultado de todo duelo já terminado aqui, também dos que estavam guardados antes de existir placar. */
  lerPlacar(): Registros {
    return this.registrar(this.lerDuelos());
  }

  /** Duplas por convite, cruas: quem confere é salaDupla.ts. */
  lerDuplas(): Record<string, unknown> {
    return objeto(this.ler('duplas')) ?? {};
  }

  gravarDuplas(duplas: Record<string, unknown>) {
    this.gravar('duplas', duplas);
  }

  /** Segredo deste aparelho, que dá a assinatura dele em cada dupla. Nunca sai daqui. */
  lerSemente(): string {
    const s = this.ler('semente');
    if (typeof s === 'string' && /^[0-9a-f]{64}$/.test(s)) return s;
    const nova = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
    this.gravar('semente', nova);
    return nova;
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
