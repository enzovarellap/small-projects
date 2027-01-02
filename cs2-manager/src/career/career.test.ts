import { beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('../engine', async (real) => (await import('./fast')).fastEngine(await real()));
import { academyOf, lineup, rosterOf } from '../club';
import { toDay, toIso } from '../core/date';
import { Rng } from '../core/rng';
import type { Goal, World } from '../core/types';
import * as W from '../world';
import * as C from './index';
import { settleGoals } from './goals';

const clone = (w: World): World => JSON.parse(JSON.stringify(w));
const game = (seed: number, team?: string): World => W.newWorld({ seed, manager: 'Ana', ...(team ? { team } : { create: { name: 'Nova', tag: 'NV', color: '#ffffff', region: 'americas' as const } }) });
const rngOf = (w: World): Rng => new Rng(w.rng);
/** Joga sozinho. `each` vê cada passo; devolver true para. */
function play(w: World, each: (s: W.Step) => boolean | void): void {
  for (let i = 0; i < 200_000; i++) {
    const s = W.step(w); if (each(s)) return;
    if (s.kind === 'decision') W.decide(w, s.d.id, s.d.choices[0]!.id);
    else if (s.kind === 'off') expect(C.offDone(w, rngOf(w)).ok).toBe(true);
    else if (s.kind === 'match') { W.beginSeries(w, s.ev, s.s); W.vetoAuto(w); while (!W.seriesOver(w)) { W.beginMap(w); W.simRestOfMap(w); W.closeMap(w); } W.closeUserSeries(w); }
    else if (s.kind === 'fired') { const o = w.offers[0]; if (!o) return; expect(C.takeJob(w, o.team, rngOf(w)).ok).toBe(true); }
  }
  throw Error('não terminou');
}
/** Fecha o ano sem jogar: só o que a carreira olha. */
function endYear(w: World): void { for (const e of w.events) if (e.year === w.year) { e.status = 'done'; e.teams = []; } w.day = toDay(`${w.year}-12-13`); }
const goal = (o: Partial<Goal>): Goal => ({ key: 'wins', text: 'Vencer 1 série', target: 1, now: 0, by: 0, firm: false, xp: 50, status: 'active', ...o });

describe('árvore', () => {
  it('compra na ordem, gasta pontos e soma os efeitos', () => {
    const w = game(1); w.coach.points = 100;
    expect(C.NODES).toHaveLength(24); for (const b of C.BRANCHES) expect(C.NODES.filter((n) => n.branch === b)).toHaveLength(6);
    expect(C.canBuy(w, 'tr5').ok).toBe(false); expect(C.buyNode(w, 'tr1').ok).toBe(true); expect(C.buyNode(w, 'tr1').ok).toBe(false); expect(w.coach.mods.trainXp).toBe(5); expect(w.coach.points).toBe(99);
    for (let i = 0; i < 3; i++) for (const n of C.NODES) C.buyNode(w, n.key);
    expect(w.coach.nodes).toHaveLength(24); expect(w.coach.points).toBe(68);
    expect(w.coach.mods).toEqual({ trainXp: 25, scoutHours: 6, scoutSight: 0.5, persuade: 30, wageCut: 12, mapPrep: 3, gameday: 0.015, energy: 1.5, morale: 6, sponsor: 15, coachXp: 20 });
    w.coach.points = 0; w.coach.nodes = []; expect(C.canBuy(w, 'ol1')).toEqual({ ok: false, why: 'Suba de nível para ganhar pontos' });
  });
});

describe('metas e emprego', () => {
  it('três metas, a primeira firme, para qualquer time', () => {
    const w = game(2);
    for (const t of Object.values(w.teams)) { w.userTeam = t.id; const g = C.goalsFor(w, rngOf(w)); expect(g).toHaveLength(3); expect(g.map((x) => x.firm)).toEqual([true, false, false]); expect(new Set(g.map((x) => x.key)).size).toBe(3); for (const x of g) expect(x.by).toBe(toDay('2027-06-30')); }
  });
  it('quem chega à academy no meio do semestre conta; rebaixado e promovido de novo, não', () => {
    const w = game(3, 'MIBR'), kid = academyOf(w, w.userTeam)[0]!, old = rosterOf(w, w.userTeam).at(-1)!, now = () => w.goals[0]!.now, kids = String(w.flags['ca:kids']).split(',').filter((x) => x !== String(kid.id)).join(',');
    w.flags['ca:kids'] = kids; w.goals = [goal({ key: 'kid', target: 9, by: toDay('2027-06-30') })]; old.squad = 'academy'; C.careerDay(w, rngOf(w)); old.squad = 'main'; C.careerDay(w, rngOf(w)); expect(now()).toBe(0); kid.squad = 'main'; C.careerDay(w, rngOf(w)); expect(now()).toBe(1);
  });
  it('fecha uma vez só, na hora ou na virada', () => {
    const w = game(3, 'MIBR'), kid = academyOf(w, w.userTeam)[0]!;
    w.goals = [goal({ key: 'rank', target: 1, firm: true, by: toDay('2027-06-30') }), goal({ key: 'kid', by: toDay('2027-06-30') })];
    C.careerDay(w, rngOf(w)); expect(w.goals.map((g) => g.status)).toEqual(['active', 'active']); const xp = w.coach.xp;
    kid.squad = 'main'; C.careerDay(w, rngOf(w)); C.careerDay(w, rngOf(w)); expect(w.goals[1]!.status).toBe('done'); expect(w.coach.xp).toBe(xp + 50);
    const old = w.goals; w.day = toDay('2027-07-01'); C.careerDay(w, rngOf(w)); expect(old.map((g) => g.status)).toEqual(['failed', 'done']); expect(w.coach.trust).toBe(50);
    expect(w.goals).not.toBe(old); expect(w.goals[0]!.by).toBe(toDay('2027-12-31')); C.careerDay(w, rngOf(w)); expect(w.coach.trust).toBe(50);
  });
  it('confiança baixa avisa antes, demite depois e traz proposta', () => {
    const w = game(4, 'MIBR'), miss = () => [goal({ key: 'rank', target: 1, now: 50, firm: true }), goal({ key: 'major', target: 9 }), goal({ key: 'win:S', target: 9 })];
    w.coach.trust = 20; w.goals = miss(); w.day = toDay('2027-07-01'); C.careerDay(w, rngOf(w)); expect(w.fired).toBe(false); expect(w.news.some((n) => n.text.includes('A diretoria avisa'))).toBe(true);
    w.goals = miss(); endYear(w); C.careerDay(w, rngOf(w)); expect(w.fired).toBe(true); expect(C.firedWhy(w)).toBe('metas');
    const r = w.teams[w.userTeam]!.rank; expect(w.offers.length).toBeGreaterThanOrEqual(1); expect(w.offers.length).toBeLessThanOrEqual(3); for (const o of w.offers) expect(w.teams[o.team]!.rank).toBeGreaterThan(r);
    expect(C.takeJob(w, w.offers[0]!.team, rngOf(w)).ok).toBe(true); expect(w.fired).toBe(false); expect(w.coach.trust).toBe(60);
  });
  it('demissão por dívida também traz proposta', () => { const w = game(5); w.teams[w.userTeam]!.money = -9e5; w.fired = true; C.careerDay(w, rngOf(w)); expect(w.offers.length).toBeGreaterThan(0); });
  it('boa campanha chama time melhor, e a proposta vence', () => {
    let hit = 0;
    for (let seed = 1; seed <= 8; seed++) { const w = game(seed, 'Envy'), me = w.teams[w.userTeam]!; w.flags['ca:rank0'] = me.rank; me.rank = 20; w.day = toDay('2027-07-01'); C.careerDay(w, rngOf(w)); if (!w.offers.length) continue; hit++; for (const o of w.offers) expect(w.teams[o.team]!.rank).toBeLessThan(20); w.day += 22; C.careerDay(w, rngOf(w)); expect(w.offers).toHaveLength(0); }
    expect(hit).toBeGreaterThan(3);
  });
  it('trocar de time não deixa nada para trás', () => {
    const w = game(6), old = w.teams[w.userTeam]!, to = Object.values(w.teams).find((t) => t.rank === 30)!;
    for (const p of rosterOf(w, old.id).slice(0, 3)) p.bench = true; rosterOf(w, old.id)[4]!.teamId = null; old.money = -2e5; w.flags.redMonths = 1;
    w.scout.targets = [{ id: 5, since: 1, interest: 9, rivals: [], plan: [], log: [] }]; w.scout.know = { 5: 2 }; w.scout.used = 4;
    expect(C.takeJob(w, to.id, rngOf(w)).ok).toBe(false); w.offers = [{ team: to.id, until: w.day + 9, why: 'x' }];
    const ev = w.events[0]!; ev.status = 'live'; ev.teams = [old.id]; expect(C.takeJob(w, to.id, rngOf(w)).ok).toBe(false); ev.teams = [to.id]; expect(C.takeJob(w, to.id, rngOf(w)).ok).toBe(false); ev.status = 'next'; ev.teams = [];
    w.live = {} as World['live']; expect(C.takeJob(w, to.id, rngOf(w)).ok).toBe(false); delete w.live;
    expect(C.takeJob(w, to.id, rngOf(w))).toEqual({ ok: true }); expect(w.userTeam).toBe(to.id);
    for (const t of Object.values(w.teams)) { expect(rosterOf(w, t.id).length).toBeGreaterThanOrEqual(5); expect(lineup(w, t.id)).toHaveLength(5); expect(Number.isFinite(t.money)).toBe(true); }
    expect(Object.values(w.players).some((p) => p.bench)).toBe(false); expect(old.money).toBeGreaterThan(0); expect(w.flags.redMonths).toBeUndefined();
    expect(w.scout).toMatchObject({ targets: [], used: 0, know: { 5: 2 } }); expect([w.offers, w.ledger, w.decisions]).toEqual([[], [], []]); expect(w.goals).toHaveLength(3); expect(w.coach.history.map((h) => h.team)).toEqual(['Nova', to.name]);
  });
});

describe('fim de temporada', () => {
  it('quem não é convencido sai, e o time continua com cinco', () => {
    const w = game(7, 'MIBR'); endYear(w); for (const p of [...rosterOf(w, w.userTeam), ...academyOf(w, w.userTeam)]) { p.contractEnd = w.day + 30; p.morale = 5; }
    C.careerDay(w, rngOf(w)); expect(C.offTick(w, rngOf(w))).toBe(true); expect(C.offTick(w, rngOf(w))).toBe(false); expect(C.offDone(w, rngOf(w)).ok).toBe(true); expect(C.offDone(w, rngOf(w)).ok).toBe(false);
    w.day++; expect(C.offTick(w, rngOf(w))).toBe(true); const o = w.off!; expect(o.step).toBe('saidas'); expect(o.talks).toBe(2); expect(o.leavers.length).toBeGreaterThan(4);
    const ids = o.leavers.map((l) => l.id), talks = ids.slice(0, 3).map((id) => C.persuade(w, id, rngOf(w))); expect(talks.map((t) => t.ok)).toEqual([true, true, false]); expect(C.persuade(w, ids[0]!, rngOf(w)).ok).toBe(false);
    const before = ids.length; C.offDone(w, rngOf(w)); const left = ids.filter((id) => w.players[id]!.teamId !== w.userTeam); expect(left.length).toBeGreaterThan(0); expect(left.length).toBeLessThanOrEqual(2); expect(before - left.length).toBeGreaterThan(2); for (const id of ids) { const p = w.players[id]!, l = o.leavers.find((x) => x.id === id)!; if (p.teamId === w.userTeam && l.stays && l.why.startsWith('Contrato')) expect(p.contractEnd).toBeGreaterThan(w.day + 300); } expect(lineup(w, w.userTeam)).toHaveLength(5);
  });
  it('cada treino rende o que promete', () => {
    for (const c of C.CAMPS) {
      const w = game(8, 'MIBR'); w.off = { year: 2027, step: 'treino', next: w.day, wait: true, leavers: [], talks: 0, gains: [] }; const t = w.teams[w.userTeam]!, m0 = t.maps.de_nuke, sum = () => rosterOf(w, t.id).concat(academyOf(w, t.id)).reduce((a, p) => a + p.ovr, 0), s0 = sum(), mo = rosterOf(w, t.id)[0]!.morale;
      expect(C.setCamp(w, c.key).ok).toBe(true); C.offDone(w, rngOf(w)); expect(C.setCamp(w, 'mira').ok).toBe(false); expect(w.off!.gains.every((g) => g.after >= g.before)).toBe(true);
      if (c.key === 'mapas') expect(t.maps.de_nuke).toBeCloseTo(m0 + C.campMaps(w)); else if (c.key === 'descanso') expect(rosterOf(w, t.id)[0]!.morale).toBeCloseTo(mo + 15); else expect(sum()).toBeGreaterThan(s0);
      for (const p of Object.values(w.players)) expect(p.ovr).toBeLessThanOrEqual(Math.max(p.pot, p.ovr));
    }
  });
  it('sem resposta do usuário, tudo fecha antes do primeiro torneio', () => { const w = game(9, 'MIBR'); endYear(w); C.careerDay(w, rngOf(w)); C.offTick(w, rngOf(w)); while (w.off && w.day < toDay('2028-01-10')) { w.day++; C.careerDay(w, rngOf(w)); C.offTick(w, rngOf(w)); } expect(w.off).toBeUndefined(); expect(toIso(w.day)).toBe('2028-01-06'); expect(w.goals[0]!.by).toBe(toDay('2028-06-30')); });
});

describe('o ano inteiro no mundo de verdade', () => {
  let w: World, copy: World; const steps: string[] = [], maps: Record<number, number> = {}; let july = 0, met = 0, all = 0, rows: C.TopRow[] = [];
  beforeAll(() => {
    w = game(11, 'FURIA'); let goals = w.goals;
    play(w, (s) => {
      if (s.kind === 'off' && steps.at(-1) !== w.off!.step) steps.push(w.off!.step);
      if (w.goals !== goals) { for (const g of goals) { expect(g.status).not.toBe('active'); all++; if (g.status === 'done') met++; } goals = w.goals; }
      if (s.kind === 'day' && toIso(w.day) === '2027-07-01') for (const p of Object.values(w.players)) { july++; maps[p.id] = p.history.at(-1)?.maps ?? 0; }
      if (s.kind === 'off' && w.off!.step === 'premios' && !copy) { rows = C.topPlayers(w, 20); for (const p of Object.values(w.players)) maps[p.id] = (maps[p.id] ?? 0) + p.season.maps; copy = clone(w); return; }
      return toIso(w.day) === '2028-01-12';
    });
  }, 60_000);
  it('passa pelas quatro etapas e começa o ano livre', () => { expect(steps).toEqual(['premios', 'saidas', 'mercado', 'treino']); expect(w.off).toBeUndefined(); expect(w.year).toBe(2028); expect(w.goals).toHaveLength(3); expect(w.goals[0]!.by).toBe(toDay('2028-06-30')); expect(w.coach.history.at(-1)!.year).toBe(2028); expect(all).toBe(6); expect(met).toBeGreaterThan(0); expect(w.coach.level).toBeGreaterThan(2); });
  it('top 20 em ordem, com os mapas do ano todo', () => {
    const b = w.books[0]!; expect(july).toBeGreaterThan(500); expect(b.year).toBe(2027); expect(b.top20).toHaveLength(20); expect(new Set(b.top20.map((x) => x.id)).size).toBe(20); expect(b.top20.map((x) => x.id)).toEqual(rows.map((x) => x.id));
    for (let i = 1; i < 20; i++) expect(rows[i]!.score).toBeLessThanOrEqual(rows[i - 1]!.score);
    for (const x of b.top20) expect(x.maps).toBe(maps[x.id]);
    expect(b.majors).toHaveLength(2); expect(b.majors.every((m) => m.team && m.mvp)).toBe(true); expect(b.user.w).toBe(w.coach.history[0]!.w); expect(b.user.titles).toHaveLength(w.coach.titles); expect(b.rookie).toBeDefined();
  });
  it('salvar e abrir no meio das etapas dá o mesmo resultado', () => {
    const a = clone(copy), b = clone(copy), run = (x: World, reload: boolean): World => { let y = x; for (let i = 0; i < 200 && y.off; i++) { const s = W.step(y); if (s.kind === 'off') C.offDone(y, rngOf(y)); else if (s.kind === 'decision') W.decide(y, s.d.id, s.d.choices[0]!.id); if (reload) y = clone(y); } return y; };
    const x = run(a, false); expect(x.off).toBeUndefined(); expect(run(b, true)).toEqual(x); expect(clone(x)).toEqual(x);
  });
  it('save antigo no meio do ano não perde o que já foi jogado', () => { const o = clone(copy), want = rows[0]!; delete o.flags['ca:top']; for (const e of o.events) for (const s of e.series) for (const m of s.maps) m.stats = {}; C.startCareer(o, rngOf(o)); const got = C.topPlayers(o, 20).find((r) => r.id === want.id)!; expect(got.maps).toBe(want.maps); expect(Math.abs(got.rating - want.rating)).toBeLessThan(0.02); });
});
it('confiança fica entre 0 e 100', () => { const w = game(12); w.coach.trust = 99; w.goals = [goal({ status: 'done', firm: true })]; settleGoals(w); expect(w.coach.trust).toBeLessThanOrEqual(100); });
