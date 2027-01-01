import { CONFS, TEAMS } from '../data/teams';
import { clamp, miles, proximityGrade } from '../core/util';
import { MOTIVATIONS, type Motivation, type OffScheme, type Player, type Pos, type TeamState, type World } from '../core/types';
import { facilityGrade } from './mods';

/** Players who really play at each position. */
export const STARTERS: Record<Pos, number> = { QB: 1, HB: 1, FB: 1, WR: 3, TE: 1, LT: 1, LG: 1, C: 1, RG: 1, RT: 1, LE: 1, RE: 1, DT: 2, LOLB: 1, MLB: 1, ROLB: 1, CB: 3, FS: 1, SS: 1, K: 1, P: 1 };
const OFFENSE = new Set<Pos>(['QB', 'HB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT']);
/** -1 run heavy .. 1 pass heavy */
export const SCHEME_LEAN: Record<OffScheme, number> = { airraid: 1, runshoot: 0.9, spread: 0.4, pistol: 0, rpo: 0.1, pro: 0.1, veer: -0.2, power: -0.6, option: -0.7, flexbone: -1 };

type Like = Pick<Player, 'pos' | 'ovr' | 'lat' | 'lon' | 'id' | 'teamId'> & Partial<Pick<Player, 'year'>>;

function blueChip(world: World, t: TeamState): number {
  let n = 0, blue = 0;
  for (const pos in t.depth) for (const id of t.depth[pos as Pos]) { const p = world.players[id]; if (p) { n++; if (p.stars >= 4) blue++; } }
  return n ? blue / n : 0;
}

export function confPrestige(world: World, teamId: number): number {
  const conf = TEAMS[teamId]!.conf; let s = 0, n = 0;
  if (conf === 'IND') return CONFS.IND.prestige * 0.5 + world.teams[teamId]!.prestige * 0.5;
  for (const x of TEAMS) if (x.conf === conf) { s += world.teams[x.id]?.prestige ?? 40; n++; }
  // League name carries most of the weight, member strength moves it.
  return clamp(CONFS[conf].prestige * 0.65 + (s / n) * 0.45, 5, 100);
}

export function gradesFor(world: World, teamId: number): Record<Motivation, number> {
  const t = world.teams[teamId]!, seed = TEAMS[teamId]!, hc = world.coaches[t.hc];
  const window = t.recent.slice(-5), titles = window.filter((r) => r.title).length, cfp = window.reduce((a, r) => a + r.cfpGames, 0);
  const wins = window.reduce((a, r) => a + r.w, 0), games = window.reduce((a, r) => a + r.w + r.l, 0) || 1;
  const drafted = t.recent.slice(-4).reduce((a, r) => a + r.drafted, 0);
  const rankPart = t.rank ? 100 - (t.rank - 1) * 2 : 30;
  const g: Record<Motivation, number> = {
    academicPrestige: seed.academics,
    campusLifestyle: seed.lifestyle,
    stadiumAtmosphere: Math.sqrt(seed.capacity / 105000) * 62 + (wins / games) * 20 + seed.tradition * 0.18,
    coachStability: hc ? hc.security * 0.8 + Math.min(5, hc.contract) * 4 : 20,
    playingStyle: clamp((Math.max(t.off, t.def) - 66) * 3.8, 5, 100),
    proximityToHome: 60, playingTime: 60,
    coachPrestige: hc?.prestige ?? 20,
    conferencePrestige: confPrestige(world, teamId),
    brandExposure: t.prestige * 0.62 + Math.min(40, titles * 14 + cfp * 4.5),
    championshipContender: rankPart * 0.35 + clamp((t.ovr - 68) * 4.3, 0, 100) * 0.4 + Math.min(1, blueChip(world, t) / 0.6) * 25,
    programTradition: seed.tradition + t.allTime.titles * 4 + t.allTime.confTitles * 1,
    athleticFacilities: facilityGrade(t.facility, t.equipment),
    proPotential: 14 + drafted * 2.3,
  };
  for (const k of MOTIVATIONS) g[k] = clamp(Math.round(g[k] * 10) / 10, 0, 100);
  return g;
}

/** Chance to play, seen by this player. Roster players use their spot, prospects are measured against who returns. */
export const playingTimeFrom = (ahead: number, need: number): number => clamp(ahead < need ? 97 - ahead * 3 : 72 - (ahead - need) * 17, 5, 100);
export const playingTimeGrade = (world: World, teamId: number, p: Like): number => playingTimeFrom(playingTimeAhead(world, teamId, p), STARTERS[p.pos]);
/** How many players stand between him and the field. */
export function playingTimeAhead(world: World, teamId: number, p: Like): number {
  const t = world.teams[teamId]!, list = t.depth[p.pos];
  let ahead = 0;
  if (p.teamId === teamId) { const i = list.indexOf(p.id); ahead = i < 0 ? 4 : i; }
  else for (const id of list) { const q = world.players[id]; if (q && q.year < 3 && q.ovr + 2 >= p.ovr) ahead++; } // +2: returning players develop too
  return ahead;
}

export function gradeFor(world: World, teamId: number, p: Like, key: Motivation): number {
  const t = world.teams[teamId]!;
  if (key === 'proximityToHome') { const s = TEAMS[teamId]!; return proximityGrade(miles(p.lat, p.lon, s.lat, s.lon)); }
  if (key === 'playingTime') return playingTimeGrade(world, teamId, p);
  if (key === 'playingStyle') {
    const side = OFFENSE.has(p.pos) ? t.off : t.def;
    const lean = SCHEME_LEAN[t.strategy.offense] + (t.strategy.passLean - 50) / 50;
    const fit = p.pos === 'WR' || p.pos === 'QB' ? lean * 12 : p.pos === 'HB' || p.pos === 'FB' ? -lean * 12 : 0;
    return clamp((side - 64) * 3.6 + fit, 5, 100);
  }
  return t.grades[key];
}

/** Returns how many grades went up a step, per team, so the coach can earn XP. */
export function refreshGrades(world: World): number[] {
  const ups: number[] = [];
  for (const t of world.teams) {
    const g = gradesFor(world, t.id); let n = 0;
    for (const k of MOTIVATIONS) if (Math.floor((g[k] - 20) / 6.667) > Math.floor((t.grades[k] - 20) / 6.667)) n++;
    t.grades = g; ups.push(n);
  }
  return ups;
}
