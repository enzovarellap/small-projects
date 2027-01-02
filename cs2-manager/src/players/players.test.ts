import { describe, expect, it } from 'vitest';
import { BORN, KNOWN, TEAMS } from '../data';
import { toDay } from '../core/date';
import { Rng } from '../core/rng';
import { ATTRS, ROLES, type Player, type StatLine } from '../core/types';
import { afterMap, ageOn, computeOvr, condOf, dailyTick, fillRoles, halfSeason, isRealNick, makeFreeAgent, makeProspect, OVR_WEIGHTS, ovrTier, playerFor, setAttrsFor, teamOvr, toMatchPlayer, valueOf, wageOf } from './index';

const D = toDay('2027-01-01');
const mk = (o: Partial<Player> & { ovr: number; age?: number }): Player => { const r = Rng.fromSeed(5), p = makeFreeAgent(r, 1, D, o.ovr, o.role ?? 'Rifle'); Object.assign(p, o, { form: 0 }); p.born = 2026 - (o.age ?? 22); setAttrsFor(p, o.ovr, r); p.squad = 'main'; return p; };
const line = (rating: number, rounds = 22): StatLine => ({ maps: 1, rounds, k: 16, d: 15, a: 4, dmg: 1700, kast: 16, swing: 0, ok: 2, od: 2, clutch: 0, rsum: rating * rounds });
/** anos de rotina: ~110 mapas por ano, folga uma vez por semana */
function live(p: Player, years: number, rating: number, opp: number, rng: Rng, training = 3, watch?: (p: Player) => void): void {
  for (let i = 0; i < years * 365; i++) {
    const day = D + i, played = i % 10 < 2 && i % 365 < 330;
    if (played) for (let m = 0; m < (i % 2 ? 1 : 2); m++) afterMap(p, line(rating + rng.normal(0, 0.2)), { won: rng.chance(0.5), oppOvr: opp, teamOvr: opp, day }, rng);
    dailyTick(p, { training, played, rest: i % 7 === 0, day }, rng); watch?.(p);
  }
}

