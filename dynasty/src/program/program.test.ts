import { beforeEach, describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { ATTRS, MOTIVATIONS, POSITIONS, type Attrs, type Depth, type Player, type Pos, type World } from '../core/types';
import { letter } from '../core/util';
import { TEAMS } from '../data/teams';
import * as P from './index';

const COUNT: Record<Pos, number> = { QB: 4, HB: 5, FB: 1, WR: 11, TE: 5, LT: 3, LG: 3, C: 3, RG: 3, RT: 3, LE: 4, RE: 4, DT: 7, LOLB: 4, MLB: 5, ROLB: 4, CB: 8, FS: 3, SS: 3, K: 1, P: 1 };
function addRoster(w: World, rng: Rng, team: number, count = COUNT): void {
  const s = TEAMS[team]!, depth = {} as Depth;
  for (const pos of POSITIONS) {
    const ps: Player[] = [];
    for (let i = 0; i < count[pos]; i++) {
      const ovr = Math.round(Math.max(45, Math.min(99, s.ovr + 2 - i * 4 + rng.normal(0, 3)))), year = rng.int(0, 3) as 0 | 1 | 2 | 3, key = rng.pick(['playingTime', 'brandExposure', 'proPotential', 'conferencePrestige'] as const);
      ps.push({ id: w.nextId++, first: 'A', last: 'B', pos, num: 1, year, redshirt: rng.chance(0.4), ht: 72, wt: 200, city: s.city, state: s.state, lat: s.lat, lon: s.lon, stars: ovr > 86 ? 5 : ovr > 80 ? 4 : ovr > 72 ? 3 : 2, dev: 0, archetype: '', attrs: Object.fromEntries(ATTRS.map((a) => [a, ovr])) as Attrs, ovr, levels: [], caps: [], xp: 0, sp: 0, teamId: team, health: 100, injury: null, form: 0, practice: 'limited', motivations: ['playingTime', 'brandExposure', 'proPotential'], dealbreaker: rng.chance(0.9) ? { key, min: Math.max(0, s.ovr - 45 + rng.int(-20, 10)) } : null, nil: 0, nilExpected: 0, stats: {}, career: [], awards: [] });
    }
    ps.sort((a, b) => b.ovr - a.ovr); depth[pos] = ps.map((p) => p.id); for (const p of ps) w.players[p.id] = p;
  }
  if (w.teams[team]) w.teams[team]!.depth = depth;
}
function make(seed = 1, user = 10): { w: World; rng: Rng } {
  const rng = Rng.fromSeed(seed);
  const w = { version: 1, seed, rng: rng.s, year: 2026, startYear: 2026, phase: 'preseason', week: 0, step: 0, userTeam: user, userCoach: 0, nextId: 1, players: {}, teams: [], coaches: {}, schedule: [], poll: [], heisman: [], recruiting: { year: 2026, recruits: {}, boards: {}, hoursUsed: {}, portalOpen: false }, leavers: [], training: [], jobOffers: [], interestedIn: [], archive: [], recordBook: [], news: [], lastClass: [] } as World;
  for (const s of TEAMS) w.teams.push(P.initTeam(s, { ovr: s.ovr, off: s.ovr, def: s.ovr }, {} as Depth, rng, { offense: s.offense, defense: '4-3', tempo: 50, passLean: 50, aggression: 50, blitz: 50, coverage: 50, boxFocus: 50, rotation: 50 }));
  for (const s of TEAMS) addRoster(w, rng, s.id);
  const u = P.generateCoach(rng, () => w.nextId++, { role: 'HC', isUser: true, prestige: 25 }); w.coaches[u.id] = u; w.userCoach = u.id; P.assign(w, u, user, 'HC');
  P.staffTeams(w, rng); P.refreshGrades(w); P.refreshBudgets(w); P.startSeasonProgram(w, rng);
  return { w, rng };
}
const play = (w: World, rng: Rng) => {
  for (const t of w.teams) { t.w = 0; for (let i = 0; i < 12; i++) if (rng.chance(1 / (1 + Math.exp(-(t.ovr - 78) / 5)))) t.w++; t.l = 12 - t.w; t.rank = null; t.pf = 300; }
  w.teams.slice().sort((a, b) => b.w - a.w || b.ovr - a.ovr).slice(0, 25).forEach((t, i) => { t.rank = i + 1; });
};
const chairs = (w: World) => {
  const used = new Set<number>();
  for (const t of w.teams) for (const [id, role] of [[t.hc, 'HC'], [t.oc, 'OC'], [t.dc, 'DC']] as const) {
    expect(id, `${t.id} ${role}`).not.toBeNull(); const c = w.coaches[id!]!; expect(c, `${t.id} ${role}`).toBeTruthy(); expect([c.teamId, c.role]).toEqual([t.id, role]); expect(used.has(c.id)).toBe(false); used.add(c.id);
  }
  for (const c of Object.values(w.coaches)) if (c.teamId !== null) expect(used.has(c.id)).toBe(true);
};
const byOvr = (o: 'hi' | 'lo') => TEAMS.slice().sort((a, b) => (o === 'hi' ? b.ovr - a.ovr : a.ovr - b.ovr))[0]!.id;

let w: World, rng: Rng;
beforeEach(() => { ({ w, rng } = make()); });

describe('grades', () => {
  it('has 14 finite grades per team and matches facility bands', () => {
    const band = ['F', 'D', 'C', 'B', 'A'];
    for (const t of w.teams) { for (const k of MOTIVATIONS) { expect(t.grades[k]).toBeGreaterThanOrEqual(0); expect(t.grades[k]).toBeLessThanOrEqual(100); } expect(letter(t.grades.athleticFacilities)[0]).toBe(band[t.facility - 1]); }
    for (const tier of [1, 2, 3, 4, 5] as const) expect(letter(P.facilityGrade(tier, P.EQUIPMENT.map((e) => ({ key: e.key, weeks: 1 }))))[0]).toBe(band[tier - 1]);
  });
  it('grades follow distance, depth and program strength', () => {
    const hi = byOvr('hi'), lo = byOvr('lo'), p = Object.values(w.players).find((x) => x.teamId === lo)!;
    const kid = { ...p, teamId: -1, ovr: 75, year: 0 as const };
    expect(P.gradeFor(w, lo, kid, 'proximityToHome')).toBeGreaterThan(P.gradeFor(w, hi, kid, 'proximityToHome'));
    expect(P.gradeFor(w, lo, kid, 'playingTime')).toBeGreaterThan(P.gradeFor(w, hi, kid, 'playingTime'));
    expect(w.teams[hi]!.grades.brandExposure).toBeGreaterThan(w.teams[lo]!.grades.brandExposure + 30);
  });
  it('pre-seeded history has real years', () => { for (const t of w.teams) expect(t.recent.map((r) => r.year)).toEqual([2021, 2022, 2023, 2024, 2025]); });
  it('prestige reads like real college football', () => {
    const p = (n: string) => w.teams[TEAMS.find((t) => t.name === n)!.id]!;
    for (const n of ['Alabama', 'Ohio State', 'Georgia', 'Texas']) expect(p(n).prestige).toBeGreaterThan(80);
    expect(p('UL Monroe').prestige).toBeLessThan(20);
    expect(p('Ohio State').pipelines.OH).toBe(5); expect(p('Texas').pipelines.TX).toBe(5);
  });
});

describe('money', () => {
  it('budgets run from about 1000 to 4000 and never go negative', () => {
    const b = w.teams.map((t) => t.dpBudget); console.log('budget', Math.min(...b), Math.max(...b), 'left', Math.min(...w.teams.map((t) => t.dp)), 'top rosterNil', w.teams[byOvr('hi')]!.dpSpent);
    expect(Math.min(...b)).toBeGreaterThan(700); expect(Math.min(...b)).toBeLessThan(1500); expect(Math.max(...b)).toBeGreaterThan(3500); expect(Math.max(...b)).toBeLessThan(4700);
    for (const t of w.teams) { expect(t.dp).toBeGreaterThanOrEqual(0); expect(t.staff.length).toBeLessThanOrEqual(P.staffSlots(t)); expect(t.equipment.length).toBeLessThanOrEqual(P.equipmentSlots(t)); const s = t.dpSpent; expect(s.staff + s.facilities + s.recruitNil + s.rosterNil + t.dp).toBe(t.dpBudget); }
  });
  it('a top program pays its stars but not everyone', () => {
    const id = byOvr('hi'), ps = Object.values(w.players).filter((p) => p.teamId === id && p.year < 3).sort((a, b) => b.ovr - a.ovr);
    const total = ps.reduce((a, p) => a + P.rosterNilExpected(w, p), 0), paid = ps.reduce((a, p) => a + p.nil, 0);
    expect(ps[0]!.nil).toBeGreaterThan(0); expect(paid).toBeLessThan(w.teams[id]!.dpBudget * 0.5); console.log('expected', total, 'paid', paid);
  });
  it('refuses with a reason and changes nothing', () => {
    const t = w.teams[w.userTeam]!; t.dp = 0; const before = JSON.stringify(t);
    expect(P.hireStaff(w, t.id, 'recruiting', 1)).toMatch(/Not enough money/); expect(P.hireStaff(w, t.id, 'nope', 1)).toMatch(/Unknown/); expect(P.buyEquipment(w, t.id, 'film')).toMatch(/Not enough money/); expect(P.requestFacility(w, t.id, 1)).toMatch(/Recap/);
    w.phase = 'regular'; expect(P.hireStaff(w, t.id, 'recruiting', 1)).toMatch(/preseason/); expect(P.fireStaff(w, t.id, 'recruiting')).toMatch(/preseason/);
    w.phase = 'recap'; expect(P.requestFacility(w, t.id, 1)).toMatch(/Not enough money|top tier/);
    const p = Object.values(w.players).find((x) => x.teamId === t.id)!; p.nil = 0; expect(P.setRosterNil(w, p.id, 10)).toMatch(/Not enough money/); expect(P.setRosterNil(w, p.id, -5)).toMatch(/Invalid/); expect(P.setRosterNil(w, p.id, NaN)).toMatch(/Invalid/);
    w.phase = 'preseason'; expect(JSON.stringify(t)).toBe(before);
  });
  it('slots, one per type, and facility build flow', () => {
    const t = w.teams[w.userTeam]!; t.dp = 99999; t.staff = [];
    const slots = P.staffSlots(t); let err: string | null = null;
    for (const s of P.STAFF) err = P.hireStaff(w, t.id, s.type, 4) ?? null;
    expect(t.staff.length).toBe(slots); expect(err).toMatch(/slots/); expect(P.hireStaff(w, t.id, P.STAFF[0]!.type, 1)).toMatch(/already/);
    w.phase = 'recap'; t.facility = 3; const dp = t.dp; expect(P.requestFacility(w, t.id, 1)).toBeNull(); expect(P.requestFacility(w, t.id, 1)).toMatch(/Already/); expect(P.requestFacility(w, t.id, 0)).toBeNull(); expect(t.dp).toBe(dp);
    P.requestFacility(w, t.id, 1); expect(t.facility).toBe(3); P.openFacilities(w); expect(t.facility).toBe(4);
  });
  it('unpaid maintenance drops one tier', () => { const t = w.teams[byOvr('lo')]!; t.facility = 5; for (const k of MOTIVATIONS) t.grades[k] = 0; t.staff = []; for (const id of [t.hc, t.oc!, t.dc!]) w.coaches[id]!.abilities = {}; P.refreshBudgets(w, [], false); expect(t.dpBudget).toBe(250); expect(t.facility).toBe(4); expect(t.dp).toBe(250); });
});

describe('coaches', () => {
  it('abilities feed the mods', () => {
    const c = w.coaches[w.userCoach]!, t = w.teams[w.userTeam]!; c.points = 500; c.archetype = 'Recruiter'; c.abilities = {}; const key = 'Recruiter/Long Weeks', before = P.modsFor(w, t.id).recruitHours;
    expect(P.buyAbility(w, c.id, key)).toMatch(/Persuasive Personality/); expect(P.buyAbility(w, c.id, 'Recruiter/Persuasive Personality')).toBeNull(); c.points = 500;
    expect(P.buyAbility(w, c.id, 'Recruiter/Family Table')).toMatch(/tier 2/); for (let i = 0; i < 4; i++) expect(P.buyAbility(w, c.id, key)).toBeNull(); expect(P.abilityNeed(c, 'Recruiter/Family Table')).toBeNull();
    expect(P.modsFor(w, t.id).recruitHours - before).toBe(60); expect(c.points).toBe(430); expect(P.buyAbility(w, c.id, key)).toMatch(/highest/);
    expect(P.buyAbility(w, c.id, 'CEO/Gainz Getter')).toMatch(/Unlock/); expect(P.unlockArchetype(w, c.id, 'CEO')).toMatch(/level 20/); c.level = 20; expect(P.unlockArchetype(w, c.id, 'CEO')).toMatch(/conference title/); c.confTitles = 1; expect(P.unlockArchetype(w, c.id, 'CEO')).toMatch(/Strategist/); for (const k of ['Strategist']) expect(P.unlockArchetype(w, c.id, k)).toMatch(/Tactician/); for (const k of ['Tactician', 'Strategist', 'CEO']) expect(P.unlockArchetype(w, c.id, k)).toBeNull(); expect(c.archetype).toBe('CEO'); expect(P.buyAbility(w, c.id, 'Recruiter/Advanced Look')).toBeNull();
    c.points = 0; c.abilities['CEO/More The Merrier'] = 1; expect(P.buyAbility(w, c.id, 'CEO/Gainz Getter')).toMatch(/Coach Points/);
  });
  it('every archetype grows from one that opens earlier, down to a base trunk', () => { for (const a of P.ARCHETYPES) { let x = a, n = 0; while (x.from) { const up = P.ARCHETYPE_BY_KEY.get(x.from)!; expect(up.level).toBeLessThan(x.level); x = up; expect(++n).toBeLessThan(5); } expect(x.group).toBe('Base'); } });
  it('13 archetypes, each with abilities', () => { expect(P.ARCHETYPES.length).toBe(13); for (const a of P.ARCHETYPES) expect(P.ABILITIES.filter((x) => x.archetype === a.key).length).toBeGreaterThanOrEqual(3); expect(new Set(P.ABILITIES.map((a) => a.key)).size).toBe(P.ABILITIES.length); });
  it('signature perk pays more XP', () => { const a = { ...w.coaches[w.userCoach]!, archetype: 'Tactician', xp: 0, abilities: {} }, b = { ...a, archetype: 'Motivator' }; P.coachXp(w, a, 'win'); P.coachXp(w, b, 'win'); expect(a.xp).toBeGreaterThan(b.xp); });
  it('mods are fast', () => { const t0 = performance.now(); for (let i = 0; i < 20000; i++) P.modsFor(w, i % 138); const ms = performance.now() - t0; console.log('20k modsFor', Math.round(ms), 'ms'); expect(ms).toBeLessThan(1000); });
});

describe('goals', () => {
  it('three active goals, met goals pay and raise security, missed ones lower it', () => {
    for (const t of w.teams) expect(t.ad.goals.length).toBe(3);
    const t = w.teams[3]!, hc = w.coaches[t.hc]!;
    const g = (target: number) => [{ key: 'wins', text: '', firm: true, target, progress: 0, by: w.year, dp: 40, status: 'active' as const }];
    hc.security = 60; t.ad.goals = g(1); t.w = 9; t.l = 3; expect(P.evaluateGoals(w)[3]).toBe(40); expect(hc.security).toBeGreaterThan(60); expect(t.ad.goals[0]!.status).toBe('done');
    hc.security = 60; t.ad.goals = g(10); t.w = 1; t.l = 11; expect(P.evaluateGoals(w)[3]).toBe(0); expect(hc.security).toBeLessThan(45); expect(t.ad.goals[0]!.status).toBe('failed');
  });
});

describe('carousel', () => {
  it('fills every chair once', () => { chairs(w); play(w, rng); P.evaluateGoals(w); P.carousel(w, rng); chairs(w); expect(w.news.some((n) => n.text.includes('hires'))).toBe(true); });
  it('first year coaches are safe, later the user can be fired and always has offers', () => {
    const u = w.coaches[w.userCoach]!; play(w, rng); u.security = 0; P.carousel(w, rng); expect(w.fired).toBe(false);
    w.year++; u.security = 0; P.carousel(w, rng); expect(w.fired).toBe(true); chairs(w); expect(u.teamId).toBeNull(); expect(w.jobOffers.length).toBeGreaterThanOrEqual(3);
    expect(P.takeJob(w, w.userTeam, rng)).toMatch(/not offered/); const to = w.jobOffers[0]!.teamId; expect(P.takeJob(w, to, rng)).toBeNull(); expect(w.userTeam).toBe(to); expect(w.teams[to]!.hc).toBe(u.id); chairs(w); expect(u.history.length).toBe(2);
  });
  it('interest is capped and coordinators can be hired', () => {
    for (let i = 0; i < 6; i++) expect(P.expressInterest(w, 20 + i)).toBeNull(); expect(P.expressInterest(w, 40)).toMatch(/6/); expect(P.expressInterest(w, 20)).toBeNull(); expect(w.interestedIn.length).toBe(5);
    w.phase = 'bowls'; const t = w.teams[w.userTeam]!; t.dp = 1000; const pool = P.coordinatorPool(w, t.id, 'OC'), pick = pool.find((x) => x.cost > 0)!; expect(P.hireCoordinator(w, t.id, 'OC', pick.coach.id, rng)).toBeNull(); expect(t.oc).toBe(pick.coach.id); expect(t.dp).toBe(1000 - pick.cost); chairs(w); expect(P.hireCoordinator(w, t.id, 'OC', -1, rng)).toMatch(/not available/);
  });
});

describe('leavers and draft', () => {
  it('about 2000 transfers, floors kept, 224 unique picks', () => {
    play(w, rng); w.phase = 'leaving'; w.leavers = P.computeLeavers(w, rng);
    const by: Record<string, number> = {}; for (const l of w.leavers) by[l.reason] = (by[l.reason] ?? 0) + 1; console.log(by);
    const tr = w.leavers.filter((l) => l.reason.startsWith('Transfer')).length; expect(tr).toBeGreaterThan(1400); expect(tr).toBeLessThan(2500);
    for (const p of Object.values(w.players)) if (p.year === 3) expect(w.leavers.some((l) => l.playerId === p.id)).toBe(true);
    const target = w.leavers.find((l) => l.persuadable)!, t = w.teams[target.teamId]!; const r = P.persuade(w, target.playerId, rng, t.dp + 1); expect(r.error).toMatch(/Not enough money/); expect(P.persuade(w, target.playerId, rng).error).toBeNull(); expect(P.persuade(w, target.playerId, rng).error).toMatch(/already/);
    const list = P.runDraft(w, w.leavers, rng); expect(list.length).toBe(224); expect(new Set(list.map((d) => d.playerId)).size).toBe(224); expect(list[223]!.round).toBe(7);
    const portal = P.removeLeavers(w); expect(portal.length).toBeGreaterThan(1300); const n = P.rosterIndex(w); for (const r2 of n) expect(r2.length).toBeGreaterThanOrEqual(40);
    for (const x of w.teams) for (const pos of POSITIONS) for (const id of x.depth[pos]) expect(w.players[id]).toBeTruthy();
  });
  it('money, playing time and dealbreakers drive the risk', () => {
    const t = w.teams[5]!, star = w.players[t.depth.WR[0]!]!; star.dealbreaker = null; star.nilExpected = 80; star.nil = 80; const ok = P.leavingRisk(w, star).risk; star.nil = 0; const poor = P.leavingRisk(w, star); expect(poor.risk).toBeGreaterThan(ok + 0.15); expect(poor.reason).toBe('Transfer: money');
    star.nil = 80; star.dealbreaker = { key: 'conferencePrestige', min: 100 }; expect(P.leavingRisk(w, star).reason).toBe('Transfer: dealbreaker');
  });
  it('cuts to 85 keeping specialists', () => { addRoster(w, rng, 7); w.teams[7]!.depth = { ...w.teams[7]!.depth }; P.cutDown(w, 7); const l = Object.values(w.players).filter((p) => p.teamId === 7); expect(l.length).toBe(85); expect(l.filter((p) => p.pos === 'QB').length).toBeGreaterThanOrEqual(2); expect(l.some((p) => p.pos === 'K')).toBe(true); });
});

it('30 years: prestige bounded and ordered, money sane, chairs full, same seed same world', () => {
  const run = () => {
    const x = make(7); const start = x.w.teams.map((t) => t.prestige);
    for (let y = 0; y < 30; y++) {
      play(x.w, x.rng); x.w.phase = 'recap'; const dp = P.evaluateGoals(x.w); P.carousel(x.w, x.rng); P.endOfYearProgram(x.w, x.rng, dp);
      if (x.w.fired) P.takeJob(x.w, x.w.jobOffers[0]!.teamId, x.rng);
      for (const t of x.w.teams) { expect(t.dp).toBeGreaterThanOrEqual(0); expect(t.prestige).toBeGreaterThanOrEqual(2); expect(t.prestige).toBeLessThanOrEqual(100); }
      x.w.year++; x.w.phase = 'preseason'; x.w.news = []; P.startSeasonProgram(x.w, x.rng);
    }
    return { ...x, start };
  };
  const a = run(), end = a.w.teams.map((t) => t.prestige); chairs(a.w);
  const top = a.start.map((p, i) => [p, end[i]!] as const).sort((x, y) => y[0] - x[0]), avg = (l: (readonly [number, number])[]) => l.reduce((s, v) => s + v[1], 0) / l.length;
  const hcs = a.w.teams.map((t) => a.w.coaches[t.hc]!);
  console.log('prestige top20', avg(top.slice(0, 20)), 'bottom20', avg(top.slice(-20)), 'facilities', [1, 2, 3, 4, 5].map((f) => a.w.teams.filter((t) => t.facility === f).length), 'coaches', Object.keys(a.w.coaches).length, 'budget', Math.min(...a.w.teams.map((t) => t.dpBudget)), Math.max(...a.w.teams.map((t) => t.dpBudget)), 'HC level', Math.max(...hcs.map((c) => c.level)), 'HC age', hcs.reduce((s, c) => s + c.age, 0) / 138, 'user', a.w.coaches[a.w.userCoach]!.prestige);
  expect(avg(top.slice(0, 20))).toBeGreaterThan(avg(top.slice(-20)) + 30); expect(Object.keys(a.w.coaches).length).toBeLessThan(520);
  expect(JSON.stringify(run().w)).toBe(JSON.stringify(a.w));
});
it('fires a believable number of head coaches each year', () => {
  const counts: number[] = []; for (let y = 0; y < 6; y++) { play(w, rng); w.phase = 'recap'; w.news = []; const dp = P.evaluateGoals(w); P.carousel(w, rng); counts.push(w.news.filter((n) => n.text.includes('as head coach')).length); P.endOfYearProgram(w, rng, dp); if (w.fired) P.takeJob(w, w.jobOffers[0]!.teamId, rng); w.year++; w.phase = 'preseason'; P.startSeasonProgram(w, rng); }
  console.log('new HCs per year', counts); const m = counts.reduce((a, b) => a + b) / 6; expect(m).toBeGreaterThan(10); expect(m).toBeLessThan(45);
});
