import { describe, expect, test } from 'vitest';
import type { GameInput, GameResult, StatLine } from '../core/types';
import { Rng } from '../core/rng';
import { addStats } from '../core/util';
import { TEAMS } from '../data/teams';
import { SCHEMES, simGame } from './index';
import { CLEAR, input, makeSide, type Over } from './test/fixture';
import { measure } from './test/measure';

const rng = Rng.fromSeed(2027);
const slate = TEAMS.map((t) => makeSide(t.ovr, rng, { scheme: t.offense, teamId: t.id }));
const even = Array.from({ length: 24 }, () => makeSide(78, rng, { scheme: rng.pick(TEAMS).offense }));
const mixed = (x: Partial<GameInput> = {}): GameInput => { const a = rng.pick(TEAMS); return input(slate[a.id]!, slate[rng.pick(TEAMS.filter((t) => t !== a && (t.conf === a.conf || rng.chance(0.3)))).id]!, { neutral: false, homeEdge: 0.6, ...x }); };
const evenGame = () => input(rng.pick(even.slice(0, 12)), rng.pick(even.slice(12)));

function audit(i: GameInput, g: GameResult) {
  for (const s of [0, 1] as const) {
    const side = s ? i.away : i.home, foe = s ? i.home : i.away, b = g.box[s], o = g.box[s ? 0 : 1];
    const sum = (ps: typeof side) => { const t: StatLine = {}; for (const p of ps.players) if (g.players[p.id]) addStats(t, g.players[p.id]!); return (k: keyof StatLine) => t[k] ?? 0; };
    const me = sum(side), th = sum(foe);
    expect([me('passAtt'), me('passCmp'), me('passYds'), me('rushAtt'), me('rushYds')]).toEqual([b.passAtt, b.passCmp, b.passYds, b.rushAtt, b.rushYds]);
    expect([me('rec'), me('recYds'), me('recTD')]).toEqual([b.passCmp, b.passYds, me('passTD')]);
    expect(b.yards).toBe(b.passYds + b.rushYds);
    expect(b.plays).toBe(b.passAtt + b.rushAtt);
    expect([me('sacked'), me('sacksAllowed'), th('sacks'), o.sacks].every((v) => v === me('sacked'))).toBe(true);
    expect([me('passInt'), th('int')]).toEqual([b.ints, b.ints]);
    expect([me('fumLost'), th('fr')]).toEqual([b.fumLost, b.fumLost]);
    expect(me('fum')).toBe(th('ff'));
    expect(me('tgt')).toBeLessThanOrEqual(b.passAtt);
    expect(me('pressuresAllowed')).toBe(th('pressures'));
    const two = g.scoring.filter((e) => e.side === s && e.kind === '2PT').length;
    const tds = me('passTD') + me('rushTD') + me('krTD') + me('prTD') + me('defTD');
    expect(g.scoring.filter((e) => e.side === s && e.kind === 'TD').length).toBe(tds);
    expect(6 * tds + me('xpm') + 2 * two + 3 * me('fgm') + 2 * me('safeties')).toBe(b.points);
    expect(b.q.reduce((x, y) => x + y, 0)).toBe(b.points);
    expect(b.q.length).toBe(g.ot ? 5 : 4);
    expect(b.third[0]).toBeLessThanOrEqual(b.third[1]); expect(b.redzone[0]).toBeLessThanOrEqual(b.redzone[1]);
  }
  expect(g.box[0].top + g.box[1].top).toBeCloseTo(3600, 5);
  expect(g.box[0].points).not.toBe(g.box[1].points);
  const end = g.scoring[g.scoring.length - 1]; if (end) expect([end.home, end.away]).toEqual([g.box[0].points, g.box[1].points]);
  for (const id in g.players) for (const v of Object.values(g.players[id]!)) expect(Number.isFinite(v)).toBe(true);
}

