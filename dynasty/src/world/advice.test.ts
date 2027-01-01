import { describe, expect, it } from 'vitest';
import type { Motivation, Player, World } from '../core/types';
import { gradeFloor, gradeStep, letter, meets } from '../core/util';
import { DEAL_KEYS, dealPath, dealRows, FOCUS_MAX, gradeFor, growPipelines, playingTimeAhead, pipelines, refreshGrades, setFocus } from '../program';
import { addToBoard, applyTip, chanceOf, dealbreakerOk, hoursLeft, pipelineLevel, setWeek, startingInfluence, targets, tipFor, tips, type Chance } from '../recruiting';
import { advance, newWorld } from './index';
const fresh = (seed: number, teamId = 2, pipeline?: string) => { const w = newWorld({ seed, teamId, first: 'Ann', last: 'Bell', archetype: 'Recruiter', ...(pipeline ? { pipeline } : {}) }); w.autoPractice = true; return w; };
const step = (w: World) => { const e = advance(w); if (e) throw Error(e); };

describe('dealbreakers', () => {
  it('a letter is enough: same letter, same answer', () => {
    for (let a = 0; a <= 100; a += 0.5) for (let b = 0; b <= 100; b += 7.3) { expect(meets(a, b)).toBe(gradeStep(a) >= gradeStep(b)); if (letter(a) === letter(b)) expect(meets(a, b)).toBe(true); }
    for (let v = 0; v <= 100; v += 0.5) { expect(letter(gradeFloor(v))).toBe(letter(v)); expect(meets(gradeFloor(v), v)).toBe(true); if (gradeStep(v)) expect(meets(gradeFloor(v) - 0.01, v)).toBe(false); }
  });
  it('the fix it names really closes the gap', () => {
    const w = fresh(71), t = w.teams[2]!, ps = Object.values(w.players).filter((p) => p.teamId === 2), one = (pos: Player['pos']) => ps.find((p) => p.pos === pos)!;
    const num = (s: string) => +/(\d+)/.exec(s)![1]!, last = (s: string) => +s.match(/\d+/g)!.at(-1)!;
    const path = (p: Player, key: Motivation) => dealPath(w, key, 62, p);
    t.grades.proPotential = 30; { const x = path(one('C'), 'proPotential'); expect(x.ok).toBe(false); expect(meets(30 + num(x.how) * 2.3, 62)).toBe(true); expect(meets(30 + (num(x.how) - 1) * 2.3, 62)).toBe(false); }
    t.def = 74; { const p = one('C'), q = one('MLB'), x = path(q, 'playingStyle'); expect(x.ok).toBe(false); t.def = last(x.how); expect(meets(gradeFor(w, 2, q, 'playingStyle'), 62)).toBe(true); expect(dealPath(w, 'playingStyle', 5, p).ok).toBe(true); }
    t.strategy.passLean = 40; t.off = 78; { const q = one('WR'), x = path(q, 'playingStyle'); if (!x.ok) { expect(x.how).toMatch(/Throw more/); t.strategy.passLean = num(x.how); expect(meets(gradeFor(w, 2, q, 'playingStyle'), 62)).toBe(true); } }
    { const q = ps.filter((p) => p.pos === 'WR').sort((a, b) => a.ovr - b.ovr)[0]!, x = path(q, 'playingTime'); expect(playingTimeAhead(w, 2, q)).toBeGreaterThan(2); expect(x.ok).toBe(false); t.depth.WR = t.depth.WR.filter((i) => i === q.id || t.depth.WR.indexOf(i) >= num(x.how)); expect(meets(gradeFor(w, 2, q, 'playingTime'), 62)).toBe(true); }
    t.rank = null; t.ovr = 79; refreshGrades(w); { const q = one('C'), have = t.grades.championshipContender, x = dealPath(w, 'championshipContender', have + 12, q); expect(x.ok).toBe(false); t.rank = num(x.how); refreshGrades(w); expect(meets(t.grades.championshipContender, have + 12)).toBe(true); }
    expect(path(one('C'), 'conferencePrestige').can || path(one('C'), 'conferencePrestige').ok).toBe(path(one('C'), 'conferencePrestige').ok);
  });
  it('the page counts exactly the people who miss out', () => {
    const w = fresh(72), rows = dealRows(w); expect(rows.map((r) => r.key).sort()).toEqual([...DEAL_KEYS].sort());
    const ps = Object.values(w.players).filter((p) => p.teamId === 2 && p.year < 3 && p.dealbreaker), miss = ps.filter((p) => !meets(gradeFor(w, 2, p, p.dealbreaker!.key), p.dealbreaker!.min)); expect(rows.reduce((s, r) => s + r.roster.length, 0)).toBe(miss.length); expect(rows.reduce((s, r) => s + r.care, 0)).toBe(ps.length);
    for (const r of rows) { expect(!!r.path).toBe(r.roster.length + r.board.length > 0); if (r.path) expect(r.path.how).not.toMatch(/NaN|undefined|Infinity| 0 more/); }
  });
});

