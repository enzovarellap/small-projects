import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import type { CalendarEvent, Player, World } from '../core/types';
import { academyOf, MAX_ACADEMY, MAX_MAIN, rosterOf, setBench } from '../club';
import { ageOn, makeProspect } from '../players';
import { ACT_COST, addTarget, askOf, bargain, countPromise, feeOf, targetsOf, dropTarget, hoursLeft, hoursOf, knowOf, listTargets, MAX_TARGETS, odds, offer, ovrView, plannedHours, potView, scoutMonday, startSearch, stopSearch, targetOf, togglePlan, withdraw } from './index';
import { autoWeek, five, me, world, year } from './sim';

const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const why = (r: { ok: boolean; why?: string }): string => { expect(r.ok).toBe(false); expect(r.why!.length).toBeGreaterThan(5); return r.why!; };
const monday = (w: World, rng = new Rng(w.rng)): void => { w.day += 7; scoutMonday(w, rng); };
const cash = (w: World): number => Object.values(w.teams).reduce((s, t) => s + t.money, 0);
const mods = (w: World, m: Record<string, number>): void => { w.coach = { mods: m } as unknown as World['coach']; };
const free = (w: World): Player => listTargets(w, { kind: 'livres' }).find((p) => ovrView(w, p).hi < 72 && ageOn(p, w.day) > 21)!;
/** alvo com proposta que vence na próxima segunda */
const ready = (w: World, p: Player, interest: number, promise: 'titular' | 'reserva' | 'academy' = 'titular'): void => { expect(addTarget(w, p.id).ok).toBe(true); const a = askOf(w, p); expect(offer(w, p.id, { wage: a.wage, years: 2, promise })).toEqual({ ok: true }); const t = targetOf(w, p.id)!; t.due = w.day + 7; t.interest = interest; };
const lock = (w: World, teams: number[]): void => { w.events.push({ id: 'ev', year: 2027, cal: { id: 'ev', tier: 'S' } as CalendarEvent, start: w.day, end: w.day + 20, status: 'live', teams, series: [], placing: [], st: {} }); };

