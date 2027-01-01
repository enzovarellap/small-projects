import type { Player, Pos, StatKey, StatLine, World } from '../core/types';
/** NCAA passing efficiency. */
export function passerRating(s: StatLine): number { const a = s.passAtt ?? 0; return a ? (8.4 * (s.passYds ?? 0) + 330 * (s.passTD ?? 0) + 100 * (s.passCmp ?? 0) - 200 * (s.passInt ?? 0)) / a : 0; }
const f = (v: number) => Math.round(v).toLocaleString('en-US');
const join = (a: (string | false | 0 | undefined)[]) => a.filter(Boolean).join(', ');
export const isOL = (p: Pos) => p === 'LT' || p === 'LG' || p === 'C' || p === 'RG' || p === 'RT';
export const isDef = (p: Pos) => ['LE', 'RE', 'DT', 'LOLB', 'MLB', 'ROLB', 'CB', 'FS', 'SS'].includes(p);
/** One short line with what matters at the position. */
export function statLineText(pos: Pos, s: StatLine): string {
  const rush = s.rushYds && `${f(s.rushYds)} rush yds`, rtd = s.rushTD && `${s.rushTD} rush TD`, rec = s.rec && `${s.rec} rec`, ry = s.recYds && `${f(s.recYds)} rec yds`, retd = s.recTD && `${s.recTD} rec TD`;
  let out: string;
  if (pos === 'QB') out = join([s.passAtt ? `${s.passCmp ?? 0}/${s.passAtt}` : 0, `${f(s.passYds ?? 0)} pass yds`, `${s.passTD ?? 0} TD`, `${s.passInt ?? 0} INT`, (s.rushYds ?? 0) > 99 && rush, rtd]);
  else if (pos === 'HB' || pos === 'FB') out = join([s.rushAtt && `${s.rushAtt} car`, rush, rtd, ry, retd]);
  else if (pos === 'WR' || pos === 'TE') out = join([rec, ry, retd, rush, rtd]);
  else if (isOL(pos)) out = join([s.pbSnaps && `${s.sacksAllowed ?? 0} sacks allowed`, s.pbSnaps && `${s.pressuresAllowed ?? 0} pressures allowed`, s.rbSnaps && `${Math.round((100 * (s.rbWins ?? 0)) / s.rbSnaps)}% run block wins`]);
  else if (pos === 'K') out = join([`${s.fgm ?? 0}/${s.fga ?? 0} FG`, s.fgLong && `long ${s.fgLong}`, `${s.xpm ?? 0}/${s.xpa ?? 0} XP`]);
  else if (pos === 'P') out = join([`${s.punts ?? 0} punts`, s.punts && `${((s.puntYds ?? 0) / s.punts).toFixed(1)} avg`, s.puntIn20 && `${s.puntIn20} inside 20`]);
  else out = join([s.tkl && `${s.tkl} tkl`, s.tfl && `${s.tfl} TFL`, s.sacks && `${s.sacks} sacks`, s.int && `${s.int} INT`, s.pd && `${s.pd} PD`, s.ff && `${s.ff} FF`, s.defTD && `${s.defTD} TD`]);
  return out || 'No stats';
}
export type StatOf = StatKey | ((p: Player) => number);
/** League or filtered leaders, best first. Zero and missing values are left out. */
export function leaders(world: World, stat: StatOf, n: number, filter?: (p: Player) => boolean): { player: Player; value: number }[] {
  const val = typeof stat === 'function' ? stat : (p: Player) => p.stats[stat] ?? 0; const out: { player: Player; value: number }[] = [];
  for (const id in world.players) { const player = world.players[id]!; if (player.teamId < 0 || (filter && !filter(player))) continue; const value = val(player); if (value > 0) out.push({ player, value }); }
  return out.sort((a, b) => b.value - a.value || a.player.id - b.player.id).slice(0, n);
}
