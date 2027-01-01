import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import type { World } from '../core/types';
import { CONFS, TEAMS } from '../data/teams';
import { fakeResult, fixtureWorld } from './fixture';
import { advancePostseason, applyResult, archiveSeason, buildSchedule, cfpField, confChampions, finalAwards, fullRanking, heismanWatch, leaders, makeConfChampionships, makePostseason, passerRating, ratingOf, RIVALRIES, standings, updatePoll, updateRecords, winnerOf } from './index';

const id = (n: string) => TEAMS.find((t) => t.name === n)!.id;
const play = (w: World, rng: Rng, week: number) => { for (const g of w.schedule) if (g.week === week && !g.played) applyResult(w, g, fakeResult(w, g, rng)); };
function regular(seed: number) { const rng = Rng.fromSeed(seed); const w = fixtureWorld(rng, 2026 + (seed % 5)); w.schedule = buildSchedule(w, rng); updatePoll(w); for (let k = 0; k < 14; k++) { play(w, rng, k); updatePoll(w); } return { w, rng }; }

describe('schedule', () => {
  it('holds every rule for 40 seeds, fast', () => {
    let worst = 0; const seen = new Set<string>(); let early = 0, earlyAll = 0, week0 = 0, powerHost = 0, mixed = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const rng = Rng.fromSeed(seed); const w = fixtureWorld(rng, 2026 + seed);
      const t0 = performance.now(); const s = buildSchedule(w, rng); if (seed > 1) worst = Math.max(worst, performance.now() - t0);
      expect(s.length).toBe((138 * 12) / 2);
      const n = TEAMS.map(() => 0), c = TEAMS.map(() => 0), h = TEAMS.map(() => 0); const pairs = new Set<string>(), slots = new Set<string>();
      for (const g of s) {
        expect(g.week).toBeGreaterThanOrEqual(0); expect(g.week).toBeLessThanOrEqual(13); expect(g.home).not.toBe(g.away);
        const k = [g.home, g.away].sort((a, b) => a - b).join('-'); expect(pairs.has(k)).toBe(false); pairs.add(k);
        for (const t of [g.home, g.away]) { const q = `${t}@${g.week}`; expect(slots.has(q)).toBe(false); slots.add(q); n[t]!++; if (g.conf) c[t]!++; }
        h[g.home]!++; const A = TEAMS[g.home]!, B = TEAMS[g.away]!;
        if (g.conf) { expect(A.conf).toBe(B.conf); expect(A.conf).not.toBe('IND'); } else expect(A.conf !== B.conf || A.conf === 'IND').toBe(true);
        if (g.week === 0) week0++; if (g.week < 4 && g.week > 0) { earlyAll++; if (!g.conf) early++; }
        if (!g.conf && CONFS[A.conf].power !== CONFS[B.conf].power && A.conf !== 'IND' && B.conf !== 'IND') { mixed++; if (CONFS[A.conf].power) powerHost++; }
      }
      for (const t of TEAMS) { expect(n[t.id]).toBe(12); expect(c[t.id]).toBe(CONFS[t.conf].games); expect(h[t.id]).toBeGreaterThanOrEqual(5); expect(h[t.id]).toBeLessThanOrEqual(7); }
      const find = (a: string, b: string) => s.find((g) => (g.home === id(a) && g.away === id(b)) || (g.home === id(b) && g.away === id(a)));
      for (const r of RIVALRIES) if (r.freq === 1) { const g = find(TEAMS[r.a]!.name, TEAMS[r.b]!.name); expect(g, r.name).toBeTruthy(); expect(g!.rivalry).toBe(r.name); if (r.main) expect(g!.week, r.name).toBe(13); }
      seen.add([...pairs].join());
    }
    expect(seen.size).toBe(40); expect(worst).toBeLessThan(300);
    console.log({ worstMs: Math.round(worst), nonconfShareWeeks1to3: +(early / earlyAll).toFixed(2), week0PerYear: week0 / 40, powerHosts: +(powerHost / mixed).toFixed(2) });
    expect(early / earlyAll).toBeGreaterThan(0.6); expect(powerHost / mixed).toBeGreaterThan(0.6); expect(week0 / 40).toBeLessThan(20);
  });
  it('lists each main rivalry team once', () => { const m = RIVALRIES.filter((r) => r.main).flatMap((r) => [r.a, r.b]); expect(new Set(m).size).toBe(m.length); });
});

