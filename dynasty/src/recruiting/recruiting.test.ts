import { beforeEach, describe, expect, it } from 'vitest';
import type { Player, Recruit, World } from '../core/types';
import type { Rng } from '../core/rng';
import * as R from './index';
import { NO_MODS, fixture, playWeek } from './fixture';

let w: World, rng: Rng;
const U = 2; // Alabama
const all = () => Object.values(w.recruiting.recruits);
const target = (stage: Recruit['stage'] = 'open') => { const r = all().find((x) => x.top.includes(U) && x.player.stars === 3 && R.dealbreakerOk(w, U, x))!; r.stage = stage; return r; };
beforeEach(() => { ({ w, rng } = fixture()); R.startClass(w, rng); });

describe('user actions', () => {
  it('preseason is scouting only', () => {
    const r = target(); expect(R.addToBoard(w, U, r.id)).toBeNull();
    expect(R.offerScholarship(w, U, r.id)).toMatch(/Week 0/); expect(R.toggleAction(w, U, r.id, 'dm')).toMatch(/scouting/);
    const before = R.hoursLeft(w, U); expect(R.scout(w, U, r.id)).toBeNull(); expect(R.hoursLeft(w, U)).toBe(before - 10);
    const [lo, hi] = R.scoutView(r).ovrRange; expect(R.scoutView(r).dev).toBeNull(); expect(lo).toBeLessThanOrEqual(r.player.ovr); expect(hi).toBeGreaterThanOrEqual(r.player.ovr);
    for (let i = 0; i < 3; i++) R.scout(w, U, r.id);
    expect(R.scoutView(r).ovr).toBe(r.player.ovr); expect(R.scout(w, U, r.id)).toMatch(/fully scouted/);
  });
  it('caps, locks and budgets refuse with a reason', () => {
    w.phase = 'regular'; const r = target(), s = w.teams[U]!;
    expect(R.toggleAction(w, U, r.id, 'dm')).toMatch(/board/); R.addToBoard(w, U, r.id); expect(R.addToBoard(w, U, r.id)).toMatch(/already/);
    expect(R.toggleAction(w, U, r.id, 'hard')).toMatch(/Top 5/); expect(R.canVisit(w, U, r.id)).toMatch(/Top 5/);
    expect(R.toggleAction(w, U, r.id, 'house')).toBeNull(); expect(R.toggleAction(w, U, r.id, 'dm')).toMatch(/50 hours/);
    const dp = s.dp; r.nilExpected = 100;
    expect(R.setNil(w, U, r.id, 100)).toBeNull(); expect(s.dp).toBe(dp - 100); expect(R.setNil(w, U, r.id, 9999)).toMatch(/most/);
    s.dp = 0; expect(R.setNil(w, U, r.id, 101)).toMatch(/no Dynasty Points/); s.dp = dp - 100;
    R.removeFromBoard(w, U, r.id); expect(s.dp).toBe(dp); expect(s.dpSpent.recruitNil).toBe(0);
    for (const x of all().filter((x) => x.id !== r.id).slice(-35)) expect(R.addToBoard(w, U, x.id)).toBeNull();
    expect(R.addToBoard(w, U, r.id)).toMatch(/full/);
    r.stage = 'committed'; r.committedTo = 5; expect(R.addToBoard(w, U, r.id)).toMatch(/another school/);
    expect(R.addToBoard(w, U, -5)).toMatch(/no longer/); expect(R.setNil(w, U, r.id, NaN)).not.toBeNull();
  });
  it('weekly hours cannot be overspent', () => {
    w.phase = 'regular'; let refused = 0;
    for (const r of all().filter((x) => x.top.includes(U)).slice(0, 35)) { R.addToBoard(w, U, r.id); if (R.toggleAction(w, U, r.id, 'house')) refused++; }
    expect(refused).toBeGreaterThan(5); expect(R.hoursLeft(w, U)).toBeGreaterThanOrEqual(0);
  });
  it('a visit needs a home game and pays off after a win', () => {
    w.phase = 'regular'; const r = target('top5'); R.addToBoard(w, U, r.id); R.offerScholarship(w, U, r.id);
    const g = w.schedule.find((x) => x.home === U)!, off = [...Array(14).keys()].find((k) => !w.schedule.some((x) => x.home === U && x.week === k))!;
    expect(R.scheduleVisit(w, U, r.id, off)).toMatch(/no home game/); expect(R.scheduleVisit(w, U, r.id, g.week)).toBeNull();
    expect(R.scheduleVisit(w, U, r.id, g.week)).toMatch(/already/);
    w.week = g.week; playWeek(w, rng); g.hs = 31; g.as = 10; r.influence[U] = 40; R.recruitingWeek(w, rng);
    expect(r.visits[0]!.delta).toBeGreaterThan(18); expect(r.influence[U]!).toBeGreaterThan(55);
  });
});

