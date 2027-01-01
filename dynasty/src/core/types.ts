/** Shared contract between every node of the build graph. Everything in World must be plain JSON (it is saved as is). */

export const POSITIONS = ['QB','HB','FB','WR','TE','LT','LG','C','RG','RT','LE','RE','DT','LOLB','MLB','ROLB','CB','FS','SS','K','P'] as const;
export type Pos = (typeof POSITIONS)[number];
export const ATTRS = [
  'spd','acc','agi','str','awr','sta','tgh', // general
  'thp','sac','mac','dac','tup',             // passing: power, short, medium, deep, under pressure
  'bcv','btk','elu','car',                   // running: vision, break tackle, elusiveness, carrying (ball security)
  'cth','rte','rls',                         // receiving: catching, route running, release
  'pbk','rbk',                               // blocking
  'tak','bsh','pmv','prc',                   // front: tackling, block shedding, pass rush moves, play recognition
  'mcv','zcv','prs',                         // coverage: man, zone, press
  'kpw','kac',                               // kicking
] as const;
export type Attr = (typeof ATTRS)[number];
export type Attrs = Record<Attr, number>;

/** 0 Normal, 1 Impact, 2 Star, 3 Elite */
export type Dev = 0 | 1 | 2 | 3;
export const DEV_NAMES = ['Normal', 'Impact', 'Star', 'Elite'] as const;
/** 0 FR, 1 SO, 2 JR, 3 SR */
export type Year = 0 | 1 | 2 | 3;
export const YEAR_NAMES = ['FR', 'SO', 'JR', 'SR'] as const;

export const MOTIVATIONS = ['academicPrestige','campusLifestyle','stadiumAtmosphere','coachStability','playingStyle','proximityToHome','coachPrestige','conferencePrestige','playingTime','brandExposure','championshipContender','programTradition','athleticFacilities','proPotential'] as const;
export type Motivation = (typeof MOTIVATIONS)[number];

export type PracticePlan = 'full' | 'limited' | 'none' | 'off';

/** All counting stats, missing = 0. */
export interface StatLine {
  gp?: number; gs?: number; snaps?: number;
  passAtt?: number; passCmp?: number; passYds?: number; passTD?: number; passInt?: number; sacked?: number; sackYds?: number; passLong?: number;
  rushAtt?: number; rushYds?: number; rushTD?: number; rushLong?: number; fum?: number; fumLost?: number;
  tgt?: number; rec?: number; recYds?: number; recTD?: number; recLong?: number; drops?: number;
  /** blockers: pass block snaps, pressures and sacks allowed, run block wins */
  pbSnaps?: number; pressuresAllowed?: number; sacksAllowed?: number; rbWins?: number; rbSnaps?: number;
  tkl?: number; tfl?: number; sacks?: number; pressures?: number; int?: number; intYds?: number; pd?: number; ff?: number; fr?: number; defTD?: number; safeties?: number;
  fgm?: number; fga?: number; fgLong?: number; xpm?: number; xpa?: number;
  punts?: number; puntYds?: number; puntIn20?: number;
  kr?: number; krYds?: number; krTD?: number; pr?: number; prYds?: number; prTD?: number;
}
export type StatKey = keyof StatLine;

export interface SeasonLine { year: number; teamId: number; ovr: number; cls: string; stats: StatLine }

export interface Player {
  id: number; first: string; last: string; pos: Pos; num: number;
  year: Year; redshirt: boolean; // redshirt: has already used a redshirt season
  ht: number; wt: number; // inches, pounds
  city: string; state: string; lat: number; lon: number;
  stars: 1 | 2 | 3 | 4 | 5; dev: Dev; archetype: string;
  attrs: Attrs; ovr: number;
  /** per skill group of the position (see players/groups.ts): current level and cap, both 0..20 */
  levels: number[]; caps: number[];
  xp: number; sp: number;
  teamId: number; // -1 = not on a team
  /** season health pool 0..100, lowered by snaps and practice, restored by rest */
  health: number;
  injury: { name: string; weeks: number } | null;
  /** -2..2, hot/cold from practice, resets weekly */
  form: number;
  practice: PracticePlan;
  motivations: [Motivation, Motivation, Motivation];
  dealbreaker: { key: Motivation; min: number } | null; // min is a 0..100 grade
  nil: number; nilExpected: number;
  stats: StatLine; career: SeasonLine[]; awards: { year: number; name: string }[];
  /** user asked this player to sit to keep the redshirt */
  wantsRedshirt?: boolean;
  draft?: { year: number; round: number; pick: number } | null;
  /** year of his last permanent position change, one a year */ moved?: number;
}

