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
  return rank >= (tier === 'B' && t.id === w.userTeam ? WINDOW.A[0] : lo) && (rank <= hi || (tier === 'B' && t.id === w.userTeam));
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

/** Dias entre o convite e o primeiro jogo. */
const LEAD: Record<GameEvent['cal']['tier'], number> = { Major: 42, S: 42, A: 21, B: 10 };
export const inviteDay = (ev: GameEvent): number => ev.start - LEAD[ev.cal.tier];
/** Dos que jogavam no dia do convite, quantos ainda estão no time. Menos de três perde a vaga. */
export const coreLeft = (w: World, ev: GameEvent, team: number): number => { const c = ev.core?.[team]; return c ? c.filter((id) => w.players[id]?.teamId === team).length : 5; };
export const CORE = 3;
function fiveOf(w: World): Record<number, number[]> {
  const by: Record<number, { id: number; v: number }[]> = {};
  for (const p of Object.values(w.players)) if (p.teamId !== null && p.squad !== 'free') (by[p.teamId] ??= []).push({ id: p.id, v: p.ovr + (p.squad === 'main' ? 100 : 0) - (p.bench ? 50 : 0) });
  return Object.fromEntries(Object.entries(by).map(([t, l]) => [t, l.sort((a, b) => b.v - a.v || a.id - b.id).slice(0, 5).map((x) => x.id)]));
}
/** Manda os convites cujo dia chegou. Devolve os eventos que chamaram o time do usuário. */
export function sendInvites(w: World, rng: Rng): GameEvent[] {
  const due = w.events.filter((e) => e.status === 'next' && !e.teams.length && inviteDay(e) <= w.day);
  if (!due.length) return [];
  const five = fiveOf(w), out: GameEvent[] = [];
  for (const e of due.sort((a, b) => inviteDay(a) - inviteDay(b) || a.start - b.start)) {
    invite(e, w, rng); e.core = Object.fromEntries(e.teams.map((t) => [t, five[t] ?? []]));
    if (e.teams.includes(w.userTeam)) out.push(e);
  }
  return out;
}
const seed = (w: World, e: GameEvent): void => { e.teams.sort((a, b) => (w.teams[a]!.rank || 1e9) - (w.teams[b]!.rank || 1e9) || a - b); };
/** Troca um time pelo próximo do ranking que esteja livre. */
function swapOut(w: World, e: GameEvent, team: number): number | undefined {
  const old = w.teams[team]!, pool = freeTeams(e, w).filter((t) => !e.teams.includes(t.id) && t.id !== w.userTeam), near = pool.sort((a, b) => Math.abs(a.rank - old.rank) - Math.abs(b.rank - old.rank) || a.id - b.id)[0];
  if (!near) return undefined;
  e.teams = e.teams.map((t) => (t === team ? near.id : t)); if (e.core) { delete e.core[team]; } seed(w, e); return near.id;
}
/** Na estreia: quem trocou três ou mais jogadores desde o convite fica fora. */
export function checkCore(w: World, e: GameEvent): { team: number; by: number }[] {
  const out: { team: number; by: number }[] = [];
  for (const t of [...e.teams]) if (coreLeft(w, e, t) < CORE) { const by = swapOut(w, e, t); if (by !== undefined) out.push({ team: t, by }); }
  return out;
}
/** O usuário abre mão de um convite. */
export function decline(w: World, id: string): boolean { const e = w.events.find((x) => x.id === id); return !!e && e.status === 'next' && e.teams.includes(w.userTeam) && swapOut(w, e, w.userTeam) !== undefined; }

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
    const fits = tier === 'Major' ? majorField(free, size).includes(team) : tier === 'S' ? free.indexOf(team) < size - 3 : inWindow(team, w, tier);
    if (fits) return ev;
  }
  return null;
}
