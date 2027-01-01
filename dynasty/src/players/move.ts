import type { Player, Pos } from '../core/types';
import { clamp } from '../core/util';
import { archetypesFor, computeOvr, GROUPS, KEY_OF, KEYS } from './groups';
/** Overall he would have after moving for good: his ratings stay, only what the position asks for changes. */
export const ovrAfterMove = (p: Player, pos: Pos): number => computeOvr(pos, p.attrs);
/** Permanent position change. Ratings carry over; skill groups are rebuilt with the same room to grow. */
export function movePlayer(p: Player, pos: Pos): void {
  if (p.pos === pos) return;
  const room = p.caps.reduce((s, c, i) => s + c - p.levels[i]!, 0) / Math.max(1, p.caps.length);
  p.pos = pos; p.ovr = computeOvr(pos, p.attrs);
  p.levels = GROUPS[pos].map((g) => { let s = 0, w = 0; for (const a of g.attrs) { const k = KEY_OF[pos][a]!; s += k.w * (p.attrs[a] - k.base); w += k.w * k.slope; } return clamp(Math.round((clamp(s / w, -45, 30) + 30) / 3.6), 0, 20); });
  p.caps = p.levels.map((l) => Math.min(20, Math.round(l + room)));
  const fit = (mod: readonly (readonly [string, number])[]) => mod.reduce((s, [a, d]) => { const k = KEYS[pos].find((x) => x.attr === a); return s + (k ? Math.sign(d) * (p.attrs[k.attr] - k.base - k.slope * (p.ovr - 70)) : 0); }, 0) / mod.length;
  p.archetype = [...archetypesFor(pos)].sort((a, b) => fit(b.mod) - fit(a.mod))[0]!.name;
}
