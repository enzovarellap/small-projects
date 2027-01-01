import type { ConfId, Game, GameResult, StatLine, TeamState, World } from '../core/types';
import { addStats, clamp } from '../core/util';
import { TEAMS } from '../data/teams';

export function applyResult(world: World, game: Game, result: GameResult): void {
  if (game.played) throw new Error(`Game ${game.id} was already played`);
  const [hb, ab] = result.box;
  game.played = true; game.hs = hb.points; game.as = ab.points; game.ot = result.ot; game.box = result.box; game.scoring = result.scoring; game.players = result.players;
  if (result.log.length) game.log = result.log;
  const side = (id: number, pf: number, pa: number) => {
    const t = world.teams[id]!; const won = pf > pa;
    t.pf += pf; t.pa += pa;
    if (won) t.w++; else t.l++;
    if (game.conf) { if (won) t.cw++; else t.cl++; }
    t.streak = won ? Math.max(1, t.streak + 1) : Math.min(-1, t.streak - 1);
    t.stats.gp = (t.stats.gp ?? 0) + 1;
  };
  side(game.home, hb.points, ab.points); side(game.away, ab.points, hb.points);
  for (const id in result.players) {
    const p = world.players[id]; if (!p) continue;
    const line = result.players[id]!; addStats(p.stats, line);
    if (p.teamId === game.home || p.teamId === game.away) { const rest: StatLine = { ...line }; delete rest.gp; delete rest.gs; delete rest.snaps; addStats(world.teams[p.teamId]!.stats, rest); }
  }
}

export const winPct = (w: number, l: number): number => (w + l ? w / (w + l) : 0.5);
/** Conference order: conference record, head to head inside the tie, capped point margin in league games, overall record. */
export function standings(world: World, conf: ConfId): TeamState[] {
  const ids = new Set(TEAMS.filter((t) => t.conf === conf).map((t) => t.id));
  const games = world.schedule.filter((g) => g.played && g.conf && ids.has(g.home));
  const diff = new Map<number, number>();
  for (const g of games) { const d = clamp(g.hs - g.as, -24, 24); diff.set(g.home, (diff.get(g.home) ?? 0) + d); diff.set(g.away, (diff.get(g.away) ?? 0) - d); }
  const teams = world.teams.filter((t) => ids.has(t.id));
  const pct = (t: TeamState) => (conf === 'IND' ? winPct(t.w, t.l) : winPct(t.cw, t.cl));
  const h2h = (t: TeamState) => {
    let w = 0, l = 0;
    for (const g of games) {
      if (g.home !== t.id && g.away !== t.id) continue;
      const o = world.teams[g.home === t.id ? g.away : g.home]!;
      if (Math.abs(pct(o) - pct(t)) > 1e-9) continue;
      if ((g.home === t.id) === g.hs > g.as) w++; else l++;
    }
    return winPct(w, l);
  };
  const key = new Map(teams.map((t) => [t.id, [pct(t), h2h(t), diff.get(t.id) ?? 0, winPct(t.w, t.l), t.ovr]]));
  return teams.sort((a, b) => { const x = key.get(a.id)!, y = key.get(b.id)!; for (let i = 0; i < x.length; i++) { const d = y[i]! - x[i]!; if (Math.abs(d) > 1e-9) return d; } return a.id - b.id; });
}
