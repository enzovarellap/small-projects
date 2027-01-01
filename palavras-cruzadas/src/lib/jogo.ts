import { normalizar } from './normalizar';
import { MAX_DICAS } from './dicas';
import { outra, palavraEm, type Dir, type Palavra, type Quadro } from './quadro';

export type Alcance = 'letra' | 'palavra' | 'grade';

export interface Posicao {
  cursor: number;
  dir: Dir;
}

export interface Estado extends Posicao {
  letras: string[];
  lapis: boolean[];
  verificadas: boolean[];
  erradas: boolean[];
  reveladas: boolean[];
  modoLapis: boolean;
  /** Quantas vezes o jogador usou cada tipo de auxílio. */
  verificacoes: number;
  revelacoes: number;
  /** Quantas dicas já foram abertas em cada palavra do quadro. */
  dicas: number[];
  concluido: boolean;
  /** Onde caíram as últimas letras digitadas, para o IME poder corrigi-las. */
  rastro: Posicao[];
  /** Fim da palavra anterior, logo após um salto automático de pista. */
  volta: Posicao | null;
}

export type Acao =
  | { tipo: 'tocar'; cel: number }
  | { tipo: 'irPara'; cel: number; dir: Dir }
  | { tipo: 'irParaPalavra'; indice: number }
  | { tipo: 'pista'; passo: 1 | -1 }
  | { tipo: 'seta'; dl: number; dc: number }
  | { tipo: 'borda'; fim: boolean }
  | { tipo: 'girar' }
  | { tipo: 'digitar'; texto: string }
  | { tipo: 'retificar'; manter: number; texto: string }
  | { tipo: 'esquecerRastro' }
  | { tipo: 'apagar' }
  | { tipo: 'limparCelula' }
  | { tipo: 'alternarLapis' }
  | { tipo: 'verificar'; alcance: Alcance }
  | { tipo: 'revelar'; alcance: Alcance }
  | { tipo: 'dica' }
  | { tipo: 'limpar'; alcance: 'palavra' | 'grade' }
  | { tipo: 'recomecar' };

/** Já com a primeira letra de cada palavra, que não se apaga. */
export function estadoComIniciais(q: Quadro): Estado {
  const e = estadoInicial(q);
  const dadas = new Set(q.palavras.map((p) => p.celulas[0]!));
  // Uma palavra curta pode já vir completa: começa na primeira que tem o que escrever.
  // Sempre há uma: a última célula da grade não abre palavra nenhuma.
  const p = q.palavras.find((x) => x.celulas.some((c) => !dadas.has(c)))!;
  return {
    ...e, dir: p.dir, cursor: p.celulas.find((c) => !dadas.has(c))!,
    letras: e.letras.map((l, i) => (dadas.has(i) ? q.solucao[i]! : l)), reveladas: e.reveladas.map((r, i) => r || dadas.has(i)),
  };
}

export function estadoInicial(q: Quadro): Estado {
  const p = q.palavras[0]!;
  const nada = () => q.solucao.map(() => false);
  return {
    letras: q.solucao.map(() => ''),
    lapis: nada(),
    verificadas: nada(),
    erradas: nada(),
    reveladas: nada(),
    modoLapis: false,
    verificacoes: 0,
    revelacoes: 0,
    dicas: q.palavras.map(() => 0),
    concluido: false,
    cursor: p.celulas[0]!,
    dir: p.dir,
    rastro: [],
    volta: null,
  };
}

export const palavraAtiva = (q: Quadro, e: Posicao): Palavra => palavraEm(q, e.cursor, e.dir);
export const dicasAbertas = (e: Pick<Estado, 'dicas'>) => e.dicas.reduce((a, n) => a + n, 0);
export const palavraCheia = (e: Estado, p: Palavra) => p.celulas.every((c) => e.letras[c]);
export const faltamNaPalavra = (e: Estado, p: Palavra) => p.celulas.filter((c) => !e.letras[c]).length;
/** Quantas letras vale revelar a palavra inteira num duelo: nunca mais que três. */
export const custoPalavra = (e: Estado, p: Palavra) => Math.min(3, p.celulas.filter((c) => !e.reveladas[c]).length);
export const gradeCheia = (q: Quadro, e: Estado) => q.solucao.every((s, i) => !s || e.letras[i]);

