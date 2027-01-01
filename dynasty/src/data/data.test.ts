import { expect, it } from 'vitest';
import { CONFS, TEAMS } from './teams';
it('has the 138 CFB 27 programs in their conferences', () => {
  expect(TEAMS).toHaveLength(138);
  const size: Record<string, number> = {}; for (const t of TEAMS) size[t.conf] = (size[t.conf] ?? 0) + 1;
  expect(size).toEqual({ SEC: 16, B1G: 18, ACC: 17, B12: 16, AAC: 14, PAC: 8, MW: 10, CUSA: 10, SBC: 14, MAC: 13, IND: 2 });
  expect(Object.keys(CONFS)).toHaveLength(11);
});
it('has unique, complete and plausible rows', () => {
  for (const k of ['id', 'espn', 'name', 'abbr'] as const) expect(new Set(TEAMS.map((t) => t[k])).size, k).toBe(138);
  TEAMS.forEach((t, i) => {
    expect(t.id).toBe(i); expect(t.ovr).toBeGreaterThanOrEqual(69); expect(t.ovr).toBeLessThanOrEqual(91);
    expect(t.color).toMatch(/^#[0-9a-f]{6}$/i); expect(t.alt).toMatch(/^#[0-9a-f]{6}$/i); expect(t.state).toMatch(/^[A-Z]{2}$/);
    expect(t.stadium && t.city && t.mascot).toBeTruthy(); expect(t.lat).toBeGreaterThan(18); expect(t.lat).toBeLessThan(49); expect(t.lon).toBeLessThan(-66);
  });
});
