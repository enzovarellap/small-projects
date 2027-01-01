import { clamp } from '../core/util';
import { TEAMS } from '../data/teams';
import type { Coach, DefScheme, OffScheme, Role, World } from '../core/types';
import type { Rng } from '../core/rng';
import { abilityNeed, ABILITIES, ABILITY_BY_KEY, ARCHETYPE_BY_KEY, isUnlocked, type CoachEvent } from './abilities';
import { modsFor } from './mods';
import { COACH_FIRST, COACH_LAST } from './names';
import { STATES } from './states';

const OFF: OffScheme[] = ['spread', 'airraid', 'pro', 'power', 'rpo', 'option', 'veer', 'pistol'];
const DEF: DefScheme[] = ['4-3', '3-4', '4-2-5', '3-3-5', 'multiple'];
export const MAX_LEVEL = 100;
export const POINTS_PER_LEVEL = 4;
export const xpForLevel = (level: number) => 1500 + level * 90;

export interface CoachOpts { role: Role; teamId?: number | null; prestige?: number; offense?: OffScheme; defense?: DefScheme; pipeline?: string; almaMater?: number | null; first?: string; last?: string; age?: number; archetype?: string; isUser?: boolean; year?: number; /** seasons already spent at teamId */ tenure?: number }

export function generateCoach(rng: Rng, nextId: () => number, o: CoachOpts): Coach {
  const prestige = clamp(Math.round(o.prestige ?? rng.range(5, 40)), 1, 99);
  const c: Coach = {
    id: nextId(), first: o.first ?? rng.pick(COACH_FIRST), last: o.last ?? rng.pick(COACH_LAST), role: o.role, teamId: o.teamId ?? null, isUser: o.isUser ?? false,
    age: o.age ?? rng.int(o.role === 'HC' ? 38 : 31, o.role === 'HC' ? 62 : 56), level: o.isUser ? 1 : clamp(Math.round(prestige * 0.35 + rng.range(0, 6)), 1, 45), xp: 0, points: 0,
    archetype: o.archetype ?? rng.pick(['Recruiter', 'Motivator', 'Tactician']), abilities: {}, prestige,
    offense: o.offense ?? rng.pick(OFF), defense: o.defense ?? rng.pick(DEF), pipeline: o.pipeline ?? rng.weighted(Object.keys(STATES), (s) => STATES[s]![2]),
    almaMater: o.almaMater === undefined ? rng.int(0, TEAMS.length - 1) : o.almaMater, contract: rng.int(2, 5), security: o.isUser ? 65 : rng.int(50, 85), w: 0, l: 0, titles: 0, confTitles: 0, history: [],
  };
  c.points = o.isUser ? 20 : c.level * POINTS_PER_LEVEL;
  for (let i = o.tenure ?? 0; i > 0; i--) {
    const w = clamp(Math.round(3.5 + prestige * 0.065 + rng.normal(0, 1.5)), 0, 12);
    c.history.push({ year: (o.year ?? 0) - i, teamId: o.teamId ?? 0, role: o.role, w, l: 12 - w });
    if (o.role === 'HC') { c.w += w; c.l += 12 - w; }
  }
  if (!c.isUser) spendPoints(c, rng);
  return c;
}
export const coachName = (c: Coach) => `${c.first} ${c.last}`;

/* ---------- Skill tree ---------- */
export function abilityCost(c: Coach, key: string): number | null { const a = ABILITY_BY_KEY.get(key), t = c.abilities[key] ?? 0; return a && t < 4 ? a.costs[t as 0 | 1 | 2 | 3] : null; }
function buy(c: Coach, key: string): string | null {
  const a = ABILITY_BY_KEY.get(key); if (!a) return 'Unknown ability';
  if (!isUnlocked(c, a.archetype)) return `Unlock the ${a.archetype} archetype first`;
  const need = abilityNeed(c, key); if (need) return need;
  const cost = abilityCost(c, key); if (cost === null) return 'Already at the highest tier';
  if (c.points < cost) return `Not enough Coach Points: needs ${cost}, has ${c.points}`;
  c.points -= cost; c.abilities[key] = (c.abilities[key] ?? 0) + 1; return null;
}
export function buyAbility(world: World, coachId: number, key: string): string | null { const c = world.coaches[coachId]; return c ? buy(c, key) : 'Coach not found'; }

