import type { Armazenamento } from './armazenamento';
import type { Canal, Ouvinte, Rede } from './canal';
import { Cronometro, formatarTempo } from './cronometro';
import { juntar, lerDoc, lerDupla, lerMensagem, MAX_FIM, type Doc, type Retrato, type Vivo } from './dupla';
import { limparNome, mostrarNome, type Nivel } from './duelo';
import { dicasAbertas, palavraCheia, type Estado } from './jogo';
import { PartidaDupla } from './partidaDupla';
import { palavraEm, type Dir, type Quadro } from './quadro';

/**
 * Sala da direta em dupla: quem está nela, quando começou, quando acabou e o que mandar ao outro.
 * Só duas pessoas. Cada lado prende o primeiro par válido e ignora o resto; se dois convidados entram
 * ao mesmo tempo, vale o que quem criou prendeu.
 */
const JUNTA = 250;
/** O vivo pode se perder: cada um repete o que mudou há pouco. */
const REPETE = 3000;
const SINAL = 15_000;
/** Sem notícia por este tempo, a pessoa saiu. */
const SUMIU = 40_000;
/** Diferença de relógio que vale um salto no tempo da tela. */
const SALTO = 2000;
const MAX_DUPLAS = 10;

type Local = Pick<Estado, 'cursor' | 'dir' | 'modoLapis' | 'dicas' | 'verificacoes' | 'revelacoes'>;

export interface Par {
  /** Inteira: é ela que diz se a mensagem é mesmo dele. */
  pubkey: string;
  nome: string;
  ajudas: number;
}

/** O que este aparelho guarda de uma dupla. */
export interface Guardada {
  hash: string;
  /** Quando foi aberta aqui pela última vez. */
  quando: number;
  criador: boolean;
  /** Só quem criou sabe; para o outro, as letras dadas já vêm no documento. */
  nivel: Nivel;
  par: Par | null;
  inicio: number | null;
  /** O `inicio` saiu do relógio deste aparelho. */
  dono: boolean;
  /** O mesmo instante no relógio daqui. null: o dono ainda não disse há quanto tempo joga. */
  daqui: number | null;
  fim: number | null;
  /** Minhas, somadas as das outras abas. */
  ajudas: number;
  doc: Doc;
  /** null até a primeira vez que a grade abre. */
  local: Local | null;
}

export const idDe = (pubkey: string) => pubkey.slice(0, 16);

export const novaDupla = (q: Quadro, nivel: Nivel, criador: boolean): Guardada => ({
  hash: q.hash, quando: Date.now(), criador, nivel, par: null, inicio: null, dono: false, daqui: null, fim: null, ajudas: 0, doc: {}, local: null,
});

const menor = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));
const numero = (x: unknown) => (Number.isSafeInteger(x) && (x as number) >= 0 ? (x as number) : null);
const objeto = (x: unknown) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : null);

/** null se estiver corrompida ou for de outra versão da grade. */
export function lerGuardada(q: Quadro, x: unknown): Guardada | null {
  const g = objeto(x);
  const doc = g && lerDoc(q, g.doc);
  if (!doc || g.hash !== q.hash) return null;
  const p = objeto(g.par);
  const l = objeto(g.local);
  const dicas = l?.dicas;
  return {
    hash: q.hash,
    quando: numero(g.quando) ?? 0,
    criador: g.criador === true,
    nivel: g.nivel === 'f' || g.nivel === 'd' ? g.nivel : 'm',
    par: p && /^[0-9a-f]{64}$/.test(String(p.pubkey)) ? { pubkey: String(p.pubkey), nome: limparNome(String(p.nome)), ajudas: numero(p.ajudas) ?? 0 } : null,
    inicio: numero(g.inicio),
    dono: g.dono === true,
    daqui: numero(g.daqui),
    fim: numero(g.fim),
    ajudas: numero(g.ajudas) ?? 0,
    doc,
    local: l && q.solucao[Number(l.cursor)]
      ? {
        cursor: Number(l.cursor), dir: palavraEm(q, Number(l.cursor), l.dir === 'v' ? 'v' : 'h').dir, modoLapis: l.modoLapis === true,
        dicas: q.palavras.map((_, i) => Math.min(2, numero(Array.isArray(dicas) ? dicas[i] : 0) ?? 0)),
        verificacoes: numero(l.verificacoes) ?? 0, revelacoes: numero(l.revelacoes) ?? 0,
      }
      : null,
  };
}

