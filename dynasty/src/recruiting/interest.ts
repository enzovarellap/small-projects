import type { Player, Recruit, TeamState, World } from '../core/types';
import type { Rng } from '../core/rng';
import { clamp, proximityGrade } from '../core/util';
import { deps } from './deps';
import { DEALBREAKER_CAP, dealbreakerOk, distance, state, talentStars } from './rules';
import { PITCHES } from '../players/pitches';

/** Interest boost by pipeline level 0..5, from the game's tuning data, scaled to our 0..100 influence. */
const PIPE_INTEREST = [0, 2, 4, 6, 10, 14];
/** Program prestige a prospect of each star level looks for. */
const WANTS = [0, 0, 18, 42, 68, 86];
export const pipelineLevel = (s: TeamState, p: Player) => clamp(Math.round(s.pipelines[p.state] ?? 0) + (s.focus?.includes(p.state) ? 1 : 0), 0, 5);
/** 1.1 when the program is as big as he hopes, down to 0.3 when far below. */
export function prestigeFit(prestige: number, stars: number): number {
  return clamp(1.1 - Math.max(0, WANTS[stars]! - prestige) / 60, 0.3, 1.1);
}
export function averageGrade(w: World, t: number, p: Player): number {
  const g = deps().gradeFor; let s = 0; for (const m of p.motivations) s += g(w, t, p, m); return s / 3;
}
export function startingInfluence(w: World, t: number, r: Recruit): number {
  const s = state(w, t), fit = prestigeFit(s.prestige, talentStars(r));
  const v = PIPE_INTEREST[pipelineLevel(s, r.player)]! + averageGrade(w, t, r.player) * 0.1 * fit + proximityGrade(distance(t, r.player)) * 0.04;
  return Math.min(dealbreakerOk(w, t, r) ? 30 : 10, v * fit);
}

/** Initial top ten: a cheap pass picks plausible schools, the full grades rank them. */
export function seedInterest(w: World, r: Recruit, rng: Rng, skipTeam = -1): void {
  const stars = talentStars(r), cheap: [number, number][] = [];
  for (const s of w.teams) {
    if (s.id === skipTeam) continue;
    const over = Math.max(0, s.prestige - WANTS[stars]! - 22); // blue bloods do not chase two stars
    cheap.push([s.id, prestigeFit(s.prestige, stars) * 46 - over * 0.55 + PIPE_INTEREST[pipelineLevel(s, r.player)]! * 1.3 + proximityGrade(distance(s.id, r.player)) * 0.16 + rng.range(0, 22)]);
  }
  cheap.sort((a, b) => b[1] - a[1]);
  const list = cheap.slice(0, 16).map(([t]) => [t, startingInfluence(w, t, r) + rng.range(0, 7)] as const).sort((a, b) => b[1] - a[1]).slice(0, 10);
  r.influence = {}; for (const [t, v] of list) r.influence[t] = Math.round(Math.min(v, DEALBREAKER_CAP) * 10) / 10;
  r.top = list.map(([t]) => t);
}

export function bestPitch(p: Player): string {
  let best = PITCHES[0]!.key, n = -1;
  for (const x of PITCHES) { const m = x.motivations.filter((k) => p.motivations.includes(k)).length; if (m > n) { n = m; best = x.key; } }
  return best;
}

/** Dynasty Points a prospect expects before the school's own prestige is counted. Estimate, by stars 1..5. */
export const NIL_BASE = [0, 0, 3, 12, 45, 110] as const;
const NIL_POS: Partial<Record<Player['pos'], number>> = { QB: 1.5, WR: 1.15, LT: 1.2, CB: 1.15, LE: 1.15, RE: 1.15, FB: 0.4, K: 0.3, P: 0.3 };
export function expectedNil(r: Recruit): number {
  const s = talentStars(r), p = r.player;
  const rankBoost = r.kind === 'transfer' ? 1.15 : s === 5 ? 1.3 - (r.natRank / 32) * 0.4 : s === 4 ? 1.35 - clamp((r.natRank - 32) / 300, 0, 1) * 0.65 : 1;
  return Math.round(NIL_BASE[s]! * (NIL_POS[p.pos] ?? 1) * rankBoost * (p.dealbreaker?.key === 'brandExposure' ? 1.25 : 1));
}