/** Depth chart: player ids per position, best first. */
export type Depth = Record<Pos, number[]>;

export type OffScheme = 'spread' | 'airraid' | 'pro' | 'power' | 'rpo' | 'option' | 'flexbone' | 'veer' | 'runshoot' | 'pistol';
export type DefScheme = '4-3' | '3-4' | '4-2-5' | '3-3-5' | 'multiple';
export interface Strategy {
  offense: OffScheme; defense: DefScheme;
  tempo: number;       // 0 slow .. 100 hurry up, 50 neutral
  passLean: number;    // 0 run .. 100 pass, 50 = scheme default
  aggression: number;  // 0 conservative .. 100 (deep shots, 4th downs)
  blitz: number;       // 0..100
  coverage: number;    // 0 all zone .. 100 all man
  boxFocus: number;    // 0 stop the pass .. 100 stop the run
  rotation: number;    // 0 ride starters .. 100 keep fresh
}

export interface Weather { kind: 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'dome'; temp: number; wind: number }

/* ---------- Engine ---------- */
export interface TeamSide {
  teamId: number; abbr: string;
  players: Player[];     // healthy and allowed to play
  depth: Depth; strategy: Strategy;
  /** small flat attribute bonus from gameday coaching abilities, 0..3 */
  coachOff: number; coachDef: number;
}
export interface GameInput { home: TeamSide; away: TeamSide; neutral: boolean; homeEdge: number /* 0..1 crowd strength */; weather: Weather; rivalry?: boolean; log: boolean }
export interface TeamBox {
  points: number; q: number[]; // per quarter, then one entry for all overtime
  plays: number; yards: number; passYds: number; rushYds: number; passAtt: number; passCmp: number; rushAtt: number;
  firstDowns: number; third: [number, number]; fourth: [number, number]; redzone: [number, number];
  penalties: number; penYds: number; ints: number; fumLost: number; sacks: number /* made by this team's defense */; top: number /* seconds */; drives: number;
}
export interface ScoreEvent { q: number; clock: number; side: 0 | 1; kind: 'TD' | 'FG' | 'SAF' | '2PT'; text: string; home: number; away: number }
export interface PlayLog { q: number; clock: number; side: 0 | 1; down: number; dist: number; /** yards to the end zone */ ytg: number; text: string; home: number; away: number; kind: string }
export interface GameResult {
  box: [TeamBox, TeamBox]; // 0 home, 1 away
  /** keyed by player id */
  players: Record<number, StatLine>;
  scoring: ScoreEvent[]; log: PlayLog[]; ot: number;
  injuries: { playerId: number; name: string; weeks: number }[];
}

/* ---------- Season ---------- */
export type GameKind = 'reg' | 'ccg' | 'bowl' | 'cfp1' | 'cfpq' | 'cfps' | 'natty';
export interface Game {
  id: number; year: number; week: number; kind: GameKind; home: number; away: number; neutral: boolean;
  conf: boolean; rivalry?: string; name?: string; venue?: string;
  /** bracket slot for playoff games */ slot?: number;
  played: boolean; hs: number; as: number; ot: number;
  /** rank of home and away at kickoff */ ranks?: [number | null, number | null]; /** playoff seeds of home and away */ seeds?: [number, number];
  box?: [TeamBox, TeamBox]; scoring?: ScoreEvent[]; players?: Record<number, StatLine>; log?: PlayLog[];
}
export interface PollEntry { teamId: number; rank: number; pts: number; prev: number | null }
export interface AwardWinner { name: string; playerId: number | null; coachId?: number; teamId: number; label: string; line: string; finalists?: { playerId: number; teamId: number; label: string; line: string }[] }
export interface SeasonArchive {
  year: number; champion: number; runnerUp: number; score: string; confChamps: Record<string, number>;
  final25: number[]; awards: AwardWinner[]; allAmerican: { playerId: number; teamId: number; label: string; team: 1 | 2 }[];
  allConf: Record<string, { playerId: number; teamId: number; label: string }[]>;
  records: Record<number, { w: number; l: number; cw: number; cl: number; rank: number | null; bowl: string | null }>;
  classRanks: number[]; // team ids best first
  draft: { pick: number; round: number; playerId: number; name: string; pos: Pos; teamId: number; ovr: number }[];
}
export interface RecordEntry { stat: string; label: string; value: number; holder: string; teamId: number; year: number }