describe('OVR e atributos', () => {
  it('pesos somam 1 e só o AWP vive de sniper', () => {
    for (const r of ROLES) { expect(ATTRS.reduce((s, k) => s + OVR_WEIGHTS[r][k], 0)).toBeCloseTo(1, 9); if (r !== 'AWP') expect(OVR_WEIGHTS[r].awp).toBeLessThanOrEqual(0.03); }
    expect(OVR_WEIGHTS.AWP).toEqual({ awp: 0.25, fire: 0.25, open: 0.15, clutch: 0.1, trade: 0.1, util: 0.1, entry: 0.05 });
  });
  it('os 500 reais fecham no OVR exato', () => {
    const rng = Rng.fromSeed(1); let id = 1;
    for (const t of TEAMS) {
      const five = t.players.map((n) => playerFor(n, t.rank, rng, id++, D)); const before = five.map((p) => p.ovr); fillRoles(five);
      five.forEach((p, i) => {
        const k = KNOWN[p.nick]; expect(p.ovr).toBe(before[i]); expect(computeOvr(p.role, p.attrs)).toBe(p.ovr); expect(p.est).toBe(!k);
        if (k) expect([p.ovr, p.pot, p.role, p.born, p.country]).toEqual([k.ovr, k.pot, k.role, BORN[p.nick]?.[0] ?? k.born, k.country]);
        else if (BORN[p.nick]) { expect(p.born).toBe(BORN[p.nick]![0]); } else { expect(p.country).toBe(''); expect(ageOn(p, D)).toBeGreaterThanOrEqual(18); expect(ageOn(p, D)).toBeLessThanOrEqual(28); }
        for (const a of ATTRS) { expect(Number.isInteger(p.attrs[a])).toBe(true); expect(p.attrs[a]).toBeGreaterThanOrEqual(1); expect(p.attrs[a]).toBeLessThanOrEqual(99); }
        if (p.role === 'AWP') expect(p.attrs.awp).toBeGreaterThanOrEqual(p.ovr - 5); else if (p.ovr < 97) expect(p.attrs.awp).toBeLessThan(75);
      });
      for (const r of ['AWP', 'IGL'] as const) { const fixed = five.filter((p) => !p.est && p.role === r).length; if (five.filter((p) => p.est).length >= 2) expect(five.filter((p) => p.role === r)).toHaveLength(Math.max(1, fixed)); }
    }
  });
  it('fecha em todo OVR de 20 a 99, em toda função', () => { const r = Rng.fromSeed(2); for (const role of ROLES) for (let o = 20; o <= 99; o++) { const p = mk({ ovr: 60, role }); setAttrsFor(p, o, r); expect(p.ovr).toBe(o); expect(computeOvr(role, p.attrs)).toBe(o); } });
  it('fillRoles repete o resultado', () => { const go = (): Player[] => { const r = Rng.fromSeed(3), f = ['aa1', 'aa2', 'aa3', 'aa4', 'aa5'].map((n, i) => playerFor(n, 40, r, i + 9, D)); fillRoles(f); return f; }; expect(go()).toEqual(go()); const f = go(), copy = structuredClone(f); fillRoles(f); expect(f).toEqual(copy); expect(new Set(f.map((p) => p.role)).size).toBe(5); });
});
describe('inventados', () => {
  it('academy: idade, OVR, teto e nick', () => {
    const r = Rng.fromSeed(4), by = [1, 5].map((lv) => Array.from({ length: 1500 }, (_, i) => makeProspect(r, i, D + 200, lv, 'europe')));
    const all = by.flat(); for (const p of all) { const a = ageOn(p, D + 200); expect(a).toBeGreaterThanOrEqual(16); expect(a).toBeLessThanOrEqual(19); expect(p.ovr).toBeGreaterThanOrEqual(45); expect(p.ovr).toBeLessThanOrEqual(66); expect(p.pot).toBeLessThanOrEqual(94); expect(p.pot).toBeGreaterThan(p.ovr); expect(p.real).toBe(false); expect(isRealNick(p.nick)).toBe(false); }
    const avg = (x: Player[], k: 'ovr' | 'pot'): number => x.reduce((s, p) => s + p[k], 0) / x.length;
    expect(avg(by[1]!, 'pot')).toBeGreaterThan(avg(by[0]!, 'pot') + 5); expect(avg(by[1]!, 'ovr')).toBeGreaterThan(avg(by[0]!, 'ovr') + 3);
    expect(all.filter((p) => p.pot >= 90).length / all.length).toBeLessThan(0.12); expect(new Set(all.map((p) => p.nick)).size).toBeGreaterThan(2400);
  });
});
describe('dinheiro', () => {
  it('valor e salário na escala pedida', () => {
    const v = (ovr: number, pot: number, age: number): number => valueOf(mk({ ovr, pot, age }), D), between = (x: number, a: number, b: number): void => { expect(x).toBeGreaterThanOrEqual(a); expect(x).toBeLessThanOrEqual(b); };
    between(v(89, 95, 21), 1.7e6, 2.1e6); between(v(75, 78, 26), 105e3, 135e3); between(v(96, 99, 19), 4e6, 5e6); between(v(60, 80, 17), 60e3, 100e3); expect(v(80, 80, 33)).toBeLessThan(v(80, 80, 25) / 2);
    for (const [o, w] of [[96, 90e3], [85, 30e3], [75, 10e3], [62, 2500]] as const) between(wageOf(mk({ ovr: o })), w * 0.95, w * 1.05);
    expect(wageOf(makeProspect(Rng.fromSeed(1), 1, D, 1, 'asia'))).toBe(1000); expect([90, 80, 65, 64].map(ovrTier)).toEqual(['elite', 'tier1', 'tier2', 'base']);
  });
});
describe('dia a dia', () => {
  it('condição fica entre 0,92 e 1,08', () => { const p = mk({ ovr: 80 }); expect(condOf({ ...p, form: 5, morale: 100, energy: 100 })).toBeGreaterThan(1.05); expect(condOf({ ...p, form: 5, morale: 100, energy: 100 })).toBeLessThanOrEqual(1.08); expect(condOf({ ...p, form: -5, morale: 0, energy: 0 })).toBe(0.92); expect(toMatchPlayer(p).attrs).not.toBe(p.attrs); });
  it('bom mapa contra time forte ensina mais, e a linha entra na temporada', () => {
    const xp = (r: number, opp: number): number => { const p = mk({ ovr: 70, pot: 90, age: 18 }); afterMap(p, line(r), { won: true, oppOvr: opp, teamOvr: 75, day: D }, Rng.fromSeed(1)); expect(p.season.maps).toBe(1); expect(p.season.rsum / p.season.rounds).toBeCloseTo(r); return p.xp.fire!; };
    expect(xp(1.4, 85)).toBeGreaterThan(xp(1.4, 65)); expect(xp(1.4, 85)).toBeGreaterThan(2 * xp(0.8, 85));
    const p = mk({ ovr: 70 }); const e = p.energy; afterMap(p, line(1.5), { won: true, oppOvr: 70, teamOvr: 70 }, Rng.fromSeed(1)); expect(p.form).toBeGreaterThan(0); expect(p.energy).toBeLessThan(e); expect(p.morale).toBeGreaterThan(55);
    halfSeason(p, 2027, 1, 'X'); expect(p.history).toEqual([{ year: 2027, half: 1, ovr: 70, rating: 1.5, maps: 1, team: 'X' }]); expect(p.season.maps).toBe(0);
  });
  it('18 anos, 70/90, jogando bem: 80 a 84 em dois anos; no banco cresce menos', () => {
    const r = Rng.fromSeed(6), run = (role: Player['role'], rating: number): number => { let s = 0; for (let i = 0; i < 12; i++) { const p = mk({ ovr: 70, pot: 90, age: 18, role }); live(p, 2, rating, 78, r); s += p.ovr / 12; } return s; };
    const res = ROLES.map((x) => +run(x, 1.15).toFixed(1)); console.log('70/90 aos 18, +2 anos', ROLES, res); for (const o of res) { expect(o).toBeGreaterThanOrEqual(80); expect(o).toBeLessThanOrEqual(84); }
    const b = mk({ ovr: 70, pot: 90, age: 18 }); for (let i = 0; i < 730; i++) dailyTick(b, { training: 3, played: false, rest: false, day: D + i }, r); console.log('só treino', b.ovr); expect(b.ovr).toBeLessThan(80); expect(b.ovr).toBeGreaterThan(73);
  });
  it('depois dos 33 cai 1 a 2 por ano, e quem lidera cai depois', () => {
    const r = Rng.fromSeed(7), loss = (role: Player['role'], age: number): number => { let s = 0; for (let i = 0; i < 20; i++) { const p = mk({ ovr: 80, pot: 80, age, role }); live(p, 2, 1, 80, r); s += (80 - p.ovr) / 40; } return s; };
    const v = loss('Rifle', 33), igl = loss('IGL', 33); console.log('queda por ano aos 33', v, 'IGL', igl, 'aos 38 IGL', loss('IGL', 38)); expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(2); expect(igl).toBeLessThan(v / 2); expect(loss('Rifle', 25)).toBe(0);
    const p = mk({ ovr: 80, pot: 80, age: 39, role: 'IGL' }), u = p.attrs.util, f = p.attrs.fire; live(p, 3, 1, 80, r); expect(p.attrs.util).toBe(u); expect(p.attrs.fire).toBeLessThan(f - 3);
  });
  it('ninguém passa do teto em mais de 1, e o foco rende', () => {
    const r = Rng.fromSeed(8); for (let i = 0; i < 60; i++) { const o = r.int(50, 85), pot = o + r.int(0, 14), p = mk({ ovr: o, pot, age: r.int(16, 26), role: r.pick(ROLES) }); if (i % 2) p.focus = r.pick(ATTRS); live(p, 5, 1.3, 90, r, 5, (q) => { if (q.ovr > pot + 1) throw new Error(`${q.ovr} > ${pot}`); if (q.ovr !== computeOvr(q.role, q.attrs)) throw new Error('ovr solto'); }); }
    const a = mk({ ovr: 70, pot: 85, age: 20 }), b = structuredClone(a); b.focus = 'util'; live(a, 1, 1, 75, Rng.fromSeed(1)); live(b, 1, 1, 75, Rng.fromSeed(1)); console.log('utilitária em um ano', a.attrs.util, 'com foco', b.attrs.util); expect(b.attrs.util).toBeGreaterThan(a.attrs.util + 1);
  });
  it('média do time', () => expect(teamOvr([80, 81, 82, 83, 85].map((o) => mk({ ovr: o })))).toBe(82.2));
});
