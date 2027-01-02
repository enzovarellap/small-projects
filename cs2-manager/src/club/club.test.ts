import { describe, expect, it } from 'vitest';
import { toIso, weekday } from '../core/date';
import { Rng } from '../core/rng';
import { ATTRS, MAP_IDS, type Decision, type Player, type World } from '../core/types';
import { MAP_NAME } from '../data';
import { afterMap, ageOn, computeOvr, dailyTick, halfSeason, makeFreeAgent, wageOf, xpRate } from '../players';
import { academyOf, addNews, applyDecision, askingPrice, bestOffer, buildDecision, buyPlayer, cpuMoves, DECISION_KINDS, demote, ensureFive, lineup, makeDecision, marketList, monthly, monthlyBudget, prize, promote, releasePlayer, renew, rosterOf, scoutProspect, sellPlayer, setFocus, upgrade, wantsToJoin, type DecisionKind } from './index';
import { DAY, event, world } from './fixture';

const plain = (w: World): void => expect(JSON.parse(JSON.stringify(w))).toEqual(w);
const strict = (w: World): void => expect(JSON.parse(JSON.stringify(w))).toStrictEqual(w);
const why = (r: { ok: boolean; why?: string }): string => { expect(r.ok).toBe(false); expect(r.why!.length).toBeGreaterThan(5); return r.why!; };
const me = (w: World) => w.teams[w.userTeam]!;
const healthy = (w: World): void => {
  for (const t of Object.values(w.teams)) { const n = rosterOf(w, t.id).length; if (t.id !== w.userTeam && (n < 5 || n > 6)) throw new Error(`${t.name} com ${n}`); if (lineup(w, t.id).length !== 5) throw new Error(`${t.name} sem cinco`); }
  for (const p of Object.values(w.players)) { if (p.ovr !== computeOvr(p.role, p.attrs)) throw new Error('ovr solto'); if ((p.teamId === null) !== (p.squad === 'free')) throw new Error('livre com time'); }
};

