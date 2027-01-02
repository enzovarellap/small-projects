/** Mundo de mentira para os testes: times com força fixa e placar sorteado. */
import { blank2 } from '../club/fixture';
import { toDay, weekday } from '../core/date';
import { MAP_IDS, type GameEvent, type MapId, type MapResult, type Series, type StatLine, type Team, type World } from '../core/types';
import { Rng } from '../core/rng';
import { TEAMS } from '../data';
import { applySeries, dueSeries, initialPool, poolOf, rotatePool, seasonEvents, startEvent, updateRanking } from './index';

export const USER = 101;
export type Skill = Record<number, number>;

export function fakeWorld(seed = 1): World {
  const teams: World['teams'] = {}, players: World['players'] = {};
  const mk = (id: number, region: Team['region'], points: number): void => {
    teams[id] = {
      id, name: `T${id}`, tag: `T${id}`, region, real: false, color: '#000', points, rank: id, results: [],
      maps: Object.fromEntries(MAP_IDS.map((m) => [m, 50])) as Record<MapId, number>, money: 0, sponsor: 0, fans: 0,
      facilities: { training: 1, academy: 1, staff: 1 }, trophies: [],
    };
    for (let i = 0; i < 5; i++) players[id * 10 + i] = {
      id: id * 10 + i, nick: `p${id}${i}`, real: false, est: true, country: 'BR', born: 2000, role: 'Rifle',
      attrs: { fire: 50, awp: 50, open: 50, clutch: 50, trade: 50, util: 50, entry: 50 }, ovr: 50, pot: 50, form: 0, morale: 50, energy: 100,
      teamId: id, squad: 'main', salary: 0, contractEnd: 0, season: line(0, 0), xp: {}, history: [],
    };
  };
  TEAMS.forEach((t, i) => mk(i + 1, t.region, t.hltv));
  mk(USER, 'americas', 0);
  const day = toDay('2027-01-01');
  return {
    v: 2, ...blank2(), seed, rng: Rng.fromSeed(seed).s, day, year: 2027, nextId: 10_000, manager: 'x', userTeam: USER, teams, players,
    events: seasonEvents(2027), pool: initialPool(), decisions: [], news: [], ledger: [], flags: {}, fired: false,
  };
}

/** Força de 90 (1º) a 45 (100º). */
export const skills = (user = 45): Skill => ({ ...Object.fromEntries(TEAMS.map((_, i) => [i + 1, 90 - 45 * Math.sqrt(i / 99)])), [USER]: user });

function line(rounds: number, rating: number): StatLine {
  return { maps: 1, rounds, k: 0, d: 0, a: 0, dmg: 0, kast: 0, swing: 0, ok: 0, od: 0, clutch: 0, rsum: rounds * rating };
}

export function play(s: Series, ev: GameEvent, w: World, sk: Skill, rng: Rng): void {
  const need = (s.bo + 1) / 2, won: [number, number] = [0, 0], pool = poolOf(ev, w);
  const p = 1 / (1 + Math.exp(-(sk[s.a]! - sk[s.b]!) / 12));
  while (Math.max(...won) < need) {
    const x: 0 | 1 = rng.chance(p) ? 0 : 1;
    won[x]++;
    const stats: MapResult['stats'] = {};
    for (const t of [s.a, s.b]) for (let i = 0; i < 5; i++) stats[t * 10 + i] = line(20, 1.3 - i * 0.1);
    s.maps.push({ map: pool[s.maps.length]!, score: x === 0 ? [13, 7] : [7, 13], winner: x, stats, pick: null });
  }
  s.winner = won[0] > won[1] ? s.a : s.b;
}

/** Um dia de jogo, na ordem que o nó world usa. */
export function tick(w: World, sk: Skill): void {
  const rng = new Rng(w.rng);
  if (weekday(w.day) === 1) updateRanking(w);
  rotatePool(w, rng);
  for (const ev of w.events) if (ev.status === 'next' && ev.start <= w.day) startEvent(ev, w, rng);
  for (const ev of w.events) for (const s of dueSeries(ev, w.day)) { play(s, ev, w, sk, rng); applySeries(ev, s, w, rng); }
  w.day++;
}

export function runYear(w: World, year: number, sk: Skill): void {
  if (!w.events.some((e) => e.year === year)) w.events.push(...seasonEvents(year));
  w.year = year;
  const end = toDay(`${year}-12-31`);
  while (w.day <= end) tick(w, sk);
  updateRanking(w);
}
