import type { ConfId, TeamSeed } from '../core/types';
import raw from './teams.json';
export const TEAMS = raw as TeamSeed[];
export const CONFS: Record<ConfId, { name: string; short: string; power: boolean; games: number; prestige: number }> = {
  SEC: { name: 'Southeastern Conference', short: 'SEC', power: true, games: 9, prestige: 98 },
  B1G: { name: 'Big Ten Conference', short: 'Big Ten', power: true, games: 9, prestige: 97 },
  ACC: { name: 'Atlantic Coast Conference', short: 'ACC', power: true, games: 8, prestige: 82 },
  B12: { name: 'Big 12 Conference', short: 'Big 12', power: true, games: 9, prestige: 80 },
  AAC: { name: 'American Conference', short: 'American', power: false, games: 8, prestige: 52 },
  PAC: { name: 'Pac-12 Conference', short: 'Pac-12', power: false, games: 7, prestige: 56 },
  MW: { name: 'Mountain West Conference', short: 'Mountain West', power: false, games: 8, prestige: 42 },
  CUSA: { name: 'Conference USA', short: 'C-USA', power: false, games: 8, prestige: 32 },
  SBC: { name: 'Sun Belt Conference', short: 'Sun Belt', power: false, games: 8, prestige: 44 },
  MAC: { name: 'Mid-American Conference', short: 'MAC', power: false, games: 8, prestige: 32 },
  IND: { name: 'FBS Independents', short: 'Independent', power: false, games: 0, prestige: 70 },
};
export const team = (id: number): TeamSeed => TEAMS[id]!;
export const logoUrl = (t: TeamSeed, dark = true): string => `https://a.espncdn.com/i/teamlogos/ncaa/500${dark ? '-dark' : ''}/${t.espn}.png`;