describe('influence', () => {
  it('ideal pitch, better grades and more NIL all pull harder', () => {
    w.phase = 'regular'; const r = target('top5'); r.nilExpected = 100;
    const g = (pitch: string, nil = 0) => R.weeklyGain(w, U, r, { ...R.emptyPlan(), actions: ['hard'], pitch, nil, scholarship: nil > 0 });
    const worst = R.PITCHES.reduce((a, b) => (g(a.key) < g(b.key) ? a : b)).key;
    expect(g(r.pitch)).toBeGreaterThan(g(worst) * 2);
    const e = R.nilExpectedFor(w, U, r); expect(g(r.pitch, e * 2)).toBeGreaterThan(g(r.pitch, e) + 8); expect(g(r.pitch, e)).toBeGreaterThan(g(r.pitch, 1));
    const a = g(r.pitch); for (const m of r.player.motivations) w.teams[U]!.grades[m] = 5; const low = g(r.pitch); expect(low).toBeLessThan(a);
    expect([R.sellPower(50), R.sellPower(70), R.sellPower(90)]).toEqual([9, 14, 20]); expect(R.nilInfluence(200, 100)).toBe(11); expect(R.nilInfluence(110, 100)).toBeCloseTo(1.1);
  });
  it('a broken dealbreaker blocks the commitment', () => {
    w.phase = 'regular'; const r = target('top3'); r.player.dealbreaker = { key: 'coachPrestige', min: 101 }; r.top = [U]; r.influence = { [U]: 100 };
    w.recruiting.boards[U]![r.id] = { ...R.emptyPlan(), scholarship: true };
    R.recruitingWeek(w, rng); expect(r.stage).toBe('top3'); expect(r.influence[U]).toBeLessThanOrEqual(R.DEALBREAKER_CAP);
  });
  it('a rival that passes the verbal leader flips him, a hard commit is final', () => {
    w.phase = 'regular'; const r = target('verbal'), rival = 100; r.player.dealbreaker = null; r.committedTo = U; r.top = [U, rival]; r.influence = { [U]: 50, [rival]: 80 };
    w.recruiting.boards[U]![r.id] = { ...R.emptyPlan(), scholarship: true }; w.recruiting.boards[rival]![r.id] = { ...R.emptyPlan(), scholarship: true };
    R.recruitingWeek(w, rng); expect(r.stage).toBe('top3'); expect(r.committedTo).toBeNull();
    r.stage = 'verbal'; r.committedTo = U; r.influence = { [U]: 99.9, [rival]: 20 }; w.recruiting.boards[U]![r.id]!.actions = ['house'];
    R.recruitingWeek(w, rng); expect(r.stage).toBe('committed'); expect(w.recruiting.boards[rival]![r.id]).toBeUndefined();
    R.recruitingWeek(w, rng); expect(r.committedTo).toBe(U);
  });
});

const rank = (v: number[]) => { const o = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]), r: number[] = []; o.forEach(([, i], k) => { r[i] = k; }); return r; };
const spearman = (a: number[], b: number[]) => { const x = rank(a), y = rank(b), n = a.length; return 1 - (6 * x.reduce((s, v, i) => s + (v - y[i]!) ** 2, 0)) / (n * (n * n - 1)); };

