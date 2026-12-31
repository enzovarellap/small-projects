import { normalizar } from './normalizar';

const arquivo = import.meta.glob<Record<string, string[]>>('../data/banco*.json', { eager: true, import: 'default' });
/** Respostas difíceis por id de quadro, escolhidas à mão e escritas com acento. */
export const BANCO: Record<string, string[]> = Object.assign({}, ...Object.values(arquivo));

/** Agrupadas por número de letras, em ordem alfabética dentro de cada grupo. */
export function bancoDe(id: number): [number, string[]][] {
  const grupos = new Map<number, string[]>();
  const ordem = [...(BANCO[id] ?? [])].sort((a, b) => normalizar(a).length - normalizar(b).length || normalizar(a).localeCompare(normalizar(b)));
  for (const p of ordem) grupos.set(normalizar(p).length, [...(grupos.get(normalizar(p).length) ?? []), p]);
  return [...grupos];
}
