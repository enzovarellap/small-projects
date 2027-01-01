import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { playLive, simGame, type Ask } from './index';
import { input, makeSide } from './test/fixture';
const rng = Rng.fromSeed(8), sides = Array.from({ length: 12 }, () => makeSide(78, rng));
type Policy = (a: Ask) => number;
/** Plays a game the way the screen does: replay, answer, replay. */
function coach(seed: number, pick: Policy) {
  const r = Rng.fromSeed(seed), g = input(r.pick(sides.slice(0, 6)), r.pick(sides.slice(6))), answers: number[] = [], asks: Ask[] = [];
  for (;;) { const live = playLive(g, Rng.fromSeed(seed), 0, answers); if (!live.ask) return { live, answers, asks, g, final: simGame(g, Rng.fromSeed(seed), { side: 0, answers }) }; asks.push(live.ask); answers.push(pick(live.ask)); if (answers.length > 20) throw Error('asks forever'); }
}
const staff: Policy = (a) => a.staff;
describe('calling your own game', () => {
  it('replays the same game and ends where the live one did', () => {
    for (let s = 1; s <= 60; s++) { const pick: Policy = (a) => (s + a.q) % a.options.length, a = coach(s, pick), b = coach(s, pick); expect([a.final.box[0].points, a.final.box[1].points]).toEqual([a.live.home, a.live.away]); expect(b.live).toEqual(a.live); }
  });
  it('the past never changes when a new call is made', () => { for (let s = 1; s <= 25; s++) { const a = coach(s, staff); for (let n = 1; n < a.answers.length; n++) { const was = playLive(a.g, Rng.fromSeed(s), 0, a.answers.slice(0, n)).beats; expect(playLive(a.g, Rng.fromSeed(s), 0, a.answers.slice(0, n + 1)).beats.slice(0, was.length)).toEqual(was); } } });
  it('asks a few times a game, always with a real choice, and leaves the input alone', () => {
    let n = 0; const before = JSON.stringify(sides.map((x) => x.strategy));
    for (let s = 1; s <= 120; s++) { const { asks } = coach(s, staff); n += asks.length; expect(asks.length).toBeLessThanOrEqual(7); expect(asks.filter((a) => a.kind === 'half').length).toBe(1); for (const a of asks) { expect(a.options.length).toBeGreaterThan(1); expect(a.staff).toBeGreaterThanOrEqual(0); expect(a.staff).toBeLessThan(a.options.length); } }
    expect(n / 120).toBeGreaterThan(2.5); expect(n / 120).toBeLessThan(4.5); expect(JSON.stringify(sides.map((x) => x.strategy))).toBe(before);
  });
  it('without answers the staff plays the exact game it always played', () => { for (let s = 1; s <= 30; s++) { const g = input(sides[0]!, sides[7]!); expect(JSON.stringify(simGame(g, Rng.fromSeed(s), { side: 0, answers: [-1] }))).toBe(JSON.stringify(simGame(g, Rng.fromSeed(s)))); } });
  it('no single habit breaks the game', () => {
    const rate = (p: Policy) => { let w = 0; for (let s = 1; s <= 400; s++) { const { live } = coach(s, p); if (live.home > live.away) w++; } return w / 400; }, on = (k: Ask['kind'], i: number): Policy => (a) => (a.kind === k ? i : a.staff), base = rate(staff);
    for (const p of [on('fourth', 0), on('stop', 0), on('half', 1), on('half', 3), on('pat', 1)]) expect(Math.abs(rate(p) - base)).toBeLessThan(0.08);
  }, 120000);
});