describe('o teto é segredo', () => {
  const w = world(20); const P = Object.values(w.players);
  it('faixas encurtam, respeitam o mínimo e erram na medida', () => {
    const young: Player[] = []; const rng = Rng.fromSeed(9); for (let i = 0; i < 4000; i++) { const p = makeProspect(rng, 10000 + i, w.day, 1 + (i % 5), 'europe'); p.squad = 'free'; young.push(p); }
    let last = 99; const miss: number[] = [], wide: number[] = [], center: number[] = [];
    for (const k of [0, 1, 2, 3, 4]) {
      let out = 0, sum = 0, near = 0;
      for (const p of young) { w.scout.know[p.id] = k; const v = potView(w, p); expect(v.sure).toBe(k); expect(v.hi - v.lo).toBeGreaterThanOrEqual(5); expect(v.hi).toBeLessThanOrEqual(99); sum += v.hi - v.lo; if (p.pot < v.lo || p.pot > v.hi) out++; if (Math.abs((v.lo + v.hi) / 2 - p.pot) <= 0.5) near++; }
      miss.push(out / young.length); wide.push(sum / young.length); center.push(near / young.length); expect(wide[k]).toBeLessThan(last); last = wide[k]!;
    }
    console.log('erro por nível', miss.map((x) => x.toFixed(3)).join(' '), 'largura', wide.map((x) => x.toFixed(1)).join(' '), 'no centro', center.map((x) => x.toFixed(2)).join(' '));
    expect(miss[0]).toBeGreaterThan(0.1); expect(miss[0]).toBeLessThan(0.18); expect(miss[4]).toBeGreaterThan(0.03); expect(miss[4]).toBeLessThan(0.07); expect(Math.max(...center)).toBeLessThan(0.25);
    mods(w, { scoutSight: 1 }); for (const p of young.slice(0, 500)) { const v = potView(w, p); expect(v.hi - v.lo).toBeGreaterThanOrEqual(5); } expect(young.slice(0, 500).reduce((s, p) => { const v = potView(w, p); return s + v.hi - v.lo; }, 0) / 500).toBeLessThan(wide[4]!);
    w.scout.know = {}; delete (w as Partial<World>).coach;
  });
  it('lista e preço não seguem o teto', () => {
    const w2 = copy(w); for (const p of Object.values(w2.players)) p.pot = Math.min(99, p.ovr + ((p.id * 7) % 20));
    for (const kind of ['todos', 'livres', 'jovens'] as const) { const a = listTargets(w, { kind }), b = listTargets(w2, { kind }); expect(a.length).toBeGreaterThan(5); expect(b.map((p) => p.id)).toEqual(a.map((p) => p.id)); const m = a.map((p) => ovrView(w, p)).map((v) => Math.round((v.lo + v.hi) / 2)); expect(m).toEqual([...m].sort((x, y) => y - x)); }
    // mesma faixa pública, mesmo preço, qualquer que seja o teto real
    const seen = new Map<string, number>(); let same = 0; const kids = P.filter((x) => x.squad === 'academy' && x.teamId !== w.userTeam).slice(0, 12), seed = w.seed;
    for (const p of kids) { const real = p.pot; for (let i = 0; i < 300; i++) { w.seed = i; p.pot = 66 + (i % 25); const v = potView(w, p), o = ovrView(w, p), key = [p.id, v.lo, v.hi, o.lo, o.hi].join(), fee = askOf(w, p).fee; if (seen.has(key)) { same++; expect(fee).toBe(seen.get(key)); } else seen.set(key, fee); } p.pot = real; } w.seed = seed; expect(same).toBeGreaterThan(200);
    expect(listTargets(w).some((p) => p.teamId === w.userTeam)).toBe(false); expect(listTargets(w, { q: 'DONK' })[0]!.nick).toBe('donk'); expect(listTargets(w, { role: 'AWP', region: 'asia' }).every((p) => p.role === 'AWP')).toBe(true);
    for (const p of listTargets(w, { kind: 'caixa' })) expect(askOf(w, p).fee).toBeLessThanOrEqual(me(w).money);
  });
  it('OVR: exato para conhecidos, faixa para os outros', () => {
    const donk = P.find((p) => p.nick === 'donk')!; expect(ovrView(w, donk)).toEqual({ lo: donk.ovr, hi: donk.ovr }); for (const p of rosterOf(w, w.userTeam)) { expect(ovrView(w, p).lo).toBe(p.ovr); expect(knowOf(w, p)).toBe(3); }
    const f = P.filter((p) => p.squad === 'free'); for (const p of f) { const v = ovrView(w, p); expect(v.hi - v.lo).toBe(8); expect(p.ovr).toBeGreaterThanOrEqual(v.lo); expect(p.ovr).toBeLessThanOrEqual(v.hi); expect(askOf(w, p).fee).toBe(0); } w.scout.know[f[0]!.id] = 3; expect(ovrView(w, f[0]!).lo).toBe(f[0]!.ovr);
    const old = P.filter((p) => ageOn(p, w.day) >= 29); for (const p of old) { const v = potView(w, p); expect(v.hi).toBeLessThanOrEqual(ovrView(w, p).hi + 7); expect(v.label).not.toBe('Promissor'); }
  });
});

describe('lista e horas', () => {
  it('limites e motivos', () => {
    const w = world(), L = listTargets(w, { kind: 'livres' }); expect(hoursOf(w)).toBe(11); mods(w, { scoutHours: 4 }); expect(hoursOf(w)).toBe(15); delete (w as Partial<World>).coach;
    for (const p of L.slice(0, MAX_TARGETS)) expect(addTarget(w, p.id).ok).toBe(true);
    expect(why(addTarget(w, L[9]!.id))).toMatch(/máximo é 8/); why(addTarget(w, L[0]!.id)); why(addTarget(w, rosterOf(w, w.userTeam)[0]!.id)); why(addTarget(w, -1)); why(togglePlan(w, -1, 'demo')); why(withdraw(w, L[0]!.id)); why(stopSearch(w));
    let no = 0; for (const p of L.slice(0, 8)) for (const a of ['trial', 'demo', 'visit', 'talk'] as const) { if (!togglePlan(w, p.id, a).ok) no++; expect(plannedHours(w)).toBeLessThanOrEqual(hoursOf(w)); expect(w.scout.used).toBe(plannedHours(w)); } expect(no).toBeGreaterThan(20); expect(why(startSearch(w, 'asia'))).toMatch(/Faltam horas/);
    for (const p of L.slice(0, 8)) expect(dropTarget(w, p.id).ok).toBe(true); expect(hoursLeft(w)).toBe(11); expect(Object.keys(w.flags).filter((k) => k.startsWith('sc:'))).toEqual([]);
    const star = Object.values(w.players).find((p) => p.nick === 'donk')!; addTarget(w, star.id); expect(why(offer(w, star.id, { wage: 90e3, years: 2, promise: 'titular' }))).toMatch(/mais forte/); expect(why(togglePlan(w, star.id, 'trial'))).toMatch(/interesse/);
  });
  it('relatório sobe por etapas e o interesse também', () => {
    const w = world(), p = free(w); addTarget(w, p.id); const t = targetOf(w, p.id)!, i0 = t.interest; togglePlan(w, p.id, 'demo'); togglePlan(w, p.id, 'talk'); togglePlan(w, p.id, 'visit'); expect(w.scout.used).toBe(ACT_COST.demo + ACT_COST.talk + ACT_COST.visit);
    monday(w); expect(knowOf(w, p)).toBe(1); expect(t.interest).toBeGreaterThan(i0); expect(t.plan).toEqual(['demo', 'talk']); expect(why(togglePlan(w, p.id, 'visit'))).toMatch(/quatro semanas/); expect(w.scout.report.some((r) => /Relatório|relatório/.test(r.text))).toBe(true);
    monday(w); if (targetOf(w, p.id)) { monday(w); } expect(knowOf(w, p)).toBeGreaterThanOrEqual(2);
  });
});

