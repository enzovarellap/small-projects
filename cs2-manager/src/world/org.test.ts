import { expect, it, describe } from 'vitest';
import { auto } from './auto';
import { newWorld } from './index';
describe('mundo', () => {
  it('org criada sobrevive a um semestre', () => { const w = newWorld({ seed: 21, manager: 'x', create: { name: 'Capivaras', tag: 'CAPI', color: '#fff', region: 'americas' } }); const w0 = w.day; auto(w, (x) => x.day >= w0 + 180); expect(w.fired).toBe(false); expect(w.events.some((e) => e.teams.includes(w.userTeam))).toBe(true); }, 240_000);
});
