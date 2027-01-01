import type { Attrs, MatchTeam, Role } from '../core/types';
import { Rng } from '../core/rng';
// Times de teste com o mesmo perfil por função que o nó players usa.
const W: Record<Role, number[]> = { AWP: [0.25, 0.25, 0.15, 0.1, 0.1, 0.1, 0.05], IGL: [0.18, 0.02, 0.08, 0.14, 0.18, 0.3, 0.1], Entry: [0.28, 0.02, 0.22, 0.06, 0.14, 0.08, 0.2], Rifle: [0.32, 0.02, 0.14, 0.14, 0.18, 0.1, 0.1], Support: [0.18, 0.02, 0.07, 0.14, 0.23, 0.28, 0.08], Lurk: [0.27, 0.02, 0.12, 0.25, 0.16, 0.13, 0.05] };
const P: Record<Role, number[]> = { AWP: [0, 5, 2, -1, -4, -8, -12], IGL: [-5, 0, -5, 0, 0, 9, -3], Entry: [3, 0, 4, -7, -1, -9, 6], Rifle: [4, 0, 0, 0, 1, -6, -2], Support: [-4, 0, -7, 1, 4, 8, -4], Lurk: [1, 0, -2, 7, -2, -2, -9] };
const KEYS = ['fire', 'awp', 'open', 'clutch', 'trade', 'util', 'entry'] as const;
export function testTeam(id: number, ovr: number | number[], opts: { mapSkill?: number; seed?: number; roles?: Role[] } = {}): MatchTeam {
  const r = Rng.fromSeed(opts.seed ?? id), roles = opts.roles ?? (['AWP', 'IGL', 'Entry', 'Rifle', 'Support'] as Role[]);
  return { id, name: `Time ${id}`, tag: `T${id}`, mapSkill: opts.mapSkill ?? 50, players: roles.map((role, i) => {
    const o = typeof ovr === 'number' ? ovr : ovr[i]!, v = KEYS.map((k, q) => (k === 'awp' && role !== 'AWP' ? r.range(18, 42) + o * 0.2 : o + P[role][q]! + r.normal(0, 3)));
    const err = o - v.reduce((s, x, q) => s + x * W[role][q]!, 0);
    return { id: id * 10 + i, nick: `p${id}${i}`, role, ovr: o, cond: 1, attrs: Object.fromEntries(KEYS.map((k, q) => [k, Math.min(99, Math.max(1, Math.round(v[q]! + (k === 'awp' && role !== 'AWP' ? 0 : err))))])) as Attrs };
  }) };
}
