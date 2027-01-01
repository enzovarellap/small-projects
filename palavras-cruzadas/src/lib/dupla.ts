import { limparNome } from './duelo';
import type { Estado } from './jogo';
import type { Dir, Quadro } from './quadro';

/**
 * Documento da direta em dupla: a última versão de cada casa escrita. Juntar dois documentos dá o
 * mesmo resultado em qualquer ordem, então perda, repetição e atraso na rede não separam as telas.
 */
export interface Casa {
  /** Letra; '' = apagada. */
  l: string;
  /** Relógio lógico. */
  r: number;
  /** Id de quem escreveu. */
  a: string;
  /** Revelada. */
  v?: 1;
}

/** Chave = índice da célula. */
export type Doc = Record<number, Casa>;

/** O que um aparelho manda ao (re)conectar. */
export interface Retrato {
  t: 'r';
  /** Da grade de quem manda (quadro.hash). */
  hash: string;
  nome: string;
  criador: boolean;
  inicio: number | null;
  /** Duração em ms de quem já fechou. */
  fim: number | null;
  par: string | null;
  doc: Doc;
  cel: number;
  dir: Dir;
  ajudas: number;
  /** O `inicio` saiu do relógio de quem manda. */
  dono?: 1;
}

/** O que vai a cada jogada. */
export interface Vivo {
  t: 'v';
  hash: string;
  doc: Doc;
  cel: number;
  dir: Dir;
  /** Tempo de jogo no relógio do dono do início: só ele manda. */
  ms?: number;
  /** Acabei de chegar: responda já, para eu saber que você está aí. */
  pede?: 1;
}

export const MAX_RELOGIO = 1e9;

/** Ids de autor e de par. */
const ID = /^[A-Za-z0-9_-]{1,32}$/;
const HASH = /^[0-9a-z]{1,16}$/;
const DIA = 24 * 60 * 60 * 1000;
/** Antes disso não havia dupla. */
const PRIMEIRO_INICIO = Date.UTC(2026, 0, 1);
/** Maior duração que o outro lado aceita. */
export const MAX_FIM = 30 * DIA;
/** Folga para a grade de outra versão do app, que pode ser maior que a daqui. */
const MAX_CEL = 9999;

/** Ordem total: revelada, relógio, autor e letra. */
export function maior(a: Casa, b: Casa): Casa {
  if (a.v !== b.v) return a.v ? a : b;
  if (a.r !== b.r) return a.r > b.r ? a : b;
  if (a.a !== b.a) return a.a > b.a ? a : b;
  return b.l > a.l ? b : a;
}

/** O mesmo objeto se nada mudou. */
export function juntar(d: Doc, novas: Doc): Doc {
  let junto = d;
  for (const [chave, casa] of Object.entries(novas)) {
    const i = Number(chave);
    const antes = d[i];
    const vale = antes ? maior(antes, casa) : casa;
    if (vale === antes) continue;
    if (junto === d) junto = { ...d };
    junto[i] = vale;
  }
  return junto;
}

export const relogioDe = (d: Doc): number => Object.values(d).reduce((m, c) => Math.max(m, c.r), 0);

/** Só objeto simples, como o que sai de um JSON. */
const objeto = (x: unknown): Record<string, unknown> | null =>
  Object.prototype.toString.call(x) === '[object Object]' ? (x as Record<string, unknown>) : null;
const inteiro = (x: unknown, max: number): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= max;
const ehId = (x: unknown): x is string => typeof x === 'string' && ID.test(x);

/** Valida o que veio de fora; null se qualquer casa for inválida. */
export function lerDoc(q: Quadro, x: unknown): Doc | null {
  const entrada = objeto(x);
  if (!entrada) return null;
  const doc: Doc = {};
  for (const [chave, valor] of Object.entries(entrada)) {
    const i = Number(chave);
    const casa = objeto(valor);
    // Comparar o texto de volta barra "01", "1e1", "__proto__" e afins.
    if (String(i) !== chave || !q.solucao[i] || !casa) return null;
    const { l, r, a, v } = casa;
    if (typeof l !== 'string' || !/^[A-Z]?$/.test(l) || !inteiro(r, MAX_RELOGIO) || !ehId(a)) return null;
    if (v !== undefined && (v !== 1 || l !== q.solucao[i])) return null;
    doc[i] = { l, r, a, ...(v && { v }) };
  }
  return doc;
}

/**
 * 'outra-grade': mensagem bem formada de quem tem outra versão deste quadro. Juntar os documentos
 * faria os dois lados reescreverem as letras um do outro sem fim.
 */
