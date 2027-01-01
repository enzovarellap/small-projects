import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { POSITIONS, type Recruit, type World } from '../core/types';
import * as P from '../program';
import * as R from '../recruiting';
import * as W from './index';
const U = 60, fresh = (seed: number, teamId = U) => { const w = W.newWorld({ seed, teamId, first: 'Ann', last: 'Bell', archetype: 'Recruiter' }); w.autoPractice = true; return w; };
const step = (w: World) => { const e = W.advance(w); if (e) throw Error(e); };
const back = (w: World, r: Recruit) => { expect(R.removeFromBoard(w, U, r.id)).toBeNull(); expect(R.addToBoard(w, U, r.id)).toBeNull(); };

describe('things a player could try to get for free', () => {
  it('money pulled back takes the influence it bought, by either door, but a slip in the same week is free', () => {
    const w = fresh(5); step(w); const pick = Object.values(w.recruiting.recruits).filter((r) => r.nilExpected >= 10 && r.nilExpected <= 40 && r.top.includes(U) && R.dealbreakerOk(w, U, r)).slice(0, 8);
    for (const r of pick) { R.addToBoard(w, U, r.id); const was = r.influence[U], dp = w.teams[U]!.dp, n = R.nilExpectedFor(w, U, r) * 2; expect(R.setNil(w, U, r.id, n)).toBeNull(); expect(R.setNil(w, U, r.id, 0)).toBeNull(); expect(r.influence[U]).toBe(was); expect(w.teams[U]!.dp).toBe(dp); expect(R.setNil(w, U, r.id, n)).toBeNull(); }
    step(w); step(w); const left = pick.filter((r) => r.stage !== 'committed' && (r.influence[U] ?? 0) > 20 && R.planOf(w, U, r.id)); expect(left.length).toBeGreaterThan(3);
    left.forEach((r, i) => { const was = r.influence[U]!; if (i % 2) back(w, r); else expect(R.setNil(w, U, r.id, 0)).toBeNull(); expect(r.influence[U]).toBeLessThanOrEqual(Math.max(0, was - 40)); });
  });
  it('a prospect answers a first offer once: dropping him and asking again is no new roll', () => {
    const w = fresh(6); step(w); const r = Object.values(w.recruiting.recruits).find((x) => x.stage === 'open' && x.top.includes(U) && R.dealbreakerOk(w, U, x))!; R.addToBoard(w, U, r.id); expect(R.offerScholarship(w, U, r.id)).toBeNull(); expect(R.planOf(w, U, r.id)!.fresh).toBe(true); back(w, r); expect(R.offerScholarship(w, U, r.id)).toBeNull(); expect(R.planOf(w, U, r.id)!.fresh).toBe(false);
  });
  it('the numbers on screen do not change with wishes the coach has not uncovered', () => {
    const w = fresh(7); step(w); const r = Object.values(w.recruiting.recruits).find((x) => x.top.includes(U) && R.dealbreakerOk(w, U, x))!; R.addToBoard(w, U, r.id); r.stage = 'top5'; r.knownMotivations = 1; const all = R.PITCHES.map((p) => R.previewGain(w, U, r, { ...R.emptyPlan(), actions: ['hard'], pitch: p.key }));
    const [a] = r.player.motivations; r.player.motivations = [a, ...(['campusLifestyle', 'academicPrestige', 'programTradition'] as const).filter((m) => m !== a).slice(0, 2)] as typeof r.player.motivations; expect(R.PITCHES.map((p) => R.previewGain(w, U, r, { ...R.emptyPlan(), actions: ['hard'], pitch: p.key }))).toEqual(all);
  });
});

