import type { AwardWinner, ConfId, Player, Pos, SeasonArchive, World } from '../core/types';
import { clamp } from '../core/util';
import { CONFS, TEAMS } from '../data/teams';
import { winPct } from './results';
import { isDef, isOL, statLineText } from './stats';
import { ratingOf } from './poll';

/** Season production per game at the position. Only compared with players of the same group, or through NORM. */
export function production(p: Player): number {
  const s = p.stats; const g = Math.max(1, s.gp ?? 0); const v = (k: keyof typeof s) => s[k] ?? 0;
  if (p.pos === 'QB') return (v('passYds') * 0.04 + v('passTD') * 4 - v('passInt') * 2.5 + v('rushYds') * 0.08 + v('rushTD') * 5) / g;
  if (isOL(p.pos)) {
    const pb = v('pbSnaps'), rb = v('rbSnaps'); if (pb + rb < 1) return 0;
    const pass = pb ? clamp(1 - (v('pressuresAllowed') + 2 * v('sacksAllowed')) / pb, 0, 1) : 0.8; const run = rb ? v('rbWins') / rb : 0.5;
    return (pass * 0.6 + run * 0.4) * 20;
  }
  if (p.pos === 'K') return v('fga') ? (v('fgm') * 3.5 - (v('fga') - v('fgm')) * 2.5 + v('xpm') * 0.2 + Math.max(0, v('fgLong') - 45) * 0.3) / g : 0;
  if (p.pos === 'P') return v('punts') >= g ? (v('puntYds') / v('punts')) * 0.8 + (v('puntIn20') / v('punts')) * 12 - 20 : 0;
  if (isDef(p.pos)) return (v('tkl') * 0.7 + v('tfl') * 2 + v('sacks') * 4.5 + v('pressures') * 0.4 + v('int') * 8 + v('pd') * 2.2 + v('ff') * 3.5 + v('fr') * 2 + v('defTD') * 7) / g;
  return (v('rushYds') * 0.1 + v('rushTD') * 6 + v('recYds') * 0.1 + v('recTD') * 6 + v('rec') * 0.35 + (v('krYds') + v('prYds')) * 0.02 + (v('krTD') + v('prTD')) * 6) / g;
}
/** What an outstanding season is worth per game, and how much voters care about the position. */
const NORM: Partial<Record<Pos, [number, number]>> = { QB: [24.8, 1], HB: [29.5, 0.94], FB: [20, 0.6], WR: [19, 0.9], TE: [13, 0.75] };
const teamFactor = (world: World, id: number) => { const t = world.teams[id]!; return winPct(t.w, t.l) * 12 + (t.rank ? (26 - t.rank) * 0.45 : 0); };
const label = (p: Player) => `${p.first} ${p.last}, ${p.pos}`;
const regular = (world: World, p: Player) => { const t = world.teams[p.teamId]; return !!t && (p.stats.gp ?? 0) >= Math.max(1, (t.w + t.l) * 0.6); };

function heismanScores(world: World): { p: Player; score: number }[] {
  const out: { p: Player; score: number }[] = [];
  for (const id in world.players) {
    const p = world.players[id]!; if (p.teamId < 0 || !regular(world, p)) continue;
    const prod = production(p); const [norm, w] = NORM[p.pos] ?? [isDef(p.pos) ? 17 : 0, 0.72];
    if (!norm || prod <= 0) continue;
    // Strength of league counts a little: numbers piled up against weak teams impress less.
    out.push({ p, score: clamp(prod / norm, 0, 1.5) * 70 * w + (p.ovr - 70) * 0.35 + teamFactor(world, p.teamId) + clamp(ratingOf(world, p.teamId), -15, 25) * 0.35 });
  }
  return out.sort((a, b) => b.score - a.score || a.p.id - b.p.id);
}
export function heismanWatch(world: World): World['heisman'] {
  const top = heismanScores(world).slice(0, 10);
  world.heisman = top.map(({ p, score }) => ({ playerId: p.id, teamId: p.teamId, label: label(p), line: statLineText(p.pos, p.stats), pts: Math.round(score * 10) / 10 }));
  return world.heisman;
}

export interface AwardsResult { awards: AwardWinner[]; allAmerican: SeasonArchive['allAmerican']; allConf: SeasonArchive['allConf'] }
const SLOTS: [Pos[], number][] = [[['QB'], 1], [['HB'], 2], [['WR'], 3], [['TE'], 1], [['LT'], 1], [['LG'], 1], [['C'], 1], [['RG'], 1], [['RT'], 1], [['LE', 'RE'], 2], [['DT'], 2], [['LOLB', 'MLB', 'ROLB'], 3], [['CB'], 2], [['FS', 'SS'], 2], [['K'], 1], [['P'], 1]];
const OL: Pos[] = ['LT', 'LG', 'C', 'RG', 'RT'], DEF: Pos[] = ['LE', 'RE', 'DT', 'LOLB', 'MLB', 'ROLB', 'CB', 'FS', 'SS'], SKILL: Pos[] = ['QB', 'HB', 'WR', 'TE'];

