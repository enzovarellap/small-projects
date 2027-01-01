import type { HallEntry, Player, StatLine, Trophy, World } from '../core/types';
import { addStats } from '../core/util';
import { CONFS, TEAMS } from '../data/teams';
import type { ConfId } from '../core/types';

/** The school this coach led in a season. He may have changed jobs since. */
export const schoolIn = (w: World, year: number): number => w.coaches[w.userCoach]?.history.find((h) => h.year === year && h.role === 'HC')?.teamId ?? w.userTeam;

/** Call before the recap hands out new jobs: keeps the bowl and rivalry wins the archive does not name. */
export function recordTrophies(w: World): void {
  const t = w.userTeam, list = (w.trophies ??= []);
  for (const g of w.schedule) {
    if (g.year !== w.year || !g.played || (g.home !== t && g.away !== t) || (g.home === t) !== (g.hs > g.as)) continue;
    const line = `${Math.max(g.hs, g.as)}-${Math.min(g.hs, g.as)} over ${TEAMS[g.home === t ? g.away : g.home]!.name}`;
    if (g.kind === 'bowl' || g.kind.startsWith('cfp')) list.push({ year: w.year, teamId: t, kind: g.kind === 'bowl' ? 'bowl' : 'cfp', name: g.name ?? (g.kind === 'cfp1' ? 'CFP first round' : 'Bowl'), line });
    else if (g.rivalry) list.push({ year: w.year, teamId: t, kind: 'rivalry', name: g.rivalry, line });
  }
}
const ORDER: Record<Trophy['kind'], number> = { natty: 0, conf: 1, cfp: 2, bowl: 3, rivalry: 4 };
/** Everything this coach has won, newest first. Seasons from before the trophy room are read back from the archive. */
export function trophies(w: World): Trophy[] {
  const out: Trophy[] = [];
  for (const a of w.archive) {
    const t = schoolIn(w, a.year), kept = (w.trophies ?? []).filter((x) => x.year === a.year), r = a.records[t];
    if (a.champion === t) out.push({ year: a.year, teamId: t, kind: 'natty', name: 'National Championship', line: `${a.score} over ${TEAMS[a.runnerUp]!.name}` });
    for (const c in a.confChamps) if (a.confChamps[c] === t) out.push({ year: a.year, teamId: t, kind: 'conf', name: `${CONFS[c as ConfId].short} Championship`, line: r ? `${r.cw}-${r.cl} in conference` : '' });
    const old = !kept.some((x) => x.kind === 'bowl' || x.kind === 'cfp') && a.champion !== t ? /^W ([\d-]+) vs (\S+), (.+)$/.exec(r?.bowl ?? '') : null;
    if (old) kept.push({ year: a.year, teamId: t, kind: 'bowl', name: old[3]!, line: `${old[1]} over ${old[2]}` });
    out.push(...kept);
  }
  return out.sort((a, b) => b.year - a.year || ORDER[a.kind] - ORDER[b.kind]);
}

export const HALL_BAR = 28, HALL_YEARLY = 3;
/** What a college career was worth: awards first, then honors, the draft and time as a starter. */
export function hallPoints(p: Player): number {
  let s = 0; for (const a of p.awards) s += a.name.startsWith('Heisman') ? 50 : a.name === 'First Team All-American' ? 18 : a.name === 'Second Team All-American' ? 9 : a.name.startsWith('All-') ? 5 : 16;
  const starts = (p.stats.gs ?? 0) + p.career.reduce((n, c) => n + (c.stats.gs ?? 0), 0);
  return s + (p.draft ? Math.max(0, 14 - p.draft.round * 2) : 0) + (starts >= 36 ? 8 : starts >= 24 ? 4 : 0) + (p.ovr >= 95 ? 8 : p.ovr >= 90 ? 4 : 0);
}
/** Repeated honors read as one line: "3x All-SEC". */
export function honors(p: Pick<Player, 'awards'>): string[] { const m = new Map<string, number>(); for (const a of p.awards) m.set(a.name, (m.get(a.name) ?? 0) + 1); const v = (n: string) => (n.startsWith('Heisman') ? 0 : n.startsWith('First Team') ? 2 : n.startsWith('Second Team') ? 3 : n.startsWith('All-') ? 4 : 1); return [...m].sort((a, b) => v(a[0]) - v(b[0])).map(([n, k]) => (k > 1 ? `${k}x ${n}` : n)); }
/** After the draft, before the leavers are gone: the best careers that just ended at the user's school. */
export function induct(w: World): HallEntry[] {
  const t = w.userTeam, gone = w.leavers.filter((l) => l.teamId === t && !l.persuaded && !l.reason.startsWith('Transfer')).map((l) => w.players[l.playerId]).filter((p): p is Player => !!p);
  const add = gone.map((p) => ({ p, s: hallPoints(p) })).filter((x) => x.s >= HALL_BAR).sort((a, b) => b.s - a.s || a.p.id - b.p.id).slice(0, HALL_YEARLY).map(({ p, s }): HallEntry => {
    const stats: StatLine = {}; for (const c of p.career) addStats(stats, c.stats); addStats(stats, p.stats);
    return { playerId: p.id, name: `${p.first} ${p.last}`, pos: p.pos, num: p.num, teamId: t, year: w.year, from: p.career[0]?.year ?? w.year, stars: p.stars, ovr: p.ovr, points: s, honors: honors(p), stats, draft: p.draft ? { round: p.draft.round, pick: p.draft.pick } : null };
  });
  (w.hall ??= []).push(...add);
  for (const h of add) w.news.unshift({ year: w.year, week: 20, kind: 'award', text: `${h.name} (${h.pos}) enters the ${TEAMS[t]!.name} Hall of Fame`, teamId: t, big: true });
  return add;
}
