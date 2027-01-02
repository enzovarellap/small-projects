/** Datas da carreira: metade do ano, temporada encerrada e a passagem atual do técnico. */
import { toDay, toIso, yearOf } from '../core/date';
import type { Coach, World } from '../core/types';

export const seasonDone = (w: World, year = w.year): boolean => { let any = false; for (const e of w.events) if (e.year === year) { if (e.status !== 'done') return false; any = true; } return any; };
/** Ano em que o próximo jogo vale: depois do último torneio já é o seguinte. */
export const seasonYear = (w: World): number => (w.off ? w.off.year + 1 : seasonDone(w) ? w.year + 1 : w.year);
export interface Half { /** ex. 2027-1 */ key: string; by: number }
const half = (year: number, h: 1 | 2): Half => ({ key: `${year}-${h}`, by: toDay(`${year}-${h === 1 ? '06-30' : '12-31'}`) });
/** Metade do ano em que as metas novas valem. Com menos de 45 dias pela frente, passa para a próxima. */
export function halfFor(w: World): Half {
  const y = seasonYear(w);
  if (y > yearOf(w.day)) return half(y, 1);
  const now = half(y, +toIso(w.day).slice(5, 7) < 7 ? 1 : 2);
  return now.by - w.day >= 45 ? now : now.key.endsWith('1') ? half(y, 2) : half(y + 1, 1);
}
/** A metade guardada já acabou? A segunda acaba com o último torneio do ano. */
export function halfOver(w: World, key: string): boolean {
  const y = +key.slice(0, 4);
  return key.endsWith('1') ? w.day > toDay(`${y}-06-30`) : w.day > toDay(`${y}-12-31`) || (w.year === y && seasonDone(w, y));
}
/** Linha do histórico do time atual no ano dado; cria se faltar. */
export function stint(w: World, year: number): Coach['history'][number] {
  const t = w.teams[w.userTeam]!, h = w.coach.history, last = h.at(-1);
  if (last && last.year === year && last.team === t.name) return last;
  const e = { year, team: t.name, from: t.rank, to: t.rank, titles: 0, w: 0, l: 0 };
  h.push(e); if (h.length > 60) h.shift();
  return e;
}
