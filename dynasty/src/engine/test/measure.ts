import type { GameInput, GameResult, StatLine } from '../../core/types';
import type { Rng } from '../../core/rng';
import { addStats } from '../../core/util';
import { simGame } from '../index';
export interface Sum { g: number; ppg: number; cmp: number; ypa: number; ypc: number; ypcNoSack: number; att: number; rush: number; yds: number; sacks: number; ints: number; to: number; third: number; fourth: number; fd: number; drives: number; plays: number; pen: number; fg: number; fga: number; rz: number; margin: number; sd: number; win: number; top: number; pts: number; ot: number; punts: number; comp20: number }
export function measure(make: () => GameInput, n: number, rng: Rng, side: 'both' | 0 | 1 = 'both', each?: (i: GameInput, r: GameResult) => void): Sum {
  const t = { pts: 0, cmp: 0, att: 0, py: 0, ry: 0, ra: 0, sk: 0, sy: 0, it: 0, fl: 0, t0: 0, t1: 0, f1: 0, fd: 0, dr: 0, pl: 0, pen: 0, rz0: 0, rz1: 0, top: 0, ot: 0, w: 0, k: 0 }; const m: number[] = [], all: StatLine = {}; let sd2 = 0;
  for (let g = 0; g < n; g++) {
    const i = make(), r = simGame(i, rng); each?.(i, r);
    for (const s of side === 'both' ? [0, 1] : [side]) {
      const b = r.box[s as 0 | 1], o = r.box[s ? 0 : 1]; t.k++;
      t.pts += b.points; t.cmp += b.passCmp; t.att += b.passAtt; t.py += b.passYds; t.ry += b.rushYds; t.ra += b.rushAtt; t.sk += o.sacks; t.it += b.ints; t.fl += b.fumLost; t.t0 += b.third[0]; t.t1 += b.third[1]; t.f1 += b.fourth[1]; t.fd += b.firstDowns; t.dr += b.drives; t.pl += b.plays; t.pen += b.penalties; t.rz0 += b.redzone[0]; t.rz1 += b.redzone[1]; t.top += b.top;
    }
    for (const k in r.players) { const s = r.players[k]!; addStats(all, s); t.sy += s.sackYds ?? 0; }
    const d = r.box[0].points - r.box[1].points; m.push(d); if (d > 0) t.w++; if (r.ot) t.ot++;
  }
  const mean = m.reduce((a, b) => a + b, 0) / n; for (const d of m) sd2 += (d - mean) ** 2;
  const k = t.k, half = side === 'both' ? 1 : 0.5;
  return { g: n, ppg: t.pts / k, pts: t.pts / k, cmp: t.cmp / t.att, ypa: t.py / t.att, ypc: t.ry / t.ra, ypcNoSack: (t.ry + t.sy * half) / (t.ra - t.sk), att: t.att / k, rush: t.ra / k, yds: (t.py + t.ry) / k, sacks: t.sk / k, ints: t.it / k, to: (t.it + t.fl) / k, third: t.t0 / t.t1, fourth: t.f1 / k, fd: t.fd / k, drives: t.dr / k, plays: t.pl / k, pen: t.pen / k, fg: (all.fgm ?? 0) / (all.fga ?? 1), fga: (all.fga ?? 0) / n / 2, rz: t.rz0 / t.rz1, margin: mean, sd: Math.sqrt(sd2 / n), win: t.w / n, top: t.top / k, ot: t.ot / n, punts: (all.punts ?? 0) / n / 2, comp20: 0 };
}