describe('mundo inicial', () => {
  it('100 times, elencos reais, academies e livres', () => {
    const w = world(1), T = Object.values(w.teams); expect(T).toHaveLength(100); healthy(w); strict(w); expect(new Set(T.map((t) => t.color)).size).toBeGreaterThan(60);
    const P = Object.values(w.players); expect(P.filter((p) => p.real)).toHaveLength(500); expect(P.filter((p) => p.squad === 'free')).toHaveLength(40); expect(new Set(P.map((p) => p.nick)).size).toBe(P.length); expect(Math.max(...P.map((p) => p.id))).toBeLessThan(w.nextId);
    for (const t of T) { expect(t.color).toMatch(/^#[0-9a-f]{6}$/); expect(academyOf(w, t.id).length).toBe(t.rank > 40 ? 0 : academyOf(w, t.id).length === 3 ? 3 : 2); for (const m of MAP_IDS) { expect(t.maps[m]).toBeGreaterThanOrEqual(35); expect(t.maps[m]).toBeLessThanOrEqual(85); } }
    for (const p of P) if (p.teamId && p.squad === 'main') { const d = p.contractEnd - w.day; expect(d).toBeGreaterThanOrEqual(180); expect(d).toBeLessThanOrEqual(900); }
    expect(me(w).money).toBe(2.4e6); expect(me(w).sponsor).toBeGreaterThanOrEqual(340e3); expect(me(w).sponsor).toBeLessThanOrEqual(360e3); expect(JSON.stringify(world(1))).toBe(JSON.stringify(w));
  });
  it('org nova: cinco, dois da academy, caixa certo', () => { const w = world(), r = rosterOf(w, w.userTeam); expect(me(w)).toMatchObject({ rank: 101, points: 0, money: 150e3, real: false, sponsor: 18e3 }); expect(r).toHaveLength(5); expect(new Set(r.map((p) => p.role)).size).toBe(5); for (const p of r) { expect(p.real).toBe(false); expect(p.ovr).toBeGreaterThanOrEqual(58); expect(p.ovr).toBeLessThanOrEqual(66); } expect(academyOf(w, w.userTeam)).toHaveLength(2); strict(w); });
});

describe('mercado', () => {
  it('filtros e preço', () => {
    const w = world(20); expect(marketList(w).some((p) => p.teamId === w.userTeam)).toBe(false); expect(marketList(w, { role: 'AWP' }).every((p) => p.role === 'AWP')).toBe(true); expect(marketList(w, { free: true }).every((p) => p.teamId === null && askingPrice(w, p) === 0)).toBe(true);
    const c = marketList(w, { maxPrice: 50e3 }); expect(c.length).toBeGreaterThan(20); expect(c.every((p) => askingPrice(w, p) <= 50e3)).toBe(true); expect(marketList(w, { q: 'DONK' })[0]!.nick).toBe('donk'); expect(marketList(w, { q: 'furia' })).toHaveLength(5 + academyOf(w, 1).length);
  });
  it('compra: dinheiro, contrato e vendedor com cinco', () => {
    const w = world(20), from = Object.values(w.teams).find((t) => t.rank === 60)!, p = rosterOf(w, from.id)[2]!, price = askingPrice(w, p), m0 = me(w).money, f0 = from.money; expect(price).toBeGreaterThan(0); expect(buyPlayer(w, p.id, 2)).toEqual({ ok: true });
    expect(me(w).money).toBe(m0 - price); expect(from.money).toBe(f0 + price); expect(p).toMatchObject({ teamId: w.userTeam, squad: 'main', contractEnd: w.day + 730 }); expect(w.ledger[0]!.amount).toBe(-price); expect(w.news[0]!.kind).toBe('transfer'); healthy(w); strict(w);
    expect(why(buyPlayer(w, p.id, 1))).toMatch(/Já está/); expect(why(sellPlayer(w, p.id))).toMatch(/Chegou há pouco/);
  });
  it('recusas com motivo', () => {
    const w = world(), donk = Object.values(w.players).find((p) => p.nick === 'donk')!, L = (): Player => marketList(w, { free: true })[0]!;
    expect(wantsToJoin(w, donk).ok).toBe(false); expect(why(buyPlayer(w, donk.id, 3))).toMatch(/mais forte/); expect(why(buyPlayer(w, -1, 3))).toMatch(/não encontrado/);
    const x = marketList(w).find((p) => p.teamId && p.ovr < 75 && askingPrice(w, p) > me(w).money)!; expect(why(buyPlayer(w, x.id, 1))).toMatch(/Falta caixa/);
    expect(why(sellPlayer(w, donk.id))).toMatch(/não está no seu time/); for (const f of [releasePlayer, promote, demote]) why(f(w, donk.id)); why(renew(w, donk.id, 1)); why(setFocus(w, donk.id, 'fire'));
    expect(buyPlayer(w, L().id, 1).ok).toBe(true); expect(buyPlayer(w, L().id, 1).ok).toBe(true); expect(why(buyPlayer(w, L().id, 1))).toMatch(/máximo é 7/); expect(why(promote(w, academyOf(w, w.userTeam)[0]!.id))).toMatch(/máximo é 7/);
    const old = rosterOf(w, w.userTeam).find((p) => ageOn(p, w.day) > 20)!; expect(why(demote(w, old.id))).toMatch(/20 anos/); expect(why(promote(w, old.id))).toMatch(/Já está/);
    expect(why(renew(w, Object.assign(old, { morale: 20 }).id, 1))).toMatch(/Moral/); old.morale = 60; old.contractEnd = w.day + 800; expect(why(renew(w, old.id, 1))).toMatch(/dois anos/);
    me(w).money = 0; expect(why(scoutProspect(w))).toMatch(/caixa/); expect(why(upgrade(w, 'training'))).toMatch(/caixa/); me(w).facilities.staff = 5; expect(why(upgrade(w, 'staff'))).toMatch(/máximo/);
  });
  it('venda, dispensa e mínimo de cinco', () => {
    const w = world(40), before = me(w).money, p = rosterOf(w, w.userTeam)[0]!, o = bestOffer(w, p)!; expect(o.price).toBeGreaterThan(0); expect(sellPlayer(w, p.id)).toEqual({ ok: true }); expect(p.teamId).toBe(o.team); expect(me(w).money).toBe(before + o.price); healthy(w); expect(lineup(w, w.userTeam)).toHaveLength(5);
    while (rosterOf(w, w.userTeam).length + academyOf(w, w.userTeam).length > 5) expect(releasePlayer(w, rosterOf(w, w.userTeam)[0]!.id).ok).toBe(true);
    expect(why(releasePlayer(w, rosterOf(w, w.userTeam)[0]!.id))).toMatch(/menos de cinco/); expect(why(sellPlayer(w, rosterOf(w, w.userTeam)[0]!.id))).toMatch(/menos de cinco/);
  });
  it('torneio em andamento trava o elenco, de qualquer nível', () => {
    const w = world(20), T = Object.values(w.teams), other = T.find((t) => t.rank === 50)!; const e = event(w, [other.id]); const p = rosterOf(w, other.id)[3]!; expect(why(buyPlayer(w, p.id, 1))).toBe('Elenco travado até o fim do evento');
    const mine = rosterOf(w, w.userTeam)[0]!; e.cal.tier = 'Major'; e.teams = [w.userTeam]; expect(why(sellPlayer(w, mine.id))).toMatch(/travado/); expect(why(releasePlayer(w, mine.id))).toMatch(/travado/); expect(why(buyPlayer(w, p.id, 1))).toMatch(/travado/);
    mine.contractEnd = w.day; monthly(w, new Rng(w.rng)); expect(mine.teamId).toBe(w.userTeam); e.cal.tier = 'B'; expect(why(buyPlayer(w, p.id, 1))).toMatch(/travado/); e.status = 'done'; expect(buyPlayer(w, p.id, 1).ok).toBe(true); monthly(w, new Rng(w.rng)); expect(mine.teamId).toBe(null);
  });
  it('academy, foco, renovação e obra', () => {
    const w = world(20), t = me(w), k = academyOf(w, t.id)[0]!; expect(promote(w, k.id).ok).toBe(true); expect(k.squad).toBe('main'); expect(k.salary).toBe(wageOf(k)); expect(demote(w, k.id).ok).toBe(true); while (academyOf(w, t.id).length < 6) expect(scoutProspect(w).ok).toBe(true); expect(why(scoutProspect(w))).toMatch(/Academy cheia/);
    const p = rosterOf(w, t.id).find((x) => x.contractEnd - w.day < 365 && x.ovr < 85)!, end = p.contractEnd; expect(renew(w, p.id, 2).ok).toBe(true); expect(p.contractEnd).toBe(end + 730); expect(why(renew(w, p.id, 3))).toMatch(/dois anos|três anos/); expect(setFocus(w, p.id, 'clutch').ok).toBe(true); expect(p.focus).toBe('clutch'); setFocus(w, p.id, null); expect('focus' in p).toBe(false);
    const lv = t.facilities.training; expect(upgrade(w, 'training').ok).toBe(true); expect(t.facilities.training).toBe(lv + 1); strict(w);
  });
  it('sem ninguém, o time ainda entra com cinco', () => { const w = world(); for (const p of Object.values(w.players)) if (p.teamId === w.userTeam || p.squad === 'free') delete w.players[p.id]; expect(lineup(w, w.userTeam)).toHaveLength(5); const c = Object.values(w.teams).find((t) => t.rank === 3)!; for (const p of rosterOf(w, c.id)) delete w.players[p.id]; ensureFive(w, c.id, new Rng(w.rng)); expect(rosterOf(w, c.id)).toHaveLength(5); strict(w); });
});

describe('caixa', () => {
  it.each([[1], [5], [11], [20], [50], [75], ['new' as const]])('ano sem prêmio fica perto do zero a zero: %s', (rank) => {
    const w = world(rank), t = me(w), m0 = t.money; let inc = 0; for (const p of Object.values(w.players)) if (p.teamId === t.id) p.contractEnd = w.day + 2000;
    for (let m = 0; m < 12; m++) { w.day += 30; const b = monthlyBudget(w, t.id); inc += b.sponsor + b.fans; monthly(w, new Rng(w.rng)); }
    console.log(`caixa ${t.name}: começa ${m0}, ano ${t.money - m0}, receita ${Math.round(inc)}, sobra ${(((t.money - m0) / inc) * 100).toFixed(1)}%`);
    expect(Math.abs(t.money - m0) / inc).toBeLessThan(0.25); expect(t.money).toBeGreaterThan(0); expect(w.fired).toBe(false); expect(w.ledger.length).toBe(48); expect(w.ledger.reduce((s, l) => s + l.amount, 0)).toBe(t.money - m0);
  });
  it('dois meses abaixo de -250 mil derrubam; um só não', () => { const w = world(), r = new Rng(w.rng); me(w).money = -4e5; monthly(w, r); expect(w.fired).toBe(false); me(w).money = 0; monthly(w, r); me(w).money = -4e5; monthly(w, r); expect(w.fired).toBe(false); monthly(w, r); expect(w.fired).toBe(true); });
  it('avisa e encerra contrato', () => { const w = world(), p = rosterOf(w, w.userTeam)[0]!, r = new Rng(w.rng); p.contractEnd = w.day + 60; const seen = (): number => w.news.filter((n) => n.text.includes(`contrato de ${p.nick}`)).length; monthly(w, r); expect(seen()).toBe(1); w.day += 30; monthly(w, r); expect(seen()).toBe(2); w.day += 30; monthly(w, r); expect(p.teamId).toBe(null); expect(seen()).toBe(3); expect(lineup(w, w.userTeam)).toHaveLength(5); });
  it('limites de notícias e caixa', () => { const w = world(); for (let i = 0; i < 300; i++) { addNews(w, 'club', `n${i}`); prize(w, w.userTeam, 1, 'x'); } expect(w.news).toHaveLength(150); expect(w.ledger).toHaveLength(200); expect(w.news[0]!.text).toBe('n299'); const l = w.ledger.length, o = Object.values(w.teams)[0]!, m = o.money; prize(w, o.id, 500, 'y'); expect(o.money).toBe(m + 500); expect(w.ledger).toHaveLength(l); strict(w); });
});

/** Mundo em que todo tipo de decisão cabe. */
function ready(seed = 1, user: number | 'new' = 40): World {
  const w = world(user, seed), r = rosterOf(w, w.userTeam), foe = Object.values(w.teams).find((t) => t.rank === 10)!; me(w).money = 5e6; r[0]!.contractEnd = w.day + 40; r[1]!.morale = 30; if (r[2]!.role === 'AWP' || r[2]!.role === 'IGL') r[2]!.role = r[3]!.role; r[4]!.role = r[2]!.role; for (const p of r) p.ovr = computeOvr(p.role, p.attrs);
  const e = event(w, [w.userTeam, foe.id], 'A', 'next'); e.start = w.day + 2; e.end = w.day + 9; e.series.push({ id: 1, eventId: 'ev', day: w.day + 2, stage: 'Grupo', round: 1, bo: 3, a: foe.id, b: w.userTeam, maps: [] }); return w;
}
const snap = (w: World) => structuredClone({ t: me(w), p: w.players });
const num = (s: string): number => Number(s.replace('+', '').replace(',', '.'));
const dollars = (s: string): number => { const m = /^([+-]?)\$([\d.,]+)( mil| mi)?/.exec(s)!; return (m[1] === '-' ? -1 : 1) * Number(m[2]!.replace(/\./g, '').replace(',', '.')) * (m[3] === ' mil' ? 1e3 : m[3] === ' mi' ? 1e6 : 1); };
/** Confere cada pedaço do texto do efeito contra o que mudou no mundo. */
function verify(w: World, before: ReturnType<typeof snap>, effect: string): void {
  const t = me(w), nick = (s: string): Player | undefined => { const m = /\((.+)\)$/.exec(s); return m ? Object.values(w.players).find((p) => p.nick === m[1]) : undefined; };
  const near = (a: number, b: number): void => expect(Math.abs(a - b), effect).toBeLessThanOrEqual(Math.max(0.051, Math.abs(b) * 0.06));
  const parts = effect.split(/, (?=[+-]|Foco|Salário)/), sum = new Map<string, number>(); // soma efeitos repetidos no mesmo alvo
  for (const s of parts) {
    const m = /^([+-][\d,]+) (energia|moral|forma|torcida)(.*)$/.exec(s), x = /^([+-][\d,]+) treino de ([^(]+?)( na academy| \(.+\))?$/.exec(s), map = MAP_IDS.find((k) => s.endsWith(` ${MAP_NAME[k]}`));
    if (/vira|sobe|sai$|Salário|Foco|ano/.test(s)) continue; // conferidos à parte
    if (/por mês$/.test(s)) near(t.sponsor - before.t.sponsor, dollars(s)); else if (/^[+-]\$/.test(s)) near(t.money - before.t.money, dollars(s));
    else if (map) near(t.maps[map] - before.t.maps[map], num(s.split(' ')[0]!));
    else if (m?.[2] === 'torcida') near(t.fans - before.t.fans, Math.max(-before.t.fans, num(m[1]!)));
    else if (m) { const k = ({ energia: 'energy', moral: 'morale', forma: 'form' } as const)[m[2] as 'moral'], one = nick(s), all = one ? [one] : m[3] === ' na academy' ? academyOf(w, t.id) : Object.values(before.p).filter((p) => p.teamId === t.id && p.squad === 'main').map((p) => w.players[p.id]!); expect(all.length).toBeGreaterThan(0); for (const p of all) sum.set(`${p.id}:${k}`, (sum.get(`${p.id}:${k}`) ?? 0) + num(m[1]!)); }
    else if (x) { const one = nick(s), all = one ? [one] : x[3] === ' na academy' ? academyOf(w, t.id) : rosterOf(w, t.id); expect(all.length).toBeGreaterThan(0); for (const p of all) expect(ATTRS.some((a) => Math.abs((p.xp[a] ?? 0) - (before.p[p.id]!.xp[a] ?? 0) - num(x[1]!) * xpRate(p, w.day)) < 0.01), s).toBe(true); }
    else throw new Error(`efeito sem regra: ${s}`);
  }
  for (const [key, v] of sum) { const [id, k] = key.split(':') as [string, 'energy' | 'morale' | 'form'], a = before.p[+id]![k], lo = k === 'form' ? -5 : 0, hi = k === 'form' ? 5 : 100, extra = effect.includes('sobe') || /^\+\d anos?,/.test(effect) ? 15 : 0; expect(Math.abs(w.players[+id]![k] - Math.max(lo, Math.min(hi, a + v)))).toBeLessThan(0.01 + extra); }
}
describe('decisões', () => {
  it('tem pelo menos 14 tipos', () => expect(DECISION_KINDS.length).toBeGreaterThanOrEqual(14));
  it.each(DECISION_KINDS)('%s: cada opção faz o que promete', (kind) => {
    for (const seed of [1, 2, 3]) {
      const n = buildDecision(ready(seed), kind, Rng.fromSeed(seed))!.choices.length; expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(3);
      for (let i = 0; i < n; i++) {
        const w = ready(seed), d = buildDecision(w, kind, Rng.fromSeed(seed))!, c = d.choices[i]!; w.decisions.push(d); strict(w); expect(JSON.stringify(d)).not.toMatch(/undefined|NaN|—|\?\)/); expect(new Set(d.choices.map((x) => x.effect)).size).toBe(n); expect(c.effect.length).toBeGreaterThan(3);
        const before = snap(w), text = applyDecision(w, d.id, c.id, new Rng(w.rng)); expect(w.decisions).toHaveLength(0); expect(text).toMatch(/\.$/); expect(text).not.toMatch(/Nada mudou/); verify(w, before, c.effect); strict(w); healthy(w);
        const p = w.players[Number(d.data.player)], old = before.p[Number(d.data.player)];
        if (c.effect.includes(' sai')) { expect(p!.teamId).toBe(d.data.team); expect(me(w).money - before.t.money).toBe(d.data.price); }
        if (c.effect.includes(' sobe')) expect(p!.squad).toBe('main');
        if (/^\+\d ano/.test(c.effect)) { expect(p!.contractEnd - old!.contractEnd).toBe(365 * Number(c.effect[1])); expect(Math.abs(p!.salary / dollars(/salário (.*)$/.exec(c.effect)![1]!) - 1)).toBeLessThan(0.06); }
        if (c.effect.includes('Salário de')) expect(p!.salary).toBeGreaterThan(old!.salary);
        if (c.effect.includes('Foco em')) expect(p!.focus).toBeDefined();
        if (c.effect.includes(' vira ')) { const q = w.players[Number(d.data.other)]!; expect(c.effect).toContain(`para ${q.ovr}`); expect(q.role).not.toBe(before.p[q.id]!.role); }
      }
    }
  });
  it('preparação usa adversário e mapa reais', () => { const w = ready(), d = buildDecision(w, 'prep', new Rng(w.rng))!; expect(d.title).toContain(Object.values(w.teams).find((t) => t.rank === 10)!.name); expect(w.pool.active).toContain(d.data.map); w.events = []; expect(buildDecision(w, 'prep', new Rng(w.rng))).toBe(null); });
  it('negócio que caiu não muda nada', () => { const w = ready(), d = buildDecision(w, 'offer', new Rng(w.rng))!; w.decisions.push(d); event(w, [w.userTeam]); const b = snap(w); expect(applyDecision(w, d.id, 'a', new Rng(w.rng))).toMatch(/nada mudou/); expect(snap(w)).toEqual(b); expect(applyDecision(w, d.id, 'a', new Rng(w.rng))).toMatch(/já passou/); });
  it('varia ao longo de um ano', () => {
    const w = ready(), seen: Record<string, number> = {}, r = new Rng(w.rng); let none = 0;
    for (let i = 0; i < 365; i += 3) { const d = makeDecision(w, r); if (d) { const k = String(d.data.kind); seen[k] = (seen[k] ?? 0) + 1; w.decisions.push(d); applyDecision(w, d.id, r.pick(d.choices).id, r); } else none++; for (const p of Object.values(w.players)) for (let j = 0; j < 3; j++) dailyTick(p, { training: 2, played: false, rest: false, day: w.day }, r); w.day += 3; if (i === 0) w.events = []; }
    console.log('decisões em um ano', seen, 'vazias', none); expect(Object.keys(seen).length).toBeGreaterThanOrEqual(14); expect(Math.max(...Object.values(seen))).toBeLessThan(30); expect(none).toBeLessThan(12); plain(w);
  });
});

/** Cinco anos de mundo, com partidas sorteadas pela força. */
function run(w: World, years: number, decide: boolean): { top: number[]; moves: number; user: number } {
  const r = new Rng(w.rng), top: number[] = [], snapTop = (): void => { const o = Object.values(w.players).map((p) => p.ovr).sort((a, b) => b - a).slice(0, 100); top.push(+(o.reduce((s, v) => s + v, 0) / 100).toFixed(1)); };
  const mine = (): string => JSON.stringify(Object.values(w.players).filter((p) => p.teamId === w.userTeam).map((p) => [p.id, p.squad, p.salary, p.contractEnd])); let moves = 0, user = 0; snapTop();
  const end = w.day + years * 365;
  while (w.day < end) {
    const played = w.day % 9 < 2;
    if (played) for (const t of Object.values(w.teams)) { const five = lineup(w, t.id), avg = five.reduce((s, p) => s + p.ovr / 5, 0), opp = avg + r.normal(0, 3), won = r.chance(0.5 + (avg - opp) * 0.04); for (let m = 0; m < 2; m++) for (const p of five) { const rt = Math.max(0.3, 1 + (p.ovr - opp) * 0.012 + r.normal(0, 0.2)); afterMap(p, { maps: 1, rounds: 22, k: 15, d: 15, a: 4, dmg: 1700, kast: 16, swing: 0, ok: 2, od: 2, clutch: 0, rsum: rt * 22 }, { won, oppOvr: opp, teamOvr: avg }, r); } }
    for (const p of Object.values(w.players)) dailyTick(p, { training: p.teamId ? w.teams[p.teamId]!.facilities[p.squad === 'academy' ? 'academy' : 'training'] : 1, played: played && p.squad === 'main', rest: false }, r);
    w.day++; const iso = toIso(w.day); if (iso.endsWith('-01')) monthly(w, r);
    if (iso.endsWith('-07-01') || iso.endsWith('-01-01')) { const h = iso.endsWith('-07-01') ? 1 : 2; for (const p of Object.values(w.players)) halfSeason(p, +iso.slice(0, 4) - (h === 1 ? 0 : 1), h, ''); }
    if (weekday(w.day) === 1) { const n = w.news.filter((x) => x.kind === 'transfer' && x.day === w.day).length, b = mine(); cpuMoves(w, r); if (mine() !== b) user++; moves += w.news.filter((x) => x.kind === 'transfer' && x.day === w.day).length - n; healthy(w); if (!decide) w.decisions = []; }
    if (w.day % 365 === 0) snapTop();
  }
  return { top, moves, user };
}
describe('cinco temporadas', () => {
  it.each([1, 2])('OVR do topo estável, elencos completos, usuário intocado (semente %i)', (seed) => {
    const w = world('new', seed), { top, moves, user } = run(w, 5, false), P = Object.values(w.players), now = P.sort((a, b) => b.ovr - a.ovr);
    console.log('média do top 100 por ano', top, 'notícias de transferência', moves, 'jogadores', P.length, 'top 5', now.slice(0, 5).map((p) => `${p.nick} ${p.ovr}/${p.pot}`), 'inventados no top 100', now.slice(0, 100).filter((p) => !p.real).length, 'save KB', Math.round(JSON.stringify(w).length / 1024));
    for (const t of top) expect(Math.abs(t - top[0]!)).toBeLessThanOrEqual(3); expect(user).toBe(0); expect(moves).toBeGreaterThan(60); for (const p of P) expect(p.ovr).toBeLessThanOrEqual(p.pot + 1); expect(P.length).toBeLessThan(900); strict(w);
  });
  it('proposta vira decisão, não transferência', () => { const w = world(30), r = new Rng(w.rng); let n = 0; for (let i = 0; i < 300 && !n; i++) { cpuMoves(w, r); n = w.decisions.length; } expect(w.decisions[0]!.data.kind).toBe('offer' satisfies DecisionKind); expect((w.decisions[0] as Decision).choices).toHaveLength(3); expect(rosterOf(w, w.userTeam)).toHaveLength(5); });
  it('livre inventado serve para o mercado', () => { const w = world(), p = makeFreeAgent(new Rng(w.rng), w.nextId++, DAY, 64); w.players[p.id] = p; expect(buyPlayer(w, p.id, 1).ok).toBe(true); });
});
