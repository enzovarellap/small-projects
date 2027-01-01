import { TEAMS } from '../data/teams';
import { gradeFloor, letter, meets, miles } from '../core/util';
import type { Motivation, Player, Pos, World } from '../core/types';
import { DEALBREAKER_WEIGHT } from '../players/pitches';
import { EQUIPMENT } from './mods';
import { gradeFor, playingTimeAhead, playingTimeFrom, SCHEME_LEAN, STARTERS } from './grades';

/** The eight things a player can walk away over, most common first. */
export const DEAL_KEYS = Object.keys(DEALBREAKER_WEIGHT) as Motivation[];
/** These three depend on the player, so the school has no single grade for them. */
export const BY_PLAYER: readonly Motivation[] = ['proximityToHome', 'playingStyle', 'playingTime'];
export interface Path { have: number; need: number; ok: boolean; /** something you do can close it */ can: boolean; how: string; to: readonly ['program' | 'team' | 'season', string] | null }
const OFFENSE = new Set<Pos>(['QB', 'HB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT']);
const up = (v: number) => Math.ceil(v - 1e-9);
const many = (n: number, one: string) => `${n} more ${one}${n === 1 ? '' : 's'}`;

/** What closes the distance to the letter he wants, in the same numbers the grade is built from. */
export function dealPath(w: World, key: Motivation, need: number, p: Player): Path {
  const id = w.userTeam, t = w.teams[id]!, have = gradeFor(w, id, p, key), ok = meets(have, need), gap = Math.max(0, gradeFloor(need) - have), base = { have, need, ok };
  if (ok) return { ...base, can: true, how: 'You have what he wants.', to: null };
  switch (key) {
    case 'proximityToHome': { const s = TEAMS[id]!; return { ...base, can: false, how: `Home is ${Math.round(miles(p.lat, p.lon, s.lat, s.lon))} miles away. Nothing changes that.`, to: null }; }
    case 'conferencePrestige': return { ...base, can: false, how: 'Your league sets most of this. Only a job in a stronger one changes it.', to: null };
    case 'playingTime': { const ahead = playingTimeAhead(w, id, p); let n = 1; while (n < ahead && !meets(playingTimeFrom(ahead - n, STARTERS[p.pos]), need)) n++; return { ...base, can: true, how: `${n} fewer ${p.pos} ahead of him. Move one to another position or bring fewer in.`, to: ['team', 'depth'] }; }
    case 'playingStyle': {
      const off = OFFENSE.has(p.pos), side = off ? t.off : t.def, pass = p.pos === 'QB' || p.pos === 'WR', run = p.pos === 'HB' || p.pos === 'FB', lean = t.strategy.passLean, move = gap / 12 * 50;
      if (pass && lean + move <= 100) return { ...base, can: true, how: `Throw more. Set your pass lean to ${up(lean + move)} or higher, it is ${Math.round(lean)}.`, to: ['team', 'strategy'] };
      if (run && lean - move >= 0) return { ...base, can: true, how: `Run more. Set your pass lean to ${Math.floor(lean - move)} or lower, it is ${Math.round(lean)}.`, to: ['team', 'strategy'] };
      return { ...base, can: true, how: `Raise your ${off ? 'offense' : 'defense'} from ${Math.round(side)} to about ${up(side + gap / 3.6)}${pass && SCHEME_LEAN[t.strategy.offense] < 0 ? ', or play a passing offense' : ''}.`, to: ['team', 'depth'] };
    }
    case 'coachPrestige': return { ...base, can: true, how: `${many(up(gap), 'point')} of coach prestige. Winning more than expected and winning titles raise it.`, to: ['program', 'coach'] };
    case 'championshipContender': {
      const part = (r: number | null) => (r ? 100 - (r - 1) * 2 : 30), now = part(t.rank); let rank = 0; for (let r = 25; r >= 1; r--) if ((part(r) - now) * 0.35 >= gap) { rank = r; break; }
      const ovr = up(gap / (4.3 * 0.4)); return { ...base, can: true, how: rank ? `Reach No. ${rank} in the Top 25, or raise your overall by ${ovr}.` : `Raise your overall by ${ovr}, or by less with a better ranking and more four and five stars.`, to: ['season', 'polls'] };
    }
    case 'proPotential': return { ...base, can: true, how: `${many(up(gap / 2.3), 'player')} drafted within four years. Develop juniors and seniors.`, to: ['team', 'practice'] };
    case 'brandExposure': return { ...base, can: true, how: `${many(up(gap / 4.5), 'playoff game')} within five years, or a national title. Winning also lifts it slowly.`, to: ['program', 'blueprint'] };
    case 'athleticFacilities': return { ...base, can: true, how: `Upgrade the building or add equipment. ${EQUIPMENT[0]!.name} is the quickest.`, to: ['program', 'facilities'] };
    default: return { ...base, can: false, how: 'You cannot change this one.', to: null };
  }
}

export interface DealRow { key: Motivation; /** your grade, null when it depends on the player */ have: number | null; roster: Player[]; board: { id: number; p: Player }[]; /** how many on your roster and board care about it */ care: number; /** the letter that would satisfy everybody */ need: number; path: Path | null; /** who the path is for */ who: Player | null }
/** Every dealbreaker, with the people you are missing it for. The path is for the best of them. */
export function dealRows(w: World): DealRow[] {
  const t = w.teams[w.userTeam]!, rows = new Map(DEAL_KEYS.map((key) => [key, { key, have: BY_PLAYER.includes(key) ? null : t.grades[key], roster: [], board: [], care: 0, need: 0, path: null, who: null } as DealRow]));
  const look = (p: Player, rid?: number) => { const d = p.dealbreaker, x = d && rows.get(d.key); if (!d || !x) return; x.care++; if (meets(gradeFor(w, t.id, p, d.key), d.min)) return; x.need = Math.max(x.need, d.min); if (rid === undefined) x.roster.push(p); else x.board.push({ id: rid, p }); };
  for (const id in w.players) { const p = w.players[id]!; if (p.teamId === t.id && p.year < 3) look(p); }
  for (const id in w.recruiting.boards[t.id] ?? {}) { const r = w.recruiting.recruits[id]; if (r && r.stage !== 'committed') look(r.player, r.id); }
  for (const x of rows.values()) { x.roster.sort((a, b) => b.ovr - a.ovr || a.id - b.id); x.board.sort((a, b) => b.p.stars - a.p.stars || a.id - b.id); const who = [...x.roster, ...x.board.map((y) => y.p)]; if (who.length) { const paths = who.map((p) => dealPath(w, x.key, p.dealbreaker!.min, p)); const i = Math.max(0, paths.findIndex((y) => y.can)); x.path = paths[i]!; x.who = who[i]!; } }
  return [...rows.values()].sort((a, b) => b.roster.length + b.board.length - a.roster.length - a.board.length);
}
/** One line for a list: the letters, or that he is happy. */
export const dealLine = (have: number, need: number) => (meets(have, need) ? `wants ${letter(need)}, you have ${letter(have)}` : `wants ${letter(need)}, you only have ${letter(have)}`);
