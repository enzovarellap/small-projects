/** Small stand-in world for this node's validators only. */
import { ATTRS, type Attrs, type Game, type GameResult, type Player, type Pos, type StatLine, type TeamBox, type TeamState, type World } from '../core/types';
import type { Rng } from '../core/rng';
import { TEAMS } from '../data/teams';
import { initRecords } from './records';
const SQUAD: Pos[] = ['QB', 'HB', 'WR', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT', 'LE', 'RE', 'DT', 'LOLB', 'MLB', 'ROLB', 'CB', 'FS', 'SS', 'K', 'P'];
export function fixtureWorld(rng: Rng, year = 2026): World {
  const w = { version: 1, seed: 1, rng: [], year, startYear: year, phase: 'regular', week: 0, step: 0, userTeam: 0, userCoach: 0, nextId: 1, players: {}, teams: [], coaches: {}, schedule: [], poll: [], heisman: [], recruiting: { year, recruits: {}, boards: {}, hoursUsed: {}, portalOpen: false }, leavers: [], training: [], jobOffers: [], interestedIn: [], archive: [], recordBook: initRecords(), news: [], lastClass: [] } as World;
  for (const t of TEAMS) {
    w.teams.push({ id: t.id, prestige: t.tradition, ovr: t.ovr, off: t.ovr, def: t.ovr, w: 0, l: 0, cw: 0, cl: 0, pf: 0, pa: 0, streak: 0, rank: null, stats: {}, hc: -1 } as unknown as TeamState);
    for (const pos of SQUAD) {
      const id = w.nextId++; const ovr = Math.round(rng.normal(t.ovr, 5));
      w.players[id] = { id, first: 'Test', last: `P${id}`, pos, num: 1, year: rng.int(0, 3), ovr, teamId: t.id, stats: {}, career: [], awards: [], attrs: Object.fromEntries(ATTRS.map((a) => [a, ovr])) as Attrs } as unknown as Player;
    }
  }
  return w;
}
export function fakeResult(w: World, g: Game, rng: Rng): GameResult {
  const d = (w.teams[g.home]!.ovr - w.teams[g.away]!.ovr) * 1.9 + (g.neutral ? 0 : 2.5); const m = Math.round(rng.normal(d, 15)) || 1; const lo = rng.int(3, 24);
  const pts = m > 0 ? [lo + m, lo] : [lo, lo - m]; const players: Record<number, StatLine> = {};
  for (const id in w.players) {
    const p = w.players[id]!; if (p.teamId !== g.home && p.teamId !== g.away) continue; const q = Math.max(0.2, (p.ovr - 60) / 25 + rng.normal(0, 0.25)); const n = (x: number) => Math.round(x * q); const s: StatLine = { gp: 1 };
    if (p.pos === 'QB') Object.assign(s, { passAtt: 31, passCmp: Math.min(31, n(19)), passYds: n(240), passTD: n(2), passInt: rng.int(0, 1), rushYds: n(20) });
    else if (p.pos === 'HB') Object.assign(s, { rushAtt: 18, rushYds: n(90), rushTD: n(0.9), rec: 2, recYds: n(15), krYds: n(10) });
    else if (p.pos === 'WR' || p.pos === 'TE') Object.assign(s, { rec: n(5), recYds: n(65), recTD: n(0.6) });
    else if (p.pos === 'K') Object.assign(s, { fga: 2, fgm: rng.int(0, 2), fgLong: 42, xpm: 3, xpa: 3 });
    else if (p.pos === 'P') Object.assign(s, { punts: 4, puntYds: n(170), puntIn20: 1 });
    else if (isBlock(p.pos)) Object.assign(s, { pbSnaps: 34, pressuresAllowed: rng.int(0, 3), sacksAllowed: 0, rbSnaps: 32, rbWins: Math.min(32, n(17)) });
    else Object.assign(s, { tkl: n(5), tfl: n(0.8), sacks: n(0.5), int: rng.chance(0.08) ? 1 : 0, pd: n(0.6) });
    players[id] = s;
  }
  return { box: [{ points: pts[0]! } as TeamBox, { points: pts[1]! } as TeamBox], players, scoring: [], log: [], ot: 0, injuries: [] };
}
const isBlock = (p: Pos) => ['LT', 'LG', 'C', 'RG', 'RT'].includes(p);