/** Até quantas letras erradas a grade cheia mostra onde está o erro. */
export const MAX_ERROS_A_MOSTRAR = 4;

/** Grade cheia que não fechou: quantas letras erradas e, se forem poucas, os índices das palavras com erro. */
export function errosDaGrade(q: Quadro, e: Estado): { letras: number; palavras: number[] } | null {
  if (e.concluido || !gradeCheia(q, e)) return null;
  const erradas = new Set(q.solucao.flatMap((s, i) => (s && e.letras[i] !== s ? [i] : [])));
  if (!erradas.size) return null;
  const palavras = erradas.size > MAX_ERROS_A_MOSTRAR ? [] : q.palavras.flatMap((p, i) => (p.celulas.some((c) => erradas.has(c)) ? [i] : []));
  return { letras: erradas.size, palavras };
}

export function preenchimento(q: Quadro, letras: string[]): number {
  const total = q.solucao.filter(Boolean).length;
  const feitas = q.solucao.filter((s, i) => s && letras[i]).length;
  // 100% só com tudo preenchido: evita "100%" por arredondamento.
  return feitas === total ? 100 : Math.min(99, Math.round((feitas / total) * 100));
}

/** Vai para a célula, trocando a direção se não houver palavra na atual. */
function mover(q: Quadro, e: Estado, cel: number, dir: Dir = e.dir): Estado {
  return { ...e, cursor: cel, dir: palavraEm(q, cel, dir).dir, rastro: [], volta: null };
}

function entrarNaPalavra(q: Quadro, e: Estado, p: Palavra): Estado {
  return mover(q, e, p.celulas.find((c) => !e.letras[c]) ?? p.celulas[0]!, p.dir);
}

/**
 * Casas que outra pessoa mudou enquanto quem digita não olhava. Quem digita ainda conta com
 * elas vazias: se o cursor as pulasse, o resto da palavra sairia do lugar.
 */
export type Alheias = Pick<ReadonlySet<number>, 'has'>;
const NENHUMA: Alheias = new Set();

/** Para onde o cursor vai depois de escrever em `cel`. */
function avancar(q: Quadro, e: Estado, cel: number, sobrescreveu: boolean, alheias: Alheias): Estado {
  const p = palavraEm(q, cel, e.dir);
  const pos = p.celulas.indexOf(cel);
  const seguinte = p.celulas[pos + 1];
  const vazia =
    p.celulas.find((c, i) => i > pos && (!e.letras[c] || alheias.has(c))) ?? p.celulas.find((c) => !e.letras[c]);

  if (sobrescreveu && seguinte !== undefined) return { ...e, cursor: seguinte, volta: null };
  if (vazia !== undefined) return { ...e, cursor: vazia, volta: null };
  if (seguinte !== undefined) return { ...e, cursor: seguinte, volta: null };

  const atual = q.palavras.indexOf(p);
  for (let k = 1; k < q.palavras.length; k++) {
    const prox = q.palavras[(atual + k) % q.palavras.length]!;
    if (!palavraCheia(e, prox)) {
      const novo = entrarNaPalavra(q, e, prox);
      return { ...novo, rastro: e.rastro, volta: { cursor: cel, dir: p.dir } };
    }
  }
  return { ...e, cursor: cel, volta: null };
}

/** Altera uma célula (as reveladas são imutáveis) e limpa as marcas se a letra mudou. */
function escrever(e: Estado, cel: number, letra: string): Estado {
  if (e.reveladas[cel]) return e;
  const troca = <T,>(v: T[], x: T) => v.map((a, i) => (i === cel ? x : a));
  const lapis = troca(e.lapis, letra !== '' && e.modoLapis);
  if (e.letras[cel] === letra) return { ...e, lapis };
  return {
    ...e,
    lapis,
    letras: troca(e.letras, letra),
    verificadas: troca(e.verificadas, false),
    erradas: troca(e.erradas, false),
  };
}

