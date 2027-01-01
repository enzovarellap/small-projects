import type { Motivation, Player, Pos, Recruit, RecruitAction, RecruitPlan, TeamState, World } from '../core/types';
import { POSITIONS } from '../core/types';
import { clamp, meets, miles, prestigeStars } from '../core/util';
import { team as seed } from '../data/teams';
import { PITCHES } from '../players/pitches';
import { deps } from './deps';

export const ACTION_HOURS: Record<RecruitAction, number> = { social: 5, dm: 10, friends: 25, house: 50, soft: 20, hard: 40, sway: 30 };
export const ACTION_LABEL: Record<RecruitAction, string> = { social: 'Search Social Media', dm: 'DM the Player', friends: 'Contact Friends & Family', house: 'Send the House', soft: 'Soft Sell', hard: 'Hard Sell', sway: 'Sway' };
export const SCHOLARSHIP_HOURS = 5;
export const RECRUIT_CAP = 50;
export const SCOUT_HOURS = 10;
export const BOARD_MAX = 35;
export const ROSTER_MAX = 85;
export const BASE_VISITS = 4;
export const TARGET_DEPTH: Record<Pos, number> = { QB: 4, HB: 5, FB: 1, WR: 11, TE: 5, LT: 3, LG: 3, C: 3, RG: 3, RT: 3, LE: 4, RE: 4, DT: 7, LOLB: 4, MLB: 5, ROLB: 4, CB: 8, FS: 3, SS: 3, K: 1, P: 1 };
/** positions a signee may move to when his own is full: same skill groups, mirrored spot */
export const SIBLING: Partial<Record<Pos, Pos>> = { LT: 'RT', RT: 'LT', LG: 'RG', RG: 'LG', LE: 'RE', RE: 'LE', LOLB: 'ROLB', ROLB: 'LOLB', FS: 'SS', SS: 'FS' };

/** The plan as stored, with two bookkeeping fields of this node. */
export interface Plan extends RecruitPlan { /** offered this week: the instant commit roll is still due */ fresh?: boolean; /** money he has already counted on for a week */ counted?: number }
export const emptyPlan = (): Plan => ({ actions: [], pitch: null, swayTo: null, scholarship: false, nil: 0, visitWeek: null });

const PITCH_MAP = new Map(PITCHES.map((p) => [p.key, p]));
export const pitchMotivations = (key: string): readonly Motivation[] => PITCH_MAP.get(key)?.motivations ?? [];

export const state = (w: World, t: number): TeamState => w.teams[t]!;
export const planOf = (w: World, t: number, r: number): Plan | undefined => w.recruiting.boards[t]?.[r];
export const isPreseason = (w: World) => w.phase === 'preseason';
export const isOpenSeason = (w: World) => w.phase === 'regular' || w.phase === 'ccg' || w.phase === 'bowls' || w.phase === 'portal';

/** Estimate: 350 hours at one star of prestige, 800 at five. */
export function weeklyHours(w: World, t: number): number {
  const stars = prestigeStars(state(w, t).prestige);
  return Math.round((350 + (clamp(stars, 1, 5) - 1) * 112.5) / 5) * 5 + Math.round(deps().modsFor(w, t).recruitHours);
}
export const actionHours = (plan: RecruitPlan) => plan.actions.reduce((s, a) => s + ACTION_HOURS[a], 0);
export const distance = (t: number, p: Player) => { const s = seed(t); return miles(s.lat, s.lon, p.lat, p.lon); };
/** 10 hours next door, 40 across the country. */
export const visitHours = (t: number, r: Recruit) => clamp(10 + Math.round(distance(t, r.player) / 250) * 5, 10, 40);
/** Recurring hours of one plan. Offers, visits and scouting are paid once, when ordered. */
export const planHours = (_w: World, plan: RecruitPlan, _t?: number, _r?: Recruit) => actionHours(plan);
export function hoursLeft(w: World, t: number): number {
  let used = w.recruiting.hoursUsed[t] ?? 0;
  const b = w.recruiting.boards[t]; for (const id in b) used += actionHours(b[id as unknown as number]!);
  return weeklyHours(w, t) - used;
}
export const visitsAllowed = (w: World, t: number) => BASE_VISITS + Math.round(deps().modsFor(w, t).visitsPerWeek);