/* ---------- Recruiting ---------- */
export type RecruitStage = 'open' | 'top5' | 'top3' | 'verbal' | 'committed';
export type RecruitAction = 'social' | 'dm' | 'friends' | 'house' | 'soft' | 'hard' | 'sway';
export interface RecruitPlan {
  /** persistent weekly actions, repeated until changed */ actions: RecruitAction[];
  pitch: string | null;     // pitch key for soft/hard sell
  swayTo: string | null;    // pitch key being swayed to
  scholarship: boolean; nil: number; // Dynasty Points offered
  visitWeek: number | null;
}
export interface Recruit {
  id: number; player: Player; // player.teamId = -1 until signed
  kind: 'hs' | 'juco' | 'transfer'; fromTeam?: number;
  natRank: number; posRank: number; stateRank: number;
  /** -1 bust, 0, 1 gem; hidden until scouted */ gem: -1 | 0 | 1;
  pitch: string;            // ideal pitch key
  stage: RecruitStage;
  /** influence 0..100 per interested team */ influence: Record<number, number>;
  top: number[];            // teams alive, best first (10 when open, then 5, then 3)
  committedTo: number | null; nilExpected: number;
  /** extra pitch learned through sway, per team */ swayed: Record<number, string>;
  /** user scouting: 0..1 */ scouted: number;
  knownMotivations: number; // how many of 3 the user has uncovered
  /** schools that already had their one shot at an instant yes */ asked?: number[];
  signed: boolean; visits: { teamId: number; week: number; done: boolean; delta: number }[];
  news: string[];
  /** influence before the last week, for prospects on the user's board */ prev?: Record<number, number>;
}
/** What changed on the user's board last week. */
export interface Trail { id: number; kind: 'won' | 'verbal' | 'step' | 'lost' | 'flip'; text: string }
export interface RecruitingState {
  year: number; recruits: Record<number, Recruit>;
  /** per team board: recruit id -> plan. Max BOARD_MAX entries */ boards: Record<number, Record<number, RecruitPlan>>;
  /** per team, hours left this week after the plans and scouting are paid */ hoursUsed: Record<number, number>;
  portalOpen: boolean;
  /** last week's report */ trail?: Trail[];
}

/* ---------- Program ---------- */
export type FacilityTier = 1 | 2 | 3 | 4 | 5; // Basic, Competitive, Premier, Elite, National Powerhouse
export type StaffTier = 1 | 2 | 3 | 4;        // Bronze, Silver, Gold, Platinum
export interface StaffMember { type: string; tier: StaffTier; cost: number }
export interface Equipment { key: string; weeks: number }
export type Role = 'HC' | 'OC' | 'DC';
export interface Coach {
  id: number; first: string; last: string; role: Role; teamId: number | null; isUser: boolean;
  age: number; level: number; xp: number; points: number; archetype: string; abilities: Record<string, number>; // ability key -> tier 1..4
  prestige: number; // 0..100
  offense: OffScheme; defense: DefScheme; pipeline: string; almaMater: number | null;
  contract: number; // years left
  security: number; // 0..100
  w: number; l: number; titles: number; confTitles: number; history: { year: number; teamId: number; role: Role; w: number; l: number }[];
}
export interface ADGoal { key: string; text: string; firm: boolean; target: number; progress: number; by: number /* year due */; dp: number; status: 'active' | 'done' | 'failed' }
export type HelpLevel = 'full' | 'some' | 'light';
export interface TeamState {
  id: number;
  /** program prestige 0..100; stars = prestigeStars() */ prestige: number;
  ovr: number; off: number; def: number;
  depth: Depth; strategy: Strategy; autoDepth: boolean;
  hc: number; oc: number | null; dc: number | null; // coach ids
  dp: number; dpBudget: number; dpSpent: { staff: number; facilities: number; recruitNil: number; rosterNil: number };
  facility: FacilityTier; equipment: Equipment[]; pendingFacility: -1 | 0 | 1;
  staff: StaffMember[];
  grades: Record<Motivation, number>; // 0..100; proximityToHome and playingTime are per player, stored as a neutral value
  ad: { demeanor: 'Patient' | 'Balanced' | 'Impatient'; goals: ADGoal[] };
  w: number; l: number; cw: number; cl: number; pf: number; pa: number; streak: number;
  rank: number | null; stats: StatLine;
  /** last five seasons, newest last */ recent: { year: number; w: number; l: number; rank: number | null; cfpGames: number; title: boolean; confTitle: boolean; drafted: number }[];
  allTime: { w: number; l: number; titles: number; confTitles: number; cfp: number; drafted: number; no1Classes: number };
  pipelines: Record<string, number>; // state code -> level 0..5
  /** states the user chose to work on: each counts one level higher */ focus?: string[];
}

