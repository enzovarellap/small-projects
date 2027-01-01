import type { ConfId, Game, GameKind, World } from '../core/types';
import type { Rng } from '../core/rng';
import { CONFS, TEAMS } from '../data/teams';
import { standings } from './results';
import { fullRanking } from './poll';
import { teamIdByName } from './rivalries';

const ND = teamIdByName('Notre Dame');
const LEAGUES = (Object.keys(CONFS) as ConfId[]).filter((c) => c !== 'IND');
const AUTO: ConfId[] = ['ACC', 'B1G', 'B12', 'SEC'];
/** Extra fields a playoff game carries in the save: seeds, and the bye team the winner meets. */
export type PlayoffGame = Game & { seeds?: [number, number]; bye?: number };
export const seedsOf = (g: Game): [number, number] | undefined => (g as PlayoffGame).seeds;

const mk = (world: World, week: number, kind: GameKind, home: number, away: number, neutral: boolean, extra: Partial<PlayoffGame> = {}): PlayoffGame => {
  const g: PlayoffGame = { id: world.nextId++, year: world.year, week, kind, home, away, neutral, conf: false, played: false, hs: 0, as: 0, ot: 0, ...extra };
  world.schedule.push(g); return g;
};
export const winnerOf = (g: Game): number => (g.hs > g.as ? g.home : g.away);
export const loserOf = (g: Game): number => (g.hs > g.as ? g.away : g.home);
const ofKind = (world: World, kind: GameKind) => world.schedule.filter((g) => g.year === world.year && g.kind === kind) as PlayoffGame[];

const CCG_VENUE: Partial<Record<ConfId, string>> = { SEC: 'Mercedes-Benz Stadium, Atlanta', B1G: 'Lucas Oil Stadium, Indianapolis', B12: 'AT&T Stadium, Arlington', ACC: 'Bank of America Stadium, Charlotte', MAC: 'Ford Field, Detroit' };
export function makeConfChampionships(world: World): Game[] {
  return LEAGUES.map((c) => {
    const [a, b] = standings(world, c); const v = CCG_VENUE[c];
    return mk(world, 14, 'ccg', a!.id, b!.id, true, { name: `${CONFS[c].short} Championship`, ...(v ? { venue: v } : {}) });
  });
}
/** Champion of each league: title game winner, or the current leader while it has not been played. */
export function confChampions(world: World): Partial<Record<ConfId, number>> {
  const out: Partial<Record<ConfId, number>> = {}; const games = ofKind(world, 'ccg').filter((g) => g.played);
  for (const c of LEAGUES) { const g = games.find((x) => TEAMS[x.home]!.conf === c); out[c] = g ? winnerOf(g) : standings(world, c)[0]!.id; }
  return out;
}
/** Twelve team ids, seed 1 first. Once the bracket exists it is read back from it, so later polls cannot change it. */
export function cfpField(world: World): number[] {
  const first = ofKind(world, 'cfp1');
  if (first.length === 4) {
    const s = Array<number>(12).fill(-1);
    for (const g of first) { s[g.seeds![0] - 1] = g.home; s[g.seeds![1] - 1] = g.away; s[BYE_SEED[g.slot!]! - 1] = g.bye!; }
    return s;
  }
  const polled = world.poll.map((p) => p.teamId); const seen = new Set(polled);
  const order = [...polled, ...fullRanking(world).map((e) => e.teamId).filter((t) => !seen.has(t))];
  const pos = new Map(order.map((t, i) => [t, i])); const champs = confChampions(world);
  const field = new Set<number>(AUTO.map((c) => champs[c]!));
  field.add(LEAGUES.filter((c) => !AUTO.includes(c)).map((c) => champs[c]!).sort((a, b) => pos.get(a)! - pos.get(b)!)[0]!);
  if (pos.get(ND)! < 12) field.add(ND);
  for (const t of order) { if (field.size >= 12) break; field.add(t); }
  return [...field].sort((a, b) => pos.get(a)! - pos.get(b)!);
}
/** slot -> higher seed, lower seed; the winner meets BYE_SEED[slot]. Slots 0 and 1 share a semifinal. */
const FIRST: [number, number][] = [[8, 9], [5, 12], [6, 11], [7, 10]];
const BYE_SEED = [1, 4, 3, 2];

