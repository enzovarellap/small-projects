import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { MAP_IDS, type MapId } from '../core/types';
import { clutchOf, momentOf, newMap, playRound, vetoApply, vetoTurn, veto } from './index';
import { testTeam } from './testteam';
describe('momentos', () => {
  it('poucas paradas, sempre pistol e ponto do mapa; clutch com um vivo contra dois ou mais', () => {
    let stops = 0, maps = 0, cl = 0;
    for (let i = 0; i < 60; i++) {
      const s = newMap(testTeam(1, 78), testTeam(2, 78), MAP_IDS[i % 10]!, i + 1, 'T'), seen: string[] = [];
      while (s.winner === null) { const m = momentOf(s, 0); if (m) seen.push(m.key); const r = playRound(s), c = clutchOf(r, s.teams); if (c) { cl++; expect(c.vs).toBeGreaterThan(1); expect(r.winner).toBe(c.team); } }
      expect(seen[0]).toBe('pistol'); expect(s.score.includes(0) || seen.some((k) => k === 'mp' || k === 'danger')).toBe(true); /* em 12 a 0 a parada é o pistol */ stops += seen.length; maps++;
    }
    console.log('paradas por mapa', stops / maps, 'clutches por mapa', cl / maps); expect(stops / maps).toBeLessThan(8); expect(cl / maps).toBeLessThan(5);
  });
  it('veto passo a passo fecha igual ao inteiro, em md1, md3 e md5', () => {
    const k = (v: number) => ({ skills: Object.fromEntries(MAP_IDS.map((m, i) => [m, v + i])) as Record<MapId, number> }), pool = MAP_IDS.slice(0, 7);
    for (const bo of [1, 3, 5] as const) { let d = vetoApply(pool, bo, [], pool[0]!); while (vetoTurn(pool, bo, d)) d = vetoApply(pool, bo, d, vetoTurn(pool, bo, d)!.left[0]!); expect(d).toHaveLength(7); expect(d.filter((x) => x.act !== 'ban')).toHaveLength(bo); expect(vetoApply(pool, bo, [], 'de_overpass')).toEqual([]); const v = veto(k(50), k(60), pool, bo, Rng.fromSeed(1)); expect(new Set(v.map((x) => x.map)).size).toBe(7); }
  });
});