describe('disputa', () => {
  it('assina: dinheiro conservado, contrato, trava de revenda', () => {
    for (let s = 1; s < 5; s++) {
      const w = world(20, s), from = Object.values(w.teams).find((t) => t.rank === 60)!, p = rosterOf(w, from.id)[1]!, fee = askOf(w, p).fee, total = cash(w), m0 = me(w).money; ready(w, p, 100); monday(w);
      expect(cash(w)).toBe(total); expect(p).toMatchObject({ teamId: w.userTeam, squad: 'main', contractEnd: w.day + 730 }); expect(me(w).money).toBe(m0 - fee); expect(rosterOf(w, from.id)).toHaveLength(5); expect(targetOf(w, p.id)).toBeUndefined();
      const f = free(w); ready(w, f, 100); monday(w); expect(f.teamId).toBe(w.userTeam); expect(w.flags[`in${f.id}`]).toBe(w.day + 305); expect(cash(w)).toBe(total);
    }
  });
  it('elenco travado espera; cheio espera e depois desiste', () => {
    const w = world(20), p = free(w); ready(w, p, 100); lock(w, [w.userTeam]); monday(w); expect(p.teamId).toBe(null); expect(targetOf(w, p.id)!.due).toBe(w.day + 7); w.events = []; monday(w); expect(p.teamId).toBe(w.userTeam);
    const x = listTargets(w, { kind: 'livres' }).filter((q) => ageOn(q, w.day) > 21); ready(w, x[0]!, 100); expect(rosterOf(w, w.userTeam)).toHaveLength(6); addTarget(w, x[1]!.id); expect(why(offer(w, x[1]!.id, { wage: askOf(w, x[1]!).wage, years: 1, promise: 'reserva' }))).toMatch(/Elenco cheio/);
    const filler = x[2]!; filler.teamId = w.userTeam; filler.squad = 'main'; for (let i = 0; i < 9 && targetOf(w, x[0]!.id)?.offer; i++) { targetOf(w, x[0]!.id)!.interest = 100; targetOf(w, x[0]!.id)!.rivals = []; monday(w); expect(rosterOf(w, w.userTeam).length).toBeLessThanOrEqual(MAX_MAIN); } expect(targetOf(w, x[0]!.id)?.offer).toBeUndefined(); expect(x[0]!.teamId).not.toBe(w.userTeam);
  });
  it('jovem vai para a academy com vaga; sem caixa, cai', () => {
    const w = world(20), k = listTargets(w, { kind: 'jovens' }).find((p) => p.squad === 'academy')!; ready(w, k, 100, 'academy'); monday(w); expect(k).toMatchObject({ teamId: w.userTeam, squad: 'academy' });
    const adult = free(w); addTarget(w, adult.id); expect(why(offer(w, adult.id, { wage: askOf(w, adult).wage, years: 2, promise: 'academy' }))).toMatch(/20 anos/); dropTarget(w, adult.id); ready(w, adult, 100); me(w).money = 0; monday(w); expect(adult.teamId).not.toBe(w.userTeam); expect(targetOf(w, adult.id)?.offer).toBeUndefined();
    while (academyOf(w, w.userTeam).length < MAX_ACADEMY) { const q = listTargets(w, { kind: 'jovens' })[0]!; q.teamId = w.userTeam; q.squad = 'academy'; } const z = listTargets(w, { kind: 'jovens' })[0]!; addTarget(w, z.id); me(w).money = 1e7; expect(why(offer(w, z.id, { wage: askOf(w, z).wage, years: 2, promise: 'academy' }))).toMatch(/Academy cheia|principal|forte/);
  });
  it('chance mostrada acompanha o resultado e os rivais ganham às vezes', () => {
    let won = 0, lost = 0, none = 0, said = 0;
    for (let s = 1; s <= 12; s++) { const w = world(30, s), L = listTargets(w, { kind: 'caixa' }).filter((p) => ageOn(p, w.day) > 21); for (const p of L.slice(0, 5)) {
      const x = copy(w), q = x.players[p.id]!; addTarget(x, q.id); for (const a of ['talk', 'visit'] as const) togglePlan(x, q.id, a); monday(x, Rng.fromSeed(s * 100 + p.id)); const t = targetOf(x, q.id); if (!t) continue;
      if (!offer(x, q.id, { wage: askOf(x, q).wage * 1.2, years: 2, promise: 'titular' }).ok) continue; said += odds(x, t).pct / 100;
      const r = Rng.fromSeed(s * 1000 + p.id); for (let i = 0; i < 4 && targetOf(x, q.id)?.offer; i++) monday(x, r); if (q.teamId === x.userTeam) won++; else if (targetOf(x, q.id)) none++; else lost++;
    } }
    console.log('disputas', { won, lost, none, said: +said.toFixed(1) }); expect(won).toBeGreaterThan(5); expect(lost).toBeGreaterThan(1); expect(Math.abs(said - won) / (won + lost + none)).toBeLessThan(0.25);
  });
  it('alvo que saiu: diz quem levou e limpa', () => { const w = world(20), p = free(w), t = Object.values(w.teams)[40]!; addTarget(w, p.id); p.teamId = t.id; p.squad = 'main'; monday(w); expect(targetOf(w, p.id)).toBeUndefined(); expect(w.scout.report[0]!.text).toBe(`${t.name} levou ${p.nick}.`); addTarget(w, p.id); delete w.players[p.id]; monday(w); expect(w.scout.targets).toEqual([]); expect(Object.keys(w.flags).some((k) => k.startsWith('sc:'))).toBe(false); });
});

