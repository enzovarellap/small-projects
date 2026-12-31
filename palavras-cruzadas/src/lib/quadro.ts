export type Dir = 'h' | 'v';
export type Faixa = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Seta da casa de pista nas diretas. A primeira letra diz para onde ela sai da casa; a segunda,
 * se houver, para onde dobra: "bd" desce e vira à direita, "db" vai à direita e desce.
 */
export type Seta = 'd' | 'b' | 'bd' | 'db';

/** Formato dos arquivos em src/data/puzzles. */
export interface QuadroCru {
  id: number;
  titulo: string;
  tema: string | null;
  faixa: Faixa;
  nivel: string;
  grade: string[];
  tematicas?: string[];
  /** "direta": as pistas ficam dentro da grade, nas casas '#'. */
  tipo?: 'direta';
  pistas: Record<Dir, { n: number; r: string; p: string; o?: string; c?: number[]; s?: string }[]>;
}

export interface Palavra {
  dir: Dir;
  n: number;
  celulas: number[];
  resposta: string;
  pista: string;
  /** Só nas diretas: célula da casa de pista e a seta que sai dela. */
  casa?: number;
  seta?: Seta;
}

export interface Quadro {
  id: number;
  titulo: string;
  tema: string | null;
  faixa: Faixa;
  larg: number;
  alt: number;
  /** Letra de cada célula; '' nas pretas. */
  solucao: string[];
  /** Número impresso em cada célula; 0 quando não há. */
  numeros: number[];
  /** Todas as horizontais e depois todas as verticais, em ordem de número. */
  palavras: Palavra[];
  /** Índice em `palavras` por célula e direção; -1 quando não há palavra. */
  indice: Record<Dir, number[]>;
  direta: boolean;
  /** Só na direta do dia: "2027-01-01". O progresso fica ligado ao dia, porque a grade um dia se repete. */
  dia?: string;
  /** Só nas diretas: índices em `palavras` das pistas de cada casa, de cima para baixo. */
  casas: Map<number, number[]>;
  hash: string;
}

/** Setas possíveis por direção da palavra, com o lado da primeira letra em que fica a casa. */
const SETAS: Record<Dir, { seta: Seta; dl: number; dc: number }[]> = {
  h: [{ seta: 'd', dl: 0, dc: -1 }, { seta: 'bd', dl: -1, dc: 0 }],
  v: [{ seta: 'b', dl: -1, dc: 0 }, { seta: 'db', dl: 0, dc: -1 }],
};
/** Ordem dentro da casa: o que sai pela direita fica em cima, o que sai por baixo fica embaixo. */
const ALTURA_NA_CASA: Seta[] = ['d', 'db', 'bd', 'b'];

export const outra = (d: Dir): Dir => (d === 'h' ? 'v' : 'h');

function hashDe(texto: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** Calcula palavras e numeração a partir da grade; o "n" do arquivo só ajuda a casar a pista. */
export function montarQuadro(cru: QuadroCru): Quadro {
  const alt = cru.grade.length;
  const larg = cru.grade[0]?.length ?? 0;
  if (!larg || cru.grade.some((l) => l.length !== larg || !/^[A-Z#]+$/.test(l)))
    throw new Error(`Quadro ${cru.id}: grade inválida`);

  const solucao = [...cru.grade.join('')].map((c) => (c === '#' ? '' : c));
  const branca = (l: number, c: number) =>
    l >= 0 && c >= 0 && l < alt && c < larg && solucao[l * larg + c] !== '';

  const numeros = solucao.map(() => 0);
  const listas: Record<Dir, Palavra[]> = { h: [], v: [] };
  let n = 0;

  const direta = cru.tipo === 'direta';
  const casas = new Map<number, Palavra[]>();
  const acharCasa = (p: Palavra, l: number, c: number, pedida?: string) => {
    const opcoes = SETAS[p.dir].filter(({ dl, dc }) => {
      const [a, b] = [l + dl, c + dc];
      return a >= 0 && b >= 0 && !branca(a, b) && (casas.get(a * larg + b)?.length ?? 0) < 2;
    });
    const o = opcoes.find((x) => x.seta === pedida) ?? opcoes[0];
    if (!o) return;
    p.casa = (l + o.dl) * larg + c + o.dc;
    p.seta = o.seta;
    casas.set(p.casa, [...(casas.get(p.casa) ?? []), p]);
  };

  const abrir = (dir: Dir, l: number, c: number, num: number) => {
    const [dl, dc] = dir === 'h' ? [0, 1] : [1, 0];
    const [l0, c0] = [l, c];
    const celulas: number[] = [];
    for (; branca(l, c); l += dl, c += dc) celulas.push(l * larg + c);
    const resposta = celulas.map((i) => solucao[i]).join('');
    const pistas = cru.pistas?.[dir] ?? [];
    const achada =
      pistas.find((p) => p.n === num && p.r === resposta) ??
      pistas.find((p) => p.r === resposta) ??
      pistas.find((p) => p.n === num);
    const palavra: Palavra = { dir, n: num, celulas, resposta, pista: achada?.p || '(pista indisponível)' };
    listas[dir].push(palavra);
    if (direta) acharCasa(palavra, l0, c0, achada?.s);
  };

  for (let l = 0; l < alt; l++)
    for (let c = 0; c < larg; c++) {
      if (!branca(l, c)) continue;
      const h = !branca(l, c - 1) && branca(l, c + 1);
      const v = !branca(l - 1, c) && branca(l + 1, c);
      if (!h && !v) continue;
      numeros[l * larg + c] = ++n;
      if (h) abrir('h', l, c, n);
      if (v) abrir('v', l, c, n);
    }

  const palavras = [...listas.h, ...listas.v];
  if (!palavras.length) throw new Error(`Quadro ${cru.id}: sem palavras`);
  const indice = { h: solucao.map(() => -1), v: solucao.map(() => -1) };
  palavras.forEach((p, i) => p.celulas.forEach((cel) => (indice[p.dir][cel] = i)));

  return {
    id: cru.id,
    titulo: cru.titulo || `Quadro ${cru.id}`,
    tema: cru.tema || null,
    faixa: cru.faixa,
    larg,
    alt,
    solucao,
    numeros,
    palavras,
    indice,
    direta,
    casas: new Map(
      [...casas].map(([cel, ps]) => [
        cel,
        ps
          .sort((a, b) => ALTURA_NA_CASA.indexOf(a.seta!) - ALTURA_NA_CASA.indexOf(b.seta!))
          .map((p) => palavras.indexOf(p)),
      ]),
    ),
    hash: hashDe(cru.grade.join('/')),
  };
}

/** Palavra ativa na célula; se não existir na direção pedida, usa a outra. */
export function palavraEm(q: Quadro, cel: number, dir: Dir): Palavra {
  const i = q.indice[dir][cel] ?? -1;
  return q.palavras[i >= 0 ? i : (q.indice[outra(dir)][cel] ?? 0)] ?? q.palavras[0]!;
}
