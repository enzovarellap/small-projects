import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { POSITIONS, type Dev, type Player, type Pos } from '../core/types';
import { TEAMS } from '../data/teams';
import { ROSTER, STAR_COUNT, TOWNS, PITCHES, advanceYear, autoDepth, computeOvr, generateRecruitClass, generateRoster, giveXp, offseasonTraining, teamRatings, weeklyPractice } from './index';
import { GROUPS, KEYS } from './groups';

const ids = () => { let i = 1; return () => i++; };
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const mods = { offseasonXp: 10, facilityXp: 8, devUpgrade: 0, practiceXp: 0, hotChance: 0, injuryReduction: 0, wearReduction: 0 };
const ok = (p: Player) => { expect(p.levels.length).toBe(6); p.levels.forEach((l, i) => { expect(l).toBeLessThanOrEqual(p.caps[i]!); expect(p.caps[i]).toBeLessThanOrEqual(20); }); expect(p.ovr).toBe(computeOvr(p.pos, p.attrs)); for (const k of KEYS[p.pos]) { expect(p.attrs[k.attr]).toBeLessThanOrEqual(k.max); expect(p.attrs[k.attr]).toBeGreaterThan(0); } };

describe('rosters', () => {
  it('match the rating of all 138 programs and start eleven different men per side', () => {
    const rng = Rng.fromSeed(7), id = ids();
    for (const t of TEAMS) {
      const r = generateRoster(t, rng, id), d = autoDepth(r), v = teamRatings(r, d);
      expect(r.length).toBe(85); expect(Math.abs(v.ovr - t.ovr), t.name).toBeLessThanOrEqual(1);
      for (const pos of POSITIONS) { expect(r.filter((p) => p.pos === pos).length).toBe(ROSTER[pos]); expect(new Set(d[pos]).size).toBe(d[pos].length); }
      const off = ['QB', 'HB', 'TE', 'LT', 'LG', 'C', 'RG', 'RT'].map((p) => d[p as Pos][0]!).concat(d.WR.slice(0, 3)); expect(new Set(off).size).toBe(11);
      r.forEach(ok);
    }
  });
  it('a depth chart survives a position with nobody left', () => {
    const r = generateRoster(TEAMS[0]!, Rng.fromSeed(1), ids()).filter((p) => p.pos !== 'LT' && p.pos !== 'FS' && p.pos !== 'K');
    const d = autoDepth(r); for (const pos of ['LT', 'FS', 'K'] as Pos[]) expect(d[pos].length).toBeGreaterThan(0);
  });
  it('archetypes and positions look different', () => {
    const rng = Rng.fromSeed(3), id = ids(), all = TEAMS.flatMap((t) => generateRoster(t, rng, id));
    const sp = (pos: Pos, a?: string) => mean(all.filter((p) => p.pos === pos && (!a || p.archetype === a)).map((p) => p.attrs.spd));
    expect(sp('QB', 'Dual Threat') - sp('QB', 'Pocket Passer')).toBeGreaterThan(12);
    expect(sp('CB')).toBeGreaterThan(sp('MLB') + 6); expect(sp('WR')).toBeGreaterThan(sp('TE') + 6); expect(sp('DT')).toBeLessThan(74); expect(sp('C')).toBeLessThan(66);
    const same = all.filter((p) => TEAMS[p.teamId]!.state === p.state).length / all.length; expect(same).toBeGreaterThan(0.25); expect(same).toBeLessThan(0.75);
  });
});

describe('recruit class', () => {
  const c = generateRecruitClass(Rng.fromSeed(11), ids(), 2027);
  it('has the mined mix', () => {
    expect(c.length).toBe(4100);
    // 4 and 5 stars run about 2 points above the game's own averages: without that, top programs lose their edge over 30 seasons.
    const range = { 5: [75, 84], 4: [69, 81], 3: [57, 81], 2: [47, 76], 1: [42, 69] } as const, avg = { 5: 79, 4: 74.5, 3: 66.6, 2: 58.9, 1: 51.6 } as const;
    for (const s of [1, 2, 3, 4, 5] as const) {
      const g = c.filter((r) => r.player.stars === s); expect(g.length).toBe(STAR_COUNT[s]);
      for (const r of g) { expect(r.player.ovr).toBeGreaterThanOrEqual(range[s][0]); expect(r.player.ovr).toBeLessThanOrEqual(range[s][1]); }
      expect(Math.abs(mean(g.map((r) => r.player.ovr)) - avg[s])).toBeLessThan(0.9);
    }
    const gems = (s: number, v: number) => c.filter((r) => r.player.stars === s && r.gem === v).length;
    expect(gems(3, 1)).toBeGreaterThanOrEqual(150); expect(gems(3, 1)).toBeLessThanOrEqual(200); expect(gems(4, -1)).toBeGreaterThanOrEqual(30); expect(gems(4, -1)).toBeLessThanOrEqual(50);
    const share = (f: (r: (typeof c)[0]) => boolean) => c.filter(f).length / c.length;
    expect(share((r) => r.player.state === 'TX')).toBeCloseTo(0.145, 1); expect(share((r) => r.player.pos === 'WR')).toBeCloseTo(0.177, 2); expect(share((r) => r.kind === 'juco')).toBeCloseTo(0.09, 1);
    expect(c.some((r) => r.player.stars > 3 && ['FB', 'K', 'P'].includes(r.player.pos))).toBe(false); expect(c.some((r) => r.player.stars === 5 && r.player.pos === 'C')).toBe(false);
  });
  it('ranks, motivations and dealbreakers are consistent', () => {
    expect(c.map((r) => r.natRank)).toEqual(c.map((_, i) => i + 1)); expect(c.slice(0, 32).every((r) => r.player.stars === 5)).toBe(true);
    const none = c.filter((r) => !r.player.dealbreaker).length / c.length; expect(none).toBeLessThan(0.03);
    for (const r of c) { expect(PITCHES.find((p) => p.key === r.pitch)!.motivations).toEqual(r.player.motivations); if (r.player.dealbreaker) expect(r.player.motivations).toContain(r.player.dealbreaker.key); ok(r.player); }
    const prox = c.filter((r) => r.player.dealbreaker?.key === 'proximityToHome').length / c.length; expect(prox).toBeGreaterThan(0.14); expect(prox).toBeLessThan(0.36);
    expect(TOWNS.length).toBeGreaterThan(100); for (const pos of POSITIONS) expect(GROUPS[pos].length).toBe(6);
  });
  it('gems and busts come mixed, in every order a list can have', () => {
    for (const seed of [1, 2, 3]) for (const key of ['id', 'natRank'] as const) for (const stars of [4, 3]) {
      const v = generateRecruitClass(Rng.fromSeed(seed), ids(), 2027).filter((r) => r.player.stars === stars && r.gem).sort((x, y) => x[key] - y[key]).map((r) => r.gem); let run = 1, longest = 1;
      for (let i = 1; i < v.length; i++) { run = v[i] === v[i - 1] ? run + 1 : 1; longest = Math.max(longest, run); } expect(longest).toBeLessThan(stars === 4 ? 14 : 18);
    }
  });
  it('same seed, same class', () => expect(JSON.stringify(generateRecruitClass(Rng.fromSeed(11), ids(), 2027))).toBe(JSON.stringify(c)));
});

