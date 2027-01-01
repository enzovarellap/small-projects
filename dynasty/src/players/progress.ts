import type { Mods, Player, PracticePlan, Pos, StatLine, TrainingResult, Dev, Attr } from '../core/types';
import { YEAR_NAMES } from '../core/types';
import { Rng } from '../core/rng';
import { clamp } from '../core/util';
import { GROUPS, GROUP_SHARE, KEY_OF, computeOvr } from './groups';

/** Offseason XP ranges by class (FR, SO, JR, SR), mined from CFB 27 tuning. */
const OFF_XP: Record<string, number[]> = {
  QB: [35150, 52250, 31350, 48450, 27550, 44650, 25650, 40850], HB: [37050, 47500, 33250, 43700, 29450, 39900, 25650, 36100],
  FB: [15600, 31200, 14625, 29250, 12675, 25350, 11700, 23400], WR: [30400, 51300, 29450, 46550, 28500, 44650, 27550, 42750],
  TE: [25350, 40950, 24375, 39000, 22425, 35100, 21450, 33150], T: [33150, 52650, 32175, 50700, 31200, 48750, 30225, 46800],
  G: [32175, 50700, 31200, 48750, 30225, 46800, 29250, 44850], E: [30225, 44850, 29250, 42900, 27300, 39000, 26325, 37050],
  DT: [29250, 44850, 28275, 42900, 27300, 40950, 25350, 37050], OLB: [26325, 41925, 24375, 39975, 22425, 36075, 20475, 32175],
  MLB: [21450, 35100, 19500, 33150, 17550, 29250, 16575, 25350], CB: [31350, 49400, 30400, 47500, 28500, 45600, 28500, 43700],
  FS: [29450, 49400, 28500, 47500, 26600, 43700, 25650, 41800], SS: [29450, 45600, 28500, 43700, 26600, 39900, 25650, 38000],
  K: [4750, 9500, 4500, 9000, 4250, 8500, 4000, 8000],
};
const XK: Record<Pos, string> = { QB: 'QB', HB: 'HB', FB: 'FB', WR: 'WR', TE: 'TE', LT: 'T', RT: 'T', LG: 'G', C: 'G', RG: 'G', LE: 'E', RE: 'E', DT: 'DT', LOLB: 'OLB', ROLB: 'OLB', MLB: 'MLB', CB: 'CB', FS: 'FS', SS: 'SS', K: 'K', P: 'K' };
export const DEV_XP = [1, 1.2, 1.35, 1.5] as const;
/** Positions that earn less XP also pay less, so every position grows at a similar pace. */
const posCost = (pos: Pos): number => { const x = OFF_XP[XK[pos]]!; return (x[0]! + x[1]! + x[4]! + x[5]!) / 4 / 40000; };
const COST = Object.fromEntries(Object.keys(XK).map((p) => [p, posCost(p as Pos)])) as Record<Pos, number>;

/** XP for one skill point, interpolated between the mined points. */
const SP_X = [1500, 1500, 1500, 1750, 1750, 2000, 2000, 2250, 2250, 2500, 2500]; // overall 50, 55 .. 100
export function xpPerPoint(ovr: number): number { const t = clamp((ovr - 50) / 5, 0, 9.99), i = Math.floor(t); return SP_X[i]! + (SP_X[i + 1]! - SP_X[i]!) * (t - i); }
/** Skill points for the next level of a group. Cheap early, steep near 90. */
export const levelCost = (pos: Pos, ovr: number, physical: boolean): number => 2.75 * Math.exp((clamp(ovr, 45, 99) - 55) / 90) * COST[pos] * (physical ? 1.35 : 1);
const STEP = 2; // overall-scale points per level

