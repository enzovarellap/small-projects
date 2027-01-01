import type { Coach, Mods } from '../core/types';

export type CoachEvent = 'win' | 'loss' | 'recruitSigned' | 'levelUp' | 'maxGroup' | 'visitWin' | 'drafted' | 'gradeUp' | 'cfpWin' | 'award';
export interface Archetype { key: string; group: 'Base' | 'Hybrid' | 'Leadership' | 'Elite' | 'Special'; perk: string; event: CoachEvent; xp: number; level: number; cost: number; /** the archetype this one branches from */ from?: string; need?: { text: string; ok: (c: Coach) => boolean } }

/** Perks of the first eight come from the game. The last five are not published, so those perks are ours. */
export const ARCHETYPES: Archetype[] = [
  { key: 'Recruiter', group: 'Base', perk: 'Firm Handshakes: +100 XP per recruit signed', event: 'recruitSigned', xp: 100, level: 1, cost: 10 },
  { key: 'Motivator', group: 'Base', perk: 'Grow Together: +7 XP per player level-up', event: 'levelUp', xp: 7, level: 1, cost: 10 },
  { key: 'Tactician', group: 'Base', perk: 'Winner: +450 XP per win', event: 'win', xp: 450, level: 1, cost: 10 },
  { key: 'Architect', from: 'Motivator', group: 'Hybrid', perk: 'Max Gains: +400 XP when a player maxes a skill group', event: 'maxGroup', xp: 400, level: 10, cost: 20 },
  { key: 'Strategist', from: 'Tactician', group: 'Hybrid', perk: "Show Don't Tell: +1,500 XP per prospect visiting for a win", event: 'visitWin', xp: 1500, level: 10, cost: 20 },
  { key: 'Talent Developer', from: 'Motivator', group: 'Hybrid', perk: 'Draft Dividends: +3,000 XP per player drafted', event: 'drafted', xp: 3000, level: 10, cost: 20 },
  { key: 'Program Builder', from: 'Architect', group: 'Leadership', perk: 'Winning Together: +75 XP per school grade increase', event: 'gradeUp', xp: 75, level: 20, cost: 30, need: { text: '30 career wins', ok: (c) => c.w >= 30 } },
  { key: 'CEO', from: 'Strategist', group: 'Leadership', perk: 'Big Game Bonus: +12,500 XP per Playoff win', event: 'cfpWin', xp: 12500, level: 20, cost: 30, need: { text: 'a conference title', ok: (c) => c.confTitles > 0 || c.titles > 0 } },
  { key: 'Elite Recruiter', from: 'Recruiter', group: 'Elite', perk: 'Closer: +300 XP per recruit signed', event: 'recruitSigned', xp: 300, level: 30, cost: 40, need: { text: 'three maxed Recruiter abilities', ok: (c) => maxed(c, 'Recruiter') >= 3 } },
  { key: 'Master Motivator', from: 'Motivator', group: 'Elite', perk: 'Everybody Grows: +20 XP per player level-up', event: 'levelUp', xp: 20, level: 30, cost: 40, need: { text: 'three maxed Motivator abilities', ok: (c) => maxed(c, 'Motivator') >= 3 } },
  { key: 'Scheme Guru', from: 'Tactician', group: 'Elite', perk: 'System Win: +1,200 XP per win', event: 'win', xp: 1200, level: 30, cost: 40, need: { text: 'three maxed Tactician abilities', ok: (c) => maxed(c, 'Tactician') >= 3 } },
  { key: 'Rainmaker', from: 'Recruiter', group: 'Special', perk: 'Big Donors: +150 XP per recruit signed', event: 'recruitSigned', xp: 150, level: 15, cost: 20, need: { text: 'a program prestige of 50 or 25 wins', ok: (c) => c.prestige >= 50 || c.w >= 25 } },
  { key: 'Visionary', from: 'Talent Developer', group: 'Special', perk: 'Next Level: +1,500 XP per player drafted', event: 'drafted', xp: 1500, level: 15, cost: 20, need: { text: '25 career wins', ok: (c) => c.w >= 25 } },
];
export const ARCHETYPE_BY_KEY = new Map(ARCHETYPES.map((a) => [a.key, a]));

