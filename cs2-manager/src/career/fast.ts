/** Só para os testes: o mundo de verdade com mapas sorteados pela chance, sem simular rounds. */
import type { MapState, StatLine } from '../core/types';
import { Rng } from '../core/rng';
type Engine = typeof import('../engine');
export const fastEngine = (real: Engine): Engine => ({ ...real, finishMap: (st: MapState): MapState => {
  const rng = new Rng(st.rng), x: 0 | 1 = rng.chance(real.predict(st.teams[0], st.teams[1])) ? 0 : 1, rounds = rng.int(18, 24), avg = st.teams.map((t) => t.players.reduce((a, p) => a + p.ovr, 0) / 5);
  st.winner = x; st.score = x === 0 ? [13, rounds - 13] : [rounds - 13, 13];
  st.teams.forEach((t, i) => t.players.forEach((p) => { const r = Math.max(0.3, 1 + (p.ovr - avg[1 - i]!) * 0.012 + (i === x ? 0.08 : -0.08) + rng.normal(0, 0.22)), l: StatLine = { maps: 1, rounds, k: 0, d: 0, a: 0, dmg: 0, kast: 0, swing: 0, ok: 0, od: 0, clutch: 0, rsum: r * rounds }; st.stats[p.id] = l; }));
  return st;
} });