/** Dynasty Points this recruit expects from this school. Smaller programs pay more. */
export function nilExpectedFor(w: World, t: number, r: Recruit): number {
  return Math.max(0, Math.round(r.nilExpected * (1.25 - state(w, t).prestige / 400) * (1 - deps().modsFor(w, t).nilDiscount / 100)));
}

export const DEALBREAKER_CAP = 74;
export function dealbreakerOk(w: World, t: number, r: Recruit): boolean {
  const d = r.player.dealbreaker;
  return !d || meets(deps().gradeFor(w, t, r.player, d.key), d.min);
}

export const talentStars = (r: Recruit): number => r.kind !== 'transfer' ? r.player.stars : r.player.ovr >= 88 ? 5 : r.player.ovr >= 82 ? 4 : r.player.ovr >= 74 ? 3 : r.player.ovr >= 66 ? 2 : 1;

/** Roster that will remain after this season, commits included. */
export interface RosterCount { total: number[]; pos: Record<Pos, number>[] }
export function projectedRosters(w: World): RosterCount {
  const after = w.phase === 'portal' || w.phase === 'signing' || w.phase === 'training';
  const c: RosterCount = { total: w.teams.map(() => 0), pos: w.teams.map(() => Object.fromEntries(POSITIONS.map((p) => [p, 0])) as Record<Pos, number>) };
  const add = (t: number, p: Pos) => { c.total[t]!++; c.pos[t]![p]++; };
  for (const id in w.players) { const p = w.players[id]!; if (p.teamId >= 0 && (after || p.year < 3 || (!!p.wantsRedshirt && !p.redshirt && (p.stats.gp ?? 0) <= 4))) add(p.teamId, p.pos); }
  for (const id in w.recruiting.recruits) { const r = w.recruiting.recruits[id]!; if (r.committedTo !== null && !r.signed) add(r.committedTo, r.player.pos); }
  return c;
}
/** Players still wanted per position (target depth minus returning players and commits; negative = surplus). */
export function needs(w: World, t: number, counts = projectedRosters(w)): Record<Pos, number> {
  const have = counts.pos[t]!;
  return Object.fromEntries(POSITIONS.map((p) => [p, TARGET_DEPTH[p] - have[p]])) as Record<Pos, number>;
}
export const rosterRoom = (w: World, t: number, counts = projectedRosters(w)) => ROSTER_MAX - counts.total[t]!;

/** Return the offered Dynasty Points of a plan that will not be signed. */
export function refund(w: World, t: number, plan: RecruitPlan): void {
  if (!plan.nil) return;
  const s = state(w, t); s.dp += plan.nil; s.dpSpent.recruitNil = Math.max(0, s.dpSpent.recruitNil - plan.nil); plan.nil = 0;
}
/** Money he already counted on and you pull back costs you with him: as much as it bought, up to 60. Changing your mind within the week is free. */
export function takeBack(w: World, t: number, r: Recruit, plan: Plan, left: number): void {
  const cost = takeBackCost(w, t, r, plan, left); if (!cost) return;
  r.influence[t] = clamp((r.influence[t] ?? 0) - cost, 0, 100); plan.counted = left;
}
export function takeBackCost(w: World, t: number, r: Recruit, plan: Plan, left: number): number {
  const cut = (plan.counted ?? 0) - left; return cut <= 0 ? 0 : clamp((cut / Math.max(10, nilExpectedFor(w, t, r))) * 30, 3, 60);
}
export function dropPlan(w: World, t: number, r: number): void {
  const p = planOf(w, t, r); if (!p) return;
  refund(w, t, p); delete w.recruiting.boards[t]![r];
}
