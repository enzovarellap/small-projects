import { describe, expect, it } from 'vitest';
import { MAP_IDS } from '../core/types';
import { toDay } from '../core/date';
import { CALENDAR, KNOWN, MAPS, TEAMS } from './index';
describe('dados', () => {
  it('tem 100 times com cinco jogadores únicos', () => { const n = TEAMS.flatMap((t) => t.players); expect(TEAMS).toHaveLength(100); expect(new Set(n).size).toBe(500); expect(new Set(TEAMS.map((t) => t.tag)).size).toBe(100); for (const k in KNOWN) expect(n).toContain(k); });
  it('calendário em ordem de datas válidas, com dois Majors', () => { for (const e of CALENDAR) expect(toDay(e.end)).toBeGreaterThan(toDay(e.start)); expect(CALENDAR.filter((e) => e.tier === 'Major')).toHaveLength(2); });
  it.each(MAP_IDS)('%s: as rotas usam arestas reais e ligam a base ao bomb', (id) => {
    const m = MAPS[id], n = m.nodes.length, E = new Set<number>(); for (let i = 0; i < m.edges.length; i += 2) E.add(m.edges[i]! * n + m.edges[i + 1]!);
    expect(m.routes.length).toBeGreaterThanOrEqual(4); for (const s of ['A', 'B'] as const) { expect(m.routes.some((r) => r.site === s)).toBe(true); expect(m.hold[s].length).toBeGreaterThanOrEqual(6); expect(m.siteNodes[s].length).toBeGreaterThan(2); }
    for (const r of m.routes) { expect(m.siteNodes[r.site]).toContain(r.path.at(-1)); for (let i = 1; i < r.path.length; i++) expect(E.has(r.path[i - 1]! * n + r.path[i]!)).toBe(true); }
    expect(atob(m.los).length).toBe(Math.ceil(n * n / 8));
  });
});
