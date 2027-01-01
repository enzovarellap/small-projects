import type { MapId, VetoStep } from '../core/types';
import type { Rng } from '../core/rng';
type Skilled = { skills: Record<MapId, number> };
const ORDER: Record<1 | 3 | 5, string> = { 1: 'bbbbbb', 3: 'bbppbb', 5: 'bbpppp' };
/** Cada time bane onde perde mais e escolhe onde ganha mais, com um pouco de surpresa. */
export function veto(a: Skilled, b: Skilled, pool: MapId[], bo: 1 | 3 | 5, rng: Rng): VetoStep[] {
  const left = [...pool], out: VetoStep[] = [], plan = ORDER[bo].split('');
  while (plan.length > pool.length - 1) plan.splice(plan.indexOf('b') < 0 ? 0 : plan.indexOf('b'), 1);
  // pool maior que 7: bane até sobrar o decisivo
  while (plan.length < pool.length - 1) plan.unshift('b');
  plan.forEach((act, i) => {
    const team = (i % 2) as 0 | 1, me = team ? b : a, he = team ? a : b; let best = left[0]!, score = -Infinity;
    for (const m of left) { const edge = (me.skills[m] - he.skills[m]) + me.skills[m] * 0.35 + rng.normal(0, 5), v = act === 'p' ? edge : -edge; if (v > score) { score = v; best = m; } }
    left.splice(left.indexOf(best), 1); out.push({ team, act: act === 'p' ? 'pick' : 'ban', map: best });
  });
  out.push({ team: null, act: 'decider', map: left[0]! });
  return out;
}