type Tie = ConfId | 'P' | 'G';
const BOWLS: [string, string, Tie, Tie][] = [
  ['Citrus Bowl', 'Camping World Stadium, Orlando', 'SEC', 'B1G'], ['ReliaQuest Bowl', 'Raymond James Stadium, Tampa', 'SEC', 'B1G'],
  ['Alamo Bowl', 'Alamodome, San Antonio', 'B12', 'P'], ['Pop-Tarts Bowl', 'Camping World Stadium, Orlando', 'ACC', 'B12'],
  ['Gator Bowl', 'EverBank Stadium, Jacksonville', 'SEC', 'ACC'], ['Texas Bowl', 'Reliant Stadium, Houston', 'SEC', 'B12'],
  ['Holiday Bowl', 'Snapdragon Stadium, San Diego', 'ACC', 'P'], ['Las Vegas Bowl', 'Allegiant Stadium, Las Vegas', 'SEC', 'B1G'],
  ['Music City Bowl', 'Nissan Stadium, Nashville', 'SEC', 'B1G'], ["Duke's Mayo Bowl", 'Bank of America Stadium, Charlotte', 'ACC', 'SEC'],
  ['Sun Bowl', 'Sun Bowl, El Paso', 'ACC', 'PAC'], ['Liberty Bowl', 'Simmons Bank Liberty Stadium, Memphis', 'B12', 'SEC'],
  ['Pinstripe Bowl', 'Yankee Stadium, New York', 'ACC', 'B1G'], ['Rate Bowl', 'Chase Field, Phoenix', 'B12', 'B1G'],
  ['Birmingham Bowl', 'Protective Stadium, Birmingham', 'AAC', 'SEC'], ['Military Bowl', 'Navy-Marine Corps Memorial Stadium, Annapolis', 'ACC', 'AAC'],
  ['Fenway Bowl', 'Fenway Park, Boston', 'ACC', 'AAC'], ['First Responder Bowl', 'Gerald J. Ford Stadium, Dallas', 'P', 'AAC'],
  ['Armed Forces Bowl', 'Amon G. Carter Stadium, Fort Worth', 'AAC', 'P'], ['Gasparilla Bowl', 'Raymond James Stadium, Tampa', 'AAC', 'ACC'],
  ['LA Bowl', 'SoFi Stadium, Los Angeles', 'MW', 'PAC'], ['Hawaii Bowl', 'Clarence T.C. Ching Athletics Complex, Honolulu', 'MW', 'G'],
  ['New Mexico Bowl', 'University Stadium, Albuquerque', 'MW', 'G'], ['Famous Idaho Potato Bowl', 'Albertsons Stadium, Boise', 'MAC', 'MW'],
  ['Arizona Bowl', 'Casino Del Sol Stadium, Tucson', 'MW', 'MAC'], ['New Orleans Bowl', 'Caesars Superdome, New Orleans', 'SBC', 'CUSA'],
  ['68 Ventures Bowl', 'Hancock Whitney Stadium, Mobile', 'SBC', 'MAC'], ['Salute to Veterans Bowl', 'Cramton Bowl, Montgomery', 'SBC', 'MAC'],
  ['Boca Raton Bowl', 'Flagler Credit Union Stadium, Boca Raton', 'AAC', 'MAC'], ['Cure Bowl', 'Camping World Stadium, Orlando', 'SBC', 'AAC'],
  ['Myrtle Beach Bowl', 'Brooks Stadium, Conway', 'SBC', 'G'], ['Frisco Bowl', 'Toyota Stadium, Frisco', 'AAC', 'G'],
  ['Independence Bowl', 'Independence Stadium, Shreveport', 'CUSA', 'B12'], ['GameAbove Sports Bowl', 'Ford Field, Detroit', 'MAC', 'B1G'],
  ['Xbox Bowl', 'Ford Center, Frisco', 'CUSA', 'G'],
];
export function makePostseason(world: World, _rng: Rng): Game[] {
  const field = cfpField(world); const made: Game[] = [];
  FIRST.forEach(([hi, lo], slot) => {
    const home = field[hi - 1]!; const bye = field[BYE_SEED[slot]! - 1]!;
    made.push(mk(world, 15, 'cfp1', home, field[lo - 1]!, false, { slot, seeds: [hi, lo], bye, name: 'CFP First Round', venue: TEAMS[home]!.stadium }));
  });
  const inCfp = new Set(field); const order = fullRanking(world).map((e) => e.teamId);
  const left = order.filter((t) => !inCfp.has(t) && world.teams[t]!.w >= 6);
  const pairs = Math.min(BOWLS.length, left.length >> 1); left.length = pairs * 2;
  const met = new Set(world.schedule.filter((g) => g.year === world.year && g.played).map((g) => `${Math.min(g.home, g.away)}-${Math.max(g.home, g.away)}`));
  const fits = (t: number, tie: Tie) => { const c = TEAMS[t]!.conf; return tie === c || (tie === 'P' && (CONFS[c].power || t === ND)) || (tie === 'G' && !CONFS[c].power); };
  const take = (i: number) => left.splice(i, 1)[0]!;
  const count = (tie: Tie) => left.filter((t) => fits(t, tie)).length;
  // Bowls whose leagues both still have teams go first, so tie-ins hold whenever they can.
  const used = BOWLS.map((b, i) => ({ b, i })).sort((x, y) => Math.min(1, count(y.b[2])) + Math.min(1, count(y.b[3])) - Math.min(1, count(x.b[2])) - Math.min(1, count(x.b[3])) || x.i - y.i).slice(0, pairs).sort((x, y) => x.i - y.i);
  for (const { b: [name, venue, t1, t2] } of used) {
    const a = take(Math.max(0, left.findIndex((t) => fits(t, t1))));
    const good = (t: number) => TEAMS[t]!.conf !== TEAMS[a]!.conf && !met.has(`${Math.min(a, t)}-${Math.max(a, t)}`);
    let j = left.findIndex((t) => fits(t, t2) && good(t)); if (j < 0) j = left.findIndex(good); if (j < 0) j = 0;
    made.push(mk(world, 15, 'bowl', a, take(j), true, { name, venue }));
  }
  return made;
}
const NY6: [string, string][] = [['Rose Bowl', 'Rose Bowl, Pasadena'], ['Sugar Bowl', 'Caesars Superdome, New Orleans'], ['Peach Bowl', 'Mercedes-Benz Stadium, Atlanta'], ['Fiesta Bowl', 'State Farm Stadium, Glendale'], ['Cotton Bowl', 'AT&T Stadium, Arlington'], ['Orange Bowl', 'Hard Rock Stadium, Miami Gardens']];
const FINALS = ['Allegiant Stadium, Las Vegas', 'Caesars Superdome, New Orleans', 'Lucas Oil Stadium, Indianapolis', 'Mercedes-Benz Stadium, Atlanta', 'Hard Rock Stadium, Miami Gardens', 'AT&T Stadium, Arlington'];
/** step 1 creates quarterfinals, 2 semifinals, 3 the final. The round before must be played. */
export function advancePostseason(world: World, step: number): Game[] {
  const prevKind = (['', 'cfp1', 'cfpq', 'cfps'] as const)[step]; const kind = (['', 'cfpq', 'cfps', 'natty'] as const)[step];
  if (!prevKind || !kind) throw new Error(`Bad postseason step ${step}`);
  if (ofKind(world, kind).length) return [];
  const prev = ofKind(world, prevKind).sort((a, b) => a.slot! - b.slot!);
  if (!prev.length || prev.some((g) => !g.played)) throw new Error(`Round ${prevKind} is not finished`);
  const field = cfpField(world); const seed = (t: number) => field.indexOf(t) + 1;
  const make = (slot: number, x: number, y: number, name: string, venue: string) => { const [h, a] = seed(x) < seed(y) ? [x, y] : [y, x]; return mk(world, 15 + step, kind, h, a, true, { slot, seeds: [seed(h), seed(a)], name, venue }); };
  const bowl = (i: number) => NY6[(world.year + i) % 6]!;
  if (step === 1) return prev.map((g, i) => make(i, g.bye!, winnerOf(g), `${bowl(i)[0]} (CFP Quarterfinal)`, bowl(i)[1]));
  if (step === 2) return [0, 1].map((i) => make(i, winnerOf(prev[i * 2]!), winnerOf(prev[i * 2 + 1]!), `${bowl(4 + i)[0]} (CFP Semifinal)`, bowl(4 + i)[1]));
  return [make(0, winnerOf(prev[0]!), winnerOf(prev[1]!), 'CFP National Championship', FINALS[world.year % FINALS.length]!)];
}
