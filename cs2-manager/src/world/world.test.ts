import { describe, expect, it } from 'vitest';
import type { World } from '../core/types';
import { lineup } from '../club';
import { beginMap, beginSeries, closeMap, closeUserSeries, decide, newWorld, playUserRound, seriesOver, simRestOfMap, step } from './index';
const clone = (w: World): World => JSON.parse(JSON.stringify(w));
import { auto } from './auto';
describe('mundo', () => {
  it('começa com 100 times reais, ou 101 com org criada, e cinco em cada', () => {
    const a = newWorld({ seed: 1, manager: 'x', team: 'FURIA' }), b = newWorld({ seed: 1, manager: 'x', create: { name: 'Capivaras', tag: 'CAPI', color: '#fff', region: 'americas' } });
    expect(Object.keys(a.teams)).toHaveLength(100); expect(a.teams[a.userTeam]!.name).toBe('FURIA'); expect(Object.keys(b.teams)).toHaveLength(101); expect(b.teams[b.userTeam]!.rank).toBe(101);
    for (const t of Object.values(b.teams)) expect(new Set(lineup(b, t.id).map((p) => p.id)).size).toBe(5); expect(clone(a)).toEqual(a);
  });
  it('salvar e abrir no meio do mapa dá o mesmo resultado', () => {
    const w = newWorld({ seed: 7, manager: 'x', team: 'Spirit' }); let s = step(w); for (let i = 0; i < 5000 && s.kind !== 'match'; i++) { if (s.kind === 'decision') decide(w, s.d.id, s.d.choices[0]!.id); s = step(w); }
    if (s.kind !== 'match') throw Error('sem jogo'); beginSeries(w, s.ev, s.s); beginMap(w); for (let i = 0; i < 4; i++) playUserRound(w, undefined, true); const c = clone(w);
    for (const x of [w, c]) { simRestOfMap(x); closeMap(x); while (!seriesOver(x)) { beginMap(x); simRestOfMap(x); closeMap(x); } closeUserSeries(x); } expect(c).toEqual(w);
  });
  it('sem jogadores suficientes o time ainda entra com cinco', () => { const w = newWorld({ seed: 3, manager: 'x', team: 'MOUZ' }); for (const p of lineup(w, w.userTeam).slice(0, 3)) { p.teamId = null; p.squad = 'free'; } const end = w.day + 21; auto(w, (x) => x.day >= end); expect(lineup(w, w.userTeam)).toHaveLength(5); });
});