/** Uma letra avança para a próxima vazia; várias (swipe, colagem) entram em células seguidas. */
function digitar(q: Quadro, e: Estado, texto: string, alheias: Alheias, seguidas = texto.length > 1, intocaveis = NENHUMA): Estado {
  const p = palavraAtiva(q, e);
  const pos = p.celulas.indexOf(e.cursor);
  const letras = [...texto].slice(0, p.celulas.length - pos);
  let sobrescreveu = false;
  let ultima = e.cursor;
  letras.forEach((letra, k) => {
    const cel = p.celulas[pos + k]!;
    sobrescreveu = e.letras[cel] !== '' && !alheias.has(cel);
    if (!intocaveis.has(cel)) e = escrever(e, cel, letra);
    e = { ...e, rastro: [...e.rastro, { cursor: cel, dir: p.dir }] };
    ultima = cel;
  });
  return letras.length ? avancar(q, e, ultima, sobrescreveu && !seguidas, alheias) : e;
}

function apagar(q: Quadro, e: Estado): Estado {
  const rastro = e.rastro.slice(0, -1);
  const apagavel = (c: number) => e.letras[c] !== '' && !e.reveladas[c];
  if (apagavel(e.cursor)) return { ...escrever(e, e.cursor, ''), rastro, volta: null };
  if (e.volta && !e.letras[e.cursor]) {
    const { cursor, dir } = e.volta;
    return { ...escrever(e, cursor, ''), cursor, dir, rastro, volta: null };
  }
  const p = palavraAtiva(q, e);
  const antes = p.celulas.slice(0, p.celulas.indexOf(e.cursor)).reverse();
  const cel = antes.find((c) => !e.reveladas[c]);
  if (cel === undefined) return { ...e, rastro, volta: null };
  return { ...escrever(e, cel, ''), cursor: cel, rastro, volta: null };
}

function celulasDe(q: Quadro, e: Estado, alcance: Alcance): number[] {
  if (alcance === 'letra') return [e.cursor];
  if (alcance === 'palavra') return palavraAtiva(q, e).celulas;
  return q.solucao.flatMap((s, i) => (s ? [i] : []));
}

function verificar(q: Quadro, e: Estado, alcance: Alcance): Estado {
  const alvo = celulasDe(q, e, alcance).filter((c) => e.letras[c] && !e.reveladas[c]);
  if (!alvo.length) return e;
  const verificadas = [...e.verificadas];
  const erradas = [...e.erradas];
  for (const c of alvo) {
    const certa = e.letras[c] === q.solucao[c];
    verificadas[c] = certa;
    erradas[c] = !certa;
  }
  return { ...e, verificadas, erradas, verificacoes: e.verificacoes + 1 };
}

function revelar(q: Quadro, e: Estado, alcance: Alcance): Estado {
  const alvo = celulasDe(q, e, alcance).filter((c) => !e.reveladas[c]);
  if (!alvo.length) return e;
  const n = {
    ...e,
    letras: [...e.letras],
    lapis: [...e.lapis],
    verificadas: [...e.verificadas],
    erradas: [...e.erradas],
    reveladas: [...e.reveladas],
    revelacoes: e.revelacoes + 1,
  };
  for (const c of alvo) {
    n.letras[c] = q.solucao[c]!;
    n.reveladas[c] = true;
    n.lapis[c] = n.verificadas[c] = n.erradas[c] = false;
  }
  return n;
}

function seta(q: Quadro, e: Estado, dl: number, dc: number): Estado {
  const dir: Dir = dc ? 'h' : 'v';
  if (dir !== e.dir && q.indice[dir][e.cursor]! >= 0) return mover(q, e, e.cursor, dir);
  let l = Math.floor(e.cursor / q.larg) + dl;
  let c = (e.cursor % q.larg) + dc;
  for (; l >= 0 && c >= 0 && l < q.alt && c < q.larg; l += dl, c += dc)
    if (q.solucao[l * q.larg + c]) return mover(q, e, l * q.larg + c, dir);
  return e;
}

/** Não mexem em letra: as únicas que a grade fechada aceita. */
export const NAVEGACAO: ReadonlySet<Acao['tipo']> = new Set<Acao['tipo']>([
  'tocar', 'irPara', 'irParaPalavra', 'pista', 'seta', 'borda', 'girar', 'esquecerRastro', 'recomecar',
]);

