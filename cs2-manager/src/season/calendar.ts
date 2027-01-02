import { toDay, toIso } from '../core/date';
import type { CalendarEvent, EventFormat, EventTier, GameEvent, MapId, Rng, World } from '../core/types';
import { CALENDAR } from '../data';
import { stateOf } from './state';

const BASE_YEAR = 2027;
const HOSTS: { city: string; name: string }[] = [
  { city: 'Estocolmo', name: 'Major de Estocolmo' }, { city: 'Austin', name: 'Major de Austin' },
  { city: 'Paris', name: 'Major de Paris' }, { city: 'Singapura', name: 'Major de Singapura' },
  { city: 'Rio de Janeiro', name: 'Major do Rio' }, { city: 'Copenhague', name: 'Major de Copenhague' },
  { city: 'Cidade do México', name: 'Major da Cidade do México' }, { city: 'Antuérpia', name: 'Major de Antuérpia' },
];

/** 364 dias por ano guardam o dia da semana. Quando a sobra junta uma semana inteira, ela volta, senão janeiro vira dezembro. */
function shiftFor(year: number): number {
  const n = 364 * (year - BASE_YEAR);
  const real = toDay(`${year}-01-01`) - toDay(`${BASE_YEAR}-01-01`);
  return n + 7 * Math.floor((real - n) / 7);
}

export function seasonEvents(year: number): GameEvent[] {
  const shift = shiftFor(year);
  let major = 0;
  return [...CALENDAR].sort((a, b) => toDay(a.start) - toDay(b.start)).map((c) => {
    const start = toDay(c.start) + shift, end = toDay(c.end) + shift;
    const cal: CalendarEvent = { ...c };
    if (year !== BASE_YEAR) {
      Object.assign(cal, { id: `${c.id}-${year}`, start: toIso(start), end: toIso(end), dates: 'suposta' });
      if (c.tier === 'Major') {
        const i = (year - BASE_YEAR - 1) * 2 + major++;
        Object.assign(cal, HOSTS[((i % HOSTS.length) + HOSTS.length) % HOSTS.length]!);
      }
    }
    return { id: cal.id, year, cal, start, end, status: 'next', teams: [], series: [], placing: [], st: {} };
  });
}

// ---------- mapas ativos ----------
/** Meia temporada em semanas exatas, para a troca cair sempre na segunda. */
const HALF = 182;

export const initialPool = (): World['pool'] => ({
  active: ['de_ancient', 'de_anubis', 'de_cache', 'de_dust2', 'de_inferno', 'de_mirage', 'de_nuke'],
  reserve: ['de_overpass', 'de_train', 'de_cbble'], nextChange: toDay('2027-07-05'), log: [],
});

export function rotatePool(w: World, rng: Rng): { out: MapId; in: MapId } | null {
  const p = w.pool;
  if (w.day < p.nextChange) return null;
  const big = w.events.filter((e) => e.status === 'live' && (e.cal.tier === 'S' || e.cal.tier === 'Major'));
  if (big.length) {
    p.nextChange = Math.max(w.day, ...big.map((e) => e.end)) + 1;
    return null;
  }
  p.nextChange = w.day + HALF;
  if (!p.reserve.length) return null;
  const newest = p.log.at(-1)?.in;
  const out = rng.pick(p.active.filter((m) => m !== newest));
  const into = rng.pick(p.reserve);
  p.active = p.active.map((m) => (m === out ? into : m)).sort();
  p.reserve = p.reserve.map((m) => (m === into ? out : m));
  p.log.push({ day: w.day, out, in: into });
  return { out, in: into };
}

/** Evento em andamento fica com os mapas do começo. */
export const poolOf = (ev: GameEvent, w: World): MapId[] => stateOf(ev).pool ?? w.pool.active;

// ---------- textos ----------
const TIERS: Record<EventTier, string> = { Major: 'Major', S: 'Elite', A: 'Desafiante', B: 'Acesso' };
const FORMATS: Record<EventFormat, string> = {
  single8: 'Mata-mata, 8 times', single32: 'Mata-mata, 32 times', swiss16: 'Suíço, 16 times',
  groups16: 'Grupos, 16 times', major32: '3 fases, 32 times',
};
export const tierLabel = (t: EventTier): string => TIERS[t];
export const formatLabel = (f: EventFormat): string => FORMATS[f];