describe('poll', () => {
  it('follows strength before the season and results after it', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { w } = regular(seed);
      expect(w.poll.map((p) => p.rank)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
      for (let i = 1; i < 25; i++) expect(w.poll[i]!.pts).toBeLessThan(w.poll[i - 1]!.pts);
      for (const p of w.poll) expect(w.teams[p.teamId]!.rank).toBe(p.rank);
      const rank = fullRanking(w); const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
      expect(mean(rank.slice(0, 25).map((e) => w.teams[e.teamId]!.ovr))).toBeGreaterThan(mean(rank.slice(50, 100).map((e) => w.teams[e.teamId]!.ovr)) + 4);
      expect(w.teams[rank[0]!.teamId]!.l).toBeLessThanOrEqual(2);
      for (const p of w.poll) expect(w.teams[p.teamId]!.l, 'ranked team losses').toBeLessThanOrEqual(6);
      expect(ratingOf(w, rank[0]!.teamId)).toBeGreaterThan(10);
      const perfect = w.teams.filter((t) => t.l === 0 && t.ovr >= 84); for (const t of perfect) expect(t.rank!).toBeLessThanOrEqual(6);
    }
  });
  it('puts a strong unbeaten team first', () => {
    const rng = Rng.fromSeed(3); const w = fixtureWorld(rng); w.schedule = buildSchedule(w, rng); updatePoll(w); const star = id('Ohio State');
    for (let k = 0; k < 14; k++) { for (const g of w.schedule.filter((x) => x.week === k)) { const r = fakeResult(w, g, rng); const mine = g.home === star ? 0 : g.away === star ? 1 : -1; if ((mine === 0 && r.box[0].points < r.box[1].points) || (mine === 1 && r.box[1].points < r.box[0].points)) r.box.reverse(); applyResult(w, g, r); } updatePoll(w); }
    expect(w.teams[star]!.l).toBe(0); expect(w.teams[star]!.rank!).toBeLessThanOrEqual(2);
  });
});

describe('standings', () => {
  it('orders by conference record and breaks ties by head to head', () => {
    const { w } = regular(5);
    for (const c of ['SEC', 'MAC', 'PAC'] as const) {
      const s = standings(w, c); for (let i = 1; i < s.length; i++) expect(s[i - 1]!.cw / (s[i - 1]!.cw + s[i - 1]!.cl)).toBeGreaterThanOrEqual(s[i]!.cw / (s[i]!.cw + s[i]!.cl));
      for (let i = 1; i < s.length; i++) { const [a, b] = [s[i - 1]!, s[i]!]; if (s.filter((t) => t.cw === a.cw).length !== 2 || a.cw !== b.cw) continue; const g = w.schedule.find((x) => x.conf && [a.id, b.id].includes(x.home) && [a.id, b.id].includes(x.away)); if (g) expect(winnerOf(g)).toBe(a.id); }
    }
  });
});

