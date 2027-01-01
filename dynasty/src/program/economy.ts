/** Every Dynasty Point price and formula. EA does not publish these: they are our own estimates. */
import { TEAMS } from '../data/teams';
import { clamp, meets } from '../core/util';
import type { Motivation, Player, Pos, Recruit, TeamState, World } from '../core/types';
import { modsFor } from './mods';

export const FACILITY: { tier: number; name: string; slots: number; upgrade: number; maintenance: number }[] = [
  { tier: 1, name: 'Basic', slots: 1, upgrade: 0, maintenance: 0 },
  { tier: 2, name: 'Competitive', slots: 2, upgrade: 300, maintenance: 90 },
  { tier: 3, name: 'Premier', slots: 3, upgrade: 550, maintenance: 220 },
  { tier: 4, name: 'Elite', slots: 4, upgrade: 900, maintenance: 400 },
  { tier: 5, name: 'National Powerhouse', slots: 5, upgrade: 1300, maintenance: 600 },
];
export const STAFF_COST = [40, 80, 140, 220] as const; // Bronze .. Platinum
export const STAFF_REFUND = 0.5;
export const PAYOUT = { bowlWin: 75, confTitle: 150, cfpGame: 100, title: 400 } as const;
/** CPU limits, as a share of the annual budget. */
export const SHARE = { rosterNil: 0.42, staff: 0.18, equipment: 0.06, recruitingReserve: 0.3 } as const;
/** Security points lost each time the coach shows interest in another job. */
export const INTEREST_HIT = 1.5;

export function budgetFrom(grades: Record<Motivation, number>): number {
  const avg = (grades.conferencePrestige + grades.brandExposure + grades.stadiumAtmosphere + grades.programTradition) / 4;
  return Math.round((250 + 39 * avg) / 10) * 10;
}

const POS_VALUE: Partial<Record<Pos, number>> = { QB: 1.6, LT: 1.15, LE: 1.15, RE: 1.15, WR: 1.1, CB: 1.1, FB: 0.4, K: 0.3, P: 0.25 };
const posValue = (p: Pos) => POS_VALUE[p] ?? 1;
const schoolFactor = (t: TeamState) => 1.25 - 0.4 * (t.prestige / 100);

const STAR_NIL = [0, 0, 2, 12, 55, 150] as const;
export function recruitNilExpected(world: World, recruit: Recruit, teamId: number): number {
  const t = world.teams[teamId]!, p = recruit.player;
  const base = recruit.kind === 'transfer' ? ovrNil(p.ovr) * 1.1 : STAR_NIL[p.stars]!;
  const deal = p.dealbreaker?.key === 'brandExposure' ? 1.2 : 1;
  return Math.round(base * posValue(p.pos) * deal * schoolFactor(t) * (1 - modsFor(world, teamId).nilDiscount / 100));
}

const ovrNil = (ovr: number) => 4 * Math.exp((ovr - 70) / 7.5);
export function rosterNilExpected(world: World, p: Player): number {
  const t = world.teams[p.teamId];
  if (!t) return 0;
  let v = ovrNil(p.ovr) * posValue(p.pos) * schoolFactor(t);
  if (p.year === 1 || p.year === 2) v *= 1.1;
  if (p.dealbreaker?.key === 'brandExposure') v *= 1.2;
  v *= 1 + 0.15 * Math.min(3, p.awards.length);
  if (p.dealbreaker && p.dealbreaker.key !== 'playingTime' && p.dealbreaker.key !== 'proximityToHome' && !meets(t.grades[p.dealbreaker.key], p.dealbreaker.min)) v *= 1.2;
  v *= 1 - modsFor(world, t.id).nilDiscount / 100;
  // A past deal is a partial floor: players get used to what they earned.
  return Math.round(clamp(Math.max(v, p.nil * 0.85), 0, 600));
}

/** Expected Dynasty Points to sign a coordinator. Free agents cost nothing. */
export function coordinatorCost(level: number, prestige: number, teamPrestige: number, freeAgent: boolean): number {
  if (freeAgent) return 0;
  return Math.round((30 + level * 2.2 + prestige * 1.3) * (1.2 - 0.3 * (teamPrestige / 100)));
}
export const seedOf = (id: number) => TEAMS[id]!;