/** O começo mais cedo, com o que se sabe dele. */
function primeiroInicio(a: Guardada, b: Guardada): Pick<Guardada, 'inicio' | 'dono' | 'daqui'> {
  const deB = b.inicio !== null && (a.inicio === null || b.inicio < a.inicio || (b.inicio === a.inicio && a.daqui === null));
  const { inicio, dono, daqui } = deB ? b : a;
  return { inicio, dono, daqui };
}

/** O menor, mas quem ouviu o dono do início vale mais que quem só tem o próprio relógio. */
function fimDe(a: Guardada, b: Guardada): number | null {
  if ((a.daqui === null) === (b.daqui === null)) return menor(a.fim, b.fim);
  return a.daqui === null ? (b.fim ?? a.fim) : (a.fim ?? b.fim);
}

/** Ajudas só aumentam: um recado atrasado ou de outra aba não diminui a conta. */
const juntarPar = (a: Par | null, b: Par | null): Par | null => (a && b?.pubkey === a.pubkey ? { ...a, ajudas: Math.max(a.ajudas, b.ajudas) } : a ?? b);

/** Junta com o que outra aba guardou: nenhuma letra some. */
export function guardarDupla(dep: Armazenamento, convite: string, q: Quadro, g: Guardada) {
  const antes = lerGuardada(q, dep.lerDuplas()[convite]);
  const junta: Guardada = antes
    ? {
      ...g, ...primeiroInicio(g, antes), par: juntarPar(g.par, antes.par), fim: fimDe(g, antes),
      ajudas: Math.max(g.ajudas, antes.ajudas), doc: juntar(antes.doc, g.doc), local: g.local ?? antes.local,
    }
    : g;
  const quando = (x: unknown) => numero(objeto(x)?.quando) ?? 0;
  const outras = Object.entries(dep.lerDuplas()).filter(([c]) => c !== convite).sort((a, b) => quando(b[1]) - quando(a[1]));
  dep.gravarDuplas(Object.fromEntries([[convite, junta], ...outras.slice(0, MAX_DUPLAS - 1)]));
}

export function esquecerDupla(dep: Armazenamento, convite: string) {
  dep.gravarDuplas(Object.fromEntries(Object.entries(dep.lerDuplas()).filter(([c]) => c !== convite)));
}

export interface Item {
  convite: string;
  n: number;
  quadro: Quadro;
  guardada: Guardada;
}

/** Da mais recente para a mais antiga. */
export function listarDuplas(dep: Armazenamento, total: number, quadroDe: (n: number) => Quadro): Item[] {
  return Object.entries(dep.lerDuplas())
    .flatMap(([convite, x]): Item[] => {
      const n = lerDupla(convite, total)?.n;
      const quadro = n ? quadroDe(n) : null;
      const guardada = quadro && lerGuardada(quadro, x);
      return guardada ? [{ convite, n: n!, quadro: quadro!, guardada }] : [];
    })
    .sort((a, b) => b.guardada.quando - a.guardada.quando);
}

/** No fácil, a primeira letra de cada palavra. Relógio 0, que ninguém mais usa, separa a letra dada da revelada como ajuda. */
export function letrasDadas(q: Quadro, autor: string): Doc {
  return Object.fromEntries(q.palavras.map((p) => [p.celulas[0]!, { l: q.solucao[p.celulas[0]!]!, r: 0, a: autor, v: 1 as const }]));
}