describe('a full year', () => {
  it('runs 138 staffs from week 0 to signing day inside every rule', () => {
    const times: number[] = [], final = new Map<number, number>(); let verbals = 0, flips = 0;
    const step = () => {
      playWeek(w, rng); const was = new Map(all().filter((r) => r.stage === 'verbal').map((r) => [r.id, r]));
      const t0 = performance.now(); R.cpuBoards(w, rng, { autoUser: true });
      for (const t of w.teams) {
        const b = w.recruiting.boards[t.id]!, ids = Object.keys(b).map(Number); expect(ids.length).toBeLessThanOrEqual(R.BOARD_MAX); expect(R.hoursLeft(w, t.id)).toBeGreaterThanOrEqual(0); expect(t.dp).toBeGreaterThanOrEqual(0);
        let nil = 0; for (const id of ids) { expect(R.actionHours(b[id]!)).toBeLessThanOrEqual(R.RECRUIT_CAP); nil += b[id]!.nil; } expect(t.dpSpent.recruitNil).toBeGreaterThanOrEqual(nil);
      }
      R.recruitingWeek(w, rng); times.push(performance.now() - t0);
      for (const [, r] of was) { verbals++; if (r.committedTo === null) flips++; }
      for (const r of all()) { if (final.has(r.id)) expect(r.committedTo).toBe(final.get(r.id)); else if (r.stage === 'committed') final.set(r.id, r.committedTo!); }
    };
    w.phase = 'regular'; for (w.week = 0; w.week < 14; w.week++) step();
    w.phase = 'ccg'; step(); w.week++; w.phase = 'bowls'; step();
    const done = (s: number) => { const l = all().filter((r) => r.player.stars === s); return l.filter((r) => r.stage === 'committed' || r.stage === 'verbal').length / l.length; };
    const early = [1, 2, 3, 4, 5].map(done);
    for (let i = 1; i < 4; i++) { w.week++; step(); }
    // the year turns: seniors leave, some transfer
    for (const k in w.players) if (w.players[k]!.year === 3) delete w.players[k];
    const movers = Object.values(w.players).filter(() => rng.chance(0.18)) as Player[]; movers.forEach((p, i) => { if (i % 9 === 0) p.ovr = 84; });
    w.phase = 'portal'; R.openPortal(w, movers, rng); for (w.step = 0; w.step < 4; w.step++) step();
    const inPortal = all().filter((r) => r.kind === 'transfer'), moved = inPortal.filter((r) => r.stage === 'committed').length / inPortal.length;
    w.phase = 'signing'; const before = all().filter((r) => r.stage === 'committed' || r.stage === 'verbal').length;
    const signed = R.signClass(w, rng);
    console.log({ early, moved, before, signed: signed.length, transfers: inPortal.length, verbals, flips, ms: Math.round(times.reduce((a, b) => a + b) / times.length), max: Math.round(Math.max(...times)), dpLeft: Math.round(w.teams.reduce((s, t) => s + t.dp / t.dpBudget, 0) / 138 * 100) });
    expect(new Set(signed.map((p) => p.id)).size).toBe(signed.length);
    const size = w.teams.map(() => 0); for (const p of Object.values(w.players)) size[p.teamId]!++;
    expect(Math.max(...size)).toBeLessThanOrEqual(85); expect(Math.min(...size)).toBeGreaterThanOrEqual(80);
    const qb = w.teams.map(() => 0); for (const p of Object.values(w.players)) if (p.pos === 'QB') qb[p.teamId]!++; expect(Math.min(...qb)).toBeGreaterThanOrEqual(2);
    const cls = R.classRankings(w), rho = spearman(w.teams.map((t) => t.prestige), w.teams.map((t) => -cls.find((c) => c.teamId === t.id)!.rank));
    const small = w.teams.filter((t) => t.prestige < 50).reduce((s, t) => s + cls.find((c) => c.teamId === t.id)!.stars[3], 0);
    console.log({ rho, small4: small, top: cls.slice(0, 8).map((c) => [c.teamId, c.points, c.commits, c.stars.join('/')]) });
    expect(rho).toBeGreaterThan(0.7); expect(small).toBeGreaterThan(0);
    expect(early[4]).toBeGreaterThan(0.75); expect(before / signed.length).toBeGreaterThan(0.6); expect(flips).toBeGreaterThan(0); expect(flips / verbals).toBeLessThan(0.1);
    expect(times.reduce((a, b) => a + b) / times.length).toBeLessThan(400);
    expect(JSON.parse(JSON.stringify(w.recruiting))).toEqual(w.recruiting);
  });
  it('mods reach the numbers', () => {
    w.phase = 'regular'; const base = R.weeklyHours(w, U); const d = R.deps(); R.setRecruitingDeps({ ...d, modsFor: () => ({ ...NO_MODS, recruitHours: 100, visitsPerWeek: 4, nilDiscount: 20 }) });
    expect(R.weeklyHours(w, U)).toBe(base + 100); expect(R.visitsAllowed(w, U)).toBe(8);
  });
});
