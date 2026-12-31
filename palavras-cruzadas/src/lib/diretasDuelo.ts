import { montarQuadro, type Quadro, type QuadroCru } from './quadro';

/** Diretas curtas que só existem no duelo: ninguém chega já sabendo a resposta. */
const arquivo = import.meta.glob<(Pick<QuadroCru, 'grade' | 'pistas'> & { tema?: string })[]>('../data/duelos.json', { eager: true, import: 'default' });
const crus = Object.values(arquivo)[0] ?? [];
export const TOTAL_DIRETAS = crus.length;
/** Tema de cada direta, na ordem do arquivo; null nas misturadas. */
export const TEMAS_DAS_DIRETAS: readonly (string | null)[] = crus.map((c) => c.tema ?? null);
/** Os temas que dá para escolher, na ordem do arquivo. */
export const TEMAS = [...new Set(TEMAS_DAS_DIRETAS.filter((t) => t !== null))];

/** Longe dos ids dos quadros da lista, porque o progresso é salvo por id. */
const BASE = 1000;
const prontos = new Map<number, Quadro>();

/** n vai de 1 a TOTAL_DIRETAS. */
export function diretaDuelo(n: number): Quadro {
  let q = prontos.get(n);
  if (!q) prontos.set(n, (q = montarQuadro({ ...crus[n - 1]!, id: BASE + n, titulo: `Direta ${n}`, tema: crus[n - 1]!.tema ?? null, faixa: 6, nivel: 'duelo', tipo: 'direta' })));
  return q;
}
