import { Armazenamento } from './armazenamento';
import type { Cronometro } from './cronometro';
import { aplicarDoc, diferenca, juntar, MAX_RELOGIO, relogioDe, type Doc } from './dupla';
import { estadoInicial, NAVEGACAO, palavraAtiva, reduzir, type Acao, type Estado } from './jogo';
import { Partida } from './loja';
import type { Quadro } from './quadro';

/** Sem digitar por este tempo, a pessoa já viu o que o outro escreveu na palavra. */
const PAUSA = 1500;

export interface OpcoesDupla {
  /** Id deste aparelho: até 32 letras, números, "_" ou "-". */
  autor: string;
  /** Conta desde o início da partida, no relógio de parede. */
  cronometro: Cronometro;
  /** Em ms, para medir pausas na digitação. */
  agora?: () => number;
  /** O que mandar ao outro. */
  aoMudar: (delta: Doc) => void;
  aoSalvar: (doc: Doc, estado: Estado, ms: number) => void;
  /** Documento guardado de antes. */
  doc?: Doc;
  /** O que é só deste aparelho e sobreviveu a um recarregar. */
  local?: Partial<Pick<Estado, 'cursor' | 'dir' | 'modoLapis' | 'dicas' | 'verificacoes' | 'revelacoes'>>;
}

/**
 * Partida escrita a quatro mãos. As letras vêm sempre do documento; o progresso e os recordes do
 * quadro ficam intocados, porque quem guarda a dupla é quem a criou.
 */
export class PartidaDupla extends Partida {
  doc: Doc;
  private readonly opcoes: OpcoesDupla;
  /** Casas em que o outro trocou a letra desde a última jogada daqui. */
  private readonly mexidas = new Set<number>();
  /** Casas que ele mudou sem eu ter parado para ver, e quando: só as da palavra em que estou contam. */
  private readonly alheias = new Map<number, number>();
  private ultimaTecla = -Infinity;
  private readonly agora: () => number;

  constructor(quadro: Quadro, opcoes: OpcoesDupla) {
    // Depósito vazio e cronômetro de fora: a base não lê progresso nem registra recorde.
    super(quadro, new Armazenamento(null), opcoes.cronometro);
    this.opcoes = opcoes;
    this.agora = opcoes.agora ?? (() => performance.now());
    this.doc = opcoes.doc ?? {};
    this.estado = aplicarDoc(quadro, { ...estadoInicial(quadro), ...opcoes.local }, this.doc);
    this.pararNoFim();
  }

  override jogar = (acao: Acao): void => {
    if (acao.tipo === 'recomecar') return;
    const antes = this.estado;
    this.verPausa(acao, antes);
    let depois = reduzir(this.quadro, antes, acao, this.alheias);
    this.verAlheias(acao, antes, depois);
    // Quem apaga mirava o que escreveu, não a letra que o outro acabou de pôr ali: só o cursor anda.
    if (acao.tipo === 'apagar' && [...this.mexidas].some((i) => depois.letras[i] !== antes.letras[i])) {
      const { letras, lapis, verificadas, erradas } = antes;
      depois = { ...depois, letras, lapis, verificadas, erradas };
    }
    // O teclado zera o rastro sozinho; isso não é jogada da pessoa.
    if (acao.tipo !== 'esquecerRastro') this.mexidas.clear();
    if (depois === antes) return;
    const delta = diferenca(antes, depois, this.doc, this.opcoes.autor);
    this.doc = juntar(this.doc, delta);
    // Só muda algo se a escrita perdeu para o que já havia, com o relógio no teto.
    this.estado = aplicarDoc(this.quadro, depois, this.doc);
    const valeram = Object.fromEntries(Object.entries(delta).filter(([i, c]) => this.doc[Number(i)] === c));
    this.publicar({ ...valeram, ...(this.estado.concluido && this.reafirmar()) });
  };

  /** Documento do outro, já validado. */
  receber = (d: Doc): void => {
    const doc = juntar(this.doc, d);
    if (doc === this.doc) return;
    this.doc = doc;
    const { letras } = this.estado;
    this.estado = aplicarDoc(this.quadro, this.estado, doc);
    const t = this.agora();
    this.estado.letras.forEach((l, i) => {
      if (l === letras[i]) return;
      this.mexidas.add(i);
      this.alheias.set(i, t);
    });
    this.publicar(this.estado.concluido ? this.reafirmar() : {});
  };

  override salvar = (): void => {
    this.opcoes.aoSalvar(this.doc, this.estado, this.cronometro.ms);
  };

  /** Vale também com o teclado compondo, menos nas casas da composição: a correção dele não pode tocar no que o outro pôs ali. */
  private verPausa({ tipo }: Acao, { rastro }: Estado) {
    const t = this.agora();
    const meu = new Set(rastro.map((p) => p.cursor));
    for (const [i, chegou] of this.alheias) if (!meu.has(i) && t - Math.max(chegou, this.ultimaTecla) >= PAUSA) this.alheias.delete(i);
    if (tipo === 'digitar' || tipo === 'apagar' || tipo === 'retificar') this.ultimaTecla = t;
  }

  private verAlheias({ tipo }: Acao, antes: Estado, depois: Estado) {
    // O teclado zera o rastro sozinho: a pessoa segue na mesma palavra, sem ter olhado de novo.
    if (tipo === 'esquecerRastro') return;
    const meu = new Set(antes.rastro.map((p) => p.cursor));
    // As que já eram minhas e ele trocou continuam dele: a correção do teclado não as tocou.
    for (const { cursor } of depois.rastro) if (!meu.has(cursor)) this.alheias.delete(cursor);
    if (NAVEGACAO.has(tipo)) this.alheias.clear();
    else if (palavraAtiva(this.quadro, antes) !== palavraAtiva(this.quadro, depois)) for (const i of this.alheias.keys()) if (!meu.has(i)) this.alheias.delete(i);
  }

  /**
   * A grade fechou aqui, mas o documento junto ainda tem letra errada escrita ao mesmo tempo: sem
   * escrever a certa por cima, o outro nunca veria o fim.
   */
  private reafirmar(): Doc {
    const relogio = relogioDe(this.doc);
    const certas: Doc = {};
    this.quadro.solucao.forEach((l, i) => {
      if (!l || this.doc[i]?.l === l) return;
      // Sem relógio para subir, só a revelada ganha.
      const v = relogio >= MAX_RELOGIO;
      certas[i] = { l, r: Math.min(relogio + 1, MAX_RELOGIO), a: this.opcoes.autor, ...(v && { v: 1 as const }) };
    });
    this.doc = juntar(this.doc, certas);
    this.estado = aplicarDoc(this.quadro, this.estado, this.doc);
    return certas;
  }

  private pararNoFim() {
    if (this.estado.concluido) this.cronometro.rodar(false);
  }

  private publicar(delta: Doc) {
    this.pararNoFim();
    this.salvar();
    if (Object.keys(delta).length) this.opcoes.aoMudar(delta);
    this.ouvintes.forEach((f) => f());
  }
}
