import type { Attr, DefScheme, Player, Pos, StatLine, StatKey, TeamSide } from '../core/types';
import type { Rng } from '../core/rng';

/** A player during one game. `mod` is added to every attribute: form, health, coaching, crowd and fatigue. */
export interface Body { p: Player; side: 0 | 1; base: number; mod: number; energy: number; last: number; mark: number; out: boolean; s: StatLine }
export const bump = (b: Body, k: StatKey, n = 1) => { b.s[k] = (b.s[k] ?? 0) + n; };
export const best = (b: Body, k: StatKey, n: number) => { if (n > (b.s[k] ?? 0)) b.s[k] = n; };
export const at = (b: Body, a: Attr) => b.p.attrs[a] + b.mod;
export const shortName = (b: Body) => `${b.p.first.charAt(0)}. ${b.p.last}`;

const OL: Pos[] = ['LT', 'LG', 'C', 'RG', 'RT'], DL: Pos[] = ['DT', 'LE', 'RE'], LB: Pos[] = ['MLB', 'LOLB', 'ROLB'], DB: Pos[] = ['CB', 'SS', 'FS'];
/** Who steps in when a position runs dry. Anyone left comes after these. */
const FALL: Record<Pos, Pos[]> = {
  QB: ['HB', 'WR'], HB: ['FB', 'WR'], FB: ['HB', 'TE'], WR: ['CB', 'TE', 'HB'], TE: ['FB', 'WR', 'RT'],
  LT: ['RT', 'LG', 'RG', 'C', 'DT', 'TE'], RT: ['LT', 'RG', 'LG', 'C', 'DT', 'TE'], LG: ['RG', 'C', 'RT', 'LT', 'DT', 'TE'], RG: ['LG', 'C', 'LT', 'RT', 'DT', 'TE'], C: ['RG', 'LG', 'RT', 'LT', 'DT', 'TE'],
  LE: ['RE', 'DT', ...LB], RE: ['LE', 'DT', ...LB], DT: ['RE', 'LE', ...OL], LOLB: ['ROLB', 'MLB', 'SS', 'LE'], ROLB: ['LOLB', 'MLB', 'SS', 'RE'], MLB: ['ROLB', 'LOLB', 'SS', 'RE'],
  CB: ['FS', 'SS', 'WR'], FS: ['SS', 'CB', 'LOLB'], SS: ['FS', 'CB', 'LOLB'], K: ['P', 'WR', 'QB'], P: ['K', 'QB', 'WR'],
};
const STARTERS: Partial<Record<Pos, number>> = { WR: 3, DT: 2, CB: 2 };
/** energy lost per snap */
const COST: Record<Pos, number> = { QB: 0.004, HB: 0.05, FB: 0.03, WR: 0.03, TE: 0.03, LT: 0.012, LG: 0.012, C: 0.012, RG: 0.012, RT: 0.012, LE: 0.055, RE: 0.055, DT: 0.065, LOLB: 0.032, MLB: 0.028, ROLB: 0.032, CB: 0.022, FS: 0.018, SS: 0.02, K: 0, P: 0 };
/** chance a fresh starter takes a planned breather, at rotation 50 */
const REST: Partial<Record<Pos, number>> = { HB: 0.3, FB: 0.15, WR: 0.16, TE: 0.15, LE: 0.27, RE: 0.27, DT: 0.32, LOLB: 0.14, MLB: 0.1, ROLB: 0.14, CB: 0.07, FS: 0.05, SS: 0.05 };
const RECOVER = 0.06;

