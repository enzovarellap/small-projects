import { TEAMS } from '../data/teams';
import { clamp, miles, money, prestigeStars } from '../core/util';
import type { Depth, FacilityTier, Strategy, TeamSeed, TeamState, World } from '../core/types';
import type { Rng } from '../core/rng';
import { EQUIPMENT, STAFF, modsFor, staffTierCost } from './mods';
import { FACILITY, PAYOUT, SHARE, STAFF_COST, STAFF_REFUND, budgetFrom, rosterNilExpected } from './economy';
import { STATES } from './states';
import { emptyGrades } from './blank';

export const seedPrestige = (s: TeamSeed) => clamp(((s.ovr - 69) / 22) * 55 + s.tradition * 0.45, 4, 99);
export const staffSlots = (t: TeamState) => clamp(Math.ceil(prestigeStars(t.prestige)), 1, 5);
export const equipmentSlots = (t: TeamState) => FACILITY[t.facility - 1]!.slots;
const wantedTier = (prestige: number): FacilityTier => (prestige < 20 ? 1 : prestige < 40 ? 2 : prestige < 60 ? 3 : prestige < 82 ? 4 : 5);

export function pipelinesFor(seed: TeamSeed, prestige: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const code in STATES) {
    const [lat, lon, share] = STATES[code]!, mi = miles(seed.lat, seed.lon, lat, lon);
    let v = clamp(3.2 - mi / 190, 0, 3.2) + (prestige / 100) * (0.6 + Math.min(1.6, share / 6));
    if (code === seed.state) v = Math.max(v, 3) + 0.8;
    const level = clamp(Math.round(v), 0, 5);
    if (level > 0) out[code] = level;
  }
  return out;
}

/** Coaches are attached later by staffTeams(). Call refreshGrades and refreshBudgets once the world is complete. */
export function initTeam(seed: TeamSeed, ratings: { ovr: number; off: number; def: number }, depth: Depth, rng: Rng, strategy: Strategy): TeamState {
  const prestige = seedPrestige(seed);
  const recent: TeamState['recent'] = [];
  for (let i = 0; i < 5; i++) {
    const w = clamp(Math.round(4 + (prestige / 100) * 6.5 + rng.normal(0, 1.5)), 1, 12);
    const cfpGames = prestige > 62 && w >= 10 ? rng.int(1, 3) : 0;
    // relative to the first season, staffTeams() turns it into real years
    recent.push({ year: i - 5, w, l: Math.max(0, 12 - w), rank: null, cfpGames, title: false, confTitle: false, drafted: Math.max(0, Math.round((prestige / 100) ** 2 * 9 + rng.normal(0, 1))) });
  }
  return {
    id: seed.id, prestige, ...ratings, depth, strategy, autoDepth: true, hc: -1, oc: null, dc: null,
    dp: 0, dpBudget: 0, dpSpent: { staff: 0, facilities: 0, recruitNil: 0, rosterNil: 0 },
    facility: wantedTier(prestige), equipment: [], pendingFacility: 0, staff: [], grades: emptyGrades(),
    ad: { demeanor: rng.weighted(['Patient', 'Balanced', 'Impatient'] as const, (d) => (d === 'Balanced' ? 50 : d === 'Patient' ? 60 - prestige * 0.5 : 10 + prestige * 0.5)), goals: [] },
    w: 0, l: 0, cw: 0, cl: 0, pf: 0, pa: 0, streak: 0, rank: null, stats: {}, recent,
    allTime: { w: 0, l: 0, titles: 0, confTitles: 0, cfp: 0, drafted: 0, no1Classes: 0 }, pipelines: pipelinesFor(seed, prestige),
  };
}

/* ---------- Money. Every function returns a reason when it refuses, or null. ---------- */
type Spend = keyof TeamState['dpSpent'];
export function spend(t: TeamState, amount: number, where: Spend): string | null {
  if (amount > t.dp) return `Not enough money: needs ${money(amount)}, has ${money(t.dp)}`;
  t.dp -= amount; t.dpSpent[where] += amount; return null;
}
const refund = (t: TeamState, amount: number, where: Spend) => { t.dp += amount; t.dpSpent[where] = Math.max(0, t.dpSpent[where] - amount); };

