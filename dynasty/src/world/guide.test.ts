import { describe, expect, it } from 'vitest';
import type { World } from '../core/types';
import { money } from '../core/util';
import { hireStaff, staffSlots } from '../program';
import { advance, guide, moment, newWorld, redshirtPicks, ROAD, setRedshirt } from './index';
const fresh = (seed: number) => { const w = newWorld({ seed, teamId: 2, first: 'Ann', last: 'Bell', archetype: 'Recruiter' }); w.autoRecruit = true; w.autoPractice = true; return w; };
const task = (w: World, k: string) => guide(w).tasks.find((t) => t.key === k);

describe('money', () => {
  it('shows points as dollars', () => { expect([0, 3, 85, 100, 212, 2460, 3960, -40].map(money)).toEqual(['$0', '$30K', '$850K', '$1M', '$2.12M', '$24.6M', '$39.6M', '-$400K']); });
});
describe('the guide', () => {
  it('ticks a task off only when it is really done', () => {
    const w = fresh(61), t = w.teams[2]!; t.staff = []; expect(task(w, 'staff')).toMatchObject({ done: false, last: true });
    for (const s of ['recruiting', 'analyst', 'trainer', 'medical', 'agent'].slice(0, staffSlots(t))) expect(hireStaff(w, 2, s, 1)).toBeNull(); expect(task(w, 'staff')!.done).toBe(true);
    expect(task(w, 'redshirt')!.done).toBe(redshirtPicks(w).length === 0); for (const p of redshirtPicks(w)) setRedshirt(w, p.id, true); expect(task(w, 'redshirt')!.done).toBe(true);
    w.autoRecruit = false; expect(task(w, 'board')!.done).toBe(false);
  });
  it('has words for every step of a year, never changes the world, and stops at the big moments', () => {
    const w = fresh(62), seen = new Set<string>(), stops = new Map<string, string>(); let games = 0;
    for (let i = 0; i < 40 && !(w.phase === 'preseason' && i > 0); i++) {
      const before = JSON.stringify(w), g = guide(w), m = moment(w); expect(JSON.stringify(w)).toBe(before);
      expect(g.title).toBe(ROAD[g.at]); expect(g.line.length).toBeGreaterThan(8); expect(g.then.length).toBeGreaterThan(8); seen.add(w.phase); expect(new Set(g.tasks.map((t) => t.key)).size).toBe(g.tasks.length); for (const t of g.tasks) { expect(t.title).not.toMatch(/undefined|NaN/); expect(t.why).not.toMatch(/undefined|NaN/); }
      if (m) stops.set(w.phase, m.title);
      if (w.phase === 'regular') { const mine = w.schedule.find((x) => x.week === w.week && !x.played && (x.home === 2 || x.away === 2)), o = mine && w.teams[mine.home === 2 ? mine.away : mine.home]!; expect(!!m).toBe(!!mine && (!!mine.rivalry || (!!o!.rank && o!.rank <= 25))); if (m) games++; }
      if (w.phase === 'bowls') expect(!!m).toBe(w.schedule.some((x) => x.week === 15 + w.step && !x.played && (x.home === 2 || x.away === 2)));
      if (w.phase === 'recap') { expect(task(w, 'pay')).toBeDefined(); expect(task(w, 'pay')!.last).toBe(true); }
      const e = advance(w); if (e) throw Error(e);
    }
    expect([...seen]).toHaveLength(9); expect(games).toBeLessThan(10); expect(stops.get('recap')).toBe('The season is over'); expect(stops.get('signing')).toBe('Signing day'); expect(stops.get('portal')).toBe('The portal is open');
  }, 60000);
});
