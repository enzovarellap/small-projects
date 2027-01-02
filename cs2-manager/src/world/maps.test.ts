import { expect, it } from 'vitest';
import { MAP_IDS } from '../core/types';
import { MAPS } from '../data';
import { newWorld, upgrade } from './index';
it('save antigo ganha os mapas novos', () => {
  const w = JSON.parse(JSON.stringify(newWorld({ seed: 3, manager: 'x' }))) as ReturnType<typeof newWorld>; w.pool.reserve = ['de_overpass'];
  for (const t of Object.values(w.teams)) { delete (t.maps as Record<string, number>).de_train; delete (t.maps as Record<string, number>).de_cbble; }
  const keep = JSON.stringify(Object.values(w.teams).map((t) => t.maps.de_nuke)), n = upgrade(w);
  expect([...n.pool.active, ...n.pool.reserve].sort()).toEqual([...MAP_IDS].sort()); expect(JSON.stringify(Object.values(n.teams).map((t) => t.maps.de_nuke))).toBe(keep);
  for (const t of Object.values(n.teams)) for (const m of MAP_IDS) { expect(t.maps[m]).toBeGreaterThanOrEqual(0); expect(t.maps[m]).toBeLessThanOrEqual(99); }
});
it('Nuke: A em cima, B embaixo, e ninguém enxerga através do piso', () => {
  const m = MAPS.de_nuke, n = m.nodes.length, cut = m.img3.low!.z, z = (i: number) => m.nodes[i]![2]!, los = atob(m.los); let cross = 0, all = 0;
  expect(z(m.site.A)).toBeGreaterThan(cut); expect(z(m.site.B)).toBeLessThan(cut);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const k = i * n + j; if ((los.charCodeAt(k >> 3) >> (7 - (k & 7))) & 1) { all++; if (z(i) > cut !== z(j) > cut) { cross++; expect(Math.hypot(m.nodes[i]![0]! - m.nodes[j]![0]!, m.nodes[i]![1]! - m.nodes[j]![1]!)).toBeGreaterThan(20); } } }
  expect(cross / all).toBeLessThan(0.03); // só rampa, escada e dutos ligam os andares
});
