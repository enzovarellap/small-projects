import { describe, expect, it } from 'vitest';
import type { World } from '../core/types';
import { CALENDAR, decisions, hireStaff, nextBudget, programRules, staffSlots } from '../program';
import { redshirtOf } from '../players';
import { bestMove, makeMove, offerScholarship, addToBoard, statusOf, TAGS, classOutlook } from '../recruiting';
import { advance, answer, gameToCall, hallPoints, liveGame, newWorld, openGame, redshirtPicks, setRedshirt, staffCuts, trophies } from './index';
const fresh = (seed: number, teamId = 2) => { const w = newWorld({ seed, teamId, first: 'Ann', last: 'Bell', archetype: 'Recruiter' }); w.autoRecruit = true; w.autoPractice = true; return w; };
const until = (w: World, f: (w: World) => boolean) => { for (let i = 0; i < 80 && !f(w); i++) { const e = advance(w); if (e) throw Error(`${w.year} ${w.phase}: ${e}`); } if (!f(w)) throw Error('never got there'); };
const copy = (w: World) => JSON.parse(JSON.stringify(w)) as World;
describe('game day', () => {
  it('ends with the score you watched, survives a reload and clears itself', () => {
    const w = fresh(51); until(w, (x) => x.phase === 'regular' && !!gameToCall(x)); const other = copy(w); expect(openGame(w)).toBeNull(); const started = JSON.stringify(w); expect(openGame(w)).toBeNull(); expect(JSON.stringify(w)).toBe(started);
    for (let i = 0; i < 12; i++) { const l = liveGame(w)!; if (!l.ask) break; expect(liveGame(copy(w))).toEqual(l); answer(w, i % l.ask.options.length); }
    const l = liveGame(w)!; expect(l.ask).toBeNull(); const again = copy(w); advance(w); advance(again); expect(JSON.stringify(again)).toBe(JSON.stringify(w)); const g = w.schedule.find((x) => x.id === l.game.id)!; expect([g.hs, g.as]).toEqual([l.home, l.away]); expect(w.live).toBeUndefined();
    expect(answer(w, 0)).toMatch(/no game/); expect(advance(other)).toBeNull(); expect(other.schedule.find((x) => x.id === g.id)!.played).toBe(true);
  });
});
describe('redshirts', () => {
  const w = fresh(52); let senior = 0, held = 0;
  it('holds a player to four games and gives the year back, a senior too', () => {
    const t = w.teams[2]!, ps = Object.values(w.players).filter((p) => p.teamId === 2); senior = ps.filter((p) => p.year === 3 && !p.redshirt).sort((a, b) => a.ovr - b.ovr)[0]!.id; held = ps.filter((p) => p.year === 1 && !p.redshirt && t.depth[p.pos][0] === p.id)[0]?.id ?? 0;
    const picks = redshirtPicks(w); expect(picks.length).toBeGreaterThan(3); for (const p of picks) { expect(p.year).toBe(0); expect(setRedshirt(w, p.id, true)).toBeNull(); expect(redshirtOf(p)).toBe('plan'); } expect(redshirtPicks(w)).toHaveLength(0);
    expect(setRedshirt(w, senior, true)).toBeNull(); if (held) setRedshirt(w, held, true); staffCuts(w); until(w, (x) => x.phase === 'recap');
    for (const p of picks) if (w.players[p.id]) expect(w.players[p.id]!.stats.gp ?? 0).toBeLessThanOrEqual(4); if (held) expect(w.players[held]!.stats.gp).toBeLessThanOrEqual(4);
    const played = Object.values(w.players).find((p) => p.teamId === 2 && !p.redshirt && (p.stats.gp ?? 0) > 4)!; expect(redshirtOf(played)).toBe('burned'); expect(setRedshirt(w, played.id, true)).toMatch(/already played/);
  }, 60000);
  it('the senior comes back once', () => { advance(w); expect(w.leavers.some((l) => l.playerId === senior && /Graduated|NFL/.test(l.reason))).toBe(false); until(w, (x) => x.phase === 'preseason'); const p = w.players[senior]; if (p?.teamId === 2) { expect(p.year).toBe(3); expect(redshirtOf(p)).toBe('used'); expect(setRedshirt(w, senior, true)).toMatch(/already used/); } }, 60000);
});
describe('trophies and the hall', () => {
  it('fills over the years, once each, and survives an old save', () => {
    const top = [...fresh(53).teams].sort((a, b) => b.ovr - a.ovr)[0]!.id, w = fresh(53, top); for (let y = 0; y < 3; y++) { until(w, (x) => x.phase === 'recap' && x.year === 2026 + y); if (w.fired) break; until(w, (x) => x.phase === 'preseason'); }
    const list = trophies(w); expect(list.length).toBeGreaterThan(0); expect(new Set(list.map((x) => `${x.year}${x.kind}${x.name}${x.line}`)).size).toBe(list.length); const hall = w.hall ?? []; expect(hall.length).toBeGreaterThan(0); expect(hall.length).toBeLessThanOrEqual(9);
    for (const h of hall) { expect(h.points).toBeGreaterThanOrEqual(28); expect(h.stats.gp).toBeGreaterThan(0); } expect(new Set(hall.map((h) => h.playerId)).size).toBe(hall.length);
    for (const a of w.archive) if (a.champion === top) expect(list.filter((x) => x.year === a.year && x.kind === 'natty')).toHaveLength(1);
    const old = copy(w); delete old.trophies; delete old.hall; expect(() => trophies(old)).not.toThrow(); expect(advance(old)).toBeNull(); expect(hallPoints(Object.values(w.players)[0]!)).toBeGreaterThanOrEqual(0);
  }, 90000);
});
describe('recruiting tells you where you stand', () => {
  it('has a status for every prospect, a next move, and reports every loss with a reason', () => {
    const w = fresh(54); w.autoRecruit = false; const near = Object.values(w.recruiting.recruits).sort((a, b) => (b.influence[2] ?? 0) - (a.influence[2] ?? 0)).slice(0, 12); for (const r of near) expect(addToBoard(w, 2, r.id)).toBeNull(); advance(w); let seen = 0;
    for (const r of near) { const m = bestMove(w, 2, r); expect(m).not.toBeNull(); expect(m!.action).toBe('offer'); expect(offerScholarship(w, 2, r.id)).toBeNull(); const n = bestMove(w, 2, r); if (n && n.action !== 'offer') { expect(n.gain).toBeGreaterThan(0); expect(makeMove(w, 2, r.id)).toBeNull(); expect(bestMove(w, 2, r)).toBeNull(); } }
    for (let i = 0; i < 12; i++) { const on = Object.keys(w.recruiting.boards[2]!).map(Number), was = new Map(on.map((id) => [id, w.recruiting.recruits[id]!.committedTo])); advance(w); const t = w.recruiting.trail!; seen += t.length; expect(t.length).toBeLessThanOrEqual(on.length);
      for (const id of on) { const r = w.recruiting.recruits[id]!; if (r.committedTo !== null && r.committedTo !== was.get(id)) expect(t.find((x) => x.id === id)?.kind).toMatch(r.committedTo === 2 ? /won|verbal/ : /lost/); } for (const x of t) expect(x.text.length).toBeGreaterThan(12); }
    expect(seen).toBeGreaterThan(3); for (const r of Object.values(w.recruiting.recruits)) expect(TAGS).toContain(statusOf(w, 2, r).tag); const o = classOutlook(w, 2); expect(o.list.length).toBe(o.me.commits); if (o.above) expect(o.short).toBeGreaterThanOrEqual(0);
  }, 60000);
});
describe('the blueprint', () => {
  it('lists what is open now and drops it once done', () => {
    const w = fresh(55), t = w.teams[2]!; t.staff = []; expect(decisions(w).find((d) => d.key === 'staff')?.urgent).toBe(true); for (const s of ['recruiting', 'analyst', 'trainer', 'medical', 'agent'].slice(0, staffSlots(t))) hireStaff(w, 2, s, 1); expect(decisions(w).some((d) => d.key === 'staff')).toBe(false);
    until(w, (x) => x.phase === 'recap'); const k = decisions(w).map((d) => d.key); expect(k).toContain('nil'); if (t.facility < 5) expect(k).toContain('build'); const n = nextBudget(w); expect(n.free).toBe(n.income - n.upkeep - n.staff); expect(CALENDAR.filter((c) => c.phases.includes('recap')).length).toBeGreaterThan(2); expect(programRules(w)).toHaveLength(4);
  }, 60000);
});