/** Quantas letras cada um pôs na grade; reveladas à parte, e as que já vieram não contam. */
export function contarLetras(doc: Doc, eu: string): { minhas: number; dele: number; reveladas: number } {
  const casas = Object.values(doc).filter((c) => c.l);
  const escritas = casas.filter((c) => !c.v);
  const minhas = escritas.filter((c) => c.a === eu).length;
  return { minhas, dele: escritas.length - minhas, reveladas: casas.filter((c) => c.v && c.r > 0).length };
}

/** O tempo vem do início: não pausa nem acumula. */
class RelogioDeParede extends Cronometro {
  private readonly ler: () => number;
  constructor(ler: () => number) {
    super();
    this.ler = ler;
  }
  override get ms() {
    return this.ler();
  }
  override rodar() {
    /* corre sozinho */
  }
}

/** O que a tela mostra. */
export interface Vista {
  rede: Rede;
  /** Quem abriu o link e ainda não tocou em "Entrar" só olha: não manda nada. */
  entrou: boolean;
  criador: boolean;
  /** Já há outra pessoa no meu lugar. */
  cheia: boolean;
  /** O outro tem outra versão desta grade. */
  outraGrade: boolean;
  /** Acabei de chegar e o par ainda não teve tempo de responder. */
  procurando: boolean;
  par: { nome: string; presente: boolean; cel: number; dir: Dir; ajudas: number } | null;
  /** Minhas. */
  ajudas: number;
  inicio: number | null;
  fim: number | null;
}

export interface OpcoesSala {
  quadro: Quadro;
  /** Minha chave nesta sala. */
  pubkey: string;
  nome: string;
  /** null: abri o link de alguém pela primeira vez. */
  guardada: Guardada | null;
  /** `conhecidos`: a chave do par já preso, para o canal nunca deixá-lo de fora. */
  abrirCanal: (ouvinte: Ouvinte, conhecidos: string[]) => Canal;
  guardar: (g: Guardada) => void;
  /** A sala já estava completa: não sobra nada a guardar. */
  esquecer: () => void;
  /** O relógio do aparelho. */
  agora?: () => number;
}

export class Sala {
  readonly quadro: Quadro;
  readonly partida: PartidaDupla;
  /** Meu id no documento. */
  readonly eu: string;
  private readonly o: OpcoesSala;
  private readonly canal: Canal;
  private g: Guardada;
  private nome: string;
  private entrou: boolean;
  private cheia = false;
  private outraGrade = false;
  private redeDoCanal: Rede = 'ligando';
  /** O par que outra aba minha já prendeu. */
  private esperado: string | null = null;
  private procurando = false;
  /** Início no relógio daqui, pelo último tempo que o dono mandou. */
  private inicioOuvido: number | null = null;
  private readonly agora: () => number;
  /** Ajudas que outra aba minha deu e esta não. */
  private deOutraAba = 0;
  private posicaoDele: { cel: number; dir: Dir } | null = null;
  /** Última notícia do par; null = não está. */
  private vistoEm: number | null = null;
  /** Quando cada casa mudou aqui. */
  private readonly mudadas = new Map<number, number>();
  private vista: Vista;
  private readonly ouvintes = new Set<() => void>();
  private fechada = false;
  private alarmeDoVivo: ReturnType<typeof setTimeout> | undefined;
  private alarmeDoSumico: ReturnType<typeof setTimeout> | undefined;
  private alarmeDaProcura: ReturnType<typeof setTimeout> | undefined;
  private readonly sinal: ReturnType<typeof setInterval>;
  private ultimaPosicao: string;
  private ultimasAjudas: number;

