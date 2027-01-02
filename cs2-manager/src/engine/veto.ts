import type { MapId, VetoStep } from '../core/types';
import type { Rng } from '../core/rng';
type Skilled = { skills: Record<MapId, number> };
type Act = 'b' | 'p';
const ORDER: Record<1 | 3 | 5, string> = { 1: 'bbbbbb', 3: 'bbppbb', 5: 'bbpppp' };
/** sequência de bans e picks; o time 0 começa e eles se alternam */
export function vetoPlan(n: number, bo: 1 | 3 | 5): Act[] {
  const plan = ORDER[bo].split('') as Act[];
  while (plan.length > n - 1) plan.splice(plan.indexOf('b') < 0 ? 0 : plan.indexOf('b'), 1);
  // pool maior que 7: bane até sobrar o decisivo
  while (plan.length < n - 1) plan.unshift('b');
  return plan;
}
/** quanto vale banir ou escolher o mapa: diferença de preparo mais o costume do próprio time */
const worth = (me: Skilled, he: Skilled, m: MapId, act: Act): number => { const e = me.skills[m] - he.skills[m] + me.skills[m] * 0.35; return act === 'p' ? e : -e; };
/** mapas do melhor para o pior para a vez de `me`, sem surpresa: é a dica do analista */
export const vetoRank = (me: Skilled, he: Skilled, left: MapId[], act: Act): MapId[] => [...left].sort((a, b) => worth(me, he, b, act) - worth(me, he, a, act));
/** escolha do computador, com um pouco de surpresa */
export function vetoChoice(me: Skilled, he: Skilled, left: MapId[], act: Act, rng: Rng): MapId {
  let best = left[0]!, score = -Infinity;
  for (const m of left) { const v = worth(me, he, m, act) + rng.normal(0, 5); if (v > score) { score = v; best = m; } }
  return best;
}
/** De quem é a vez e o que falta. null = veto completo. */
export function vetoTurn(pool: MapId[], bo: 1 | 3 | 5, done: VetoStep[]): { team: 0 | 1; act: Act; left: MapId[] } | null {
  const act = vetoPlan(pool.length, bo)[done.length]; if (!act) return null;
  return { team: (done.length % 2) as 0 | 1, act, left: pool.filter((m) => !done.some((d) => d.map === m)) };
}
/** Aplica uma escolha; a última já traz o decisivo junto. */
export function vetoApply(pool: MapId[], bo: 1 | 3 | 5, done: VetoStep[], map: MapId): VetoStep[] {
  const t = vetoTurn(pool, bo, done); if (!t || !t.left.includes(map)) return done;
  const out: VetoStep[] = [...done, { team: t.team, act: t.act === 'p' ? 'pick' : 'ban', map }], left = t.left.filter((m) => m !== map);
  if (left.length === 1) out.push({ team: null, act: 'decider', map: left[0]! });
  return out;
}
/** Veto inteiro entre dois computadores. */
export function veto(a: Skilled, b: Skilled, pool: MapId[], bo: 1 | 3 | 5, rng: Rng): VetoStep[] {
  let out: VetoStep[] = [];
  for (let t = vetoTurn(pool, bo, out); t; t = vetoTurn(pool, bo, out)) out = vetoApply(pool, bo, out, vetoChoice(t.team ? b : a, t.team ? a : b, t.left, t.act, rng));
  return out;
}