/** Everything the other nodes need from coaches, staff, facility and equipment, already added up. Percent unless noted. */
export interface Mods {
  recruitHours: number;      // flat extra weekly hours
  recruitInfluence: number;  // % on every recruiting action
  nilInfluence: number;      // % on NIL influence
  nilDiscount: number;       // % lower NIL expectation
  scouting: number;          // % more reveal per session
  visitsPerWeek: number;     // flat extra, base is 4
  offseasonXp: number;       // % total
  practiceXp: number;        // %
  facilityXp: number;        // flat 0..20 as in the source data (x100 XP)
  hotChance: number;         // % points
  injuryReduction: number;   // %
  wearReduction: number;     // %
  retention: number;         // % lower leaving risk
  draftStay: number;         // % lower chance of leaving early for the NFL
  draftStock: number;        // % better draft grade
  gamedayOff: number; gamedayDef: number; // 0..3 flat attribute points
  devUpgrade: number;        // % multiplier on dev trait upgrade chance
  dpIncome: number;          // % on budget refresh
  staffDiscount: number;     // %
  coachXp: number;           // %
}

/* ---------- World ---------- */
export type Phase =
  | 'preseason' | 'regular' | 'ccg' | 'bowls' // bowls: step 0 CFP first round and bowls, 1 quarters, 2 semis, 3 final
  | 'recap'      // awards, archive, budget refresh, AD review, job offers settle, roster NIL
  | 'leaving'    // players leaving, last chance to persuade
  | 'portal'     // step 0..3 portal weeks
  | 'signing'    // national signing day
  | 'training';  // training results, then a new year
export interface JobOffer { teamId: number; points: number; years: number }
export interface Leaver { playerId: number; teamId: number; reason: 'Graduated' | 'NFL Draft' | 'Transfer: playing time' | 'Transfer: dealbreaker' | 'Transfer: money' | 'Cut'; persuadable: boolean; persuaded?: boolean | undefined; attempted?: boolean }
export interface TrainingResult { playerId: number; before: number; after: number; xp: number; devBefore: Dev; devAfter: Dev }
export interface NewsItem { year: number; week: number; kind: 'game' | 'recruit' | 'award' | 'coach' | 'injury' | 'program' | 'poll'; text: string; teamId?: number; big?: boolean }

/** Trophies the season archive does not carry. */
export interface Trophy { year: number; teamId: number; kind: 'natty' | 'conf' | 'cfp' | 'bowl' | 'rivalry'; name: string; line: string }
export interface HallEntry { playerId: number; name: string; pos: Pos; num: number; teamId: number; year: number; from: number; stars: number; ovr: number; points: number; honors: string[]; stats: StatLine; draft: { round: number; pick: number } | null }
export interface World {
  version: 1; seed: number; rng: number[]; year: number; startYear: number; phase: Phase; week: number; step: number;
  userTeam: number; userCoach: number; nextId: number;
  players: Record<number, Player>; // rostered players only, plus award winners kept by archive label
  teams: TeamState[]; coaches: Record<number, Coach>;
  schedule: Game[]; poll: PollEntry[]; heisman: { playerId: number; teamId: number; label: string; line: string; pts: number }[];
  recruiting: RecruitingState;
  leavers: Leaver[]; training: TrainingResult[]; jobOffers: JobOffer[]; interestedIn: number[];
  archive: SeasonArchive[]; recordBook: RecordEntry[]; news: NewsItem[];
  lastClass: { teamId: number; rank: number; points: number; signees: number[]; commits: number; nil: number; stars: number[] }[];
  fired?: boolean;
  trophies?: Trophy[]; hall?: HallEntry[];
  /** how much the recruiting staff tells the user */ help?: HelpLevel;
  /** this week's game while the user is calling it: its own dice and his answers, so it can always be replayed */ live?: { game: number; rng: number[]; answers: number[] };
  /** staff runs the user's board / practice */ autoRecruit?: boolean; autoPractice?: boolean;
}

export interface TeamSeed {
  id: number; espn: number; name: string; abbr: string; mascot: string; color: string; alt: string; conf: ConfId;
  ovr: number; stadium: string; city: string; state: string; lat: number; lon: number;
  tradition: number; academics: number; capacity: number; lifestyle: number; offense: OffScheme;
}
export type ConfId = 'SEC' | 'B1G' | 'ACC' | 'B12' | 'AAC' | 'PAC' | 'MW' | 'CUSA' | 'SBC' | 'MAC' | 'IND';