  constructor(o: OpcoesSala) {
    this.o = o;
    this.agora = o.agora ?? Date.now;
    this.quadro = o.quadro;
    this.eu = idDe(o.pubkey);
    this.nome = o.nome;
    this.entrou = !!o.guardada;
    this.g = o.guardada ?? novaDupla(o.quadro, 'm', false);
    this.partida = new PartidaDupla(o.quadro, {
      autor: this.eu,
      cronometro: new RelogioDeParede(() => this.tempo()),
      doc: this.g.criador && this.g.nivel === 'f' ? juntar(this.g.doc, letrasDadas(o.quadro, this.eu)) : this.g.doc,
      ...(this.g.local && { local: this.g.local }),
      aoMudar: (delta) => {
        for (const i of Object.keys(delta)) this.mudadas.set(Number(i), this.agora());
        this.agendarVivo();
        this.mandarRetrato();
      },
      aoSalvar: () => this.guardar(),
    });
    this.ultimaPosicao = this.minhaPosicao();
    this.deOutraAba = Math.max(0, this.g.ajudas - this.ajudas());
    this.ultimasAjudas = this.ajudas();
    this.procurar();
    this.vista = this.montarVista();
    this.canal = o.abrirCanal(
      {
        aoReceber: (autor, dados) => this.receber(autor, dados),
        aoMudarRede: (r) => {
          const voltou = r === 'ligado' && this.redeDoCanal !== r;
          this.redeDoCanal = r;
          if (voltou) {
            this.procurar();
            // Ainda dentro de abrirCanal não há por onde mandar.
            this.agendarVivo();
          }
          this.avisar();
        },
      },
      this.g.par ? [this.g.par.pubkey] : [],
    );
    this.partida.assinar(this.aoJogar);
    this.sinal = setInterval(() => document.hidden || this.mandarVivo(), SINAL);
    document.addEventListener('visibilitychange', this.aoTrocarDeTela);
    addEventListener('online', this.avisar);
    addEventListener('offline', this.avisar);
    this.guardar();
    this.apresentar();
  }

  ler = (): Vista => this.vista;

  assinar = (f: () => void): (() => void) => {
    this.ouvintes.add(f);
    return () => this.ouvintes.delete(f);
  };

  entrar(nome: string) {
    if (this.entrou || this.cheia) return;
    this.nome = nome;
    this.entrou = true;
    this.procurar();
    this.guardar();
    this.apresentar();
    this.avisar();
  }

  comecar() {
    if (!this.entrou || this.g.inicio !== null) return;
    this.g.inicio = this.g.daqui = this.agora();
    this.g.dono = true;
    this.guardar();
    this.apresentar();
    this.avisar();
  }

  /** Na primeira vez, põe cada um numa ponta da grade, longe das letras que já vieram. */
  posicionar() {
    if (this.g.local) return;
    const { palavras } = this.quadro;
    const ordem = this.g.criador ? palavras : [...palavras].reverse();
    const p = ordem.find((x) => !palavraCheia(this.partida.estado, x));
    if (p) this.partida.jogar({ tipo: 'irParaPalavra', indice: palavras.indexOf(p) });
    this.g.local = this.local();
    this.guardar();
  }

  /** Duração até agora, ou a final. */
  tempo(): number {
    const { inicio, daqui, fim } = this.g;
    return fim ?? (inicio === null ? 0 : Math.max(0, this.agora() - (daqui ?? inicio)));
  }

  /** Verificações, revelações e dicas pedidas aqui. */
  ajudas(): number {
    const { estado } = this.partida;
    return estado.verificacoes + estado.revelacoes + dicasAbertas(estado) + this.deOutraAba;
  }

  fechar() {
    if (this.fechada) return;
    this.fechada = true;
    this.desligar();
    this.canal.fechar();
  }

  private desligar() {
    clearTimeout(this.alarmeDoVivo);
    clearTimeout(this.alarmeDoSumico);
    clearTimeout(this.alarmeDaProcura);
    clearInterval(this.sinal);
    document.removeEventListener('visibilitychange', this.aoTrocarDeTela);
    removeEventListener('online', this.avisar);
    removeEventListener('offline', this.avisar);
  }

