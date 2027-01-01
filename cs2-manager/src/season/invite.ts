import type { EventFormat, GameEvent, Rng, Team, World } from '../core/types';
import { ensureBase } from './ranking';

export const SIZE: Record<EventFormat, number> = { single8: 8, single32: 32, swiss16: 16, groups16: 16, major32: 32 };
export const QUOTA: Record<Team['region'], number> = { europe: 16, americas: 10, asia: 6 };
/** Faixa de ranking dos eventos menores. */
const WINDOW = { A: [17, 60], B: [35, 100] } as const;

export const byRank = (w: World): Team[] => Object.values(w.teams).sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9) || a.id - b.id);

const overlaps = (a: GameEvent, b: GameEvent): boolean => a.start <= b.end && b.start <= a.end;

function freeTeams(ev: GameEvent, w: World): Team[] {
  const busy = new Set<number>();
  for (const o of w.events) if (o.id !== ev.id && overlaps(o, ev)) for (const t of o.teams) busy.add(t);
  return byRank(w).filter((t) => !busy.has(t.id));
}

/** O time do usuário não tem teto na faixa B: org nova sempre acha onde jogar. */
function inWindow(t: Team, w: World, tier: 'A' | 'B'): boolean {
  const [lo, hi] = WINDOW[tier], rank = t.rank || 1e9;
  return rank >= lo && (rank <= hi || (tier === 'B' && t.id === w.userTeam));
}

function majorField(free: Team[], size: number): Team[] {
  const field: Team[] = [], left = { ...QUOTA };
  for (const t of free) if (left[t.region] > 0) { left[t.region]--; field.push(t); }
  for (const t of free) if (field.length < size && !field.includes(t)) field.push(t);
  return field;
}

function draw(from: Team[], n: number, rng: Rng, weight: (t: Team) => number): Team[] {
  const pool = [...from], out: Team[] = [];
  while (out.length < n && pool.length) {
    const t = rng.weighted(pool, weight);
    pool.splice(pool.indexOf(t), 1);
    out.push(t);
  }
  return out;
}

export function invite(ev: GameEvent, w: World, rng: Rng): void {
  if (ev.teams.length) return;
  ensureBase(w);
  const size = SIZE[ev.cal.format], tier = ev.cal.tier, free = freeTeams(ev, w);
  let field: Team[];
  if (tier === 'Major') field = majorField(free, size);
  else if (tier === 'S') {
    const quali = size === 8 ? 1 : rng.int(1, 3);
    field = free.slice(0, size - quali);
    field.push(...draw(free.slice(size - quali, size + 20), quali, rng, (t) => 1 / (t.rank || 999)));
  } else {
    const able = free.filter((t) => inWindow(t, w, tier));
    // O usuário tem vaga certa no Acesso; no Desafiante, só quando o ranking já o tirou do Acesso. Assim nunca fica sem jogo.
    const sure = (t: Team) => t.id === w.userTeam && (tier === 'B' || t.rank < WINDOW.B[0]);
    field = able.filter(sure);
    field.push(...draw(able.filter((t) => !sure(t)), size - field.length, rng, (t) => (tier === 'B' ? 1 : WINDOW.A[1] + 15 - t.rank)));
    // Faixa vazia por conflito de datas: completa com os mais próximos dela.
    const mid = (WINDOW[tier][0] + WINDOW[tier][1]) / 2;
    const near = free.filter((t) => !field.includes(t)).sort((a, b) => Math.abs(a.rank - mid) - Math.abs(b.rank - mid));
    field.push(...near.slice(0, size - field.length));
  }
  if (field.length < size) throw new Error(`${ev.id}: faltam times (${field.length} de ${size})`);
  ev.teams = field.sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9) || a.id - b.id).map((t) => t.id);
}

export function nextEventFor(w: World, teamId: number): GameEvent | null {
  const team = w.teams[teamId];
  if (!team) return null;
  const next = w.events.filter((e) => e.status === 'next').sort((a, b) => a.start - b.start);
  for (const ev of next) {
    if (ev.teams.length) { if (ev.teams.includes(teamId)) return ev; continue; }
    const free = freeTeams(ev, w), tier = ev.cal.tier, size = SIZE[ev.cal.format];
    if (!free.includes(team)) continue;
    const fits = tier === 'Major' ? majorField(free, size).includes(team) : tier === 'S' ? free.indexOf(team) < size : inWindow(team, w, tier);
    if (fits) return ev;
  }
  return null;
}
