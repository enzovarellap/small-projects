import { beforeAll, describe, expect, it } from 'vitest';
import { POSITIONS, type Phase, type StatLine, type World } from '../core/types';
import { ovrAfterMove } from '../players';
import { TEAMS } from '../data/teams';
import { fireStaff, hireStaff, releasePlayer, resetRosterNil, setRosterNil, takeJob } from '../program';
import { classRankings, hoursLeft, scout } from '../recruiting';
import { advance, canMove, moveTo, newWorld, overLimit, rngOf, staffCuts } from './index';
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const fresh = (seed: number, teamId = 2) => { const w = newWorld({ seed, teamId, first: 'Ann', last: 'Bell', archetype: 'Recruiter' }); w.autoRecruit = true; w.autoPractice = true; return w; };
const until = (w: World, f: (w: World) => boolean) => { for (let i = 0; i < 80 && !f(w); i++) { const e = advance(w); if (e) throw Error(`${w.year} ${w.phase}: ${e}`); } if (!f(w)) throw Error('never got there'); };
describe('position changes', () => {
  it('keeps his ratings, rebuilds his role and works once a year, offseason only', () => {
    const w = fresh(77), t = w.teams[w.userTeam]!, p = Object.values(w.players).filter((x) => x.teamId === t.id && x.pos === 'SS').sort((a, b) => b.ovr - a.ovr)[0]!; const before = { ...p.attrs }, was = p.ovr;
    expect(moveTo(w, p.id, 'FS')).toBeNull(); expect(p.pos).toBe('FS'); expect(p.attrs).toEqual(before); expect(Math.abs(p.ovr - was)).toBeLessThan(6);
    expect(p.levels.length).toBe(6); p.levels.forEach((l, i) => expect(l).toBeLessThanOrEqual(p.caps[i]!)); expect(t.depth.FS).toContain(p.id); expect(t.depth.SS[0]).not.toBe(p.id);
    expect(moveTo(w, p.id, 'SS')).toMatch(/already changed/); const q = Object.values(w.players).find((x) => x.teamId === t.id && x.pos === 'DT')!; expect(ovrAfterMove(q, 'CB')).toBeLessThan(q.ovr - 20);
    advance(w); expect(canMove(w, q.id)).toMatch(/after the season/); expect(canMove(w, Object.values(w.players).find((x) => x.teamId === 5)!.id)).toMatch(/not on your roster/);
    until(w, (x) => x.phase === 'preseason'); expect(JSON.parse(JSON.stringify(w)).year).toBe(w.year);
  }, 120000);
});
/** Everything that must hold at any point of any season. */
function sound(w: World) {
  const size = TEAMS.map(() => 0);
  for (const k in w.players) { const p = w.players[k]!; if (p.teamId >= 0) size[p.teamId]!++; if (!(p.ovr >= 20 && p.ovr <= 99) || !(p.health >= 0 && p.health <= 100) || Object.values(p.stats).some((v) => !Number.isFinite(v))) throw Error(`bad player ${k}`); }
  for (const t of w.teams) { for (const pos of POSITIONS) for (const id of t.depth[pos]) if (w.players[id]?.teamId !== t.id) throw Error(`${TEAMS[t.id]!.name} depth at ${pos} holds a stranger`); if (!Number.isFinite(t.dp) || t.dp < -0.01) throw Error(`${TEAMS[t.id]!.name} has ${t.dp} points`); if (!w.coaches[t.hc]) throw Error(`${TEAMS[t.id]!.name} has no coach`); }
  return size;
}
describe('one season', () => {
  const w = fresh(31); beforeAll(() => until(w, (x) => x.phase === 'recap'));
  const games = () => w.schedule.filter((g) => g.played);
  it('everyone played a full schedule and the playoff made one champion', () => {
    expect(w.schedule.every((g) => g.played)).toBe(true); sound(w);
    for (const t of w.teams) { const n = games().filter((g) => g.home === t.id || g.away === t.id); expect(n.length).toBeGreaterThanOrEqual(12); expect(t.w + t.l).toBe(n.length); }
    expect(games().filter((g) => g.kind.startsWith('cfp')).length + games().filter((g) => g.kind === 'natty').length).toBe(11); expect(w.archive.at(-1)!.champion).toBeGreaterThanOrEqual(0);
  });
  it('player stats add up to the team box scores', () => {
    const team: Record<string, number> = {}, player: Record<string, number> = {}; const add = (o: Record<string, number>, k: string, v = 0) => { o[k] = (o[k] ?? 0) + v; };
    for (const g of games()) { expect(g.box).toBeDefined(); for (const b of g.box!) { add(team, 'passYds', b.passYds); add(team, 'rushYds', b.rushYds); add(team, 'passCmp', b.passCmp); add(team, 'rushAtt', b.rushAtt); add(team, 'int', b.ints); add(team, 'sacks', b.sacks); } }
    for (const k in w.players) for (const s of ['passYds', 'rushYds', 'passCmp', 'rushAtt', 'int', 'sacks', 'rec', 'recYds', 'passTD', 'recTD'] as (keyof StatLine)[]) add(player, s, w.players[k]!.stats[s]);
    for (const k in team) expect(player[k], k).toBeCloseTo(team[k]!, 0); expect(player.rec).toBe(player.passCmp); expect(player.recYds).toBe(player.passYds); expect(player.recTD).toBe(player.passTD);
  });
  it('the numbers look like real college football', () => {
    const b = games().flatMap((g) => g.box!), m = (f: (x: (typeof b)[0]) => number) => mean(b.map(f));
    expect(m((x) => x.points)).toBeGreaterThan(25); expect(m((x) => x.points)).toBeLessThan(30); expect(m((x) => x.yards)).toBeGreaterThan(355); expect(m((x) => x.yards)).toBeLessThan(405);
    const cmp = m((x) => x.passCmp) / m((x) => x.passAtt); expect(cmp).toBeGreaterThan(0.6); expect(cmp).toBeLessThan(0.655); expect(m((x) => x.ints)).toBeGreaterThan(0.6); expect(m((x) => x.ints)).toBeLessThan(1); expect(m((x) => x.sacks)).toBeGreaterThan(1.5); expect(m((x) => x.sacks)).toBeLessThan(2.3);
    const ps = Object.values(w.players), best = (k: keyof StatLine, pos?: string) => Math.max(...ps.filter((p) => !pos || p.pos === pos).map((p) => p.stats[k] ?? 0));
    expect(best('passYds')).toBeGreaterThan(3400); expect(best('passYds')).toBeLessThan(5200); expect(best('rushYds')).toBeGreaterThan(1350); expect(best('rushYds')).toBeLessThan(2500); expect(best('recYds')).toBeGreaterThan(1000); expect(best('recYds')).toBeLessThan(1900);
    expect(best('recYds', 'HB')).toBeLessThan(750); expect(best('sacks')).toBeGreaterThan(9); expect(best('sacks')).toBeLessThan(23);
  });
  it('better teams win: results follow overalls, not luck', () => {
    const g = games().filter((x) => Math.abs(w.teams[x.home]!.ovr - w.teams[x.away]!.ovr) >= 8), won = g.filter((x) => (x.hs > x.as) === (w.teams[x.home]!.ovr > w.teams[x.away]!.ovr)).length / g.length; expect(won).toBeGreaterThan(0.8);
    const top = [...w.teams].sort((a, b) => b.ovr - a.ovr), wp = (a: World['teams']) => mean(a.map((t) => t.w / (t.w + t.l))); expect(wp(top.slice(0, 15))).toBeGreaterThan(wp(top.slice(-15)) + 0.25);
    const field = new Set(games().filter((x) => x.kind.startsWith('cfp')).flatMap((x) => [x.home, x.away])); expect(field.size).toBe(12); expect(mean([...field].map((i) => w.teams[i]!.ovr))).toBeGreaterThan(84);
  });
  it('awards go to people who earned them', () => { const a = w.archive.at(-1)!.awards, h = a.find((x) => x.name.startsWith('Heisman'))!; const p = w.players[h.playerId!]!; expect(['QB', 'HB', 'WR', 'TE', 'CB', 'RE', 'LE', 'ROLB', 'LOLB']).toContain(p.pos); expect(w.teams[h.teamId]!.w).toBeGreaterThanOrEqual(7); expect(a.length).toBeGreaterThan(12); });
});
describe('a save file', () => {
  it('continues the same from any phase', () => {
    const w = fresh(41); const stops: ((x: World) => boolean)[] = [(x) => x.phase === 'regular' && x.week === 6, (x) => x.phase === 'bowls' && x.step === 1, (x) => x.phase === 'recap', (x) => x.phase === 'portal' && x.step === 1, (x) => x.phase === 'training'];
    for (const f of stops) { until(w, f); const copy = JSON.parse(JSON.stringify(w)) as World; const again = JSON.stringify(copy); expect(again).toBe(JSON.stringify(w)); expect(advance(copy)).toBeNull(); expect(advance(w)).toBeNull(); expect(JSON.stringify(copy) === JSON.stringify(w), `${w.phase} diverged`).toBe(true); }
  });
});
describe('money, hours and news stay honest', () => {
  it('preseason scouting does not eat the first week', () => {
    const w = fresh(91); w.autoRecruit = false; expect(hireStaff(w, 2, 'recruiting', 4)).toBeNull(); for (const k of Object.keys(w.recruiting.recruits).slice(0, 30)) scout(w, 2, +k); const spent = hoursLeft(w, 2); advance(w); expect(hoursLeft(w, 2)).toBeGreaterThan(spent);
  });
  it('a discounted staff cannot be kept after the discount is let go', () => {
    const w = fresh(92), t = w.teams[2]!; t.staff = []; t.facility = 5; t.dp = 5000; const dp = t.dp; hireStaff(w, 2, 'operations', 4); for (const s of ['recruiting', 'analyst', 'trainer', 'medical']) expect(hireStaff(w, 2, s, 4)).toBeNull(); fireStaff(w, 2, 'operations'); expect(dp - t.dp).toBeGreaterThanOrEqual(880);
  });
  it('news is newest first, NIL resets do not lower expectations, cuts refund, class ranks freeze', () => {
    const w = fresh(93); until(w, (x) => x.week === 9); const wk = w.news.map((n) => n.week); expect(wk).toEqual([...wk].sort((a, b) => b - a)); expect(w.news.find((n) => n.kind === 'recruit')!.week).toBeGreaterThanOrEqual(7);
    until(w, (x) => x.phase === 'recap'); const t = w.teams[2]!, mine = () => Object.values(w.players).filter((p) => p.teamId === 2), want = () => mine().reduce((s, p) => s + p.nilExpected, 0); const e = want(), star = mine().filter((p) => p.year < 3).sort((a, b) => b.nilExpected - a.nilExpected)[0]!;
    setRosterNil(w, star.id, star.nilExpected + 5); expect(resetRosterNil(w, 2)).toBeNull(); expect(want()).toBe(e); expect(t.dp).toBeGreaterThanOrEqual(0); const dp = t.dp, nil = star.nil; releasePlayer(w, star.id); expect(t.dp).toBe(dp + nil); sound(w);
    until(w, (x) => x.phase === 'signing'); const signed = JSON.stringify(w.lastClass); expect(classRankings(w)[0]!.teamId).toBe(w.lastClass[0]!.teamId); advance(w); expect(JSON.stringify(w.lastClass)).toBe(signed);
  });
});
describe('trouble', () => {
  it('an oversized roster blocks the season until someone is cut', () => {
    const w = fresh(81), extra = Object.values(w.players).filter((p) => p.teamId === 9).slice(0, 2); for (const p of extra) { for (const d of Object.values(w.teams[9]!.depth)) { const i = d.indexOf(p.id); if (i >= 0) d.splice(i, 1); } p.teamId = 2; }
    w.autoRecruit = false; expect(overLimit(w)).toBe(2); expect(advance(w)).toMatch(/2 over/); expect(w.phase).toBe('preseason'); staffCuts(w); expect(overLimit(w)).toBe(0); expect(advance(w)).toBeNull(); sound(w);
  });
  it('a fired coach must take a job before moving on', () => {
    const w = fresh(51, 60); until(w, (x) => x.phase === 'bowls' && x.step === 3); const c = w.coaches[w.userCoach]!; c.security = 0; c.history.push({ year: w.year - 1, teamId: 60, role: 'HC', w: 2, l: 10 }); /* a first-year coach is never fired */ for (const g of w.teams[60]!.ad.goals) g.target = 99;
    until(w, (x) => x.phase === 'recap'); expect(w.fired).toBe(true); expect(w.jobOffers.length).toBeGreaterThan(0); expect(advance(w)).toMatch(/\w/); expect(w.phase).toBe('recap');
    const to = w.jobOffers[0]!.teamId; expect(takeJob(w, to, rngOf(w))).toBeNull(); expect(w.userTeam).toBe(to); expect(w.fired).toBe(false); expect(w.teams[to]!.hc).toBe(w.userCoach); until(w, (x) => x.phase === 'preseason'); sound(w);
  });
  it('a team with a gutted position and a dozen injuries still plays', () => {
    const w = fresh(61); for (const p of Object.values(w.players).filter((x) => x.teamId === 2 && (x.pos === 'QB' || x.pos === 'C'))) { for (const d of Object.values(w.teams[2]!.depth)) { const i = d.indexOf(p.id); if (i >= 0) d.splice(i, 1); } delete w.players[p.id]; }
    for (const p of Object.values(w.players).filter((x) => x.teamId === 2 && x.pos === 'CB')) p.injury = { name: 'flu', weeks: 9 }; until(w, (x) => x.week === 5); sound(w); expect(w.teams[2]!.w + w.teams[2]!.l).toBeGreaterThan(2);
  });
});
/** SOAK=30 plays the whole dynasty; the default is short enough for every run. */
describe('long run', () => {
  const years = Number(process.env.SOAK ?? 4);
  it(`${years} seasons stay healthy`, { timeout: 900_000 }, () => {
    const w = fresh(71), phases: Phase[] = []; const start = mean(w.teams.map((t) => t.ovr)), order = [...TEAMS].sort((a, b) => b.ovr - a.ovr).map((t) => t.id), log: string[] = [];
    for (let y = 0; y < years; y++) {
      do { const e = advance(w); if (e && w.fired) { expect(takeJob(w, w.jobOffers[0]!.teamId, rngOf(w))).toBeNull(); } else if (e) { if (w.year - w.startYear + 1 >= 30) break; throw Error(e); } phases.push(w.phase); } while (w.phase !== 'preseason');
      const size = sound(w); size[w.userTeam] = Math.min(85, size[w.userTeam]!); /* a user trims his own roster before week 1 */ expect(Math.max(...size)).toBeLessThanOrEqual(85); expect(Math.min(...size)).toBeGreaterThanOrEqual(60);
      for (const t of w.teams) for (const pos of POSITIONS) if (!t.depth[pos].length) throw Error(`${TEAMS[t.id]!.name} has nobody at ${pos}`);
      const o = w.teams.map((t) => t.ovr), top = [...o].sort((a, b) => b - a); expect(Math.abs(mean(o) - start)).toBeLessThan(3); expect(mean(top.slice(0, 10))).toBeGreaterThan(85.5); expect(mean(top.slice(-10))).toBeLessThan(76);
      const g = (a: number, b: number) => mean(order.slice(a, b).map((i) => w.teams[i]!.ovr)); expect(g(0, 20)).toBeGreaterThan(g(50, 88) + 2); log.push(`${w.year}: mean ${mean(o).toFixed(1)} top10 ${mean(top.slice(0, 10)).toFixed(1)} old top20 ${g(0, 20).toFixed(1)} champ ${TEAMS[w.archive.at(-1)!.champion]!.abbr}`);
    }
    const mb = JSON.stringify(w).length / 1e6; log.push(`save ${mb.toFixed(1)} MB, ${new Set(w.archive.map((a) => a.champion)).size} different champions`); process.stderr.write(log.join('\n') + '\n'); expect(mb).toBeLessThan(40); expect(new Set(phases).size).toBe(9);
  });
});
