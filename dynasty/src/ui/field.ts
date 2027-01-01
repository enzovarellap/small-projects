import type { DefScheme, OffScheme, Player, Pos, World } from '../core/types';
import { front } from '../engine/lineup';
import { GOAL_LINE, SCHEMES, type Pers } from '../engine/strategy';
import { ovrAt, teamRatings } from '../players';
/** Who the engine would send out, placed on the field. x and y are percentages of the field box. */
export type Unit = 'off' | 'def' | 'st';
export interface Spot { pos: Pos; n: number; x: number; y: number; p: Player | null; v: number }
type Place = [Pos, number, number];
export const POS_NAME: Record<Pos, string> = { QB: 'Quarterback', HB: 'Halfback', FB: 'Fullback', WR: 'Receiver', TE: 'Tight end', LT: 'Left tackle', LG: 'Left guard', C: 'Center', RG: 'Right guard', RT: 'Right tackle', LE: 'Left end', RE: 'Right end', DT: 'Defensive tackle', LOLB: 'Left outside linebacker', MLB: 'Middle linebacker', ROLB: 'Right outside linebacker', CB: 'Cornerback', FS: 'Free safety', SS: 'Strong safety', K: 'Kicker', P: 'Punter' };
const LINE: Place[] = [['LT', 24, 15], ['LG', 37, 15], ['C', 50, 15], ['RG', 63, 15], ['RT', 76, 15]];
function offense([hb, fb, te, wr]: Pers, s: OffScheme): Place[] {
  const flex = hb === 2, under = flex || s === 'pro' || s === 'power' || te === 2 && fb === 1, out: Place[] = [...LINE];
  out.push(['QB', 50, under ? 40 : 46]);
  if (flex) out.push(['FB', 50, 65], ['HB', 24, 42], ['HB', 76, 42]);
  else if (under) { if (fb) out.push(['FB', 50, 64]); out.push(['HB', 50, fb ? 88 : 68]); }
  else if (s === 'pistol') { out.push(['HB', 50, 74]); if (fb) out.push(['FB', 33, 58]); }
  else { out.push(['HB', 66, 50]); if (fb) out.push(['FB', 34, 50]); }
  const te2 = te === 2, wide: [number, number][] = wr === 4 ? [[7, 15], [93, 15], [18, 42], [82, 42]] : flex ? [[7, 15], [93, 15]] : wr === 1 ? [[93, 42]] : [[7, te2 ? 42 : 15], [93, 42], [18, 42]];
  for (let i = 0; i < te; i++) out.push(['TE', i ? 11 : 89, 15]);
  for (let i = 0; i < wr; i++) out.push(['WR', ...wide[i]!]);
  return out;
}
function defense(s: DefScheme, wr: number): Place[] {
  const list = front(s, wr), n = (p: Pos) => list.filter((x) => x === p).length; const four = n('DT') === 2, mlb = n('MLB'), ol = n('LOLB'), or = n('ROLB');
  const at: Partial<Record<Pos, [number, number][]>> = {
    LE: [[four ? 29 : 34, 85]], RE: [[four ? 71 : 66, 85]], DT: four ? [[43, 85], [57, 85]] : [[50, 85]],
    LOLB: [[24, 60]], ROLB: [[ol ? 76 : or && mlb ? 61 : 76, 60]], MLB: mlb === 2 ? [[42, 58], [58, 58]] : [[!ol && or ? 39 : 50, 58]],
    CB: [[7, 66], [93, 66], [19, 36], [81, 36]], FS: [[38, 14]], SS: [[62, 14]],
  };
  const k: Partial<Record<Pos, number>> = {}; return list.map((p): Place => { const i = k[p] ?? 0; k[p] = i + 1; return [p, ...(at[p]?.[i] ?? [50, 50])] as Place; });
}
export interface Pack { key: string; label: string; places: Place[] }
const persName = ([hb, fb, te, wr]: Pers) => `${wr} WR, ${te} TE, ${hb + fb} ${hb + fb === 1 ? 'back' : 'backs'}`;
export function packs(w: World, t: number, u: Unit): Pack[] {
  const s = w.teams[t]!.strategy;
  if (u === 'st') return [{ key: 'st', label: 'Kicking', places: [['K', 34, 50], ['P', 66, 50]] }];
  if (u === 'def') return ([[3, 'Against 3 receivers'], [2, 'Against 2 receivers'], [4, 'Against 4 receivers']] as const).map(([n, label]) => ({ key: `d${n}`, label, places: defense(s.defense, n) }));
  const list = [...SCHEMES[s.offense].pers].sort((a, b) => b[1] - a[1]); const out = list.map(([p, k]) => ({ key: p.join(''), label: `${persName(p)}: ${Math.round(k * 100)}% of snaps`, places: offense(p, s.offense) }));
  const gl = GOAL_LINE.join(''); if (s.offense !== 'flexbone' && !out.some((x) => x.key === gl)) out.push({ key: gl, label: `${persName(GOAL_LINE)}: goal line`, places: offense(GOAL_LINE, s.offense) });
  return out;
}
export const canPlay = (p: Player) => !p.injury && p.practice !== 'off' && !(p.wantsRedshirt && !p.redshirt && (p.stats.gp ?? 0) >= 4);
export function spots(w: World, t: number, places: Place[]): Spot[] {
  const d = w.teams[t]!.depth, used = new Set<number>(), k: Partial<Record<Pos, number>> = {};
  return places.map(([pos, x, y]) => { const n = k[pos] ?? 0; k[pos] = n + 1; const p = d[pos].map((i) => w.players[i]).find((q) => q && q.teamId === t && canPlay(q) && !used.has(q.id)) ?? null; if (p) used.add(p.id); return { pos, n, x, y, p, v: p ? Math.round(ovrAt(p, pos)) : 0 }; });
}
/** Base offense and base defense, 22 players when nobody is missing. */
export const starters = (w: World, t = w.userTeam): Player[] => (['off', 'def'] as const).flatMap((u) => spots(w, t, packs(w, t, u)[0]!.places).flatMap((s) => (s.p ? [s.p] : [])));
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 50);
const OL: Pos[] = ['LT', 'LG', 'C', 'RG', 'RT'];
export type Groups = { QB: number; Backs: number; Receivers: number; Blocking: number; Rush: number; Linebackers: number; Secondary: number };
/** Position group averages of the players who start. */
export function groups(w: World, t: number): Groups {
  const s = [...spots(w, t, packs(w, t, 'off')[0]!.places), ...spots(w, t, packs(w, t, 'def')[0]!.places)], g = (...p: Pos[]) => mean(s.filter((x) => p.includes(x.pos) && x.p).map((x) => x.v));
  return { QB: g('QB'), Backs: g('HB', 'FB'), Receivers: g('WR', 'TE'), Blocking: g(...OL), Rush: g('LE', 'RE', 'DT'), Linebackers: g('LOLB', 'MLB', 'ROLB'), Secondary: g('CB', 'FS', 'SS') };
}
/** Four phases of a game, rated from the same starters. */
export function phases(w: World, t: number) {
  const g = groups(w, t);
  return { pass: 0.4 * g.QB + 0.35 * g.Receivers + 0.25 * g.Blocking, run: 0.4 * g.Backs + 0.6 * g.Blocking, passD: 0.65 * g.Secondary + 0.35 * g.Rush, runD: 0.55 * g.Rush + 0.45 * g.Linebackers };
}
/** Team ratings again after a lineup change. */
export function rateTeam(w: World): void { const x = w.teams[w.userTeam]!; Object.assign(x, teamRatings(Object.values(w.players).filter((p) => p.teamId === x.id), x.depth)); }
/** Puts `cand` in the spot `cur` holds. If he starts somewhere else, the two trade places. */
export function swapSpot(w: World, t: number, pos: Pos, cur: number, cand: number, from?: Pos): void {
  const d = w.teams[t]!.depth, a = d[pos].slice(); if (!a.includes(cand)) a.push(cand);
  const i = a.indexOf(cur), j = a.indexOf(cand); if (i < 0) a.unshift(...a.splice(j, 1)); else { a[i] = cand; a[j] = cur; } d[pos] = a;
  if (from && from !== pos && cur) { const b = d[from].filter((x) => x !== cur), k = b.indexOf(cand); if (k >= 0) { b[k] = cur; b.push(cand); } d[from] = b; }
}
