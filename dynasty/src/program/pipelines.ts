import { TEAMS } from '../data/teams';
import type { Player, World } from '../core/types';
import { STATES } from './states';

/** States you can work on at once, and how many signees turn that work into a better pipeline. */
export const FOCUS_MAX = 3, FOCUS_SIGN = 2, GROW_SIGN = 4;
export interface PipeRow { code: string; /** 0..5, without the focus */ level: number; focus: boolean; home: boolean; /** four and five stars you can still get this year */ blue: number; /** everyone you can still get */ open: number; commits: number }

export function pipelines(w: World): PipeRow[] {
  const u = w.userTeam, t = w.teams[u]!, rows = new Map(Object.keys(STATES).map((code) => [code, { code, level: t.pipelines[code] ?? 0, focus: !!t.focus?.includes(code), home: TEAMS[u]!.state === code, blue: 0, open: 0, commits: 0 } as PipeRow]));
  for (const id in w.recruiting.recruits) { const r = w.recruiting.recruits[id]!, x = rows.get(r.player.state); if (!x) continue; if (r.committedTo === u) x.commits++; else if (r.stage !== 'committed' && (r.stage === 'open' || r.top.includes(u))) { x.open++; if (r.player.stars >= 4) x.blue++; } }
  return [...rows.values()].sort((a, b) => Number(b.focus) - Number(a.focus) || b.level - a.level || b.blue - a.blue || b.open - a.open);
}
/** Free places can be filled at any time. Changing your mind waits for the preseason. */
export function setFocus(w: World, code: string, on: boolean): string | null {
  const t = w.teams[w.userTeam]!, f = t.focus ?? []; if (!STATES[code]) return 'Unknown state.';
  if (!on) { if (w.phase !== 'preseason') return 'You can change a focus state in the preseason.'; t.focus = f.filter((x) => x !== code); return null; }
  if (f.includes(code)) return null; if (f.length >= FOCUS_MAX) return `You can focus on ${FOCUS_MAX} states. Take one off first.`;
  t.focus = [...f, code]; return null;
}
/** Signing day settles the user's pipelines by who signed, with no dice. Returns what moved. */
export function growPipelines(w: World, signed: Player[]): { code: string; from: number; to: number }[] {
  const u = w.userTeam, t = w.teams[u]!, n: Record<string, number> = {}, out: { code: string; from: number; to: number }[] = [], move = (code: string, d: number) => { const from = t.pipelines[code] ?? 0; t.pipelines[code] = from + d; out.push({ code, from, to: from + d }); };
  for (const p of signed) if (p.teamId === u) n[p.state] = (n[p.state] ?? 0) + 1;
  for (const code in STATES) if ((t.pipelines[code] ?? 0) < 5 && (n[code] ?? 0) >= (t.focus?.includes(code) ? FOCUS_SIGN : GROW_SIGN)) move(code, 1);
  // one neglected state a year cools off: the weakest one that still means something
  const cold = Object.keys(t.pipelines).filter((c) => t.pipelines[c]! >= 2 && !n[c] && !t.focus?.includes(c) && c !== TEAMS[u]!.state).sort((a, b) => t.pipelines[a]! - t.pipelines[b]! || a.localeCompare(b))[0]; if (cold) move(cold, -1);
  for (const x of out) w.news.unshift({ year: w.year, week: 20, kind: 'recruit', text: x.to > x.from ? `Your ${x.code} pipeline grows to level ${x.to}` : `Nobody signed from ${x.code}. Your pipeline there drops to level ${x.to}`, teamId: u });
  return out;
}