it('sair da lista no meio da disputa não apaga a disputa nem o interesse perdido', () => {
  const w = world(20), L = listTargets(w, { kind: 'livres' }).filter((p) => ageOn(p, w.day) > 21), a = L[0]!, b = L[1]!;
  ready(w, a, 60); targetOf(w, a.id)!.rivals = [{ team: Object.values(w.teams).find((t) => t.rank === 30)!.id, interest: 90 }]; dropTarget(w, a.id);
  expect(targetsOf(w)).toHaveLength(0); expect(targetOf(w, a.id)!.hidden).toBe(true); expect(addTarget(w, a.id).ok).toBe(true); expect(targetsOf(w)).toHaveLength(1); expect(targetOf(w, a.id)).toMatchObject({ interest: 52, due: w.day + 7 });
  addTarget(w, b.id); const i0 = targetOf(w, b.id)!.interest; offer(w, b.id, { wage: askOf(w, b).wage, years: 1, promise: 'reserva' }); delete targetOf(w, b.id)!.due; dropTarget(w, b.id); addTarget(w, b.id); expect(targetOf(w, b.id)!.interest).toBeLessThan(i0);
});
it('pechincha: uma vez, sorteio fixo, e o preço combinado vale', () => {
  let won = 0, all = 0; for (let s = 1; s <= 12; s++) { const w = world(20, s), p = rosterOf(w, Object.values(w.teams).find((t) => t.rank === 60)!.id)[2]!; addTarget(w, p.id); const t = targetOf(w, p.id)!; t.interest = 20; expect(why(bargain(w, p.id))).toMatch(/40/); t.interest = 70; const full = askOf(w, p).fee, r = bargain(w, p.id), again = copy(w); expect(r.ok).toBe(true); if (!r.ok) continue; all++; if (r.won) won++; expect(feeOf(w, t) < full).toBe(r.won); why(bargain(w, p.id)); dropTarget(again, p.id); addTarget(again, p.id); targetOf(again, p.id)!.interest = 70; expect(bargain(again, p.id)).toEqual(r); }
  expect(won).toBeGreaterThan(2); expect(won).toBeLessThan(all);
});
it('luvas pesam na decisão e saem do caixa; outras propostas seguram dinheiro', () => {
  const w = world(20), L = listTargets(w, { kind: 'livres' }).filter((p) => ageOn(p, w.day) > 21), p = L[0]!; addTarget(w, p.id); const a = askOf(w, p).wage, t = targetOf(w, p.id)!, base = { wage: a, years: 2, promise: 'titular' } as const;
  expect(odds(w, t, { ...base, bonus: a * 3 }).pct).toBeGreaterThan(odds(w, t, base).pct); expect(offer(w, p.id, { ...base, bonus: a * 2 }).ok).toBe(true); t.due = w.day + 7; t.interest = 100; t.rivals = []; const m = me(w).money; monday(w); expect(p.teamId).toBe(w.userTeam); expect(me(w).money).toBe(m - a * 2);
  const x = L[1]!, y = L[2]!; addTarget(w, x.id); addTarget(w, y.id); me(w).money = askOf(w, x).wage + 10; w.players[p.id]!.squad = 'free'; p.teamId = null; expect(offer(w, x.id, { wage: askOf(w, x).wage, years: 1, promise: 'reserva' }).ok).toBe(true); expect(why(offer(w, y.id, { wage: askOf(w, y).wage, years: 1, promise: 'reserva' }))).toMatch(/fora das outras/);
});
it('promessa de titular: cobrada depois de 60 dias', () => {
  for (const keep of [true, false]) { const w = world(20), p = free(w); ready(w, p, 100); monday(w); if (keep) { const l = rosterOf(w, w.userTeam); expect(setBench(w, l[0]!.id, true).ok).toBe(true); } p.morale = 80; for (let i = 0; i < 10; i++) { countPromise(w, new Set(keep ? [p.id] : []), 2); monday(w); } expect(w.flags[`sc:tit${p.id}`]).toBeUndefined(); expect(p.morale).toBe(keep ? 80 : 50); expect(w.flags['sc:broke'] === undefined).toBe(keep); }
});
it('busca: um a três desconhecidos, quase todos comuns', () => {
  const pots: number[] = []; for (let s = 1; s <= 60; s++) { const w = world('new', 1 + (s % 3)), n = w.nextId, r = Rng.fromSeed(s); expect(startSearch(w, 'americas', s % 2 ? 'AWP' : undefined).ok).toBe(true); for (let i = 0; i < 3; i++) { expect(w.nextId).toBe(n); monday(w, r); } expect(w.scout.search).toBeUndefined(); const got = Object.values(w.players).filter((p) => p.id >= n); expect(got.length).toBeGreaterThanOrEqual(1); expect(got.length).toBeLessThanOrEqual(3); for (const p of got) { expect(p).toMatchObject({ teamId: null, squad: 'free', salary: 0 }); if (s % 2) expect(p.role).toBe('AWP'); pots.push(p.pot); } expect(w.scout.report.filter((x) => x.player !== undefined)).toHaveLength(got.length); }
  const gem = pots.filter((x) => x >= 84).length / pots.length; console.log('busca', pots.length, 'teto médio', (pots.reduce((a, b) => a + b, 0) / pots.length).toFixed(1), '84+', gem.toFixed(3)); expect(gem).toBeLessThan(0.15); expect(gem).toBeGreaterThan(0);
});
it('mesmo resultado depois de salvar e abrir', () => { const a = world(40, 5); for (let i = 0; i < 4; i++) { autoWeek(a); monday(a); } const b = copy(a); for (let i = 0; i < 6; i++) { autoWeek(a); monday(a); autoWeek(b); monday(b); } expect(JSON.stringify(b)).toBe(JSON.stringify(a)); });
it('um ano: ajuda, mas não é vitória de graça', () => {
  for (const u of ['new', 5] as const) { let gain = 0, signs = 0, lost = 0; const out: string[] = []; for (const s of [1, 2, 3]) { const a = world(u, s), b = world(u, s), o0 = five(a), m0 = me(a).money; year(a, false); const g = year(b, true); gain += (five(b) - five(a)) / 3; signs += g.signed.length; lost += g.lost; out.push(`${o0} sem ${five(a)} com ${five(b)}, caixa ${Math.round(m0 / 1e3)}k: sem ${Math.round(me(a).money / 1e3)}k com ${Math.round(me(b).money / 1e3)}k, assinou ${g.signed.length} perdeu ${g.lost} achou ${g.found}`); expect(me(b).money).toBeLessThan(me(a).money); expect(rosterOf(b, b.userTeam).length).toBeLessThanOrEqual(MAX_MAIN); expect(academyOf(b, b.userTeam).length).toBeLessThanOrEqual(MAX_ACADEMY); }
    console.log(u, out.join('\n'), '\nganho médio', gain.toFixed(1)); expect(signs).toBeGreaterThan(2); expect(lost).toBeGreaterThan(0); expect(gain).toBeGreaterThan(-1); expect(gain).toBeLessThan(6); }
}, 120_000);
