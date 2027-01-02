import { describe, expect, it } from 'vitest';
import { MAP_IDS, type MapState } from '../core/types';
import { finishMap, newMap, playRound, predict, rating } from './index';
import { emptyLine, addLine } from './rating';
import { isPistol } from './economy';
import { probe } from './round';
import { winProb } from './winprob';
import { testTeam } from './testteam';

const pct = (a: number, b: number): number => (a / Math.max(1, b)) * 100;
const inside = (name: string, v: number, lo: number, hi: number, d = 1): void => { console.log(`${name}: ${v.toFixed(d)} (${lo} a ${hi})`); expect(v, name).toBeGreaterThanOrEqual(lo); expect(v, name).toBeLessThanOrEqual(hi); };

describe('calibração', () => {
  it('times iguais jogam como CS2', () => {
    let r = 0, ct = 0, plant = 0, k = 0, hs = 0, awp = 0, dur = 0, time = 0, r2 = 0, r2w = 0, fe = 0, few = 0, op = 0, opw = 0, ot = 0, maps = 0; const len: number[] = [], all = emptyLine();
    for (const m of MAP_IDS) {
      let mr = 0, mct = 0;
      for (let i = 0; i < 90; i++) {
        const s = finishMap(newMap(testTeam(1, 80, { seed: i }), testTeam(2, 80, { seed: i + 500 }), m, i * 31 + 7, i % 2 ? 'T' : 'CT')); maps++; len.push(s.rounds.length); if (s.rounds.length > 24) ot++;
        for (const l of Object.values(s.stats)) addLine(all, l);
        for (const x of s.rounds) {
          mr++; if (x.winnerSide === 'CT') mct++; if (x.plant) plant++; dur += x.duration; if (x.how === 'time') time++;
          if (isPistol(x.n - 1)) { r2++; if (s.rounds[x.n - 2]!.winner === x.winner) r2w++; }
          if (!isPistol(x.n) && x.buys.includes('full') && x.buys.includes('eco')) { fe++; if (x.buys[x.winner] === 'full') few++; }
          let first = true; for (const e of x.events) if (e.type === 'kill') { k++; if (e.hs) hs++; if (e.weapon === 'awp') awp++; if (first) { first = false; op++; if (s.teams[x.winner].players.some((p) => p.id === e.killer)) opw++; } }
        }
      }
      r += mr; ct += mct; inside(`${m} CT %`, pct(mct, mr), 43, 58);
    }
    len.sort((a, b) => a - b);
    inside('CT %', pct(ct, r), 48, 54); inside('bomba plantada %', pct(plant, r), 50, 70); inside('abates por round', k / r, 6.3, 7.4, 2); inside('headshot %', pct(hs, k), 40, 55); inside('AWP %', pct(awp, k), 8, 18); inside('duração s', dur / r, 60, 95);
    inside('vencedor do pistol ganha o 2º %', pct(r2w, r2), 80, 92); inside('full contra eco %', pct(few, fe), 85, 96); inside('5v4 %', pct(opw, op), 68, 76); inside('por tempo %', pct(time, r), 0, 12); inside('mediana de rounds', len[len.length >> 1]!, 19, 24); inside('prorrogação %', pct(ot, maps), 6, 16); inside('rating médio', rating(all), 0.98, 1.02, 3);
  });
  it.each([[85, 80, 64, 74], [75, 70, 64, 74], [85, 75, 80, 90], [90, 70, 95, 100]])('OVR %i contra %i', (a, b, lo, hi) => {
    let w = 0; const N = 800; for (let i = 0; i < N; i++) if (finishMap(newMap(testTeam(1, a, { seed: i }), testTeam(2, b, { seed: i + 999 }), MAP_IDS[i % 10]!, i * 77 + 3, i % 20 < 10 ? 'T' : 'CT')).winner === 0) w++;
    inside(`${a} x ${b} vence o mapa %`, pct(w, N), lo, hi); inside('erro do predict em pontos', Math.abs(pct(w, N) - predict(testTeam(1, a), testTeam(2, b)) * 100), 0, 5);
  });
  it('craque e jogador fraco', () => {
    const run = (ix: number, me: number[], his: number): number => { const l = emptyLine(); for (let i = 0; i < 400; i++) addLine(l, finishMap(newMap(testTeam(1, me, { seed: i }), testTeam(2, his, { seed: i + 999 }), MAP_IDS[i % 10]!, i * 7 + 1, i % 20 < 10 ? 'T' : 'CT')).stats[10 + ix]!); return rating(l); };
    inside('rifle 95 em time 86 contra 80', run(3, [86, 86, 86, 95, 86], 80), 1.25, 1.4, 2); inside('AWP 96 em time 86 contra 80', run(0, [96, 86, 86, 86, 86], 80), 1.25, 1.4, 2); inside('IGL 66 em time 72 contra 78', run(1, [72, 66, 72, 72, 72], 78), 0.68, 0.88, 2);
  });
  it('a chance ao vivo acerta a frequência real', () => {
    const bins = Array.from({ length: 10 }, () => [0, 0, 0]), buf: number[][] = []; probe.on = (a) => { buf.push(a); };
    try {
      for (let i = 0; i < 240; i++) { const s = newMap(testTeam(1, 80, { seed: i }), testTeam(2, 80, { seed: i + 700 }), MAP_IDS[i % 10]!, i * 17 + 2, 'T'); while (s.winner === null) { buf.length = 0; const y = playRound(s).winnerSide === 'T' ? 1 : 0; for (const a of buf) { const p = winProb(a[0]!, a[1]!, a[2]!, a[3]!, a[4]!, a[5]!, a[6]!, a[7]!, a[8] === 1, 5), b = bins[Math.min(9, Math.floor(p * 10))]!; b[0]!++; b[1]! += p; b[2]! += y; } } }
    } finally { probe.on = null; }
    bins.forEach((b, i) => inside(`previsto ${(pct(b[1]!, b[0]!)).toFixed(0)}% faixa ${i}, erro em pontos`, Math.abs(pct(b[1]! - b[2]!, b[0]!)), 0, 7));
  });
  it('velocidade', () => {
    const mk = (i: number): MapState => newMap(testTeam(1, 80), testTeam(2, 80), MAP_IDS[i % 10]!, i, 'T'); for (let i = 0; i < 16; i++) finishMap(mk(i));
    const t = performance.now(); for (let i = 0; i < 80; i++) finishMap(mk(i)); inside('ms por mapa', (performance.now() - t) / 80, 0, 45);
    expect(playRound(mk(1)).replay).toBeUndefined();
  });
});