export function lerMensagem(q: Quadro, x: unknown, agora = Date.now()): Retrato | Vivo | 'outra-grade' | null {
  const m = objeto(x);
  if (!m || (m.t !== 'r' && m.t !== 'v')) return null;
  const { hash, cel, dir } = m;
  if (typeof hash !== 'string' || !HASH.test(hash) || !objeto(m.doc)) return null;
  if (!inteiro(cel, MAX_CEL) || (dir !== 'h' && dir !== 'v')) return null;
  let retrato: Omit<Retrato, 't' | 'hash' | 'doc' | 'cel' | 'dir'> | null = null;
  if (m.t === 'r') {
    const { nome, criador, inicio, fim, par, ajudas, dono } = m;
    if (typeof nome !== 'string' || nome.length > 100 || typeof criador !== 'boolean') return null;
    if (inicio !== null && !(inteiro(inicio, agora + DIA) && inicio >= PRIMEIRO_INICIO)) return null;
    if (fim !== null && !inteiro(fim, MAX_FIM)) return null;
    if ((par !== null && !ehId(par)) || !inteiro(ajudas, MAX_RELOGIO) || (dono !== undefined && dono !== 1)) return null;
    retrato = { nome: limparNome(nome), criador, inicio, fim, par, ajudas, ...(dono === 1 && { dono: 1 as const }) };
  }
  const { ms, pede } = m;
  if (m.t === 'v' && ((ms !== undefined && !inteiro(ms, MAX_FIM)) || (pede !== undefined && pede !== 1))) return null;
  // Daqui para baixo se confere contra a grade, o que só faz sentido se for a mesma.
  if (hash !== q.hash) return 'outra-grade';
  const doc = lerDoc(q, m.doc);
  if (!doc || !q.solucao[cel]) return null;
  if (retrato) return { t: 'r', hash, ...retrato, doc, cel, dir };
  return { t: 'v', hash, doc, cel, dir, ...(ms !== undefined && { ms: ms as number }), ...(pede === 1 && { pede: 1 as const }) };
}

/** O que mudou de um estado para outro, já com o relógio de uma escrita nova. */
export function diferenca(antes: Estado, depois: Estado, d: Doc, autor: string): Doc {
  // No teto o relógio para: passar dele faria o outro lado recusar a mensagem inteira.
  const r = Math.min(relogioDe(d) + 1, MAX_RELOGIO);
  const novas: Doc = {};
  depois.letras.forEach((l, i) => {
    const revelada = depois.reveladas[i];
    if (l === antes.letras[i] && revelada === antes.reveladas[i]) return;
    novas[i] = { l, r, a: autor, ...(revelada && { v: 1 as const }) };
  });
  return novas;
}

/**
 * Põe o documento no estado. Só mexe nas casas: cursor, lápis ligado e dicas são de cada aparelho.
 * Grade fechada não reabre com letra errada que chega atrasada.
 */
export function aplicarDoc(q: Quadro, e: Estado, d: Doc): Estado {
  const mudadas = new Set<number>();
  const letras = [...e.letras];
  const reveladas = [...e.reveladas];
  for (const [chave, { l, v }] of Object.entries(d)) {
    const i = Number(chave);
    const certa = q.solucao[i];
    if (!certa || e.reveladas[i] || (e.concluido && l !== certa)) continue;
    if (l === letras[i] && !v) continue;
    letras[i] = l;
    reveladas[i] = v === 1;
    mudadas.add(i);
  }
  if (!mudadas.size) return e;
  const limpar = (marcas: boolean[]) => marcas.map((m, i) => m && !mudadas.has(i));
  return {
    ...e,
    letras,
    reveladas,
    lapis: limpar(e.lapis),
    verificadas: limpar(e.verificadas),
    erradas: limpar(e.erradas),
    concluido: letras.every((l, i) => l === q.solucao[i]),
  };
}

/** 128 bits em base64url: o 22o caractere só carrega 2 deles. */
const SEGREDO = /^(\d\d)-([A-Za-z0-9_-]{21}[AQgw])$/;

export const montarDupla = (n: number, segredo: string): string => `${String(n).padStart(2, '0')}-${segredo}`;

export function lerDupla(texto: string, total: number): { n: number; segredo: string } | null {
  const m = SEGREDO.exec(texto);
  const n = Number(m?.[1]);
  return m && n >= 1 && n <= total ? { n, segredo: m[2]! } : null;
}

export function novoSegredo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
