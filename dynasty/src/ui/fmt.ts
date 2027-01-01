import type { Game, World } from '../core/types';
import { TEAMS } from '../data/teams';
export const weekName = (week: number) => week <= 13 ? `Week ${week + 1}` : ({ 14: 'Championship week', 15: 'Bowls and CFP first round', 16: 'CFP quarterfinals', 17: 'CFP semifinals', 18: 'National championship' } as Record<number, string>)[week] ?? `Week ${week + 1}`;
export function phaseName(w: World): string {
  switch (w.phase) {
    case 'preseason': return 'Preseason'; case 'regular': return weekName(w.week); case 'ccg': return 'Championship week';
    case 'bowls': return weekName(15 + w.step); case 'recap': return 'Season recap'; case 'leaving': return 'Players leaving';
    case 'portal': return `Transfer portal, week ${w.step + 1} of 4`; case 'signing': return 'National signing day'; case 'training': return 'Training results';
  }
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) : '0.0');
export const avg = (a: number, b: number, d = 1) => (b ? (a / b).toFixed(d) : '0.0');
export const qb = (n = 0) => n.toLocaleString('en-US');
export const won = (g: Game, t: number) => (g.home === t ? g.hs > g.as : g.as > g.hs);
export const kindName = (g: Game) => g.name ?? ({ reg: g.rivalry ?? '', ccg: 'Conference championship', bowl: 'Bowl', cfp1: 'CFP first round', cfpq: 'CFP quarterfinal', cfps: 'CFP semifinal', natty: 'National championship' } as const)[g.kind];
export const gamesOf = (w: World, t: number) => w.schedule.filter((g) => g.home === t || g.away === t).sort((a, b) => a.week - b.week);
export const record = (w: World, t: number) => `${w.teams[t]!.w}-${w.teams[t]!.l}`;
export const teamLabel = (t: number) => TEAMS[t]?.name ?? '';
export const money = (n: number) => `${Math.round(n).toLocaleString('en-US')} DP`;
/** absolute week of the season, used to find "this week's" games */
export const absWeek = (w: World) => (w.phase === 'regular' ? w.week : w.phase === 'ccg' ? 14 : w.phase === 'bowls' ? 15 + w.step : w.phase === 'preseason' ? 0 : 18);
