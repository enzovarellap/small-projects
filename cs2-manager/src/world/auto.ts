import { offDone } from '../career';
import { Rng } from '../core/rng';
import type { World } from '../core/types';
import { beginMap, beginSeries, closeMap, closeUserSeries, decide, seriesOver, simRestOfMap, step, vetoAuto } from './index';
/** joga sozinho: primeira escolha, mapas simulados */
export function auto(w: World, until: (w: World) => boolean): void {
  for (let i = 0; i < 200_000 && !until(w); i++) { const s = step(w); if (s.kind === 'decision') decide(w, s.d.id, (s.d.data.kind === 'offer' ? s.d.choices.at(-1)! : s.d.choices[0]!).id); else if (s.kind === 'off') { if (!offDone(w, new Rng(w.rng)).ok) throw Error('fim de temporada preso'); } else if (s.kind === 'fired') return; else if (s.kind === 'match') { beginSeries(w, s.ev, s.s); vetoAuto(w); while (!seriesOver(w)) { beginMap(w); simRestOfMap(w); closeMap(w); } closeUserSeries(w); } }
}