describe('the money menu', () => {
  it('climbs from little influence to a lot, marks what he expects, and sends offer and money together or not at all', () => {
    const w = fresh(8); step(w); const pool = Object.values(w.recruiting.recruits).filter((r) => r.stage === 'open' && r.top.includes(U)), paid = pool.find((r) => R.nilExpectedFor(w, U, r) >= 10)!, free = pool.find((r) => R.nilExpectedFor(w, U, r) === 0)!;
    for (const r of [paid, free, pool.find((x) => [1, 2, 3].includes(R.nilExpectedFor(w, U, x))) ?? paid]) { R.addToBoard(w, U, r.id); const m = R.moneyTiers(w, U, r), e = R.nilExpectedFor(w, U, r); expect(m.length).toBeGreaterThan(2); expect(m.filter((x) => x.expected)).toHaveLength(1); expect(m.find((x) => x.expected)!.gain).toBeCloseTo(0); for (let i = 1; i < m.length; i++) { expect(m[i]!.n).toBeGreaterThan(m[i - 1]!.n); expect(m[i]!.gain).toBeGreaterThan(m[i - 1]!.gain); } if (e) expect(m[0]!.gain).toBeLessThan(0); }
    const top = R.moneyTiers(w, U, paid).at(-1)!, t = w.teams[U]!, was = t.dp; t.dp = 1; expect(R.moneyTiers(w, U, paid).at(-1)!.no).toMatch(/money/); expect(R.offerWith(w, U, paid.id, top.n)).toMatch(/money/); expect(R.planOf(w, U, paid.id)!.scholarship).toBe(false); t.dp = was;
    expect(R.offerWith(w, U, paid.id, top.n)).toBeNull(); expect(R.planOf(w, U, paid.id)).toMatchObject({ scholarship: true, nil: top.n }); expect(t.dp).toBe(was - top.n); expect(R.hoursLeft(w, U)).toBe(R.weeklyHours(w, U) - R.SCHOLARSHIP_HOURS);
    for (const r of pool.slice(0, 40)) if (!R.planOf(w, U, r.id)) { R.addToBoard(w, U, r.id); for (const x of R.moneyTiers(w, U, r)) if (!x.no) expect(R.setNil(w, U, r.id, x.n)).toBeNull(); R.removeFromBoard(w, U, r.id); }
  });
});

describe('a season of random taps', () => {
  it('never breaks the world, overspends or leaves a ghost in the lineup', () => {
    const w = fresh(9), r = Rng.fromSeed(77), t = () => w.userTeam, mine = () => Object.values(w.players).filter((p) => p.teamId === t()), all = () => Object.values(w.recruiting.recruits), on = () => { const b = Object.keys(w.recruiting.boards[t()] ?? {}).map(Number); return b.length ? r.pick(b) : -1; };
    const taps: (() => unknown)[] = [() => R.addToBoard(w, t(), r.pick(all()).id), () => R.addToBoard(w, t(), r.pick(all()).id), () => r.chance(0.2) && R.removeFromBoard(w, t(), on()), () => R.toggleAction(w, t(), on(), r.pick(['social', 'dm', 'friends', 'house', 'soft', 'hard', 'sway'] as const)), () => R.offerScholarship(w, t(), on()), () => R.setNil(w, t(), on(), r.int(-5, 200)), () => R.scheduleVisit(w, t(), on(), r.int(0, 14)), () => R.scout(w, t(), on()), () => R.makeMove(w, t(), on()),
      () => P.hireStaff(w, t(), r.pick(P.STAFF).type, r.int(1, 4) as 1), () => P.fireStaff(w, t(), r.pick(P.STAFF).type), () => P.buyEquipment(w, t(), r.pick(P.EQUIPMENT).key), () => P.requestFacility(w, t(), r.int(-1, 1) as 0), () => P.setRosterNil(w, r.pick(mine()).id, r.int(0, 100)), () => P.expressInterest(w, r.int(0, 137)), () => w.jobOffers.length && r.chance(0.05) && P.takeJob(w, r.pick(w.jobOffers).teamId, W.rngOf(w)), () => w.leavers.length && P.persuade(w, r.pick(w.leavers).playerId, W.rngOf(w), r.int(0, 50)),
      () => W.moveTo(w, r.pick(mine()).id, r.pick(POSITIONS)), () => W.setRedshirt(w, r.pick(mine()).id, r.chance(0.6)), () => w.phase === 'preseason' && r.chance(0.2) && P.releasePlayer(w, r.pick(mine()).id), () => P.setFocus(w, r.pick(['TX', 'CA', 'FL', 'OH']), r.chance(0.5)), () => r.chance(0.2) && W.openGame(w), () => w.live && W.liveGame(w)?.ask && W.answer(w, r.int(-1, 2))];
    for (let i = 0; i < 32; i++) {
      for (let k = 0; k < 30; k++) { r.pick(taps)(); if (w.teams[t()]!.dp < 0) throw Error(`over budget in ${w.phase}`); }
      if (W.overLimit(w)) W.staffCuts(w); const e = W.advance(w); if (e && w.fired) expect(P.takeJob(w, w.jobOffers[0]!.teamId, W.rngOf(w))).toBeNull(); else expect(e).toBeNull();
      for (const x of w.teams) for (const pos of POSITIONS) for (const id of x.depth[pos]) if (w.players[id]?.teamId !== x.id) throw Error(`ghost at ${pos} in ${w.phase}`);
      if (R.isOpenSeason(w)) expect(R.hoursLeft(w, t())).toBeGreaterThanOrEqual(0);
    }
    expect(JSON.stringify(JSON.parse(JSON.stringify(w)))).toBe(JSON.stringify(w)); expect(w.year).toBe(2027);
  }, 200000);
});