export function spendPoints(p: Player): number {
  let bought = 0; const groups = GROUPS[p.pos], share = GROUP_SHARE[p.pos];
  for (;;) {
    let best = -1, bs = 0;
    for (let i = 0; i < groups.length; i++) { const room = p.caps[i]! - p.levels[i]!; const s = room <= 0 ? 0 : share[i]! * (room + 3); if (s > bs) { bs = s; best = i; } }
    if (best < 0) { p.sp = Math.min(p.sp, 20); break; }
    const c = levelCost(p.pos, p.ovr, groups[best]!.physical);
    if (p.sp < c) break;
    p.sp -= c; p.levels[best]!++; bought++;
    for (const a of groups[best]!.attrs) { const k = KEY_OF[p.pos][a]!; p.attrs[a] = Math.max(p.attrs[a], Math.min(k.max, Math.round((p.attrs[a] + STEP * k.slope) * 10) / 10)); }
    p.ovr = computeOvr(p.pos, p.attrs);
  }
  p.sp = Math.round(p.sp * 100) / 100;
  return bought;
}
/** Adds XP, turns it into skill points and spends them. Returns overall gained. */
export function giveXp(p: Player, xp: number): number {
  const was = p.ovr; p.xp += Math.max(0, xp);
  for (let need = xpPerPoint(p.ovr); p.xp >= need; need = xpPerPoint(p.ovr)) { p.xp -= need; p.sp++; spendPoints(p); }
  p.xp = Math.round(p.xp);
  return p.ovr - was;
}
/** XP earned in one game. Skill XP per unit of stat plus 2000 for a win or 1000 for a loss, for anyone who played. */
export function gameXp(pos: Pos, s: StatLine, won: boolean): number {
  if (!s.snaps && !s.fga && !s.punts && !s.xpa) return 0;
  const n = (v: number | undefined) => v ?? 0;
  let x = (won ? 2000 : 1000) * (pos === 'K' || pos === 'P' ? 0.15 : Math.min(1, n(s.snaps) / 25));
  x += 5 * n(s.snaps) + Math.max(0, n(s.passYds)) + 3 * Math.max(0, n(s.rushYds)) + 2 * Math.max(0, n(s.recYds)) + 115 * n(s.passTD) + 250 * n(s.rushTD) + 300 * n(s.recTD) + 55 * n(s.rec);
  x += 65 * n(s.tkl) + 250 * n(s.sacks) + 900 * n(s.int) + 1000 * (n(s.defTD) + n(s.safeties));
  // our addition: blockers and kickers get paid for what they do
  x += 12 * n(s.rbWins) + 6 * Math.max(0, n(s.pbSnaps) - 5 * n(s.pressuresAllowed)) + 60 * n(s.fgm) + 40 * n(s.puntIn20);
  return Math.round(x);
}

const PRACTICE: Record<PracticePlan, { lo: number; hi: number; rest: number; hot: number; cold: number; hurt: number }> = {
  full: { lo: 400, hi: 800, rest: -1, hot: 0.22, cold: 0.05, hurt: 0.0022 }, limited: { lo: 200, hi: 400, rest: 3, hot: 0.1, cold: 0.13, hurt: 0.0008 },
  none: { lo: 0, hi: 0, rest: 7, hot: 0.02, cold: 0.3, hurt: 0 }, off: { lo: 0, hi: 0, rest: 14, hot: 0, cold: 0, hurt: 0 },
};
const PRACTICE_INJURY: [string, number, number][] = [['Ankle sprain', 1, 3], ['Hamstring strain', 1, 4], ['Shoulder sprain', 1, 3], ['Knee sprain', 2, 6], ['Broken hand', 3, 6]];
type PracticeMods = Pick<Mods, 'practiceXp' | 'hotChance' | 'injuryReduction' | 'wearReduction'>;
/** One week of practice: XP, recovery, hot or cold form, and a small injury risk. Heals one week of injury too. */
export function weeklyPractice(p: Player, rng: Rng, mods: PracticeMods): { xp: number; injured: boolean } {
  const plan: PracticePlan = p.injury ? 'off' : p.practice, r = PRACTICE[plan];
  if (p.injury && --p.injury.weeks <= 0) p.injury = null;
  const base = r.hi ? rng.int(r.lo, r.hi) : 0, xp = Math.round(base + (base * mods.practiceXp + 50) / 100) * (base ? 1 : 0);
  p.health = clamp(p.health + (r.rest < 0 ? r.rest * (1 - mods.wearReduction / 100) : r.rest), 0, 100);
  const u = rng.next(), hot = r.hot ? r.hot + mods.hotChance / 100 : 0;
  p.form = u < hot ? (u < hot / 4 ? 2 : 1) : u > 1 - r.cold ? (u > 1 - r.cold / 4 ? -2 : -1) : 0;
  const injured = rng.chance(r.hurt * (1 - mods.injuryReduction / 100) * (1.6 - p.attrs.tgh / 100));
  if (injured) { const [name, lo, hi] = rng.pick(PRACTICE_INJURY); p.injury = { name, weeks: rng.int(lo, hi) }; p.form = 0; }
  if (xp) giveXp(p, xp);
  return { xp, injured };
}