  private local(): Local {
    const { cursor, dir, modoLapis, dicas, verificacoes, revelacoes } = this.partida.estado;
    return { cursor, dir, modoLapis, dicas, verificacoes, revelacoes };
  }

  private guardar() {
    const { estado, doc } = this.partida;
    if (estado.concluido && this.g.inicio !== null && this.g.fim === null) this.g.fim = Math.min(MAX_FIM, Math.round(this.tempo()));
    this.g = { ...this.g, doc, ajudas: this.ajudas(), quando: this.agora(), local: this.g.local && this.local() };
    if (this.entrou && !this.cheia) this.o.guardar(this.g);
  }

  private minhaPosicao = () => `${this.partida.estado.cursor}${this.partida.estado.dir}`;

  private aoJogar = () => {
    const posicao = this.minhaPosicao();
    if (posicao !== this.ultimaPosicao) this.agendarVivo();
    this.ultimaPosicao = posicao;
    const ajudas = this.ajudas();
    if (ajudas !== this.ultimasAjudas) this.mandarRetrato();
    this.ultimasAjudas = ajudas;
    this.avisar();
  };

  private podeMandar = () => this.entrou && !this.cheia && !this.fechada;

  private agendarVivo() {
    if (this.podeMandar()) this.alarmeDoVivo ??= setTimeout(this.mandarVivo, JUNTA);
  }

  private mandarVivo = () => {
    clearTimeout(this.alarmeDoVivo);
    this.alarmeDoVivo = undefined;
    if (!this.podeMandar()) return;
    const desde = this.agora() - REPETE;
    const doc: Doc = {};
    for (const [i, quando] of this.mudadas)
      if (quando < desde) this.mudadas.delete(i);
      else doc[i] = this.partida.doc[i]!;
    const { cursor: cel, dir } = this.partida.estado;
    this.canal.vivo({
      t: 'v', hash: this.quadro.hash, doc, cel, dir,
      ...(this.g.dono && this.g.fim === null && { ms: Math.min(MAX_FIM, Math.round(this.tempo())) }),
      // A resposta nunca pede de volta: quem responde acabou de me ver.
      ...(this.procurando && this.vistoEm === null && { pede: 1 }),
    } satisfies Vivo);
  };

  private mandarRetrato() {
    if (!this.podeMandar()) return;
    const { cursor: cel, dir } = this.partida.estado;
    const { criador, inicio, dono, par } = this.g;
    this.canal.retrato({
      t: 'r', hash: this.quadro.hash, nome: this.nome, criador, inicio, fim: this.fimCerto(), par: par && idDe(par.pubkey), doc: this.partida.doc, cel, dir, ajudas: this.ajudas(),
      ...(dono && { dono: 1 }),
    } satisfies Retrato);
  }

  /** Sem ter ouvido o dono do início, o meu tempo pode estar errado em minutos: o outro não pode adotá-lo. */
  private fimCerto = () => (this.g.daqui === null ? null : this.g.fim);

  /** Por um ciclo, a falta de notícia não quer dizer que a pessoa saiu. */
  private procurar() {
    clearTimeout(this.alarmeDaProcura);
    this.procurando = true;
    this.alarmeDaProcura = setTimeout(() => {
      this.procurando = false;
      this.avisar();
    }, SINAL);
  }

  private apresentar() {
    this.mandarRetrato();
    this.mandarVivo();
  }

  /** Ao sair da tela o navegador pode congelar os temporizadores: o que está juntando vai já. */
  private aoTrocarDeTela = () => {
    if (!document.hidden && this.vistoEm === null) {
      this.procurar();
      this.avisar();
    }
    if (!document.hidden || this.alarmeDoVivo) this.mandarVivo();
  };