/** Names every winner once the season is over. Also writes them on each player, so call it once a year. */
export function finalAwards(world: World): AwardsResult {
  const pool = Object.values(world.players).filter((p) => p.teamId >= 0 && regular(world, p));
  // Production is scaled by the best at the position, so a corner and an end can share a ballot.
  const best = new Map<Pos, number>(); const prod = new Map<number, number>();
  for (const p of pool) { const v = production(p); prod.set(p.id, v); best.set(p.pos, Math.max(best.get(p.pos) ?? 0, v)); }
  const score = (p: Player, wp = 60, wo = 1, wt = 0.6) => (prod.get(p.id)! / Math.max(0.01, best.get(p.pos)!)) * wp + (p.ovr - 60) * wo + teamFactor(world, p.teamId) * wt;
  const ballot = (pos: Pos[], s: (p: Player) => number = score, extra: (p: Player) => boolean = () => true) =>
    pool.filter((p) => pos.includes(p.pos) && prod.get(p.id)! > 0 && extra(p)).map((p) => ({ p, v: s(p) })).sort((a, b) => b.v - a.v || a.p.id - b.p.id).map((x) => x.p);
  const awards: AwardWinner[] = [];
  const entry = (p: Player) => ({ playerId: p.id, teamId: p.teamId, label: label(p), line: statLineText(p.pos, p.stats) });
  const give = (name: string, list: Player[], finalists = 3) => {
    const w = list[0]; if (!w) return;
    awards.push({ name, ...entry(w), finalists: list.slice(0, finalists).map(entry) }); w.awards.push({ year: world.year, name });
  };
  const h = heismanScores(world); const hs = new Map(h.map((x) => [x.p.id, x.score])); const H = (p: Player) => hs.get(p.id) ?? 0;
  give('Heisman Trophy', h.slice(0, 4).map((x) => x.p), 4);
  give('Maxwell Award', ballot(SKILL, (p) => H(p) + p.ovr * 0.5));
  give('Walter Camp Award', ballot([...SKILL, ...DEF], (p) => H(p) + teamFactor(world, p.teamId) * 0.5));
  give("Davey O'Brien Award", ballot(['QB'])); give('Doak Walker Award', ballot(['HB'])); give('Biletnikoff Award', ballot(['WR'])); give('John Mackey Award', ballot(['TE']));
  give('Outland Trophy', ballot([...OL, 'DT'])); give('Rimington Trophy', ballot(['C']));
  give('Bronko Nagurski Trophy', ballot(DEF)); give('Chuck Bednarik Award', ballot(DEF, (p) => score(p, 50, 1.3, 1)));
  give('Butkus Award', ballot(['LOLB', 'MLB', 'ROLB'])); give('Jim Thorpe Award', ballot(['CB', 'FS', 'SS']));
  give('Lou Groza Award', ballot(['K'], (p) => score(p, 80, 0.5, 0.2))); give('Ray Guy Award', ballot(['P'], (p) => score(p, 80, 0.5, 0.2)));
  // Versatility: reward the second and third ways of gaining yards, not just the main one.
  const ways = (p: Player) => { const s = p.stats; const y = [s.rushYds ?? 0, s.recYds ?? 0, (s.krYds ?? 0) + (s.prYds ?? 0)].map((v) => Math.sqrt(Math.max(0, v))).sort((a, b) => b - a); return y[0]! * 0.5 + y[1]! * 1.5 + y[2]! * 1.5 + (p.ovr - 70) * 0.3; };
  give('Paul Hornung Award', ballot(['HB', 'WR', 'TE', 'FB'], ways));
  give('William V. Campbell Trophy', ballot([...SKILL, ...OL, ...DEF], (p) => p.attrs.awr + TEAMS[p.teamId]!.academics * 0.25 + score(p, 30, 0.5, 0.3), (p) => p.year >= 2));
  const coach = world.teams.filter((t) => t.w + t.l > 0).map((t) => ({ t, v: winPct(t.w, t.l) * 40 + (t.rank ? 26 - t.rank : 0) * 0.5 + (ratingOf(world, t.id) - (t.prestige - 50) * 0.35) * 0.6 + t.w })).sort((a, b) => b.v - a.v || a.t.id - b.t.id);
  const coachEntry = (x: { t: World['teams'][number] }) => { const c = world.coaches[x.t.hc]; return { label: c ? `${c.first} ${c.last}, HC` : `${TEAMS[x.t.id]!.name} head coach`, line: `${x.t.w}-${x.t.l}${x.t.rank ? `, No. ${x.t.rank}` : ''}` }; };
  if (coach[0]) awards.push({ name: 'Bear Bryant Coach of the Year', playerId: null, coachId: coach[0].t.hc, teamId: coach[0].t.id, ...coachEntry(coach[0]) });

  const allAmerican: AwardsResult['allAmerican'] = []; const allConf: AwardsResult['allConf'] = {};
  for (const [pos, n] of SLOTS) {
    const list = ballot(pos);
    list.slice(0, n * 2).forEach((p, i) => { const team = i < n ? 1 : 2; allAmerican.push({ playerId: p.id, teamId: p.teamId, label: label(p), team }); p.awards.push({ year: world.year, name: team === 1 ? 'First Team All-American' : 'Second Team All-American' }); });
    for (const c of Object.keys(CONFS) as ConfId[]) {
      if (c === 'IND') continue;
      for (const p of list.filter((x) => TEAMS[x.teamId]!.conf === c).slice(0, n)) { (allConf[c] ??= []).push({ playerId: p.id, teamId: p.teamId, label: label(p) }); p.awards.push({ year: world.year, name: `All-${CONFS[c].short}` }); }
    }
  }
  return { awards, allAmerican, allConf };
}