describe('accounting', () => {
  test('player lines, box score and scoring agree in 800 games', () => {
    let ot = 0;
    for (let n = 0; n < 800; n++) { const i = mixed({ log: n % 10 === 0 }), g = simGame(i, rng); audit(i, g); if (g.ot) ot++; if (i.log) expect(g.log.length).toBeGreaterThan(100); else expect(g.log.length).toBe(0); }
    expect(ot).toBeGreaterThan(5);
  });
  test('the input is left untouched and the same seed gives the same game', () => {
    const i = mixed({ log: true }), copy = structuredClone(i);
    const a = simGame(i, Rng.fromSeed(5)), b = simGame(copy, Rng.fromSeed(5));
    expect(i).toEqual(copy); expect(a).toEqual(b); expect(simGame(i, Rng.fromSeed(6))).not.toEqual(a);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
  });
});

describe('realism against 336 real games', () => {
  const band = (v: number, lo: number, hi: number) => { expect(v).toBeGreaterThan(lo); expect(v).toBeLessThan(hi); };
  test.each([['even teams', evenGame], ['a real slate', () => mixed()]] as const)('%s', (_, make) => {
    const s = measure(make, 2000, rng);
    band(s.ppg, 25, 29.5); band(s.cmp, 0.6, 0.65); band(s.ypa, 7, 7.9); band(s.ypc, 3.85, 4.5); band(s.att, 28, 35); band(s.rush, 32, 38); band(s.yds, 350, 405);
    band(s.sacks, 1.5, 2.3); band(s.ints, 0.6, 0.95); band(s.to, 1.05, 1.5); band(s.third, 0.36, 0.43); band(s.fourth, 1.3, 2.3); band(s.fd, 19, 23.5); band(s.drives, 11, 12.8); band(s.plays, 63, 70); band(s.pen, 5, 7.2); band(s.fg, 0.73, 0.83); band(s.fga, 1.2, 1.9);
  });
  test('kneel downs and the clock: no endless or tiny games', () => { for (let n = 0; n < 200; n++) { const g = simGame(mixed(), rng); band(g.box[0].plays + g.box[1].plays, 85, 220); } });
});

describe('win probability', () => {
  test.each([[0, 0.45, 0.55], [5, 0.7, 0.81], [10, 0.87, 0.95], [18, 0.965, 1.001]])('overall gap %i', (gap, lo, hi) => {
    const A = Array.from({ length: 10 }, () => makeSide(78 + gap / 2, rng)), B = Array.from({ length: 10 }, () => makeSide(78 - gap / 2, rng));
    const s = measure(() => input(rng.pick(A), rng.pick(B)), 1500, rng);
    expect(s.win).toBeGreaterThan(lo); expect(s.win).toBeLessThan(hi); expect(s.sd).toBeGreaterThan(13.5); expect(s.sd).toBeLessThan(17);
  });
  test('home field is worth two to four points', () => { const s = measure(() => ({ ...evenGame(), neutral: false, homeEdge: 0.6 }), 3000, rng); expect(s.margin).toBeGreaterThan(1.3); expect(s.margin).toBeLessThan(5); });
});

