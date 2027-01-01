/** The coach's side of a game: the few moments worth stopping for, and what has happened up to them. */
export type AskKind = 'fourth' | 'half' | 'pat' | 'onside' | 'stop';
export interface Ask {
  kind: AskKind; q: number; clock: number; home: number; away: number;
  /** who has the ball */ poss: 0 | 1; down: number; dist: number; /** yards to the end zone */ ytg: number;
  title: string; text: string; options: { label: string; note: string; /** how the result is introduced */ did: string }[]; /** what the staff would pick */ staff: number;
}
export interface Beat { side: 0 | 1; q: number; clock: number; home: number; away: number; text: string; /** set when it answers one of your calls */ did?: string }
/** Answers in order. -1 hands the rest of the game to the staff. `live` stops at the first open question. */
export interface Calls { side: 0 | 1; answers: readonly number[]; live?: boolean }
export class Pause { constructor(public ask: Ask) {} }
/** Conversion rate on fourth down by yards to go, measured in this engine with even teams. */
const CONVERT = [0.77, 0.77, 0.73, 0.64, 0.62, 0.59, 0.56, 0.54, 0.49, 0.47, 0.45];
export const convertChance = (dist: number) => (dist <= 10 ? CONVERT[Math.max(1, dist)]! : Math.max(0.15, 0.45 - (dist - 10) * 0.045));
