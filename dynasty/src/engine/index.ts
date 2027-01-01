import type { GameInput, GameResult } from '../core/types';
import type { Rng } from '../core/rng';
import { Sim } from './game';
export { defaultStrategy, SCHEMES } from './strategy';
export { T as TUNING } from './tune';
/**
 * Plays one game snap by snap. Box score follows college rules: sacks count as rushing attempts and yards,
 * for the team and for the quarterback (sacked and sackYds keep them apart). Kneel downs are quarterback rushes.
 * Input is never modified: health, injuries and season stats are applied by the caller.
 */
export const simGame = (input: GameInput, rng: Rng): GameResult => new Sim(input, rng).run();