describe('progression', () => {
  it('elite grows more than normal on the same base and never passes the caps', () => {
    const rng = Rng.fromSeed(5), cls = generateRecruitClass(rng, ids(), 2027).filter((r) => r.player.stars >= 4).map((r) => r.player);
    const grow = (dev: Dev) => mean(cls.map((src) => { const p = structuredClone(src); p.dev = dev; const t = offseasonTraining(p, rng, mods); ok(p); return t.after - t.before; }));
    const g = ([0, 1, 2, 3] as Dev[]).map(grow); process.stderr.write('first offseason gain by dev ' + g.map((x) => x.toFixed(1)).join(' ') + '\n');
    expect(g[1]).toBeGreaterThan(g[0]!); expect(g[2]).toBeGreaterThan(g[1]!); expect(g[3]).toBeGreaterThan(g[2]!); expect(g[3]).toBeGreaterThan(3); expect(g[3]).toBeLessThan(7.5);
    const maxed = structuredClone(cls[0]!); giveXp(maxed, 5e6); ok(maxed); expect(maxed.levels).toEqual(maxed.caps);
  });
  it('practice: full earns XP, rest heals, injured men sit and heal', () => {
    const rng = Rng.fromSeed(9), p = generateRoster(TEAMS[0]!, rng, ids())[0]!; p.health = 50; p.practice = 'off';
    expect(weeklyPractice(p, rng, mods).xp).toBe(0); expect(p.health).toBe(64); p.injury = { name: 'x', weeks: 2 }; p.practice = 'full';
    expect(weeklyPractice(p, rng, mods).xp).toBe(0); expect(p.injury?.weeks).toBe(1); weeklyPractice(p, rng, mods); expect(p.injury).toBeNull();
  });
  it('30 years: talent level stays put', () => {
    const rng = Rng.fromSeed(21), id = ids(); let pop = TEAMS.flatMap((t) => generateRoster(t, rng, id));
    const starters = () => mean(POSITIONS.flatMap((pos) => { const n = ({ WR: 3, DT: 2, CB: 2 } as Partial<Record<Pos, number>>)[pos] ?? 1; return pop.filter((p) => p.pos === pos).map((p) => p.ovr).sort((a, b) => b - a).slice(0, n * 138); }));
    process.stderr.write(`start over 90: ${pop.filter((p) => p.ovr >= 90).length}\n`);
    const t0 = starters(), hist: string[] = []; let worst = 0, train = 0;
    for (let y = 0; y < 30; y++) {
      const start = performance.now();
      pop = pop.filter((p) => {
        p.stats = p.year === 0 && rng.chance(0.6) ? { gp: 2 } : { gp: 12 };
        giveXp(p, p.ovr > 72 ? 24000 : 8000); offseasonTraining(p, rng, mods); return advanceYear(p, 2026 + y) !== 'graduates';
      });
      train += performance.now() - start;
      // early NFL exits, then fill every position back to its roster size with the best of the class
      pop = pop.filter((p) => !(p.year === 3 && p.ovr >= 90 && rng.chance(0.6)));
      const cls = generateRecruitClass(rng, id, 2027 + y).map((r) => r.player).sort((a, b) => b.ovr - a.ovr);
      for (const pos of POSITIONS) { const need = ROSTER[pos] * 138 - pop.filter((p) => p.pos === pos).length; pop.push(...cls.filter((p) => p.pos === pos).slice(0, Math.max(0, need))); }
      const s = starters(); hist.push(s.toFixed(1)); worst = Math.max(worst, Math.abs(s - t0)); if (y === 29) process.stderr.write(`over 90: ${pop.filter((p) => p.ovr >= 90).length}, at 99: ${pop.filter((p) => p.ovr >= 99).length}, size ${pop.length}\n`);
    }
    process.stderr.write(`starter mean ${t0.toFixed(1)} -> ${hist.join(' ')} | train ms per year ${(train / 30).toFixed(0)}\n`);
    pop.forEach(ok); expect(worst).toBeLessThan(2); expect(pop.filter((p) => p.ovr >= 97).length).toBeLessThan(40);
  });
});
