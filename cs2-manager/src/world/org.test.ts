import { expect, it, describe } from 'vitest';
import { auto } from './auto';
import { newWorld } from './index';
describe('mundo', () => {
  it('org criada sobrevive a um semestre', () => { const w = newWorld({ seed: 21, manager: 'x', create: { name: 'Capivaras', tag: 'CAPI', color: '#fff', region: 'americas' } }); const w0 = w.day; auto(w, (x) => x.day >= w0 + 180); const d = w.events.flatMap((e) => e.series.filter((s) => s.a === w.userTeam || s.b === w.userTeam).map((s) => s.day)).sort((a, b) => a - b), gap = Math.max(...d.slice(1).map((x, i) => x - d[i]!)); console.log('org: maior pausa', gap, 'caixa', w.teams[w.userTeam]!.money | 0, 'rank', w.teams[w.userTeam]!.rank); expect(gap).toBeLessThan(80); expect(w.fired).toBe(false); expect(w.events.some((e) => e.teams.includes(w.userTeam))).toBe(true); }, 240_000);
});