  private receber(autor: string, dados: unknown) {
    if (this.fechada || this.cheia) return;
    const minha = autor === this.o.pubkey;
    if (!minha && this.g.par && autor !== this.g.par.pubkey) return;
    const m = lerMensagem(this.quadro, dados, this.agora());
    if (!m) return;
    if (m === 'outra-grade') {
      this.outraGrade ||= !minha;
      return this.avisar();
    }
    if (minha) return this.daOutraAba(m);
    if (!this.g.par && !(m.t === 'r' && this.serve(autor, m))) return;
    // Quem criou decide quem é o par.
    if (m.t === 'r' && !this.g.criador && m.par !== null && m.par !== this.eu) return this.sair(m.nome);
    this.outraGrade = false;
    this.verSinal(m);
    if (m.t === 'v') {
      if (m.ms !== undefined) this.ouvirTempo(m.ms);
      return this.juntarDoc(m.doc);
    }
    const novo = !this.g.par;
    this.g.par = juntarPar({ pubkey: autor, nome: m.nome, ajudas: m.ajudas }, this.g.par);
    this.juntarHora(m, !m.dono);
    this.juntarDoc(m.doc);
    this.guardar();
    if (novo) this.apresentar();
    else if (this.falta(m)) this.mandarRetrato();
    this.avisar();
  }

  /** Pode ser meu par? Um criou, o outro foi chamado. */
  private serve(autor: string, r: Retrato): boolean {
    if (r.criador === this.g.criador || (this.esperado !== null && idDe(autor) !== this.esperado)) return false;
    return !this.g.criador || r.par === null || r.par === this.eu;
  }

  /** O que mandei antes de recarregar, ou por outra aba deste aparelho. */
  private daOutraAba(m: Retrato | Vivo) {
    if (m.t === 'r') {
      this.esperado = m.par ?? this.esperado;
      this.juntarHora(m, m.dono === 1);
      this.deOutraAba += Math.max(0, m.ajudas - this.ajudas());
      this.ultimasAjudas = this.ajudas();
      // Só quem entrou manda retrato: a sala é minha, mas este aparelho já não a tinha na lista.
      if (!this.entrou) {
        this.g.criador = m.criador;
        this.entrar(m.nome);
      }
    }
    this.juntarDoc(m.doc);
    this.guardar();
    this.avisar();
  }

  /** Há algo aqui que ele ainda não tem? */
  private falta(r: Retrato): boolean {
    return juntar(r.doc, this.partida.doc) !== r.doc || this.g.inicio !== r.inicio || this.fimCerto() !== r.fim || r.par !== this.eu;
  }

  /** `meu`: o início que chegou saiu do relógio deste aparelho. */
  private juntarHora({ inicio, fim }: Retrato, meu: boolean) {
    if (inicio !== null && (this.g.inicio === null || inicio < this.g.inicio)) {
      Object.assign(this.g, { inicio, dono: meu, daqui: meu ? inicio : null });
      this.acertar();
    }
    if (fim === null) return;
    // O fim que o outro manda vem de relógio certo; o meu, só depois de ouvir o dono.
    this.g.fim = this.g.daqui === null ? fim : menor(this.g.fim, fim);
    this.g.daqui ??= this.g.inicio;
  }

  private ouvirTempo(ms: number) {
    this.inicioOuvido = this.agora() - ms;
    this.acertar();
  }

  /** O relógio daqui pode estar errado: vale o tempo do dono. Diferença pequena é só a demora da rede. */
  private acertar() {
    const { inicio, dono, daqui, fim } = this.g;
    if (this.inicioOuvido === null || inicio === null || dono || fim !== null) return;
    const atual = daqui ?? inicio;
    this.g.daqui = Math.abs(this.inicioOuvido - atual) >= SALTO ? this.inicioOuvido : atual;
  }

  private juntarDoc(doc: Doc) {
    this.partida.receber(doc);
    this.avisar();
  }

