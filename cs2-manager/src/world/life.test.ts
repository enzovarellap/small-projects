import { describe, expect, it, vi } from 'vitest';
vi.mock('../engine', async (real) => (await import('../career/fast')).fastEngine(await real()));
import { toDay } from '../core/date';
import { academyOf, lineup, planOf, rosterOf, setPlan } from '../club';
import { checkCore, coreLeft, decline } from '../season';
import { auto } from './auto';
import { newWorld } from './index';
describe('vida do clube', () => {
  it('oito anos: gerações trocam, ninguém some da tela, caixa e save sob controle', () => {
    const w = newWorld({ seed: 5, manager: 'x', team: 'FURIA' }); w.fired = false; auto(w, (x) => { x.fired = false; return x.day >= toDay('2035-01-10'); });
    const P = Object.values(w.players).filter((p) => p.teamId !== null && p.squad === 'main'), age = P.reduce((s, p) => s + 2035 - p.born, 0) / P.length, top = P.sort((a, b) => b.ovr - a.ovr).slice(0, 30), rich = Math.max(...Object.values(w.teams).map((t) => t.money));
    console.log('idade média', age.toFixed(1), 'novos no top 30', top.filter((p) => !p.real).length, 'mais velho', Math.max(...P.map((p) => 2035 - p.born)), 'jogadores', Object.keys(w.players).length, 'mais rico', Math.round(rich / 1e6), 'mi, save', Math.round(JSON.stringify(w).length / 1e6 * 10) / 10, 'MB, OVR top 30', (top.reduce((s, p) => s + p.ovr, 0) / 30).toFixed(1), 'rank', w.teams[w.userTeam]!.rank);
    expect(age).toBeLessThan(29.5); expect(top.filter((p) => !p.real).length).toBeGreaterThan(6); expect(Math.max(...P.map((p) => 2035 - p.born))).toBeLessThan(43); expect(rich).toBeLessThan(20e6); expect(JSON.stringify(w).length).toBeLessThan(9e6);
    for (const t of Object.values(w.teams)) expect(lineup(w, t.id)).toHaveLength(5);
  }, 120_000);
  it('semana: treino cansa, folga descansa, carga alta tira do time', () => {
    const go = (plan: string): { e: number; load: number; out: number } => { const w = newWorld({ seed: 2, manager: 'x', team: 'FURIA' }); w.flags.plan = plan; let out = 0, load = 0; for (let m = 1; m <= 6; m++) { auto(w, (x) => x.day >= toDay('2027-01-04') + m * 25); const R = rosterOf(w, w.userTeam); out += R.filter((p) => p.out?.why === 'esgotamento').length; load += R.reduce((s, p) => s + (p.load ?? 0), 0) / R.length / 6; } return { e: rosterOf(w, w.userTeam)[0]!.energy, load, out }; };
    const hard = go('TTTTTTT'), soft = go('TDTDTDD'), base = go('TMITMDD'); console.log({ hard, soft, base }); expect(hard.out).toBeGreaterThan(1); expect(hard.out).toBeLessThan(12); expect(soft.out).toBe(0); expect(base.out).toBeLessThan(2); expect(soft.e).toBeGreaterThan(hard.e);
    const w = newWorld({ seed: 2, manager: 'x', team: 'FURIA' }); expect(planOf(w)).toHaveLength(7); setPlan(w, 2, 'D'); expect(planOf(w)[2]).toBe('D'); setPlan(w, 9, 'D'); w.flags.plan = 'lixo'; expect(planOf(w)).toBe('TMITMDD');
  }, 60_000);
  it('fora do time: outro joga no lugar e ele volta', () => {
    const w = newWorld({ seed: 3, manager: 'x', team: 'FURIA' }), star = lineup(w, w.userTeam)[0]!; star.out = { until: w.day + 12, why: 'doença' }; for (const k of academyOf(w, w.userTeam)) { k.teamId = null; k.squad = 'free'; }
    const five = lineup(w, w.userTeam); expect(five).toHaveLength(5); expect(five.map((p) => p.id)).not.toContain(star.id); auto(w, (x) => x.day >= star.out!?.until + 2 || !star.out); expect(star.out).toBeUndefined(); expect(lineup(w, w.userTeam).map((p) => p.id)).toContain(star.id);
  });
  it('convite sai antes, pede três do núcleo e dá para recusar', () => {
    const w = newWorld({ seed: 4, manager: 'x', team: 'FURIA' }); auto(w, (x) => x.day >= toDay('2027-01-06')); const E = w.events.filter((e) => e.status === 'next' && e.teams.includes(w.userTeam)); expect(E.length).toBeGreaterThan(1);
    const e = E[0]!, me = w.userTeam; expect(coreLeft(w, e, me)).toBe(5); const ids = e.core![me]!; for (const id of ids.slice(0, 2)) w.players[id]!.teamId = null; expect(checkCore(w, e).some((x) => x.team === me)).toBe(false); w.players[ids[2]!]!.teamId = null; expect(checkCore(w, e).some((x) => x.team === me)).toBe(true); expect(e.teams).not.toContain(me); expect(new Set(e.teams).size).toBe(e.teams.length);
    const f = E[1]!; expect(decline(w, f.id)).toBe(true); expect(f.teams).not.toContain(me); expect(decline(w, f.id)).toBe(false);
  });
});
