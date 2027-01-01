import type { Motivation, StatLine, StatKey } from './types';
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const MAX_KEYS = new Set<StatKey>(['passLong', 'rushLong', 'recLong', 'fgLong']);
export function addStats(into: StatLine, from: StatLine): StatLine {
  for (const k in from) { const key = k as StatKey; const v = from[key] ?? 0; into[key] = MAX_KEYS.has(key) ? Math.max(into[key] ?? 0, v) : (into[key] ?? 0) + v; }
  return into;
}
/** 0..100 -> letter. F < 20, then twelve equal-ish steps from D- to A+. */
const LETTERS = ['D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'] as const;
export const letter = (v: number): string => (v < 20 ? 'F' : LETTERS[Math.min(11, Math.floor((v - 20) / (80 / 12)))]!);
/** 0 for an F up to 12 for an A+. Two grades with the same letter are the same grade to a player. */
export const gradeStep = (v: number): number => (v < 20 ? 0 : 1 + Math.min(11, Math.floor((v - 20) / (80 / 12) + 1e-9)));
/** The lowest number that still earns the letter of `v`. */
export const gradeFloor = (v: number): number => (gradeStep(v) ? 20 + (gradeStep(v) - 1) * (80 / 12) : 0);
export const meets = (have: number, need: number): boolean => gradeStep(have) >= gradeStep(need);
/** One budget point is ten thousand dollars. The engine keeps whole points; people only ever see dollars. */
export const DOLLARS = 10000;
export function money(points: number): string {
  const d = Math.round(points) * DOLLARS, a = Math.abs(d), s = d < 0 ? '-' : '';
  return a >= 1e6 ? `${s}$${+(a / 1e6).toFixed(2)}M` : a ? `${s}$${a / 1000}K` : '$0';
}
export const prestigeStars = (p: number): number => clamp(Math.round(p / 10) / 2, 0.5, 5);
export function miles(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = Math.PI / 180, dLat = (bLat - aLat) * r, dLon = (bLon - aLon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
  return 7917.5 * Math.asin(Math.sqrt(h));
}
export const proximityGrade = (mi: number): number => clamp(100 - mi / 15, 5, 100);
export const MOTIVATION_LABEL: Record<Motivation, string> = {
  academicPrestige: 'Academic Prestige', campusLifestyle: 'Campus Lifestyle', stadiumAtmosphere: 'Stadium Atmosphere', coachStability: 'Coach Stability', playingStyle: 'Playing Style', proximityToHome: 'Proximity to Home', coachPrestige: 'Coach Prestige', conferencePrestige: 'Conference Prestige', playingTime: 'Playing Time', brandExposure: 'Brand Exposure', championshipContender: 'Championship Contender', programTradition: 'Program Tradition', athleticFacilities: 'Athletic Facilities', proPotential: 'Pro Potential',
};