  /**
   * Retrato fica guardado no relay e pode ser de ontem: só o vivo prova que a pessoa está lá. Enquanto
   * ela está, o retrato também conta.
   */
  private verSinal(m: Retrato | Vivo) {
    const estava = this.vistoEm !== null;
    // O canal segura o retrato por até 2 s: o cursor dele seria o de antes do vivo que já chegou.
    if (m.t === 'v' || !estava) this.posicaoDele = { cel: m.cel, dir: m.dir };
    if (m.t === 'r' && !estava) return;
    this.vistoEm = this.agora();
    clearTimeout(this.alarmeDoSumico);
    this.alarmeDoSumico = setTimeout(() => {
      this.vistoEm = null;
      this.avisar();
    }, SUMIU);
    // Acabou de chegar: não espera o próximo sinal para me ver.
    if ((!estava || (m.t === 'v' && m.pede)) && !document.hidden) this.mandarVivo();
  }

  /** Outra pessoa entrou antes: para de mandar e de ouvir. */
  private sair(nome: string) {
    this.cheia = true;
    this.g.par ??= { pubkey: '', nome, ajudas: 0 };
    this.desligar();
    this.o.esquecer();
    this.canal.fechar();
    this.avisar();
  }

  private montarVista(): Vista {
    const { criador, par, inicio, fim } = this.g;
    return {
      rede: navigator.onLine === false ? 'caido' : this.redeDoCanal,
      entrou: this.entrou, criador, cheia: this.cheia, outraGrade: this.outraGrade,
      procurando: this.procurando,
      par: par && { nome: par.nome, ajudas: par.ajudas, presente: this.vistoEm !== null, ...(this.posicaoDele ?? { cel: -1, dir: 'h' as const }) },
      ajudas: this.ajudas(), inicio, fim,
    };
  }

  private avisar = () => {
    const nova = this.montarVista();
    // A maioria das jogadas não muda nada daqui: poupa a tela de se redesenhar.
    if (JSON.stringify(nova) === JSON.stringify(this.vista)) return;
    this.vista = nova;
    this.ouvintes.forEach((f) => f());
  };
}

export const estaConcluida = (q: Quadro, doc: Doc) => q.solucao.every((s, i) => !s || doc[i]?.l === s);

export const nomeDoPar = (nome: string | undefined) => (nome ? mostrarNome(nome) : 'Sua dupla');

/** Uma linha sobre o outro. `onde`: "na grade" ou "aqui". */
export function situacao({ rede, outraGrade, procurando, par }: Vista, onde: string): string {
  if (rede === 'caido') return 'Sem conexão, tentando de novo';
  if (outraGrade) return 'Vocês estão com versões diferentes do jogo. Fechem e abram de novo.';
  if (rede === 'ligando') return 'Ligando...';
  if (!par) return 'Esperando a outra pessoa';
  const nome = nomeDoPar(par.nome);
  if (par.presente) return `${nome} está ${onde}`;
  return procurando ? `Procurando ${nome}` : `${nome} saiu`;
}

const plural = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;

export const fraseAjudas = (n: number) => (n ? `${plural(n, 'ajuda', 'ajudas')} no total` : 'Sem nenhuma ajuda');

/** O que se manda aos outros quando a grade fecha. Só o endereço do site: o link da sala leva o segredo. */
export function fraseResultado(r: { eu: string; par: string | null; ms: number; minhas: number; dele: number; ajudas: number; site: string }): string {
  const letras = [`${mostrarNome(r.eu)}: ${plural(r.minhas, 'letra', 'letras')}`, ...(r.par === null ? [] : [`${nomeDoPar(r.par)}: ${plural(r.dele, 'letra', 'letras')}`])];
  return `Fechamos uma direta em dupla em ${formatarTempo(r.ms)}\n${letras.join(', ')}\n${fraseAjudas(r.ajudas)}\n${r.site}`;
}
