import type { GameInput, GameResult } from '../core/types';
import type { Rng } from '../core/rng';
import { Sim } from './game';
import { Pause, type Ask, type Beat, type Calls } from './calls';
export type { Ask, Beat, Calls } from './calls';
export { defaultStrategy, SCHEMES } from './strategy';
export { T as TUNING } from './tune';
/**
 * Plays one game snap by snap. Box score follows college rules: sacks count as rushing attempts and yards,
 * for the team and for the quarterback (sacked and sackYds keep them apart). Kneel downs are quarterback rushes.
 * Input is never modified: health, injuries and season stats are applied by the caller.
 */
export const simGame = (input: GameInput, rng: Rng, calls?: Calls): GameResult => new Sim(input, rng, calls).run();
export interface LiveGame { beats: Beat[]; /** the open question, null when the game is over */ ask: Ask | null; home: number; away: number; ot: number }
/**
 * Plays up to the first call you have not made. Nothing is kept between calls: the same seed and the same answers
 * replay the same game, so a reload lands on the same question and simGame with all answers gives the same final.
 */
export function playLive(input: GameInput, rng: Rng, side: 0 | 1, answers: readonly number[]): LiveGame {
  const s = new Sim({ ...input, log: true }, rng, { side, answers, live: true }); let ask: Ask | null = null;
  try { s.run(); } catch (e) { if (!(e instanceof Pause)) throw e; ask = e.ask; }
  return { beats: s.beats, ask, home: s.box[0].points, away: s.box[1].points, ot: s.ot };
}
