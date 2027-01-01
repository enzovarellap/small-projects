import type { Player, RecordEntry, SeasonArchive, StatKey, World } from '../core/types';
import { TEAMS } from '../data/teams';
import { type AwardsResult } from './awards';
import { confChampions, loserOf, winnerOf } from './postseason';

/** stat, label, marks to beat: one game, one season, one career. Invented round numbers, not real people's records. */
const MARKS: [StatKey, string, number, number, number][] = [
  ['passYds', 'Passing yards', 620, 5000, 14000], ['passTD', 'Passing touchdowns', 8, 50, 125], ['rushYds', 'Rushing yards', 340, 2200, 6000], ['rushTD', 'Rushing touchdowns', 6, 30, 72],
  ['rec', 'Receptions', 18, 125, 330], ['recYds', 'Receiving yards', 290, 1800, 4600], ['recTD', 'Receiving touchdowns', 5, 22, 48], ['tkl', 'Tackles', 20, 160, 440],
  ['sacks', 'Sacks', 5, 19, 42], ['tfl', 'Tackles for loss', 7, 28, 68], ['int', 'Interceptions', 4, 10, 22], ['fgm', 'Field goals made', 6, 29, 90],
];
/** RecordEntry.stat is `<scope>:<stat>` with scope game, season or career. teamId -1 and year 0 mean no holder yet. */
export function initRecords(): RecordEntry[] {
  return (['game', 'season', 'career'] as const).flatMap((scope, i) => MARKS.map(([stat, name, ...m]) => ({ stat: `${scope}:${stat}`, label: `${name}, ${scope}`, value: m[i]!, holder: 'Historical', teamId: -1, year: 0 })));
}
export function careerTotal(p: Player, stat: StatKey, year: number): number { return p.career.reduce((s, l) => s + (l.year === year ? 0 : l.stats[stat] ?? 0), p.stats[stat] ?? 0); }
/** Run after the final, while player.stats still holds the season. Returns the records that fell. */
export function updateRecords(world: World): RecordEntry[] {
  const broken = new Map<string, RecordEntry>(); const book = new Map(world.recordBook.map((r) => [r.stat, r]));
  const check = (key: string, value: number, p: Player) => { const r = book.get(key); if (r && value > r.value) { r.value = value; r.holder = `${p.first} ${p.last}`; r.teamId = p.teamId; r.year = world.year; broken.set(key, r); } };
  for (const id in world.players) { const p = world.players[id]!; if (p.teamId < 0) continue; for (const [s] of MARKS) { const v = p.stats[s]; if (!v) continue; check(`season:${s}`, v, p); check(`career:${s}`, careerTotal(p, s, world.year), p); } }
  for (const g of world.schedule) if (g.year === world.year && g.players) for (const id in g.players) { const p = world.players[id]; if (!p) continue; const l = g.players[id]!; for (const [s] of MARKS) { const v = l[s]; if (v) check(`game:${s}`, v, p); } }
  return [...broken.values()];
}
/** Draft and classRanks stay empty for the world node to fill. */
export function archiveSeason(world: World, res: AwardsResult): SeasonArchive {
  const final = world.schedule.find((g) => g.year === world.year && g.kind === 'natty' && g.played); if (!final) throw new Error('The title game has not been played');
  const records: SeasonArchive['records'] = {};
  for (const t of world.teams) {
    const post = world.schedule.filter((g) => g.year === world.year && g.played && g.kind !== 'reg' && g.kind !== 'ccg' && (g.home === t.id || g.away === t.id)).sort((a, b) => b.week - a.week)[0];
    const mine = post && (post.home === t.id ? [post.hs, post.as] : [post.as, post.hs]); const opp = post && TEAMS[post.home === t.id ? post.away : post.home]!.abbr;
    records[t.id] = { w: t.w, l: t.l, cw: t.cw, cl: t.cl, rank: t.rank, bowl: post && mine ? `${mine[0]! > mine[1]! ? 'W' : 'L'} ${mine[0]}-${mine[1]} vs ${opp}, ${post.name ?? 'Bowl'}` : null };
  }
  return { year: world.year, champion: winnerOf(final), runnerUp: loserOf(final), score: `${Math.max(final.hs, final.as)}-${Math.min(final.hs, final.as)}`, confChamps: confChampions(world) as Record<string, number>, final25: world.poll.map((p) => p.teamId), ...res, records, classRanks: [], draft: [] };
}
