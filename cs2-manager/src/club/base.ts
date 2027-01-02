import type { News, Player, Team, World } from '../core/types';
import { Rng } from '../core/rng';
import { makeFreeAgent, teamOvr, wageOf } from '../players';

export type Res = { ok: true } | { ok: false; why: string };
export const OK: Res = { ok: true };
export const no = (why: string): Res => ({ ok: false, why });
export const LOCKED = 'Elenco travado até o fim do evento';
export const MAX_MAIN = 7, MAX_ACADEMY = 6;
export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export function curve(pts: readonly (readonly [number, number])[], x: number): number {
  let p = pts[0]!;
  for (const q of pts) { if (x <= q[0]) return q[0] <= p[0] ? p[1] : p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]); p = q; }
  return p[1];
}
export const round2 = (v: number): number => { if (v <= 0) return 0; const m = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / m) * m; };

const byOvr = (a: Player, b: Player): number => b.ovr - a.ovr || a.id - b.id;
const squad = (w: World, id: number, s: Player['squad']): Player[] => Object.values(w.players).filter((p) => p.teamId === id && p.squad === s).sort(byOvr);
export const rosterOf = (w: World, teamId: number): Player[] => squad(w, teamId, 'main');
export const academyOf = (w: World, teamId: number): Player[] => squad(w, teamId, 'academy');
export const strength = (w: World, teamId: number): number => teamOvr([...rosterOf(w, teamId), ...academyOf(w, teamId)]);
/** Time em qualquer torneio em andamento, ou com série do usuário aberta. */
export const isLocked = (w: World, teamId: number): boolean =>
  w.events.some((e) => e.status === 'live' && e.teams.includes(teamId)) || (!!w.live && teamId === w.userTeam);

/** Mais nova primeiro. */
export function addNews(w: World, kind: News['kind'], text: string, team?: number): void {
  w.news.unshift(team === undefined ? { day: w.day, text, kind } : { day: w.day, text, kind, team });
  if (w.news.length > 150) w.news.length = 150;
}
/** Move dinheiro; no time do usuário também escreve no caixa, mais novo primeiro. */
export function pay(w: World, teamId: number, amount: number, what: string): void {
  const t = w.teams[teamId], v = Math.round(amount);
  if (!t || !v) return;
  t.money += v;
  if (teamId === w.userTeam) { w.ledger.unshift({ day: w.day, what, amount: v }); if (w.ledger.length > 200) w.ledger.length = 200; }
}
export const prize = (w: World, teamId: number, amount: number, what: string): void => pay(w, teamId, amount, what);

/** Põe o jogador em outro time (ou livre) e acerta salário e contrato. */
export function place(w: World, p: Player, teamId: number | null, to: Player['squad'], days = 0, salary?: number): void {
  p.teamId = teamId; p.squad = to; delete p.focus; delete p.bench;
  p.salary = teamId === null ? 0 : (salary ?? wageOf(p)); p.contractEnd = teamId === null ? w.day : w.day + days;
}
/** Garante nick único no mundo para jogador inventado. */
export function enlist(w: World, make: () => Player): Player {
  const used = new Set(Object.values(w.players).map((p) => p.nick.toLowerCase()));
  let p = make();
  for (let i = 0; used.has(p.nick.toLowerCase()); i++) p = i > 50 ? { ...p, nick: `${p.nick}${p.id}` } : make();
  w.players[p.id] = p;
  return p;
}

/** Completa o elenco: o do usuário só quando nem a academy fecha cinco; o dos outros, sempre com cinco no principal. */
export function ensureFive(w: World, teamId: number, rng: Rng): void {
  const t = w.teams[teamId]; if (!t) return;
  let main = 0, kids = 0;
  for (const id in w.players) { const p = w.players[id]!; if (p.teamId === teamId && !isOut(w, p)) { if (p.squad === 'main') main++; else kids++; } }
  if (teamId !== w.userTeam) { if (main < 5) fillCpu(w, t, rng); return; }
  for (let n = main + kids; n < 5; n++) {
    const c = Object.values(w.players).filter((p) => p.squad === 'free' && !p.real && p.ovr <= 66).sort(byOvr)[0]
      ?? enlist(w, () => makeFreeAgent(rng, w.nextId, w.day, rng.int(55, 62), undefined, t.region));
    if (c.id === w.nextId) w.nextId++;
    const sub = rosterOf(w, teamId).length + academyOf(w, teamId).length >= 5;
    place(w, c, teamId, 'main', sub ? 45 : 180);
    addNews(w, 'transfer', sub ? `${c.nick} entra como substituto por 45 dias.` : `${c.nick} assina por seis meses para completar o time.`, teamId);
  }
}
export function fillCpu(w: World, t: Team, rng: Rng): void {
  for (let main = rosterOf(w, t.id); main.length < 5; main = rosterOf(w, t.id)) {
    const level = main.length ? teamOvr(main) : 60, has = (r: Player['role']): boolean => main.some((p) => p.role === r);
    const need = !has('AWP') ? 'AWP' : !has('IGL') ? 'IGL' : undefined, score = (p: Player): number => p.ovr + (p.role === need ? 6 : 0) - ((p.role === 'AWP' || p.role === 'IGL') && p.role !== need ? 6 : 0);
    const pool = Object.values(w.players).filter((p) => (p.squad === 'free' || (p.teamId === t.id && p.squad === 'academy')) && p.ovr <= level + 5 && p.ovr >= level - 9).sort((a, b) => score(b) - score(a) || a.id - b.id);
    let p = pool[0];
    if (!p) { p = enlist(w, () => makeFreeAgent(rng, w.nextId, w.day, Math.round(clamp(level - rng.int(2, 6), 48, 80)), need, t.region)); w.nextId++; }
    place(w, p, t.id, 'main', rng.int(365, 900));
    if (t.rank <= 30) addNews(w, 'transfer', `${p.nick} fecha com ${t.name}.`, t.id);
  }
}
/** Doente ou esgotado: fica fora da escalação. */
export const isOut = (w: World, p: Player): boolean => !!p.out && p.out.until > w.day;
/** Sempre cinco: os melhores do principal, depois o banco, a academy e, por fim, um livre. */
export function lineup(w: World, teamId: number): Player[] {
  const five = (): Player[] => { const m = rosterOf(w, teamId).filter((p) => !isOut(w, p)); return [...m.filter((p) => !p.bench), ...m.filter((p) => p.bench), ...academyOf(w, teamId).filter((p) => !isOut(w, p))].slice(0, 5); };
  const now = five(); if (now.length === 5) return now;
  ensureFive(w, teamId, new Rng(w.rng)); return five();
}