describe('postseason, awards and archive', () => {
  it('runs whole seasons with a sound bracket', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { w, rng } = regular(seed);
      expect(makeConfChampionships(w).length).toBe(10); play(w, rng, 14); updatePoll(w);
      const champs = confChampions(w); const post = makePostseason(w, rng); const field = cfpField(w);
      expect(new Set(field).size).toBe(12); for (const c of ['ACC', 'B1G', 'B12', 'SEC'] as const) expect(field).toContain(champs[c]);
      expect((['AAC', 'PAC', 'MW', 'CUSA', 'SBC', 'MAC'] as const).some((c) => field.includes(champs[c]!))).toBe(true);
      const nd = w.teams[id('Notre Dame')]!; if (nd.rank && nd.rank <= 12) expect(field).toContain(nd.id);
      const used = post.flatMap((g) => [g.home, g.away]); expect(new Set(used).size).toBe(used.length);
      for (const g of post.filter((x) => x.kind === 'bowl')) { expect(w.teams[g.home]!.w).toBeGreaterThanOrEqual(6); expect(w.teams[g.away]!.w).toBeGreaterThanOrEqual(6); expect(field).not.toContain(g.home); expect(field).not.toContain(g.away); }
      expect(post.filter((x) => x.kind === 'bowl').length).toBeGreaterThan(20); expect(new Set(post.filter((x) => x.kind === 'bowl').map((g) => g.name)).size).toBe(post.filter((x) => x.kind === 'bowl').length);
      for (const t of field.slice(0, 4)) expect(used).not.toContain(t);
      play(w, rng, 15); updatePoll(w); expect(() => advancePostseason(w, 2)).toThrow();
      // A save and load in the middle of the bowls must not change the bracket.
      const copy = JSON.parse(JSON.stringify(w)) as World; expect(cfpField(copy)).toEqual(field);
      const q = advancePostseason(w, 1); expect(advancePostseason(w, 1)).toEqual([]); expect(q.map((g) => field.indexOf(g.home) + 1)).toEqual([1, 4, 3, 2]); play(w, rng, 16); updatePoll(w);
      const s = advancePostseason(w, 2); expect(s.length).toBe(2); play(w, rng, 17); const f = advancePostseason(w, 3); expect(f.length).toBe(1); expect(new Set([f[0]!.home, f[0]!.away])).toEqual(new Set(s.map(winnerOf))); play(w, rng, 18); updatePoll(w);

      const watch = heismanWatch(w); expect(watch.length).toBe(10); for (let i = 1; i < 10; i++) expect(watch[i]!.pts).toBeLessThanOrEqual(watch[i - 1]!.pts);
      const res = finalAwards(w); expect(res.awards.length).toBe(18);
      const pos = (n: string) => w.players[res.awards.find((a) => a.name.includes(n))!.playerId!]!.pos;
      expect(pos("O'Brien")).toBe('QB'); expect(pos('Doak')).toBe('HB'); expect(pos('Biletnikoff')).toBe('WR'); expect(pos('Mackey')).toBe('TE'); expect(pos('Rimington')).toBe('C'); expect(['LOLB', 'MLB', 'ROLB']).toContain(pos('Butkus')); expect(['CB', 'FS', 'SS']).toContain(pos('Thorpe')); expect(pos('Groza')).toBe('K'); expect(pos('Ray Guy')).toBe('P');
      expect(w.players[res.awards.find((a) => a.name.includes('Campbell'))!.playerId!]!.year).toBeGreaterThanOrEqual(2);
      for (const a of res.awards) { expect(a.line).not.toBe(''); expect(a.line).not.toBe('No stats'); if (a.playerId) expect(w.players[a.playerId]!.awards.some((x) => x.name === a.name)).toBe(true); }
      expect(res.allAmerican.filter((a) => a.team === 1).length).toBe(25); expect(new Set(res.allAmerican.map((a) => a.playerId)).size).toBe(50); expect(Object.keys(res.allConf).length).toBe(10);
      updateRecords(w); const arc = archiveSeason(w, res); expect(arc.champion).toBe(winnerOf(f[0]!)); expect(arc.final25.length).toBe(25); expect(arc.records[arc.champion]!.bowl).toMatch(/^W .*National Championship$/);
      expect(w.teams.reduce((x, t) => x + t.w, 0)).toBe(w.teams.reduce((x, t) => x + t.l, 0));
    }
  });
});

describe('stats', () => {
  it('computes rating and leaders', () => {
    expect(passerRating({ passAtt: 30, passCmp: 20, passYds: 250, passTD: 2, passInt: 1 })).toBeCloseTo(152, 0); expect(passerRating({})).toBe(0);
    const { w } = regular(2); const l = leaders(w, 'passYds', 5); expect(l.length).toBe(5); expect(l[0]!.value).toBeGreaterThanOrEqual(l[4]!.value);
  });
});
