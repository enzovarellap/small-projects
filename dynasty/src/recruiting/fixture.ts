/** Test world: the 138 real programs with synthetic rosters, prospects and grades. Used only by the validators. */
import type { Attrs, Game, Mods, Motivation, Player, Pos, Recruit, TeamState, World } from '../core/types';
import { MOTIVATIONS, POSITIONS } from '../core/types';
import { Rng } from '../core/rng';
import { clamp, proximityGrade } from '../core/util';
import { TEAMS } from '../data/teams';
import { PITCHES } from '../players/pitches';
import { setRecruitingDeps } from './deps';
import { TARGET_DEPTH, distance } from './rules';

export const NO_MODS: Mods = { recruitHours: 0, recruitInfluence: 0, nilInfluence: 0, nilDiscount: 0, scouting: 0, visitsPerWeek: 0, offseasonXp: 0, practiceXp: 0, facilityXp: 0, hotChance: 0, injuryReduction: 0, wearReduction: 0, retention: 0, draftStay: 0, draftStock: 0, gamedayOff: 0, gamedayDef: 0, devUpgrade: 0, dpIncome: 0, staffDiscount: 0, coachXp: 0 };
const MIX: [Pos, number][] = [['WR', 17.7], ['HB', 11.4], ['CB', 7.5], ['QB', 6.5], ['MLB', 5.4], ['RT', 5.4], ['ROLB', 5.3], ['DT', 5.3], ['RE', 5.2], ['TE', 4.4], ['RG', 3.5], ['FS', 3.1], ['LOLB', 2.7], ['LE', 2.7], ['LT', 2.6], ['P', 2.5], ['C', 1.9], ['LG', 1.8], ['K', 1.8], ['SS', 1.8], ['FB', 1.4]];
const MID = [0, 53, 60, 66, 73, 77];

function player(w: World, rng: Rng, pos: Pos, ovr: number, stars: Player['stars'], teamId: number): Player {
  const h = rng.pick(TEAMS), pitch = rng.pick(PITCHES), m = [...pitch.motivations] as Player['motivations'], key = rng.pick(m);
  return { id: w.nextId++, first: 'A', last: 'B' + w.nextId, pos, num: rng.int(1, 99), year: 0, redshirt: false, ht: 74, wt: 210, city: h.city, state: h.state, lat: h.lat, lon: h.lon, stars, dev: 0, archetype: '', attrs: {} as Attrs, ovr, levels: [], caps: [], xp: 0, sp: 0, teamId, health: 100, injury: null, form: 0, practice: 'limited', motivations: m, dealbreaker: rng.chance(0.01) ? null : { key, min: [0, 10, 18, 26, 38, 52][stars]! }, nil: 0, nilExpected: 0, stats: {}, career: [], awards: [] };
}
export function fakeClass(w: World, rng: Rng): Recruit[] {
  const out: Recruit[] = [], sizes = [0, 1005, 1771, 994, 298, 32];
  for (let s = 5 as Player['stars']; s >= 1; s--) for (let i = 0; i < sizes[s]!; i++) {
    const p = player(w, rng, rng.weighted(MIX, (x) => x[1])[0], Math.round(rng.normal(MID[s]!, 3)), s as Player['stars'], -1);
    out.push({ id: w.nextId++, player: p, kind: 'hs', natRank: out.length + 1, posRank: 0, stateRank: 0, gem: 0, pitch: PITCHES.find((x) => p.motivations.every((m) => x.motivations.includes(m)))!.key, stage: 'open', influence: {}, top: [], committedTo: null, nilExpected: p.nilExpected, swayed: {}, scouted: 0, knownMotivations: 0, signed: false, visits: [], news: [] });
  }
  return out;
}
export function fixture(seed = 7): { w: World; rng: Rng } {
  const rng = Rng.fromSeed(seed);
  const w = { version: 1, seed, rng: [], year: 2026, startYear: 2026, phase: 'preseason', week: 0, step: 0, userTeam: 2, userCoach: 0, nextId: 1, players: {}, teams: [], coaches: {}, schedule: [], news: [], lastClass: [], recruiting: { year: 2026, recruits: {}, boards: {}, hoursUsed: {}, portalOpen: false } } as unknown as World;
  for (const t of TEAMS) {
    const prestige = clamp(Math.round((t.ovr - 69) * 3.2 + t.tradition * 0.3), 5, 100);
    const grades = Object.fromEntries(MOTIVATIONS.map((m) => [m, clamp(Math.round(prestige * 0.75 + rng.range(5, 35)), 0, 100)])) as Record<Motivation, number>;
    const dp = 300 + prestige * 12;
    w.teams.push({ id: t.id, prestige, ovr: t.ovr, off: t.ovr, def: t.ovr, dp, dpBudget: dp, dpSpent: { staff: 0, facilities: 0, recruitNil: 0, rosterNil: 0 }, grades, pipelines: { [t.state]: 4 } } as unknown as TeamState);
    for (const pos of POSITIONS) for (let i = 0; i < TARGET_DEPTH[pos]; i++) { const p = player(w, rng, pos, t.ovr - 4 - i * 3, 2, t.id); p.year = rng.int(0, 3) as Player['year']; w.players[p.id] = p; }
  }
  for (let week = 0; week < 14; week++) { // everybody plays weekly
    const ids = rng.shuffle(TEAMS.map((t) => t.id));
    for (let i = 0; i < ids.length; i += 2) w.schedule.push({ id: w.nextId++, year: 2026, week, kind: 'reg', home: ids[i]!, away: ids[i + 1]!, neutral: false, conf: false, played: false, hs: 0, as: 0, ot: 0 } as Game);
  }
  setRecruitingDeps({
    modsFor: () => NO_MODS, generateRecruitClass: (r) => fakeClass(w, r),
    gradeFor: (world, t, p, key) => key === 'proximityToHome' ? proximityGrade(distance(t, p)) : key === 'playingTime' ? clamp(60 + (p.ovr - world.teams[t]!.ovr + 12) * 2.5, 5, 100) : world.teams[t]!.grades[key],
  });
  return { w, rng };
}
export function playWeek(w: World, rng: Rng): void {
  for (const g of w.schedule) if (g.week === w.week && !g.played) { g.played = true; g.hs = Math.max(0, Math.round(rng.normal(28 + (w.teams[g.home]!.ovr - w.teams[g.away]!.ovr), 10))); g.as = Math.max(0, Math.round(rng.normal(25, 10))); if (g.hs === g.as) g.hs++; }
}