/** Unlocks an archetype and makes it the active one. Switching back to an unlocked one is free. */
export function unlockArchetype(world: World, coachId: number, key: string): string | null {
  const c = world.coaches[coachId]; return c ? unlock(c, key) : 'Coach not found';
}
function unlock(c: Coach, key: string): string | null {
  const a = ARCHETYPE_BY_KEY.get(key); if (!a) return 'Unknown archetype';
  if (c.archetype === key) return 'Already active';
  if (!isUnlocked(c, key)) {
    if (c.level < a.level) return `Requires coach level ${a.level}`;
    if (a.need && !a.need.ok(c)) return `Requires ${a.need.text}`;
    if (a.from && !isUnlocked(c, a.from)) return `Requires the ${a.from} archetype`;
    if (c.points < a.cost) return `Not enough Coach Points: needs ${a.cost}, has ${c.points}`;
    c.points -= a.cost; c.abilities['@' + key] = 1;
  }
  c.abilities['@' + c.archetype] = 1; c.archetype = key; return null;
}
/** CPU coaches invest what they have. */
export function spendPoints(c: Coach, rng: Rng): void {
  for (let guard = 0; guard < 60; guard++) {
    const open = ABILITIES.filter((a) => isUnlocked(c, a.archetype) && !abilityNeed(c, a.key) && (abilityCost(c, a.key) ?? 1e9) <= c.points);
    if (open.length) { buy(c, rng.pick(open).key); continue; }
    if (ABILITIES.some((a) => isUnlocked(c, a.archetype) && abilityCost(c, a.key) !== null)) return; // saving up
    const next = [...ARCHETYPE_BY_KEY.values()].filter((a) => !isUnlocked(c, a.key) && c.level >= a.level && (!a.from || isUnlocked(c, a.from)) && (!a.need || a.need.ok(c)) && a.cost <= c.points);
    if (!next.length || unlock(c, rng.pick(next).key)) return;
  }
}

const BASE_XP: Record<CoachEvent, number> = { win: 600, loss: 200, recruitSigned: 25, levelUp: 0, maxGroup: 20, visitWin: 50, drafted: 200, gradeUp: 25, cfpWin: 2000, award: 500 };
/** Returns the number of levels gained. */
export function coachXp(world: World, coach: Coach, event: CoachEvent, n = 1): number {
  const arch = ARCHETYPE_BY_KEY.get(coach.archetype);
  const boost = coach.teamId === null ? 0 : modsFor(world, coach.teamId).coachXp;
  coach.xp += Math.round((BASE_XP[event] + (arch?.event === event ? arch.xp : 0)) * n * (1 + boost / 100));
  let up = 0;
  while (coach.level < MAX_LEVEL && coach.xp >= xpForLevel(coach.level)) { coach.xp -= xpForLevel(coach.level); coach.level++; coach.points += POINTS_PER_LEVEL; up++; }
  if (coach.level >= MAX_LEVEL) coach.xp = 0;
  return up;
}

const seasonsAt = (c: Coach, before: number) => c.history.filter((h) => h.teamId === c.teamId && h.role === c.role && h.year < before).length;
/** No completed season in this chair before the current one. */
export const isFirstYear = (c: Coach, year: number) => seasonsAt(c, year) === 0;
export const justHired = (c: Coach) => seasonsAt(c, Infinity) === 0;
/** Annual Coach Points from a contract, 0 to 25, in steps of five. */
export const contractPoints = (teamPrestige: number, coachPrestige: number) => clamp(Math.round((teamPrestige * 0.6 + coachPrestige * 0.4) / 20) * 5, 5, 25);
