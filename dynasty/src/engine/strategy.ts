import type { DefScheme, OffScheme, Strategy } from '../core/types';

/** Personnel: number of HB, FB, TE, WR (always five skill players). */
export type Pers = readonly [hb: number, fb: number, te: number, wr: number];
const P11: Pers = [1, 0, 1, 3], P12: Pers = [1, 0, 2, 2], P10: Pers = [1, 0, 0, 4], P21: Pers = [1, 1, 1, 2], P22: Pers = [1, 1, 2, 1], FLEX: Pers = [2, 1, 0, 2];
export const GOAL_LINE = P22;

export interface SchemeProfile {
  /** neutral dropback rate */ pass: number;
  pers: readonly (readonly [Pers, number])[];
  /** share of designed runs kept by the quarterback (scaled by his legs) */ qbRun: number;
  fbRun: number; jet: number;
  /** weights of screen, short, medium, deep throws */ routes: readonly [number, number, number, number];
  tempo: number;
}
export const SCHEMES: Record<OffScheme, SchemeProfile> = {
  spread: { pass: 0.51, pers: [[P11, 0.76], [P10, 0.12], [P12, 0.12]], qbRun: 0.14, fbRun: 0, jet: 0.04, routes: [0.17, 0.44, 0.25, 0.14], tempo: 55 },
  airraid: { pass: 0.61, pers: [[P10, 0.4], [P11, 0.6]], qbRun: 0.06, fbRun: 0, jet: 0.03, routes: [0.18, 0.46, 0.22, 0.14], tempo: 64 },
  pro: { pass: 0.51, pers: [[P11, 0.52], [P12, 0.26], [P21, 0.22]], qbRun: 0.05, fbRun: 0.05, jet: 0.02, routes: [0.11, 0.45, 0.29, 0.15], tempo: 45 },
  power: { pass: 0.42, pers: [[P11, 0.3], [P12, 0.32], [P21, 0.26], [P22, 0.12]], qbRun: 0.05, fbRun: 0.07, jet: 0.02, routes: [0.1, 0.44, 0.29, 0.17], tempo: 36 },
  rpo: { pass: 0.49, pers: [[P11, 0.84], [P12, 0.16]], qbRun: 0.15, fbRun: 0, jet: 0.04, routes: [0.22, 0.45, 0.2, 0.13], tempo: 58 },
  option: { pass: 0.37, pers: [[P11, 0.5], [P12, 0.2], [P21, 0.3]], qbRun: 0.3, fbRun: 0.06, jet: 0.05, routes: [0.14, 0.4, 0.27, 0.19], tempo: 42 },
  flexbone: { pass: 0.1, pers: [[FLEX, 1]], qbRun: 0.34, fbRun: 0.34, jet: 0.02, routes: [0.06, 0.32, 0.34, 0.28], tempo: 40 },
  veer: { pass: 0.48, pers: [[P11, 0.8], [P10, 0.2]], qbRun: 0.12, fbRun: 0, jet: 0.03, routes: [0.17, 0.36, 0.25, 0.22], tempo: 74 },
  runshoot: { pass: 0.61, pers: [[P10, 0.9], [P11, 0.1]], qbRun: 0.06, fbRun: 0, jet: 0.02, routes: [0.13, 0.44, 0.28, 0.15], tempo: 55 },
  pistol: { pass: 0.48, pers: [[P11, 0.6], [P12, 0.2], [P21, 0.2]], qbRun: 0.16, fbRun: 0.04, jet: 0.04, routes: [0.15, 0.43, 0.27, 0.15], tempo: 50 },
};

const DEF: Record<DefScheme, { blitz: number; coverage: number; boxFocus: number }> = {
  '4-3': { blitz: 42, coverage: 45, boxFocus: 54 }, '3-4': { blitz: 55, coverage: 48, boxFocus: 50 }, '4-2-5': { blitz: 46, coverage: 50, boxFocus: 46 },
  '3-3-5': { blitz: 58, coverage: 40, boxFocus: 44 }, multiple: { blitz: 50, coverage: 50, boxFocus: 50 },
};
export function defaultStrategy(offense: OffScheme, defense: DefScheme): Strategy {
  return { offense, defense, tempo: SCHEMES[offense].tempo, passLean: 50, aggression: 50, rotation: 50, ...DEF[defense] };
}
