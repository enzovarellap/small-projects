import type { World } from '../core/types';
import { beginMap, beginSeries, closeMap, closeUserSeries, decide, seriesOver, simRestOfMap, step } from './index';
/** joga sozinho: primeira escolha, mapas simulados */
export function auto(w: World, until: (w: World) => boolean): void {
  for (let i = 0; i < 200_000 && !until(w); i++) { const s = step(w); if (s.kind === 'decision') decide(w, s.d.id, s.d.choices[0]!.id); else if (s.kind === 'fired') return; else if (s.kind === 'match') { beginSeries(w, s.ev, s.s); while (!seriesOver(w)) { beginMap(w); simRestOfMap(w); closeMap(w); } closeUserSeries(w); } }
}