export class Squad {
  all: Body[] = []; lists: Record<string, Body[]> = {};
  returner: Body; garbage = 0; // 1 reserves in, 2 backup quarterback too
  constructor(public t: TeamSide, side: 0 | 1, crowd: number) {
    const byId = new Map<number, Body>();
    for (const p of t.players) {
      const d = OFFENSE.has(p.pos) ? t.coachOff : DEFENSE.has(p.pos) ? t.coachDef : 0;
      const base = p.form * 0.8 - (100 - p.health) * 0.05 + d + crowd;
      const b: Body = { p, side, base, mod: base, energy: 1, last: 0, mark: -1, out: false, s: {} };
      this.all.push(b); byId.set(p.id, b); (this.lists[p.pos] ??= []).push(b);
    }
    for (const pos in this.lists) this.lists[pos]!.sort((a, b) => b.p.ovr - a.p.ovr || a.p.id - b.p.id);
    // The chart may list a player at another position on purpose: honour its order, then everyone else.
    for (const pos in t.depth) {
      const chart: Body[] = [];
      for (const id of t.depth[pos as Pos]) { const b = byId.get(id); if (b && !chart.includes(b)) chart.push(b); }
      if (chart.length) this.lists[pos] = chart.concat((this.lists[pos] ?? []).filter((b) => !chart.includes(b)));
    }
    const legs = (b: Body) => b.p.attrs.spd + b.p.attrs.elu * 0.6;
    const pool = [...(this.lists['WR'] ?? []).slice(2), ...(this.lists['HB'] ?? []).slice(1), ...(this.lists['CB'] ?? []).slice(2)];
    this.returner = (pool.length ? pool : this.all).reduce((a, b) => (legs(b) > legs(a) ? b : a));
  }
  /** Best available body for a slot that is not already on the field this play. */
  take(pos: Pos, play: number, rng: Rng, rest = true): Body {
    const rot = this.t.strategy.rotation, tired = 0.42 + rot * 0.0035, breather = rest ? (REST[pos] ?? 0) * (0.4 + rot * 0.012) : 0;
    const list = this.lists[pos];
    let held: Body | null = null;
    if (list) {
      const skip = pos === 'K' || pos === 'P' || (pos === 'QB' ? this.garbage < 2 : this.garbage < 1) ? 0 : (STARTERS[pos] ?? 1);
      for (let i = 0; i < list.length; i++) {
        const b = list[i]!;
        if (b.out || b.mark === play) continue;
        if (i < skip) { held ??= b; continue; }
        const e = Math.min(1, b.energy + (play - b.last) * RECOVER);
        if (!held && i < list.length - 1 && breather > 0 && (e < tired || rng.next() < breather)) { held = b; continue; }
        return this.enter(b, play);
      }
    }
    if (held) return this.enter(held, play);
    for (const f of FALL[pos]) for (const b of this.lists[f] ?? []) if (!b.out && b.mark !== play) return this.enter(b, play);
    let any: Body | null = null;
    for (const b of this.all) if (b.mark !== play && !b.out && (!any || b.p.ovr > any.p.ovr)) any = b;
    for (const b of this.all) if (!any && b.mark !== play) any = b; // fewer than eleven healthy: the hurt play on
    return this.enter(any ?? this.all[0]!, play);
  }
  private enter(b: Body, play: number): Body {
    b.energy = Math.min(1, b.energy + Math.max(0, play - b.last - 1) * RECOVER);
    b.last = play; b.mark = play;
    b.mod = b.base - (1 - b.energy) * 9;
    b.energy = Math.max(0, b.energy - COST[b.p.pos] * (1.6 - b.p.attrs.sta / 100));
    b.s.snaps = (b.s.snaps ?? 0) + 1; b.s.gp = 1;
    return b;
  }
}
const OFFENSE = new Set<Pos>(['QB', 'HB', 'FB', 'WR', 'TE', ...OL]);
const DEFENSE = new Set<Pos>([...DL, ...LB, ...DB]);

const N43: Pos[] = ['LE', 'RE', 'DT', 'DT', 'MLB', 'ROLB', 'CB', 'CB', 'CB', 'FS', 'SS'];
const B43: Pos[] = ['LE', 'RE', 'DT', 'DT', 'MLB', 'ROLB', 'LOLB', 'CB', 'CB', 'FS', 'SS'];
const D43: Pos[] = ['LE', 'RE', 'DT', 'DT', 'MLB', 'CB', 'CB', 'CB', 'CB', 'FS', 'SS'];
const B34: Pos[] = ['LE', 'RE', 'DT', 'ROLB', 'MLB', 'MLB', 'LOLB', 'CB', 'CB', 'FS', 'SS'];
const N34: Pos[] = ['LE', 'RE', 'DT', 'ROLB', 'MLB', 'LOLB', 'CB', 'CB', 'CB', 'FS', 'SS'];
const D34: Pos[] = ['LE', 'RE', 'DT', 'ROLB', 'MLB', 'CB', 'CB', 'CB', 'CB', 'FS', 'SS'];
/** Defensive personnel for a scheme against a number of wide receivers. */
export function front(s: DefScheme, wr: number): Pos[] {
  const odd = s === '3-4' || s === '3-3-5' || (s === 'multiple' && wr === 3);
  if (wr >= 4) return odd ? D34 : D43;
  if (wr === 3) return odd ? N34 : N43;
  if (s === '4-2-5' && wr === 2) return N43;
  if (s === '3-3-5' && wr === 2) return N34;
  return odd ? B34 : B43;
}