describe('cause and effect', () => {
  const foe = Array.from({ length: 10 }, () => makeSide(78, rng));
  const run = (o: Parameters<typeof makeSide>[2] = {}, x: Partial<GameInput> = {}, side: 0 | 1 = 0) => { const t = Array.from({ length: 10 }, () => makeSide(78, rng, o)); return measure(() => input(rng.pick(t), rng.pick(foe), x), 1300, rng, side); };
  const all = (ps: string[], v: number): { pos: Over } => ({ pos: Object.fromEntries(ps.map((p) => [p, v])) });
  const base = run();
  test('a better line runs better and gives up fewer sacks', () => { const s = run(all(['LT', 'LG', 'C', 'RG', 'RT'], 90)); expect(s.ypcNoSack).toBeGreaterThan(base.ypcNoSack + 0.15); expect(s.sacks).toBeLessThan(base.sacks * 0.85); expect(s.margin).toBeGreaterThan(base.margin + 1); });
  test('a better quarterback completes more and gains more', () => { const s = run(all(['QB'], 92)); expect(s.cmp).toBeGreaterThan(base.cmp + 0.02); expect(s.ypa).toBeGreaterThan(base.ypa + 0.3); expect(s.ints).toBeLessThan(base.ints); expect(s.margin).toBeGreaterThan(base.margin + 3); });
  test('better receivers help the passing game', () => { const s = run(all(['WR'], 92)); expect(s.ypa).toBeGreaterThan(base.ypa + 0.2); });
  test('better corners cut completions', () => { const s = run(all(['CB'], 92), {}, 1), b = run({}, {}, 1); expect(s.cmp).toBeLessThan(b.cmp - 0.008); expect(s.ypa).toBeLessThan(b.ypa); });
  test('a better front stops the run and gets home', () => { const s = run(all(['LE', 'RE', 'DT', 'MLB', 'LOLB', 'ROLB'], 90), {}, 1), b = run({}, {}, 1); expect(s.ypcNoSack).toBeLessThan(b.ypcNoSack - 0.15); expect(s.sacks).toBeGreaterThan(b.sacks * 1.15); });
  test('pass lean moves the play calling', () => { const s = run({ strategy: { passLean: 80 } }), q = run({ strategy: { passLean: 20 } }); expect(s.att).toBeGreaterThan(base.att + 5); expect(q.att).toBeLessThan(base.att - 5); });
  test('schemes look like themselves', () => { const fx = run({ scheme: 'flexbone' }), ar = run({ scheme: 'airraid' }); expect(fx.rush).toBeGreaterThan(44); expect(fx.att).toBeLessThan(20); expect(ar.att).toBeGreaterThan(34); });
  test('no scheme is a trap or a cheat code', () => { const m = (Object.keys(SCHEMES) as (keyof typeof SCHEMES)[]).map((scheme) => [scheme, run({ scheme }).margin - base.margin] as const); console.log(m.map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); for (const [k, v] of m) { expect(v, k).toBeGreaterThan(-3.5); expect(v, k).toBeLessThan(3.5); } });
  test('the end of games makes sense', () => {
    let goal = 0, blown = 0, fouls = 0;
    for (let i = 0; i < 2500; i++) { const g = simGame(input(rng.pick(foe), rng.pick(foe), { log: true }), rng), reg = g.log.filter((l) => l.q <= 4); if (g.log.some((l) => l.ytg === 0 && l.kind !== 'kickoff' && l.kind !== 'xp' && l.down > 0)) goal++; const last = reg.at(-1)!; if (last.kind === 'flag' && /Offside|Defensive|interference|Personal/.test(last.text)) fouls++; const k = reg.find((l) => l.q === 4 && l.kind === 'kneel'); if (k) { const lead = k.side === 0 ? k.home - k.away : k.away - k.home, end = k.side === 0 ? g.box[0].points - g.box[1].points : g.box[1].points - g.box[0].points; if (lead > 0 && end <= 0) blown++; } }
    expect(goal).toBe(0); expect(blown).toBe(0); expect(fouls).toBe(0);
  });
  test('tempo adds plays', () => { expect(run({ strategy: { tempo: 95 } }).plays).toBeGreaterThan(run({ strategy: { tempo: 10 } }).plays + 5); });
  test('blitzing gets sacks and gives up big plays', () => {
    const go = (blitz: number) => { let big = 0, cmp = 0; const t = Array.from({ length: 8 }, () => makeSide(78, rng, { strategy: { blitz } })); const s = measure(() => input(rng.pick(t), rng.pick(foe), { log: true }), 900, rng, 1, (_, g) => { for (const l of g.log) if (l.side === 1 && l.kind === 'pass') { cmp++; const m = /(\d+) y/.exec(l.text); if (m && +m[1]! >= 25) big++; } }); return { sacks: s.sacks, big: big / cmp }; };
    const hi = go(95), lo = go(5); expect(hi.sacks).toBeGreaterThan(lo.sacks * 1.2); expect(hi.big).toBeGreaterThan(lo.big);
  });
  test('loading the box stops the run and opens the pass', () => { const hi = run({ strategy: { boxFocus: 90 } }, {}, 1), lo = run({ strategy: { boxFocus: 10 } }, {}, 1); expect(hi.ypcNoSack).toBeLessThan(lo.ypcNoSack - 0.3); expect(hi.ypa).toBeGreaterThan(lo.ypa + 0.2); });
  test('wind hurts kicking and throwing', () => { const s = run({}, { weather: { ...CLEAR, wind: 32 } }); /* coaches stop trying long ones, so makes fall more than the percentage */ expect(s.fg).toBeLessThan(base.fg - 0.02); expect(s.fg * s.fga).toBeLessThan(base.fg * base.fga * 0.85); expect(s.ypa).toBeLessThan(base.ypa); });
  test('aggression goes for it', () => { expect(run({ strategy: { aggression: 95 } }).fourth).toBeGreaterThan(run({ strategy: { aggression: 5 } }).fourth + 0.5); });
});

