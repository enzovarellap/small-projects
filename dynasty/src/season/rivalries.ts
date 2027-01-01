import { TEAMS } from '../data/teams';

/** [team, team, trophy or game name, main rivalry played in week 13, chance per year (nonconference), neutral venue] */
type Row = [string, string, string, (0 | 1)?, number?, string?];
const ROWS: Row[] = [
  // Main rivalries: each team appears at most once with the week 13 flag.
  ['Alabama', 'Auburn', 'Iron Bowl', 1], ['Ohio State', 'Michigan', 'The Game', 1],
  ['Florida', 'Florida State', 'Sunshine Showdown', 1], ['Georgia', 'Georgia Tech', 'Clean, Old-Fashioned Hate', 1],
  ['Clemson', 'South Carolina', 'Palmetto Bowl', 1], ['Ole Miss', 'Mississippi State', 'Egg Bowl', 1],
  ['Texas', 'Texas A&M', 'Lone Star Showdown', 1], ['Virginia', 'Virginia Tech', 'Commonwealth Cup', 1],
  ['Louisville', 'Kentucky', "Governor's Cup", 1], ['North Carolina', 'NC State', 'Carolina-State Game', 1],
  ['Purdue', 'Indiana', 'Old Oaken Bucket', 1], ['Minnesota', 'Wisconsin', "Paul Bunyan's Axe", 1],
  ['Nebraska', 'Iowa', 'Heroes Trophy', 1], ['USC', 'UCLA', 'Victory Bell', 1],
  ['Arizona', 'Arizona State', 'Territorial Cup', 1], ['Utah', 'BYU', 'Holy War', 1],
  ['Kansas', 'Kansas State', 'Sunflower Showdown', 1], ['Missouri', 'Arkansas', 'Battle Line Rivalry', 1],
  ['Tennessee', 'Vanderbilt', 'Tennessee-Vanderbilt', 1], ['California', 'Stanford', 'Big Game', 1],
  ['Army', 'Navy', 'Army-Navy Game', 1, 1, 'Lincoln Financial Field, Philadelphia'], ['Northwestern', 'Illinois', 'Land of Lincoln Trophy', 1],
  ['Michigan State', 'Penn State', 'Land Grant Trophy', 1], ['Washington', 'Oregon', 'Border War', 1],
  ['TCU', 'Baylor', 'Bluebonnet Battle', 1], ['Boston College', 'Syracuse', 'Ben Schwartzwalder Era Rivalry', 1],
  ['Duke', 'Wake Forest', 'Duke-Wake Forest', 1], ['UNLV', 'Nevada', 'Fremont Cannon', 1],
  ['Washington State', 'Oregon State', 'Pac-12 Originals', 1], ['San Diego State', 'Fresno State', 'Old Oil Can', 1],
  ['Ohio', 'Miami (OH)', 'Battle of the Bricks', 1], ['Central Michigan', 'Western Michigan', 'Victory Cannon', 1],
  ['Kent State', 'Akron', 'Wagon Wheel', 1], ['Bowling Green', 'Toledo', 'Battle of I-75', 1],
  ['Troy', 'South Alabama', 'Battle for the Belt', 1], ['Louisiana', 'UL Monroe', 'Battle on the Bayou', 1],
  ['Georgia Southern', 'Georgia State', 'Modern Day Hate', 1], ['James Madison', 'Old Dominion', 'Royal Rivalry', 1],
  ['Middle Tennessee', 'Western Kentucky', '100 Miles of Hate', 1], ['Louisiana Tech', 'Southern Miss', 'Rivalry in Dixie', 1],
  ['Jacksonville State', 'Kennesaw State', 'Jacksonville State-Kennesaw State', 1], ['Marshall', 'Appalachian State', 'Old Mountain Feud', 1],
  // Conference rivalries, any week.
  ['Texas', 'Oklahoma', 'Red River Rivalry', 0, 1, 'Cotton Bowl, Dallas'], ['Florida', 'Georgia', 'Florida-Georgia', 0, 1, 'EverBank Stadium, Jacksonville'],
  ['Alabama', 'Tennessee', 'Third Saturday in October', 0], ['Alabama', 'LSU', 'Alabama-LSU', 0], ['Auburn', 'Georgia', "Deep South's Oldest Rivalry", 0],
  ['LSU', 'Ole Miss', 'Magnolia Bowl', 0], ['LSU', 'Arkansas', 'Golden Boot', 0], ['LSU', 'Texas A&M', 'LSU-Texas A&M', 0],
  ['Michigan', 'Michigan State', 'Paul Bunyan Trophy', 0], ['Michigan', 'Minnesota', 'Little Brown Jug', 0], ['Ohio State', 'Illinois', 'Illibuck Trophy', 0],
  ['Minnesota', 'Iowa', 'Floyd of Rosedale', 0], ['Wisconsin', 'Iowa', 'Heartland Trophy', 0], ['Wisconsin', 'Nebraska', 'Freedom Trophy', 0],
  ['Michigan State', 'Indiana', 'Old Brass Spittoon', 0], ['Rutgers', 'Maryland', 'Rutgers-Maryland', 0], ['Ohio State', 'Penn State', 'Ohio State-Penn State', 0],
  ['Florida State', 'Miami', 'Florida State-Miami', 0], ['Florida State', 'Clemson', 'Florida State-Clemson', 0], ['Duke', 'North Carolina', 'Victory Bell', 0],
  ['Virginia', 'North Carolina', "South's Oldest Rivalry", 0], ['Pittsburgh', 'Syracuse', 'Pittsburgh-Syracuse', 0], ['Miami', 'Virginia Tech', 'Miami-Virginia Tech', 0],
  ['Kansas State', 'Iowa State', 'Farmageddon', 0], ['Texas Tech', 'TCU', 'Saddle Trophy', 0], ['Cincinnati', 'West Virginia', 'Cincinnati-West Virginia', 0], ['Oklahoma State', 'Texas Tech', 'Oklahoma State-Texas Tech', 0],
  ['Boise State', 'Fresno State', 'Milk Can', 0], ['Wyoming', 'Air Force', 'Wyoming-Air Force', 0], ['Appalachian State', 'Georgia Southern', 'Deeper Than Hate', 0],
  ['Central Michigan', 'Eastern Michigan', 'Michigan MAC Trophy', 0], ['Memphis', 'UAB', 'Battle for the Bones', 0], ['North Texas', 'UTSA', 'North Texas-UTSA', 0],
  // Nonconference rivalries: last number is how often they are played.
  ['Notre Dame', 'USC', 'Jeweled Shillelagh', 0, 1], ['Notre Dame', 'Navy', 'Rip Miller Trophy', 0, 1], ['Notre Dame', 'Stanford', 'Legends Trophy', 0, 1],
  ['Iowa', 'Iowa State', 'Cy-Hawk Trophy', 0, 1], ['Washington', 'Washington State', 'Apple Cup', 0, 1], ['Oregon', 'Oregon State', 'Oregon-Oregon State', 0, 1],
  ['Air Force', 'Navy', "Commander-in-Chief's Trophy", 0, 1], ['Air Force', 'Army', "Commander-in-Chief's Trophy", 0, 1], ['New Mexico', 'New Mexico State', 'Rio Grande Rivalry', 0, 1],
  ['Pittsburgh', 'West Virginia', 'Backyard Brawl', 0, 0.7], ['Colorado', 'Colorado State', 'Rocky Mountain Showdown', 0, 0.7], ['Missouri', 'Kansas', 'Border War', 0, 0.6],
  ['Cincinnati', 'Miami (OH)', 'Victory Bell', 0, 0.6], ['Wyoming', 'Colorado State', 'Bronze Boot', 0, 1], ['UMass', 'UConn', 'UMass-UConn', 0, 1],
  ['SMU', 'TCU', 'Iron Skillet', 0, 0.5], ['Rice', 'Houston', 'Bayou Bucket', 0, 0.7], ['Florida Atlantic', 'FIU', 'Shula Bowl', 0, 1],
  ['UCF', 'USF', 'War on I-4', 0, 0.6], ['UTEP', 'New Mexico State', 'Battle of I-10', 0, 1], ['UTSA', 'Texas State', 'I-35 Rivalry', 0, 1],
  ['Tulane', 'Southern Miss', 'Battle for the Bell', 0, 0.7], ['Arkansas State', 'Memphis', 'Paint Bucket Bowl', 0, 0.6], ['Marshall', 'Ohio', 'Battle for the Bell', 0, 0.6],
  ['Utah State', 'BYU', 'Old Wagon Wheel', 0, 0.5], ['Utah State', 'Wyoming', "Bridger's Battle", 0, 0.8], ['East Carolina', 'NC State', 'East Carolina-NC State', 0, 0.5],
  ['Charlotte', 'Appalachian State', 'Charlotte-App State', 0, 0.5], ['Florida', 'Miami', 'Seminole War Canoe', 0, 0.3], ['Oklahoma', 'Oklahoma State', 'Bedlam', 0, 0.25],
  ['Penn State', 'Pittsburgh', 'Keystone Classic', 0, 0.2], ['Texas', 'Texas Tech', "Chancellor's Spurs", 0, 0.2], ['San Jose State', 'Fresno State', 'Valley Trophy', 0, 1], ['Northern Illinois', 'Western Michigan', 'Northern Illinois-Western Michigan', 0, 0.5],
];

const byName = new Map(TEAMS.map((t) => [t.name, t.id]));
const idOf = (n: string): number => { const id = byName.get(n); if (id === undefined) throw new Error(`Unknown team in rivalries: ${n}`); return id; };
export interface Rivalry { a: number; b: number; name: string; main: boolean; freq: number; venue?: string }
export const RIVALRIES: Rivalry[] = ROWS.map(([a, b, name, main, freq, venue]) => ({ a: idOf(a), b: idOf(b), name, main: main === 1, freq: freq ?? 1, ...(venue ? { venue } : {}) }));
const pair = (a: number, b: number) => (a < b ? a * 1000 + b : b * 1000 + a);
const map = new Map(RIVALRIES.map((r) => [pair(r.a, r.b), r]));
export const rivalryOf = (a: number, b: number): Rivalry | undefined => map.get(pair(a, b));
export const teamIdByName = idOf;
