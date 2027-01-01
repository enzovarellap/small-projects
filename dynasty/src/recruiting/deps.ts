import type { Mods, Motivation, Player, Recruit, World } from '../core/types';
import type { Rng } from '../core/rng';

/**
 * What this node needs from the others. Injected by the world node at start-up, so
 * recruiting never imports program or players code directly and no import cycle can form.
 */
export interface RecruitingDeps {
  modsFor(world: World, teamId: number): Mods;
  gradeFor(world: World, teamId: number, player: Player, key: Motivation): number;
  generateRecruitClass(rng: Rng, nextId: () => number, year: number): Recruit[];
  /** Optional: recompute overall when a signee moves to a sibling position. */
  computeOvr?(pos: Player['pos'], attrs: Player['attrs']): number;
}
let current: RecruitingDeps | null = null;
export function setRecruitingDeps(d: RecruitingDeps): void { current = d; }
export function deps(): RecruitingDeps {
  if (!current) throw new Error('recruiting: call setRecruitingDeps() first');
  return current;
}