const MAX_SCORE: Partial<Record<Pos, number>> = { QB: 250, HB: 200, WR: 200, TE: 150, DT: 200, LE: 200, RE: 200, LOLB: 150, ROLB: 150, MLB: 150, CB: 100, FS: 100, SS: 100 };
/** 0..about 100 season grade that drives dev trait upgrades. Blockers and kickers are ours: the source game always scores them 0. */
export function seasonScore(p: Player): number {
  const s = p.stats, n = (k: keyof StatLine) => s[k] ?? 0; let raw = 0;
  switch (p.pos) {
    case 'QB': raw = 2 * n('passTD') + 4.5 * n('rushTD') + n('passYds') / 40 + n('rushYds') / 25 - 4 * n('passInt') - 4 * n('fumLost'); break;
    case 'HB': raw = 4.5 * n('rushTD') + 4 * n('recTD') + n('rushYds') / 25 + n('recYds') / 55 - 4 * n('fumLost'); break;
    case 'WR': case 'TE': raw = 4.5 * n('rushTD') + 5 * n('recTD') + n('rushYds') / 30 + n('recYds') / 20 + n('rec') / 2 - 4 * n('fumLost'); break;
    case 'FB': case 'LT': case 'LG': case 'C': case 'RG': case 'RT': {
      const pb = n('pbSnaps'), rb = n('rbSnaps'); if (pb + rb < 100) return 0;
      const pass = pb ? 1 - n('pressuresAllowed') / pb : 0.93, run = rb ? n('rbWins') / rb : 0.5;
      return clamp(30 * Math.min(1, (pb + rb) / 800) + (pass - 0.93) * 500 + (run - 0.5) * 150, 0, 100);
    }
    case 'K': return n('fga') < 8 ? 0 : clamp(25 + (n('fgm') / n('fga') - 0.75) * 200 + (n('fgLong') - 48) * 1.5, 0, 100);
    case 'P': return n('punts') < 20 ? 0 : clamp(20 + (n('puntYds') / n('punts') - 42) * 7 + (n('puntIn20') / n('punts') - 0.33) * 100, 0, 100);
    default: raw = 6 * n('int') + 3 * n('fr') + 3 * n('ff') + 3 * n('tfl') + 2 * n('pd') + 6 * n('defTD') + 0.4 * n('tkl') + 5 * n('sacks');
  }
  return Math.max(0, Math.floor((raw * 100) / MAX_SCORE[p.pos]!));
}
/** Chance 0..1 of moving up one dev trait after a season. */
export const devUpgradeChance = (p: Player, boost = 0): number => (p.dev === 3 ? 0 : clamp(((seasonScore(p) - [25, 50, 75][p.dev]!) * (1 + boost / 100)) / 100, 0, 0.95));

type TrainMods = Pick<Mods, 'offseasonXp' | 'facilityXp' | 'devUpgrade'>;
/** Call before advanceYear: class index and season stats of the year just played are used. */
export function offseasonTraining(p: Player, rng: Rng, mods: TrainMods): TrainingResult {
  const before = p.ovr, devBefore = p.dev;
  if (rng.chance(devUpgradeChance(p, mods.devUpgrade))) { p.dev = (p.dev + 1) as Dev; for (let i = 0; i < 6; i++) p.caps[i] = Math.min(20, p.caps[i]! + 1); }
  const t = OFF_XP[XK[p.pos]]!, i = p.year * 2, red = p.redshirt ? 0.935 : 1;
  const xp = Math.round(rng.range(t[i]!, t[i + 1]!) * red * DEV_XP[p.dev] * (1 + mods.offseasonXp / 100) + mods.facilityXp * 100 * COST[p.pos]);
  giveXp(p, xp);
  return { playerId: p.id, before, after: p.ovr, xp, devBefore, devAfter: p.dev };
}

/** A freshman who played four games or fewer, or anyone who asked to sit, keeps the year. One redshirt per career. */
export const willRedshirt = (p: Player): boolean => !p.redshirt && (p.stats.gp ?? 0) <= 4 && (p.year === 0 || !!p.wantsRedshirt);
/** Where a player stands: 'used' had his, 'burned' played too much, 'plan' you hold him to four games, 'auto' a freshman on pace to keep the year, 'open' still possible. */
export type Redshirt = 'used' | 'burned' | 'plan' | 'auto' | 'open';
export const REDSHIRT_GAMES = 4;
export const redshirtOf = (p: Player): Redshirt => p.redshirt ? 'used' : (p.stats.gp ?? 0) > REDSHIRT_GAMES ? 'burned' : p.wantsRedshirt ? 'plan' : p.year === 0 ? 'auto' : 'open';
/** Files the season in the career log, resets weekly state and moves the class up. 'graduates' means eligibility is over. */
export function advanceYear(p: Player, year: number): 'returns' | 'redshirts' | 'graduates' {
  p.career.push({ year, teamId: p.teamId, ovr: p.ovr, cls: (p.redshirt ? 'RS ' : '') + YEAR_NAMES[p.year], stats: p.stats });
  const red = willRedshirt(p);
  p.stats = {}; p.health = 100; p.injury = null; p.form = 0; delete p.wantsRedshirt;
  if (red) { p.redshirt = true; return 'redshirts'; }
  if (p.year === 3) return 'graduates';
  p.year++; return 'returns';
}

/** Rounded ratings grouped for the player card. */
export const attrsView = (p: Player): { name: string; level: number; cap: number; attrs: { key: Attr; value: number }[] }[] =>
  GROUPS[p.pos].map((g, i) => ({ name: g.name, level: p.levels[i]!, cap: p.caps[i]!, attrs: g.attrs.map((a) => ({ key: a, value: Math.round(p.attrs[a]) })) }));
