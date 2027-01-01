import { clamp } from '../core/util';
import { TEAMS } from '../data/teams';
import type { ADGoal, TeamState, World } from '../core/types';
import type { Rng } from '../core/rng';

const mine = (world: World, id: number) => world.schedule.filter((g) => g.home === id || g.away === id);
const won = (g: { home: number; hs: number; as: number }, id: number) => (g.home === id) === (g.hs > g.as);

/** Wins an average coach would get with this roster and schedule. */
export function expectedWins(world: World, teamId: number): number {
  const t = world.teams[teamId]!; let w = 0;
  const games = mine(world, teamId).filter((g) => g.kind === 'reg');
  if (!games.length) return clamp(6 + (t.ovr - 78) * 0.35, 1, 11);
  for (const g of games) {
    const opp = world.teams[g.home === teamId ? g.away : g.home]!, edge = (t.ovr - opp.ovr) * 1.6 + (g.neutral ? 0 : g.home === teamId ? 2.5 : -2.5);
    w += 1 / (1 + Math.exp(-edge / 8));
  }
  return w;
}

interface Def { key: string; text: (n: number) => string; years: number; target: (world: World, t: TeamState, rng: Rng) => number | null; now: (world: World, t: TeamState) => number; lower?: boolean }
const committed = (world: World, t: TeamState, ok: (stars: number, state: string) => boolean) => {
  let n = 0; for (const id in world.recruiting.recruits) { const r = world.recruiting.recruits[id]!; if (r.committedTo === t.id && ok(r.player.stars, r.player.state)) n++; } return n;
};
const DEFS: Def[] = [
  { key: 'wins', text: (n) => `Win at least ${n} games`, years: 1, target: (w, t) => clamp(Math.round(expectedWins(w, t.id)), 2, 10), now: (_, t) => t.w },
  { key: 'top25', text: () => 'Finish ranked in the Top 25', years: 1, target: (_, t) => (t.prestige > 48 ? 1 : null), now: (_, t) => (t.rank ? 1 : 0) },
  { key: 'top10', text: () => 'Finish ranked in the Top 10', years: 1, target: (_, t) => (t.prestige > 78 ? 1 : null), now: (_, t) => (t.rank && t.rank <= 10 ? 1 : 0) },
  { key: 'rival', text: () => 'Win a rivalry game', years: 1, target: (w, t) => (mine(w, t.id).some((g) => g.rivalry) ? 1 : null), now: (w, t) => mine(w, t.id).filter((g) => g.rivalry && g.played && won(g, t.id)).length },
  { key: 'bowl', text: () => 'Win a postseason game', years: 1, target: (_, t) => (t.prestige > 20 ? 1 : null), now: (w, t) => mine(w, t.id).filter((g) => g.kind !== 'reg' && g.kind !== 'ccg' && g.played && won(g, t.id)).length },
  { key: 'conf', text: () => 'Win a conference championship within 3 years', years: 3, target: (_, t) => (TEAMS[t.id]!.conf !== 'IND' ? 1 : null), now: (w, t) => mine(w, t.id).filter((g) => g.kind === 'ccg' && g.played && won(g, t.id)).length },
  { key: 'natty', text: () => 'Win a national championship within 4 years', years: 4, target: (_, t) => (t.prestige > 84 ? 1 : null), now: (w, t) => mine(w, t.id).filter((g) => g.kind === 'natty' && g.played && won(g, t.id)).length },
  { key: 'points', text: (n) => `Average ${n} points per game`, years: 1, target: (_, t, rng) => clamp(Math.round(27 + (t.off - 79) * 0.7 + rng.int(-1, 2)), 17, 38), now: (_, t) => Math.round(t.pf / Math.max(1, t.w + t.l)) },
  { key: 'stars', text: (n) => `Get commitments from ${n} four-star or better recruits`, years: 1, target: (_, t) => (t.prestige > 50 ? clamp(Math.round((t.prestige - 42) / 5), 2, 11) : null), now: (w, t) => committed(w, t, (s) => s >= 4) },
  { key: 'three', text: (n) => `Get commitments from ${n} three-star or better recruits`, years: 1, target: (_, t) => (t.prestige <= 50 ? clamp(Math.round(t.prestige / 7), 1, 7) : null), now: (w, t) => committed(w, t, (s) => s >= 3) },
  { key: 'home', text: (n) => `Get commitments from ${n} in-state recruits`, years: 1, target: (_, t) => ((t.pipelines[TEAMS[t.id]!.state] ?? 0) >= 4 ? 3 : 1), now: (w, t) => committed(w, t, (_s, st) => st === TEAMS[t.id]!.state) },
  { key: 'facility', text: (n) => `Keep facilities at tier ${n} or better`, years: 1, target: (_, t) => t.facility, now: (_, t) => t.facility },
];
const DEF_BY_KEY = new Map(DEFS.map((d) => [d.key, d]));

/** Keeps multi-year goals that are still running and fills up to three: a win goal first, then a mix. */
export function makeGoals(world: World, teamId: number, rng: Rng): ADGoal[] {
  const t = world.teams[teamId]!, goals = t.ad.goals.filter((g) => g.status === 'active' && g.by >= world.year).slice(0, 2);
  const add = (d: Def, firm: boolean) => {
    const target = d.target(world, t, rng); if (target === null || goals.some((g) => g.key === d.key)) return;
    goals.push({ key: d.key, text: d.text(target), firm, target, progress: 0, by: world.year + d.years - 1, dp: (firm ? 40 : 80) + (d.years - 1) * 50, status: 'active' });
  };
  add(DEF_BY_KEY.get('wins')!, true);
  for (const d of rng.shuffle(DEFS.slice())) { if (goals.length >= 3) break; add(d, goals.length === 1 && rng.chance(0.5)); }
  t.ad.goals = goals; return goals;
}
/** Live numbers for the screen. */
export function updateGoals(world: World, teamId: number): void { const t = world.teams[teamId]!; for (const g of t.ad.goals) if (g.status === 'active') { const now = DEF_BY_KEY.get(g.key)?.now(world, t) ?? 0; g.progress = g.by > world.year || g.progress > 0 ? Math.max(g.progress, now) : now; } }

const HARSH = { Patient: 0.7, Balanced: 1, Impatient: 1.35 } as const;
/** At the recap, before the carousel. Returns the Dynasty Points each team earned from goals, to hand to endOfYearProgram. */
export function evaluateGoals(world: World): number[] {
  return world.teams.map((t) => {
    updateGoals(world, t.id);
    const hc = world.coaches[t.hc], harsh = HARSH[t.ad.demeanor]; let dp = 0, sec = 0;
    for (const g of t.ad.goals) {
      if (g.status !== 'active') continue;
      if (g.progress >= g.target) { g.status = 'done'; dp += g.dp; sec += g.firm ? 7 : 9; }
      else if (g.by <= world.year) { g.status = 'failed'; sec -= (g.firm ? 11 : 3) * harsh; }
    }
    const diff = t.w - expectedWins(world, t.id);
    sec += diff > 0 ? diff * 3 : diff * 4 * harsh;
    if (hc) hc.security = clamp(Math.round(hc.security + sec - (hc.security - 60) * 0.1), 0, 100);
    return dp;
  });
}
