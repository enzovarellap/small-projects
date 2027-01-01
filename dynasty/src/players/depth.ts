import { POSITIONS, type Depth, type Player, type Pos } from '../core/types';
import { rawOvr } from './groups';
export const STARTERS: Record<Pos, number> = { QB: 1, HB: 1, FB: 1, WR: 3, TE: 1, LT: 1, LG: 1, C: 1, RG: 1, RT: 1, LE: 1, RE: 1, DT: 2, LOLB: 1, MLB: 1, ROLB: 1, CB: 2, FS: 1, SS: 1, K: 1, P: 1 };
const OL: Pos[] = ['LT', 'RT', 'LG', 'RG', 'C'];
const ALT: Record<Pos, Pos[]> = { QB: [], HB: ['FB', 'WR'], FB: ['TE', 'HB'], WR: ['HB', 'TE'], TE: ['FB', 'WR'], LT: OL, LG: OL, C: OL, RG: OL, RT: OL, LE: ['RE', 'DT', 'LOLB'], RE: ['LE', 'DT', 'ROLB'], DT: ['LE', 'RE'], LOLB: ['ROLB', 'MLB'], ROLB: ['LOLB', 'MLB'], MLB: ['LOLB', 'ROLB'], CB: ['FS', 'SS'], FS: ['SS', 'CB'], SS: ['FS', 'CB'], K: ['P'], P: ['K'] };
const TWIN: Partial<Record<Pos, Pos>> = { LT: 'RT', RT: 'LT', LG: 'RG', RG: 'LG', LE: 'RE', RE: 'LE', LOLB: 'ROLB', ROLB: 'LOLB', FS: 'SS', SS: 'FS' };
/** Rating at any position, with a penalty for playing out of place. */
export const ovrAt = (p: Player, pos: Pos): number => (p.pos === pos ? p.ovr : rawOvr(pos, p.attrs) - (TWIN[pos] === p.pos ? 2 : 5));
/** Best legal lineup: nobody starts twice, thin positions borrow from neighbours. */
export function autoDepth(players: Player[]): Depth {
  const by = {} as Record<Pos, Player[]>; for (const p of POSITIONS) by[p] = [];
  for (const p of players) by[p.pos].push(p);
  const cand: { pos: Pos; p: Player; v: number }[] = [];
  for (const pos of POSITIONS) {
    for (const p of by[pos]) cand.push({ pos, p, v: p.ovr });
    for (const a of ALT[pos]) if (a !== pos) for (const p of by[a]) cand.push({ pos, p, v: ovrAt(p, pos) });
  }
  cand.sort((a, b) => b.v - a.v || a.p.id - b.p.id);
  const starts = new Set<number>(), d = {} as Depth; for (const p of POSITIONS) d[p] = [];
  // fullback last, so he never takes a starter from another spot
  for (const pass of [false, true]) for (const c of cand) if ((c.pos === 'FB') === pass && d[c.pos].length < STARTERS[c.pos] && !starts.has(c.p.id)) { d[c.pos].push(c.p.id); starts.add(c.p.id); }
  for (const pos of POSITIONS) {
    const late: number[] = [];
    for (const nat of [true, false]) { let n = 0; for (const c of cand) if (c.pos === pos && (c.p.pos === pos) === nat && !d[pos].includes(c.p.id)) { if (starts.has(c.p.id)) late.push(c.p.id); else if (nat || n++ < 3) d[pos].push(c.p.id); } }
    d[pos].push(...late);
  }
  return d;
}
/** Weight of each starter in the unit rating. */
const OFF: [Pos, number[]][] = [['QB', [24]], ['HB', [8, 2]], ['WR', [7, 6, 5]], ['TE', [6]], ['LT', [9]], ['LG', [7]], ['C', [8]], ['RG', [7]], ['RT', [8]]];
const DEF: [Pos, number[]][] = [['LE', [9]], ['RE', [9]], ['DT', [9, 8]], ['LOLB', [8]], ['MLB', [10]], ['ROLB', [8]], ['CB', [10, 9, 5]], ['FS', [8]], ['SS', [8]]];
const ST: [Pos, number[]][] = [['K', [1]], ['P', [1]]];
/** Team scale is slightly wider than the player scale: a 91 team starts players around 88. */
const wide = (v: number) => Math.max(40, Math.min(99, 77 + (v - 77) * 1.2));
export function teamRatingsRaw(players: Player[], depth: Depth): { ovr: number; off: number; def: number } {
  const ids = new Map(players.map((p) => [p.id, p]));
  const unit = (u: [Pos, number[]][]) => { let s = 0, w = 0; for (const [pos, ws] of u) { let i = 0; for (const x of ws) { let p: Player | undefined; while (!p && i < depth[pos].length) p = ids.get(depth[pos][i++]!); s += x * (p ? ovrAt(p, pos) : 45); w += x; } } return s / w; };
  const o = unit(OFF), d = unit(DEF);
  return { off: wide(o), def: wide(d), ovr: wide(0.49 * o + 0.47 * d + 0.04 * unit(ST)) };
}
export function teamRatings(players: Player[], depth: Depth): { ovr: number; off: number; def: number } {
  const r = teamRatingsRaw(players, depth); return { ovr: Math.round(r.ovr), off: Math.round(r.off), def: Math.round(r.def) };
}