export interface Ability { key: string; archetype: string; name: string; desc: string; costs: [number, number, number, number]; /** value at tier 4; each tier is a quarter */ effect: Partial<Mods> }
const B: Ability['costs'] = [10, 15, 20, 25], H: Ability['costs'] = [20, 25, 30, 35], E: Ability['costs'] = [25, 30, 35, 40], S: Ability['costs'] = [15, 15, 15, 15];
const a = (archetype: string, costs: Ability['costs'], name: string, desc: string, effect: Partial<Mods>): Ability => ({ key: `${archetype}/${name}`, archetype, name, desc, costs, effect });
export const ABILITIES: Ability[] = [
  a('Recruiter', B, 'Persuasive Personality', 'More influence on every recruiting action', { recruitInfluence: 8 }),
  a('Recruiter', B, 'Advanced Look', 'Scouting sessions reveal more', { scouting: 40 }),
  a('Recruiter', B, 'Long Weeks', 'More recruiting hours', { recruitHours: 60 }),
  a('Recruiter', B, 'Family Table', 'Players are less likely to leave', { retention: 8 }),
  a('Motivator', B, 'Put in Work', 'More offseason XP', { offseasonXp: 8 }),
  a('Motivator', B, 'Practice Tempo', 'More practice XP', { practiceXp: 12 }),
  a('Motivator', B, 'Family Atmosphere', 'Players are less likely to transfer', { retention: 12 }),
  a('Motivator', B, 'Tough Love', 'Less wear and tear', { wearReduction: 10 }),
  a('Tactician', B, 'Offensive Script', 'Offense plays better on gameday', { gamedayOff: 1 }),
  a('Tactician', B, 'Defensive Call Sheet', 'Defense plays better on gameday', { gamedayDef: 1 }),
  a('Tactician', B, 'Sharp Week', 'Better odds of a hot start', { hotChance: 6 }),
  a('Tactician', B, 'Film Junkie', 'More coach XP', { coachXp: 10 }),
  a('Architect', H, 'Blueprint', 'More offseason and practice XP', { offseasonXp: 8, practiceXp: 8 }),
  a('Architect', H, 'Gainz Lab', 'Better odds of a development trait upgrade', { devUpgrade: 20 }),
  a('Architect', H, 'Load Management', 'Fewer injuries and less wear', { injuryReduction: 15, wearReduction: 10 }),
  a('Strategist', H, 'Gameday Recruiter', 'More influence and one more visit per week', { recruitInfluence: 6, visitsPerWeek: 1 }),
  a('Strategist', H, 'Balanced Attack', 'Small boost on both sides of the ball', { gamedayOff: 0.8, gamedayDef: 0.8 }),
  a('Strategist', H, 'Lower the Bar', 'Lower NIL expectations', { nilDiscount: 10 }),
  a('Talent Developer', H, 'Whisperer', 'Much more offseason XP', { offseasonXp: 14 }),
  a('Talent Developer', H, 'Draft Board', 'Better draft stock', { draftStock: 15 }),
  a('Talent Developer', H, 'Late Bloomers', 'Better odds of a development trait upgrade', { devUpgrade: 15 }),
  a('Program Builder', H, 'Best Advice', 'Top players stay for another year', { draftStay: 30 }),
  a('Program Builder', H, 'Relationship Builder', 'Players are less likely to leave', { retention: 20 }),
  a('Program Builder', H, 'High Integrity', 'More Dynasty Points at the refresh', { dpIncome: 8 }),
  a('CEO', H, 'More The Merrier', 'Up to four more visitors per week', { visitsPerWeek: 4 }),
  a('CEO', H, 'Bundle Discount', 'Cheaper support staff', { staffDiscount: 20 }),
  a('CEO', H, 'Gainz Getter', 'Better odds of a development trait upgrade', { devUpgrade: 20 }),
  a('CEO', H, 'Corner Office', 'More Dynasty Points and recruiting hours', { dpIncome: 6, recruitHours: 60 }),
  a('Elite Recruiter', E, 'Living Room Legend', 'Much more recruiting influence', { recruitInfluence: 14 }),
  a('Elite Recruiter', E, 'National Brand', 'Many more recruiting hours', { recruitHours: 120 }),
  a('Elite Recruiter', E, 'Portal King', 'NIL offers count for more', { nilInfluence: 20 }),
  a('Master Motivator', E, 'Everybody Eats', 'Much more offseason XP', { offseasonXp: 16 }),
  a('Master Motivator', E, 'Brotherhood', 'Players are far less likely to leave', { retention: 22 }),
  a('Master Motivator', E, 'Iron Team', 'Fewer injuries and less wear', { injuryReduction: 20, wearReduction: 15 }),
  a('Scheme Guru', E, 'Offensive Mastermind', 'Big gameday boost on offense', { gamedayOff: 1.6 }),
  a('Scheme Guru', E, 'Defensive Mastermind', 'Big gameday boost on defense', { gamedayDef: 1.6 }),
  a('Scheme Guru', E, 'In Rhythm', 'Better odds of a hot start', { hotChance: 10 }),
  a('Rainmaker', S, 'Dealmaker', 'NIL offers bring more influence', { nilInfluence: 25 }),
  a('Rainmaker', S, 'Budget Booster', 'More Dynasty Points at the refresh', { dpIncome: 12 }),
  a('Rainmaker', S, 'Stay Power', 'NIL keeps more players home', { retention: 15 }),
  a('Rainmaker', S, 'Contract Incentives', 'Lower NIL expectations', { nilDiscount: 12 }),
  a('Visionary', S, 'Pro Pipeline', 'Better draft stock', { draftStock: 20 }),
  a('Visionary', S, 'Practice Makes Perfect', 'More practice XP', { practiceXp: 15 }),
  a('Visionary', S, 'Hot Start', 'Better odds of a hot start', { hotChance: 10 }),
  a('Visionary', S, 'Signing Bonus', 'More coach XP', { coachXp: 15 }),
];
export const ABILITY_BY_KEY = new Map(ABILITIES.map((x) => [x.key, x]));
const maxed = (c: Coach, arch: string) => ABILITIES.filter((x) => x.archetype === arch && c.abilities[x.key] === 4).length;
/** Inside an archetype the abilities form a small tree: one trunk, two branches, then the crown that either branch opens. */
export function abilityNeed(c: Coach, key: string): string | null {
  const me = ABILITY_BY_KEY.get(key); if (!me || (c.abilities[key] ?? 0) > 0) return null; // tiers already bought stay open
  const line = ABILITIES.filter((x) => x.archetype === me.archetype), i = line.indexOf(me), has = (n: number, t: number) => (c.abilities[line[n]!.key] ?? 0) >= t;
  if (i === 0) return null;
  if (i < 3) return has(0, 1) ? null : `Needs ${line[0]!.name} first`;
  return has(1, 2) || has(2, 2) ? null : `Needs tier 2 of ${line[1]!.name} or ${line[2]!.name}`;
}
export const isUnlocked = (c: Coach, arch: string) => c.archetype === arch || c.abilities['@' + arch] === 1;