describe('recommendations', () => {
  it('never uses a hidden rating: two worlds that look the same get the same names', () => {
    const a = fresh(73), b = fresh(73); for (const r of Object.values(b.recruiting.recruits)) { if (r.kind === 'transfer') continue; r.gem = r.gem === 1 ? -1 : 1; r.player.dev = 3; }
    expect(targets(b, 2, 20).map((x) => x.r.id)).toEqual(targets(a, 2, 20).map((x) => x.r.id)); const t = targets(a, 2, 20); expect(t.length).toBeGreaterThan(10); for (const x of t) { expect(dealbreakerOk(a, 2, x.r)).toBe(true); expect(x.why.length).toBeGreaterThan(0); }
  });
  it('sets a full week inside the limits, twice changes nothing, and the odds mean something', () => {
    const got: Record<Chance, [number, number]> = { 'Good shot': [0, 0], 'Toss-up': [0, 0], 'Long shot': [0, 0] }; let signed = 0;
    for (const [seed, team] of [[74, 2], [75, 40]] as const) {
      const w = fresh(seed, team), seen = new Map<number, Chance>(); setWeek(w, team);
      for (let i = 0; i < 40 && w.phase !== 'recap'; i++) {
        for (const id of Object.keys(w.recruiting.boards[team]!).map(Number)) { const r = w.recruiting.recruits[id]!; if (!seen.has(r.id)) seen.set(r.id, chanceOf(w, team, r)); }
        step(w); if ((w.phase as string) === 'recap') break; const d = setWeek(w, team); expect(hoursLeft(w, team)).toBeGreaterThanOrEqual(0); expect(w.teams[team]!.dp).toBeGreaterThanOrEqual(0); if (i < 3) { expect(d.moves).toBeGreaterThan(0); const again = setWeek(w, team); expect(again.moves).toBe(0); }
      }
      for (const [id, c] of seen) { got[c][1]++; if (w.recruiting.recruits[id]?.committedTo === team) { got[c][0]++; signed++; } }
    }
    const rate = (c: Chance) => got[c][0] / Math.max(1, got[c][1]); console.info('odds', JSON.stringify(got)); expect(signed).toBeGreaterThan(20); expect(rate('Toss-up')).toBeGreaterThan(rate('Long shot') * 2); if (got['Good shot'][1] >= 8) expect(rate('Good shot')).toBeGreaterThan(rate('Toss-up'));
  }, 120000);
  it('every tip can be done', () => {
    const w = fresh(76); for (const x of targets(w, 2, 12)) addToBoard(w, 2, x.r.id); let did = 0; for (let i = 0; i < 6; i++) { const l = tips(w, 2); did += l.length; for (const x of l) { const now = tipFor(w, 2, x.r); if (now) { const e = applyTip(w, 2, now); if (e) expect(e).toMatch(/hours|money|full/i); } } step(w); } expect(did).toBeGreaterThan(30);
  }, 60000);
});

describe('pipelines', () => {
  it('a focus lifts the state at once, three at most, and only the preseason takes one off', () => {
    const w = fresh(77, 2, 'TX'), t = w.teams[2]!; expect(t.focus).toEqual(['TX']); const plain = fresh(77), base = plain.teams[2]!.pipelines.TX ?? 0; expect(t.pipelines.TX).toBe(base + 1);
    const r = Object.values(w.recruiting.recruits).find((x) => x.player.state === 'CA')!, lv = pipelineLevel(t, r.player), inf = startingInfluence(w, 2, r); expect(setFocus(w, 'CA', true)).toBeNull(); expect(pipelineLevel(t, r.player)).toBe(Math.min(5, lv + 1)); expect(startingInfluence(w, 2, r)).toBeGreaterThanOrEqual(inf);
    expect(setFocus(w, 'FL', true)).toBeNull(); expect(t.focus).toHaveLength(FOCUS_MAX); expect(setFocus(w, 'GA', true)).toMatch(/Take one off/); expect(setFocus(w, 'ZZ', true)).toMatch(/Unknown/); w.phase = 'regular'; expect(setFocus(w, 'CA', false)).toMatch(/preseason/); w.phase = 'preseason'; expect(setFocus(w, 'CA', false)).toBeNull(); expect(pipelines(w).filter((x) => x.focus).map((x) => x.code).sort()).toEqual(['FL', 'TX']); expect(pipelines(w)).toHaveLength(50);
  });
  it('signing day moves them by who signed', () => {
    const w = fresh(78, 2), t = w.teams[2]!; t.pipelines = { ID: 4, TX: 1, CA: 2, OR: 3, FL: 5 }; t.focus = ['TX']; const p = (state: string) => ({ teamId: 2, state }) as Player;
    const out = growPipelines(w, [p('TX'), p('TX'), p('FL'), p('FL'), p('FL'), p('FL'), p('CA'), ...[1, 2, 3, 4].map(() => p('UT'))]); expect(t.pipelines).toEqual({ ID: 4, TX: 2, CA: 2, OR: 2, FL: 5, UT: 1 }); expect(out.map((x) => x.code).sort()).toEqual(['OR', 'TX', 'UT']);
  });
});