export const staffCost = (world: World, teamId: number, tier: number) => staffTierCost(STAFF_COST[tier - 1]!, modsFor(world, teamId).staffDiscount);
export function hireStaff(world: World, teamId: number, type: string, tier: 1 | 2 | 3 | 4): string | null {
  const t = world.teams[teamId]!;
  if (world.phase !== 'preseason') return 'Support staff can only change in the preseason';
  if (!STAFF.some((s) => s.type === type)) return 'Unknown staff type';
  if (t.staff.some((s) => s.type === type)) return 'You already have this type of staff';
  if (t.staff.length >= staffSlots(t)) return `All ${staffSlots(t)} staff slots are taken`;
  const cost = staffCost(world, teamId, tier), err = spend(t, cost, 'staff');
  if (err) return err;
  t.staff.push({ type, tier, cost }); return null;
}
export function fireStaff(world: World, teamId: number, type: string): string | null {
  const t = world.teams[teamId]!, i = t.staff.findIndex((s) => s.type === type);
  if (world.phase !== 'preseason') return 'Support staff can only change in the preseason';
  if (i < 0) return 'Nobody to release in this role';
  const s = t.staff.splice(i, 1)[0]!;
  // The discount goes away with the person who earned it.
  let owed = 0; if (type === 'operations') for (const x of t.staff) { const full = staffCost(world, teamId, x.tier); owed += Math.max(0, full - x.cost); x.cost = Math.max(x.cost, full); }
  refund(t, Math.max(0, Math.floor(s.cost * STAFF_REFUND) - owed), 'staff'); return null;
}
export function buyEquipment(world: World, teamId: number, key: string): string | null {
  const t = world.teams[teamId]!, e = EQUIPMENT.find((x) => x.key === key);
  if (!e) return 'Unknown equipment';
  if (!['preseason', 'regular', 'ccg', 'bowls'].includes(world.phase)) return 'Equipment can be bought from the preseason to the bowls';
  if (t.equipment.some((x) => x.key === key)) return 'Already installed';
  if (t.equipment.length >= equipmentSlots(t)) return `All ${equipmentSlots(t)} equipment slots are taken`;
  const err = spend(t, e.cost, 'facilities');
  if (err) return err;
  t.equipment.push({ key, weeks: e.weeks }); t.grades = { ...t.grades, athleticFacilities: facGrade(t) }; return null;
}
/** No refund, same as the game. */
export function removeEquipment(world: World, teamId: number, key: string): string | null {
  const t = world.teams[teamId]!, i = t.equipment.findIndex((x) => x.key === key);
  if (i < 0) return 'Not installed';
  t.equipment.splice(i, 1); return null;
}
/** Call once per week. */
export function tickEquipment(world: World, weeks = 1): void {
  for (const t of world.teams) if (t.equipment.length) { for (const e of t.equipment) e.weeks -= weeks; t.equipment = t.equipment.filter((e) => e.weeks > 0); }
}
/** dir 1 upgrade, -1 downgrade, 0 cancel. Opens next preseason. */
export function requestFacility(world: World, teamId: number, dir: -1 | 0 | 1): string | null {
  const t = world.teams[teamId]!;
  if (world.phase !== 'recap') return 'Facilities can only change at the End of Season Recap';
  if (dir === t.pendingFacility) return dir === 0 ? 'No change to cancel' : 'Already requested this year';
  if (t.pendingFacility === 1) refund(t, FACILITY[t.facility]!.upgrade, 'facilities');
  t.pendingFacility = 0;
  if (dir === 1) {
    if (t.facility === 5) return 'Already at the top tier';
    const err = spend(t, FACILITY[t.facility]!.upgrade, 'facilities'); if (err) return err;
  }
  if (dir === -1 && t.facility === 1) return 'Already at the lowest tier';
  t.pendingFacility = dir; return null;
}
/** Preseason: builds finish. */
export function openFacilities(world: World): void {
  for (const t of world.teams) if (t.pendingFacility) { t.facility = clamp(t.facility + t.pendingFacility, 1, 5) as FacilityTier; t.pendingFacility = 0; t.equipment.length = Math.min(t.equipment.length, equipmentSlots(t)); }
}
export function setRosterNil(world: World, playerId: number, amount: number): string | null {
  const p = world.players[playerId]; if (!p) return 'Player not found';
  const t = world.teams[p.teamId]; if (!t) return 'Player has no team';
  if (world.phase !== 'recap') return 'Roster pay is set at the End of Season Recap';
  if (!Number.isFinite(amount) || amount < 0) return 'Invalid amount';
  amount = Math.round(amount);
  const max = Math.max(20, p.nilExpected * 2);
  if (amount > max) return `The most this player can be offered is ${max}`;
  const diff = amount - p.nil;
  if (diff > 0) { const err = spend(t, diff, 'rosterNil'); if (err) return err; } else refund(t, -diff, 'rosterNil');
  p.nil = amount; return null;
}

