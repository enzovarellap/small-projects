/** Mundo pequeno para os testes. */
import { toDay } from '../core/date';
import { Rng } from '../core/rng';
import type { CalendarEvent, EventTier, GameEvent, World } from '../core/types';
import { createOrg, setupTeams } from './index';

import { emptyCoach } from '../career';
import { emptyScout } from '../scout';
/** campos da v2 zerados */
export const blank2 = () => ({ scout: emptyScout(), coach: emptyCoach(), goals: [], offers: [], books: [] });
export const DAY = toDay('2027-01-04');
export function world(user: number | 'new' = 'new', seed = 1): World {
  const rng = Rng.fromSeed(seed);
  const w: World = { v: 2, ...blank2(), seed, rng: rng.s, day: DAY, year: 2027, nextId: 1, manager: 'x', userTeam: 0, teams: {}, players: {}, events: [], pool: { active: ['de_mirage', 'de_inferno', 'de_nuke', 'de_dust2', 'de_ancient', 'de_anubis', 'de_cache'], reserve: ['de_overpass'], nextChange: 99999, log: [] }, decisions: [], news: [], ledger: [], flags: {}, fired: false };
  setupTeams(w, rng, DAY);
  w.userTeam = user === 'new' ? createOrg(w, 'Nova', 'NOVA', '#ff8800', 'americas', 150e3, rng) : Object.values(w.teams).find((t) => t.rank === user)!.id;
  return w;
}
export function event(w: World, teams: number[], tier: EventTier = 'S', status: GameEvent['status'] = 'live'): GameEvent {
  const cal: CalendarEvent = { id: 'ev', name: 'Copa Teste', city: 'Online', start: '2027-01-04', end: '2027-01-20', tier, format: 'swiss16', prize: 1, dates: 'suposta' };
  const e: GameEvent = { id: 'ev', year: 2027, cal, start: w.day, end: w.day + 16, status, teams, series: [], placing: [], st: {} };
  w.events.push(e); return e;
}