describe('people', () => {
  test('a season has believable leaders and snaps', () => {
    const t = makeSide(80, rng), foes = slate.slice(0, 12), tot: Record<number, StatLine> = {};
    for (let n = 0; n < 48; n++) { const g = simGame(input(t, foes[n % 12]!), rng); for (const p of t.players) if (g.players[p.id]) addStats((tot[p.id] ??= {}), g.players[p.id]!); }
    const at = (pos: string, k: keyof StatLine) => t.players.filter((p) => p.pos === pos).map((p) => (tot[p.id]?.[k] ?? 0) / 4).sort((a, b) => b - a);
    const tg = t.players.reduce((a, p) => a + (tot[p.id]?.tgt ?? 0), 0) / 4, wr = at('WR', 'tgt');
    expect(wr[0]! / tg).toBeGreaterThan(0.16); expect(wr[0]! / tg).toBeLessThan(0.36);
    expect(at('WR', 'recYds')[0]!).toBeGreaterThan(550); expect(at('WR', 'recYds')[0]!).toBeLessThan(1500);
    const hb = at('HB', 'rushAtt'); expect(hb[0]!).toBeGreaterThan(130); expect(hb[0]!).toBeLessThan(300); expect(hb[1]!).toBeGreaterThan(40);
    const tk = t.players.map((p) => (tot[p.id]?.tkl ?? 0) / 4).sort((a, b) => b - a); expect(tk[0]!).toBeGreaterThan(70); expect(tk[0]!).toBeLessThan(170);
    const sk = t.players.map((p) => (tot[p.id]?.sacks ?? 0) / 4).sort((a, b) => b - a); expect(sk[0]!).toBeGreaterThan(3); // flat 80 front, so nobody stands out
    expect(sk[0]!).toBeLessThan(14);
  });
  test('a blowout plays the reserves', () => { const a = makeSide(91, rng), b = makeSide(69, rng); let bench = 0; for (let n = 0; n < 20; n++) { const g = simGame(input(a, b), rng); if ((g.players[a.depth.QB[1]!]?.snaps ?? 0) > 0) bench++; } expect(bench).toBeGreaterThan(10); });
  test('a gutted roster still fields eleven', () => {
    const o = { counts: { QB: 0, K: 0, P: 0, TE: 0, LT: 0, C: 1, CB: 1, FS: 0, HB: 1, WR: 4, LE: 1, RE: 1, DT: 2, MLB: 1, LOLB: 1, ROLB: 1, LG: 1, RG: 1, RT: 1, SS: 1, FB: 0 } };
    for (let n = 0; n < 60; n++) { const i = input(makeSide(75, rng, o), makeSide(75, rng), { log: n % 2 === 0 }); audit(i, simGame(i, rng)); }
  });
  test('injuries are rare, named and last weeks', () => { let k = 0; for (let n = 0; n < 400; n++) for (const x of simGame(mixed(), rng).injuries) { k++; expect(x.weeks).toBeGreaterThan(0); } expect(k / 400).toBeGreaterThan(0.4); expect(k / 400).toBeLessThan(1.5); });
  test('under 2.5 ms per game', () => { const t = performance.now(); for (let n = 0; n < 500; n++) simGame(mixed(), rng); expect((performance.now() - t) / 500).toBeLessThan(2.5); });
});