export function rosterIndex(world: World): number[][] {
  const out: number[][] = world.teams.map(() => []);
  for (const id in world.players) { const p = world.players[id]!; out[p.teamId]?.push(p.id); }
  return out;
}

/** New deals for everyone who can return, best players first, until the share of the budget runs out. */
export function defaultRosterNil(world: World, teamId: number, ids: number[], share: number = SHARE.rosterNil): void {
  const t = world.teams[teamId]!; let left = Math.min(t.dp, Math.round(t.dpBudget * share));
  const list = ids.map((id) => world.players[id]!).sort((a, b) => b.ovr - a.ovr || a.id - b.id);
  for (const p of list) {
    p.nilExpected = rosterNilExpected(world, p); p.nil = 0;
    if (p.year === 3 || p.nilExpected > left) continue;
    p.nil = p.nilExpected; left -= p.nil; spend(t, p.nil, 'rosterNil');
  }
}

/** Puts every deal back at what the player already expects, best players first. Expectations do not move. */
export function resetRosterNil(world: World, teamId: number): string | null {
  const t = world.teams[teamId]!; if (world.phase !== 'recap') return 'Roster deals are set at the season recap';
  const list = Object.values(world.players).filter((p) => p.teamId === teamId).sort((a, b) => b.ovr - a.ovr || a.id - b.id);
  for (const p of list) { refund(t, p.nil, 'rosterNil'); p.nil = 0; }
  for (const p of list) if (p.year < 3 && p.nilExpected <= t.dp) { p.nil = p.nilExpected; spend(t, p.nil, 'rosterNil'); }
  return null;
}
/** End of season: the old budget is gone, a new one arrives, maintenance and contracts are paid, roster NIL is set. */
export function refreshBudgets(world: World, extra: number[] = [], rosterNil = true): void {
  const idx = rosterNil ? rosterIndex(world) : null;
  for (const t of world.teams) {
    t.dpBudget = Math.round(budgetFrom(t.grades) * (1 + modsFor(world, t.id).dpIncome / 100) + (extra[t.id] ?? 0));
    t.dp = t.dpBudget; t.dpSpent = { staff: 0, facilities: 0, recruitNil: 0, rosterNil: 0 };
    if (spend(t, FACILITY[t.facility - 1]!.maintenance, 'facilities')) t.facility = Math.max(1, t.facility - 1) as FacilityTier;
    t.staff.length = Math.min(t.staff.length, staffSlots(t));
    const price = t.staff.map((s) => staffCost(world, t.id, s.tier)); // this year's prices
    t.staff.forEach((s, i) => { s.cost = price[i]!; }); t.staff = t.staff.filter((s) => spend(t, s.cost, 'staff') === null);
    t.equipment.length = Math.min(t.equipment.length, equipmentSlots(t));
    if (idx) defaultRosterNil(world, t.id, idx[t.id]!);
  }
}
export function seasonPayout(world: World, teamId: number): number {
  let dp = 0;
  for (const g of world.schedule) {
    if (!g.played || g.kind === 'reg' || (g.home !== teamId && g.away !== teamId)) continue;
    const won = (g.home === teamId) === (g.hs > g.as);
    if (g.kind === 'ccg') dp += won ? PAYOUT.confTitle : 0;
    else if (g.kind === 'bowl') dp += won ? PAYOUT.bowlWin : 0;
    else { dp += PAYOUT.cfpGame; if (g.kind === 'natty' && won) dp += PAYOUT.title; }
  }
  return dp;
}
import { facilityGrade } from './mods';
const facGrade = (t: TeamState) => facilityGrade(t.facility, t.equipment);
export const wantedFacility = wantedTier;
export const teamSeed = (id: number) => TEAMS[id]!;