function aplicar(q: Quadro, e: Estado, a: Acao, alheias: Alheias): Estado {
  switch (a.tipo) {
    case 'tocar':
      if (!q.solucao[a.cel]) return e;
      return mover(q, e, a.cel, a.cel === e.cursor ? outra(e.dir) : e.dir);
    case 'irPara':
      return q.solucao[a.cel] ? mover(q, e, a.cel, a.dir) : e;
    case 'irParaPalavra': {
      const p = q.palavras[a.indice];
      return p ? entrarNaPalavra(q, e, p) : e;
    }
    case 'pista': {
      const total = q.palavras.length;
      const i = q.palavras.indexOf(palavraAtiva(q, e));
      return entrarNaPalavra(q, e, q.palavras[(i + a.passo + total) % total]!);
    }
    case 'seta':
      return seta(q, e, a.dl, a.dc);
    case 'borda':
      return mover(q, e, palavraAtiva(q, e).celulas.at(a.fim ? -1 : 0)!);
    case 'girar':
      return mover(q, e, e.cursor, outra(e.dir));
    case 'digitar': {
      const texto = normalizar(a.texto);
      return texto ? digitar(q, e, texto, alheias) : e;
    }
    case 'retificar': {
      const inicio = e.rastro[a.manter];
      if (!inicio) return e;
      // O outro trocou a letra que eu já tinha posto: a correção do teclado não a desfaz.
      const intocaveis = new Set(e.rastro.map((p) => p.cursor).filter((c) => alheias.has(c)));
      let n = e;
      for (const { cursor } of e.rastro.slice(a.manter)) if (!intocaveis.has(cursor)) n = escrever(n, cursor, '');
      n = { ...n, ...inicio, rastro: e.rastro.slice(0, a.manter), volta: null };
      return digitar(q, n, normalizar(a.texto), alheias, true, intocaveis);
    }
    case 'esquecerRastro':
      return e.rastro.length ? { ...e, rastro: [] } : e;
    case 'apagar':
      return apagar(q, e);
    case 'limparCelula':
      return escrever(e, e.cursor, '');
    case 'alternarLapis':
      return { ...e, modoLapis: !e.modoLapis };
    case 'verificar':
      return verificar(q, e, a.alcance);
    case 'revelar':
      return revelar(q, e, a.alcance);
    case 'dica': {
      const i = q.palavras.indexOf(palavraAtiva(q, e));
      return e.dicas[i]! < MAX_DICAS ? { ...e, dicas: e.dicas.map((n, k) => (k === i ? n + 1 : n)) } : e;
    }
    case 'limpar': {
      let n = e;
      for (const c of celulasDe(q, e, a.alcance)) n = escrever(n, c, '');
      const p = palavraAtiva(q, n);
      return a.alcance === 'grade' ? entrarNaPalavra(q, n, q.palavras[0]!) : entrarNaPalavra(q, n, p);
    }
    case 'recomecar':
      return estadoInicial(q);
  }
}

/** Reducer puro do jogo. Quadro concluído só aceita navegação e recomeço. */
export function reduzir(q: Quadro, e: Estado, a: Acao, alheias = NENHUMA): Estado {
  if (e.concluido && !NAVEGACAO.has(a.tipo)) return e;
  const n = aplicar(q, e, a, alheias);
  if (n.letras === e.letras || !gradeCheia(q, n)) return n;
  if (n.letras.every((l, i) => l === q.solucao[i]))
    return { ...n, concluido: true, erradas: n.erradas.map(() => false), rastro: [], volta: null };
  // Acabou de encher com erro em outro lugar: leva a uma palavra errada, para ela aparecer na tela com a pista.
  const suspeitas = gradeCheia(q, e) ? [] : errosDaGrade(q, n)!.palavras;
  if (!suspeitas.length || suspeitas.includes(q.palavras.indexOf(palavraAtiva(q, n)))) return n;
  const p = q.palavras[suspeitas[0]!]!;
  return { ...n, cursor: p.celulas[0]!, dir: p.dir, volta: null };
}
