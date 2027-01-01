import type { World } from '../core/types';
import { clamp } from '../core/util';

const cache = new WeakMap<World, { key: string; r: number[] }>();
/** Power rating in points against an average team: opponent-adjusted margins shrunk to a prior from overall and prestige. */
function ratings(world: World): number[] {
  const played = world.schedule.filter((g) => g.played);
  let ovr = 0; for (const t of world.teams) ovr = ovr * 1.0001 + t.ovr + t.prestige / 1000;
  const key = `${world.year}|${played.length}|${played.length ? played[played.length - 1]!.id : 0}|${ovr}`;
  const hit = cache.get(world); if (hit?.key === key) return hit.r;
  const mean = world.teams.reduce((s, t) => s + t.ovr, 0) / world.teams.length;
  const prior = world.teams.map((t) => (t.ovr - mean) * 1.7 + (t.prestige - 50) * 0.05);
  const by: { o: number; m: number }[][] = world.teams.map(() => []);
  for (const g of played) {
    const raw = g.hs - g.as - (g.neutral ? 0 : 2.5); const m = Math.sign(raw) * Math.min(Math.abs(raw), 21 + Math.max(0, Math.abs(raw) - 21) * 0.3);
    by[g.home]!.push({ o: g.away, m }); by[g.away]!.push({ o: g.home, m: -m });
  }
  let r = prior.slice(); const K = 4;
  for (let i = 0; i < 20; i++) r = r.map((_, t) => (by[t]!.reduce((s, x) => s + x.m + r[x.o]!, 0) + K * prior[t]!) / (by[t]!.length + K));
  cache.set(world, { key, r }); return r;
}
export const ratingOf = (world: World, teamId: number): number => ratings(world)[teamId]!;

/** Every team, best first: rating, what the record says against that schedule, and some memory of the last poll. */
export function fullRanking(world: World): { teamId: number; score: number }[] {
  const r = ratings(world); const resume = world.teams.map(() => 0);
  const bench = 14; // a typical top 20 team
  const pWin = (opp: number, site: number) => 1 / (1 + Math.exp(-(bench - opp + site) / 8));
  for (const g of world.schedule) {
    if (!g.played) continue; const h = g.neutral ? 0 : 2.5; const homeWon = g.hs > g.as;
    resume[g.home]! += (homeWon ? 1 : 0) - pWin(r[g.away]!, h); resume[g.away]! += (homeWon ? 0 : 1) - pWin(r[g.home]!, -h);
  }
  const prev = new Map(world.poll.map((p) => [p.teamId, p.rank]));
  const fresh = !world.schedule.some((g) => g.played);
  const natty = world.schedule.find((g) => g.kind === 'natty' && g.played), champ = natty ? (natty.hs > natty.as ? natty.home : natty.away) : -1;
  return world.teams.map((t) => ({ teamId: t.id, score: r[t.id]! * 0.6 + resume[t.id]! * 6.5 + (fresh ? 0 : Math.max(0, 26 - (prev.get(t.id) ?? 26)) * 0.12) })).map((e, _, l) => (e.teamId === champ ? { ...e, score: Math.max(...l.map((x) => x.score)) + 1 } : e)) /* the champion finishes No. 1 */
    .sort((a, b) => b.score - a.score || a.teamId - b.teamId);
}
export function updatePoll(world: World): void {
  const all = fullRanking(world); const fresh = !world.schedule.some((g) => g.played);
  const prev = new Map(world.poll.map((p) => [p.teamId, p.rank])); const top = all[0]!.score;
  for (const t of world.teams) t.rank = null;
  let last = 1551;
  world.poll = all.slice(0, 25).map((e, i) => {
    last = clamp(Math.round(1550 * Math.exp(-(top - e.score) / 26)), 26 - i, last - 1);
    world.teams[e.teamId]!.rank = i + 1;
    return { teamId: e.teamId, rank: i + 1, pts: last, prev: fresh ? null : prev.get(e.teamId) ?? null };
  });
}
