import type { StatLine } from '../core/types';
export function emptyLine(): StatLine { return { maps: 0, rounds: 0, k: 0, d: 0, a: 0, dmg: 0, kast: 0, swing: 0, ok: 0, od: 0, clutch: 0, rsum: 0 }; }
export function addLine(into: StatLine, from: StatLine): void { for (const k of Object.keys(into) as (keyof StatLine)[]) into[k] += from[k]; }
export function rating(l: StatLine): number { return l.rounds > 0 ? l.rsum / l.rounds : 0; }

/** Fórmula nossa: a HLTV não publica a do Rating 3.0. Mesmos componentes, pesos ajustados para a média do cenário dar 1,00. */
export const RATE = { base: -0.168, kill: 0.8, dmg: 0.0041, live: 0.32, kast: 0.255, multi: 0.16, swing: 1.5 };
export function roundRating(ecoK: number, ecoDmg: number, lived: boolean, kast: boolean, kills: number, swing: number): number {
  return RATE.base + RATE.kill * ecoK + RATE.dmg * ecoDmg + (lived ? RATE.live : 0) + (kast ? RATE.kast : 0) + RATE.multi * Math.max(0, kills - 1) + RATE.swing * swing;
}
/** Matar quem está mais bem armado vale mais. */
export function ecoWeight(killerValue: number, victimValue: number): number { return Math.min(1.3, Math.max(0.72, Math.pow((victimValue + 1200) / (killerValue + 1200), 0.25))); }
