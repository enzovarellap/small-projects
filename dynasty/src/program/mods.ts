import type { Coach, Equipment, FacilityTier, Mods, StaffTier, World } from '../core/types';
import { clamp } from '../core/util';
import { ABILITY_BY_KEY } from './abilities';

export const noMods = (): Mods => ({
  recruitHours: 0, recruitInfluence: 0, nilInfluence: 0, nilDiscount: 0, scouting: 0, visitsPerWeek: 0, offseasonXp: 0, practiceXp: 0, facilityXp: 0,
  hotChance: 0, injuryReduction: 0, wearReduction: 0, retention: 0, draftStay: 0, draftStock: 0, gamedayOff: 0, gamedayDef: 0, devUpgrade: 0, dpIncome: 0, staffDiscount: 0, coachXp: 0,
});

/** One staff member per type. Effects by tier, Bronze to Platinum. */
export const STAFF: { type: string; name: string; desc: string; key: keyof Mods; values: [number, number, number, number] }[] = [
  { type: 'recruiting', name: 'Recruiting Staff', desc: 'More recruiting hours every week', key: 'recruitHours', values: [30, 60, 95, 140] },
  { type: 'analyst', name: 'Player Development Analyst', desc: 'More offseason XP', key: 'offseasonXp', values: [2, 4, 7, 10] },
  { type: 'fundraising', name: 'Fundraising Team', desc: 'More Dynasty Points at the annual refresh', key: 'dpIncome', values: [3, 5, 8, 12] },
  { type: 'agent', name: 'NIL Liaison', desc: 'Lower NIL expectations', key: 'nilDiscount', values: [3, 6, 10, 14] },
  { type: 'trainer', name: 'Athletic Trainers', desc: 'Less wear and tear', key: 'wearReduction', values: [5, 10, 16, 22] },
  { type: 'medical', name: 'Medical Team', desc: 'Fewer injuries', key: 'injuryReduction', values: [5, 10, 16, 22] },
  { type: 'graduate', name: 'Graduate Assistants', desc: 'More XP from weekly practice', key: 'practiceXp', values: [4, 8, 13, 18] },
  { type: 'personnel', name: 'Key Personnel', desc: 'Players are less likely to leave', key: 'retention', values: [4, 8, 13, 18] },
  { type: 'operations', name: 'Director of Operations', desc: 'Cheaper support staff', key: 'staffDiscount', values: [5, 10, 15, 20] },
  { type: 'scouting', name: 'Scouting Department', desc: 'Each scouting session reveals more', key: 'scouting', values: [10, 20, 32, 45] },
];
export const STAFF_TIER = ['', 'Bronze', 'Silver', 'Gold', 'Platinum'] as const;

/** grade = points added inside the facility's grade band. */
export const EQUIPMENT: { key: string; name: string; desc: string; cost: number; weeks: number; grade: number; mods: Partial<Mods> }[] = [
  { key: 'weights', name: 'Smart Weight Room', desc: 'Raises the facility grade, +2% offseason XP', cost: 90, weeks: 52, grade: 6, mods: { offseasonXp: 2 } },
  { key: 'lockers', name: 'Players Lounge', desc: 'Raises the facility grade, easier to keep players', cost: 70, weeks: 52, grade: 5, mods: { retention: 3 } },
  { key: 'film', name: 'Film Theater', desc: 'Raises the facility grade, +5% practice XP', cost: 80, weeks: 52, grade: 4, mods: { practiceXp: 5 } },
  { key: 'cryo', name: 'Cryo Chambers', desc: 'Less wear and tear from practice and games', cost: 60, weeks: 16, grade: 2, mods: { wearReduction: 12 } },
  { key: 'pool', name: 'Hydrotherapy Pool', desc: 'Lower injury chance', cost: 55, weeks: 16, grade: 2, mods: { injuryReduction: 12 } },
  { key: 'turf', name: 'Indoor Turf', desc: 'Better odds of a hot start from practice', cost: 50, weeks: 16, grade: 3, mods: { hotChance: 4 } },
  { key: 'media', name: 'Recruiting Media Studio', desc: '+4% recruiting influence', cost: 65, weeks: 16, grade: 2, mods: { recruitInfluence: 4 } },
  { key: 'massage', name: 'Recovery Tables', desc: 'Cheap help with wear and tear for four weeks', cost: 15, weeks: 4, grade: 0, mods: { wearReduction: 8 } },
];
const EQ = new Map(EQUIPMENT.map((e) => [e.key, e]));
const ST = new Map(STAFF.map((s) => [s.type, s]));

/** Grade inside the band of the tier: F, D, C, B, A. Only an upgrade reaches the next band. */
export function facilityGrade(tier: FacilityTier, equipment: Equipment[]): number {
  let g = 6;
  for (const e of equipment) g += EQ.get(e.key)?.grade ?? 0;
  return (tier - 1) * 20 + Math.min(19.9, g);
}

export const abilityValue = (max: number, tier: number) => (max * tier) / 4;
const CAP: Partial<Mods> = { gamedayOff: 3, gamedayDef: 3, nilDiscount: 40, injuryReduction: 70, wearReduction: 60, retention: 60, draftStay: 60, staffDiscount: 50 };

/** Sum of head coach, coordinators (half effect), support staff, equipment and facility. No cache: it only walks a few small lists. */
export function modsFor(world: World, teamId: number): Mods {
  const m = noMods(), t = world.teams[teamId];
  if (!t) return m;
  addCoach(m, world.coaches[t.hc], 1);
  if (t.oc !== null) addCoach(m, world.coaches[t.oc], 0.5);
  if (t.dc !== null) addCoach(m, world.coaches[t.dc], 0.5);
  for (const s of t.staff) { const d = ST.get(s.type); if (d) m[d.key] += d.values[(s.tier - 1) as 0 | 1 | 2 | 3]; }
  for (const e of t.equipment) { const d = EQ.get(e.key); if (d) for (const k in d.mods) m[k as keyof Mods] += d.mods[k as keyof Mods]!; }
  m.facilityXp = clamp(Math.round(facilityGrade(t.facility, t.equipment) / 5), 0, 20);
  for (const k in CAP) { const key = k as keyof Mods; m[key] = Math.min(m[key], CAP[key]!); }
  return m;
}
function addCoach(m: Mods, c: Coach | undefined, w: number): void {
  if (!c) return;
  for (const key in c.abilities) {
    const a = ABILITY_BY_KEY.get(key); if (!a) continue; // '@...' keys mark unlocked archetypes
    const tier = c.abilities[key]!;
    for (const k in a.effect) {
      const mk = k as keyof Mods;
      // A coordinator runs his own side of the ball at full strength.
      const own = (mk === 'gamedayOff' && c.role === 'OC') || (mk === 'gamedayDef' && c.role === 'DC');
      m[mk] += abilityValue(a.effect[mk]!, tier) * (own ? 1 : w);
    }
  }
}
export const staffTierCost = (base: number, discount: number) => Math.max(1, Math.round(base * (1 - discount / 100)));
export type { StaffTier };
