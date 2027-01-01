import { Rng } from '../core/rng';
import { clamp } from '../core/util';
import type { Game, GameInput, Player, Pos, TeamSide, TeamState, TrainingResult, Weather, World } from '../core/types';
import { POSITIONS } from '../core/types';
import { CONFS, TEAMS } from '../data/teams';
import { defaultStrategy, playLive, simGame, type LiveGame } from '../engine';
import { REDSHIRT_GAMES, advanceYear, autoDepth, redshirtOf, CAMP_MIN, computeOvr, gameXp, generateRecruitClass, generateRoster, giveXp, movePlayer, offseasonTraining, teamRatings, walkOn, weeklyPractice } from '../players';
import { advancePostseason, applyResult, archiveSeason, buildSchedule, finalAwards, heismanWatch, initRecords, makeConfChampionships, makePostseason, updatePoll, updateRecords } from '../season';
import { cpuBoards, openPortal, recruitingWeek, setRecruitingDeps, signClass, startClass } from '../recruiting';
import { STARTERS, assign, carousel, coachXp, computeLeavers, cutDown, endOfYearProgram, evaluateGoals, generateCoach, gradeFor, initTeam, growPipelines, modsFor, refreshBudgets, refreshGrades, removeLeavers, runDraft, staffTeams, startSeasonProgram, tickEquipment, updateGoals } from '../program';
import { induct, recordTrophies } from './legacy';
export * from './legacy';
export * from './guide';

setRecruitingDeps({ modsFor, gradeFor, generateRecruitClass, computeOvr });
export const LAST_SEASONS = 30;
export const rngOf = (w: World) => new Rng(w.rng); // shares the array, so the sequence lives in the save
const rosters = (w: World): Player[][] => { const out: Player[][] = w.teams.map(() => []); for (const k in w.players) { const p = w.players[k]!; out[p.teamId]?.push(p); } return out; };
const first = { '4-3': 0, '3-4': 1, '4-2-5': 2, '3-3-5': 3, multiple: 4 } as const;

export interface NewGame { seed: number; teamId: number; first: string; last: string; archetype: string; almaMater?: number | null; /** home pipeline of the coach: one level up and a focus from day one */ pipeline?: string }
export function newWorld(o: NewGame): World {
  const w: World = {
    version: 1, seed: o.seed, rng: Rng.fromSeed(o.seed).s, year: 2026, startYear: 2026, phase: 'preseason', week: 0, step: 0, userTeam: o.teamId, userCoach: -1, nextId: 1000,
    players: {}, teams: [], coaches: {}, schedule: [], poll: [], heisman: [], recruiting: { year: 2026, recruits: {}, boards: {}, hoursUsed: {}, portalOpen: false },
    leavers: [], training: [], jobOffers: [], interestedIn: [], archive: [], recordBook: initRecords(), news: [], lastClass: [],
  };
  const rng = rngOf(w), id = () => w.nextId++;
  for (const t of TEAMS) {
    const ps = generateRoster(t, rng, id); for (const p of ps) w.players[p.id] = p;
    const depth = autoDepth(ps), def = rng.weighted(Object.keys(first) as (keyof typeof first)[], (k) => [3, 3, 5, 1, 2][first[k]]!);
    w.teams.push(initTeam(t, teamRatings(ps, depth), depth, rng, defaultStrategy(t.offense, def)));
  }
  const t = w.teams[o.teamId]!;
  const me = generateCoach(rng, id, { role: 'HC', teamId: o.teamId, prestige: clamp(t.prestige * 0.7, 10, 70), offense: t.strategy.offense, defense: t.strategy.defense, first: o.first, last: o.last, age: 38, almaMater: o.almaMater ?? null });
  Object.assign(me, { isUser: true, archetype: o.archetype, abilities: {}, level: 1, xp: 0, points: 40, contract: 5, security: 65, w: 0, l: 0, titles: 0, confTitles: 0, history: [] });
  if (o.pipeline && t.pipelines) { me.pipeline = o.pipeline; t.pipelines[o.pipeline] = Math.min(5, (t.pipelines[o.pipeline] ?? 0) + 1); if (t.pipelines[o.pipeline]! < 5) t.focus = [o.pipeline]; }
  w.coaches[me.id] = me; w.userCoach = me.id; assign(w, me, o.teamId, 'HC'); me.contract = 5; me.security = 65;
  staffTeams(w, rng); refreshGrades(w); refreshBudgets(w);
  openYear(w, rng); return w;
}

/** Everything that has to be ready on the first day of preseason. */
function openYear(w: World, rng: Rng): void {
  w.phase = 'preseason'; w.week = 0; w.step = 0; w.heisman = []; w.leavers = []; w.training = []; w.jobOffers = []; w.interestedIn = [];
  for (const t of w.teams) Object.assign(t, { w: 0, l: 0, cw: 0, cl: 0, pf: 0, pa: 0, streak: 0, rank: null, stats: {} });
  rate(w, true); w.poll = []; w.schedule = buildSchedule(w, rng); updatePoll(w); startClass(w, rng); startSeasonProgram(w, rng);
}
/** Lineups and team ratings. Teams on auto depth put the best healthy player first. */
function rate(w: World, all = false): Player[][] {
  const rs = rosters(w);
  for (const t of w.teams) {
    const ps = rs[t.id]!, fit = all ? ps : ps.filter((p) => !p.injury);
    if (t.autoDepth || t.id !== w.userTeam) t.depth = autoDepth(fit);
    else { const auto = autoDepth(fit), ids = new Set(ps.map((p) => p.id)); for (const k in t.depth) { const pos = k as keyof typeof t.depth; t.depth[pos] = t.depth[pos].filter((i) => ids.has(i)); for (const i of auto[pos]) if (!t.depth[pos].includes(i) && w.players[i]!.pos === pos) t.depth[pos].push(i); } }
    Object.assign(t, teamRatings(ps, t.depth));
  }
  return rs;
}

const DOMES = new Set(['Syracuse', 'UNLV', 'North Dakota State', 'UTSA']);
export function weatherFor(g: Game, rng: Rng): Weather {
  const t = TEAMS[g.home]!; if (DOMES.has(t.name) || (g.neutral && g.kind !== 'reg')) return { kind: 'dome', temp: 70, wind: 0 };
  const k = g.week / 15, temp = Math.round(104 - (t.lat - 25) * 1.1 - k * (18 + (t.lat - 25) * 1.5) + rng.normal(0, 7)), u = rng.next();
  const wet = t.lon < -115 && t.lat > 42 ? 0.12 + k * 0.25 : 0.17, kind = u < wet ? (temp <= 33 ? 'snow' : t.lat < 36 && k < 0.4 && rng.chance(0.4) ? 'storm' : 'rain') : u < wet + 0.3 ? 'cloudy' : 'clear';
  return { kind, temp, wind: Math.round(Math.abs(rng.normal(0, 7)) + (kind === 'storm' ? 10 : 0)) };
}
function side(w: World, t: TeamState, ps: Player[]): TeamSide {
  const m = modsFor(w, t.id), play = ps.filter((p) => !p.injury && p.practice !== 'off' && !(p.wantsRedshirt && !p.redshirt && (p.stats.gp ?? 0) >= 4));
  const ok = new Set(play.map((p) => p.id)), depth = { ...t.depth }; for (const k in depth) { const pos = k as keyof typeof depth; depth[pos] = depth[pos].filter((i) => ok.has(i)); }
  return { teamId: t.id, abbr: TEAMS[t.id]!.abbr, players: play, depth, strategy: t.strategy, coachOff: m.gamedayOff, coachDef: m.gamedayDef };
}
function inputFor(w: World, g: Game, home: Player[], away: Player[], rng: Rng, log: boolean): GameInput {
  const s = TEAMS[g.home]!;
  return { home: side(w, w.teams[g.home]!, home), away: side(w, w.teams[g.away]!, away), neutral: g.neutral, homeEdge: clamp(s.capacity / 200000 + s.tradition / 200, 0.05, 1), weather: weatherFor(g, rng), rivalry: !!g.rivalry, log };
}

/* ---------- calling your own game ---------- */
const thisWeek = (w: World) => (w.phase === 'regular' ? w.week : w.phase === 'ccg' ? 14 : w.phase === 'bowls' ? 15 + w.step : -1);
export const gameToCall = (w: World): Game | null => w.schedule.find((g) => g.week === thisWeek(w) && !g.played && (g.home === w.userTeam || g.away === w.userTeam)) ?? null;
/** Kicks off this week's game with its own dice. Nothing else in the world moves until advance. */
export function openGame(w: World): string | null {
  const g = gameToCall(w); if (!g) return 'You have no game this week.'; if (w.live?.game === g.id) return null;
  cache.clear(); rate(w); w.live = { game: g.id, rng: [...Rng.fromSeed(rngOf(w).int(1, 2147483646)).s], answers: [] }; return null;
}
/** The game so far: what happened and the call it waits for. */
export function liveGame(w: World): (LiveGame & { game: Game; weather: Weather }) | null {
  const g = gameToCall(w), l = w.live; if (!g || l?.game !== g.id) return null;
  const of = (t: number) => Object.values(w.players).filter((p) => p.teamId === t), rng = new Rng([...l.rng]), input = inputFor(w, g, of(g.home), of(g.away), rng, true);
  return { ...playLive(input, rng, g.home === w.userTeam ? 0 : 1, l.answers), game: g, weather: input.weather };
}
/** -1 lets the staff finish. */
export function answer(w: World, v: number): string | null { if (!w.live) return 'There is no game on.'; w.live.answers.push(v); return null; }

/* ---------- redshirts ---------- */
/** Who the staff would hold out: freshmen below the two-deep, and anyone hurt for long who has barely played. */
export function redshirtPicks(w: World): Player[] {
  const t = w.teams[w.userTeam]!, two = new Set(POSITIONS.flatMap((p) => t.depth[p].slice(0, p === 'K' || p === 'P' ? 1 : (STARTERS[p] ?? 1) * 2))), left = Math.max(0, 13 - Math.max(0, thisWeek(w)));
  return Object.values(w.players).filter((p) => p.teamId === t.id && ['auto', 'open'].includes(redshirtOf(p)) && ((p.year === 0 && !two.has(p.id)) || (w.phase === 'regular' && !!p.injury && p.injury.weeks >= left))).sort((a, b) => b.ovr - a.ovr);
}
export function setRedshirt(w: World, id: number, on: boolean): string | null {
  const p = w.players[id]; if (!p || p.teamId !== w.userTeam) return 'He is not on your roster.'; const s = redshirtOf(p);
  if (on && s === 'used') return 'He already used his redshirt.'; if (on && s === 'burned') return `He already played more than ${REDSHIRT_GAMES} games.`;
  if (on) p.wantsRedshirt = true; else delete p.wantsRedshirt; return null;
}

/** One week on the field and on the trail: games, then practice and recovery, then recruiting, then polls. */
function playWeek(w: World, rng: Rng, week: number): void {
  const rs = rate(w), news = (kind: World['news'][0]['kind'], text: string, teamId?: number, big = false) => w.news.unshift({ year: w.year, week, kind, text, ...(teamId === undefined ? {} : { teamId }), big });
  const today = w.schedule.filter((g) => g.week === week && !g.played), inGame = new Map<number, boolean>();
  for (const g of today) {
    const h = w.teams[g.home]!, a = w.teams[g.away]!, mine = g.home === w.userTeam || g.away === w.userTeam;
    const ranks = [h.rank, a.rank], called = mine && w.live?.game === g.id ? w.live : null, dice = called ? new Rng([...called.rng]) : rng, res = simGame(inputFor(w, g, rs[h.id]!, rs[a.id]!, dice, mine), dice, called ? { side: g.home === w.userTeam ? 0 : 1, answers: called.answers } : undefined);
    applyResult(w, g, res); g.ranks = [ranks[0] ?? null, ranks[1] ?? null]; inGame.set(g.home, g.hs > g.as); inGame.set(g.away, g.as > g.hs);
    for (const [pid, s] of Object.entries(res.players)) {
      const p = w.players[+pid]; if (!p) continue;
      p.health = clamp(p.health - (s.snaps ?? 0) * 0.09 * (1 - modsFor1(p.teamId).wearReduction / 100), 0, 100);
      giveXp(p, gameXp(p.pos, s, inGame.get(p.teamId)!));
      if (p.teamId === w.userTeam && p.year === 0 && !p.redshirt && p.stats.gp === REDSHIRT_GAMES + 1) news('program', `${p.pos} ${p.first} ${p.last} played his fifth game, so this season counts against his four years.`, p.teamId);
    }
    for (const i of res.injuries) { const p = w.players[i.playerId]!; p.injury = { name: i.name, weeks: i.weeks + 1 }; /* this week's recovery takes one off below */ if (p.teamId === w.userTeam || (p.ovr >= 88 && i.weeks >= 4)) news('injury', `${TEAMS[p.teamId]!.abbr} ${p.pos} ${p.first} ${p.last} is out ${i.weeks} ${i.weeks === 1 ? 'week' : 'weeks'}: ${i.name.toLowerCase()}`, p.teamId); }
    for (const [t, won] of [[h, g.hs > g.as], [a, g.as > g.hs]] as const) { const c = w.coaches[t.hc]; if (c) { coachXp(w, c, won ? 'win' : 'loss'); if (won && g.kind.startsWith('cfp') || won && g.kind === 'natty') coachXp(w, c, 'cfpWin'); } }
    const win = g.hs > g.as ? 0 : 1, wT = win ? g.away : g.home, lT = win ? g.home : g.away, wr = ranks[win], lr = ranks[1 - win], sc = `${Math.max(g.hs, g.as)}-${Math.min(g.hs, g.as)}`;
    const nm = (t: number, r: number | null | undefined) => `${r ? `No. ${r} ` : ''}${TEAMS[t]!.name}`;
    if (mine || g.kind === 'ccg' || g.kind === 'natty' || (lr && lr <= 10 && (!wr || wr > lr + 8))) news('game', g.kind === 'natty' ? `${TEAMS[wT]!.name} wins the national championship, ${sc} over ${TEAMS[lT]!.name}` : g.kind === 'ccg' ? `${nm(wT, wr)} wins the ${CONFS[TEAMS[wT]!.conf].short} title, ${sc} over ${nm(lT, lr)}` : `${nm(wT, wr)} ${lr && (!wr || wr > lr + 5) ? 'upsets' : 'beats'} ${nm(lT, lr)}, ${sc}`, wT, g.kind === 'natty' || (!!lr && lr <= 5));
  }
  delete w.live;
  function modsFor1(t: number) { let m = cache.get(t); if (!m) cache.set(t, (m = modsFor(w, t))); return m; }
  for (const t of w.teams) {
    const m = modsFor1(t.id), b0 = growth(rs[t.id]!);
    for (const p of rs[t.id]!) { if (t.id !== w.userTeam || w.autoPractice) p.practice = p.health > 72 ? 'full' : p.health > 42 ? 'limited' : 'none'; weeklyPractice(p, rng, m); }
    payGrowth(w, t, b0, growth(rs[t.id]!));
  }
  recruit(w, rng); tickEquipment(w);
  for (const k in w.recruiting.recruits) for (const v of w.recruiting.recruits[k]!.visits) if (v.week === week && inGame.get(v.teamId)) coachXp(w, w.coaches[w.teams[v.teamId]!.hc]!, 'visitWin'); updatePoll(w); w.heisman = heismanWatch(w); updateGoals(w, w.userTeam);
  if (w.news.length > 220) w.news.length = 220;
}
/** Skill levels gained and groups at their cap feed the Motivator and Architect coaching perks. */
const growth = (ps: Player[]) => { let levels = 0, maxed = 0; for (const p of ps) for (let i = 0; i < 6; i++) { levels += p.levels[i]!; if (p.levels[i]! >= p.caps[i]!) maxed++; } return { levels, maxed }; };
function payGrowth(w: World, t: TeamState, a: ReturnType<typeof growth>, b: ReturnType<typeof growth>): void { const c = w.coaches[t.hc]; if (!c) return; if (b.levels > a.levels) coachXp(w, c, 'levelUp', b.levels - a.levels); if (b.maxed > a.maxed) coachXp(w, c, 'maxGroup', b.maxed - a.maxed); }
const cache = new Map<number, ReturnType<typeof modsFor>>();
function recruit(w: World, rng: Rng): void {
  cpuBoards(w, rng, { autoUser: !!w.autoRecruit }); recruitingWeek(w, rng);
}

/** What the main button will do next. */
export function nextLabel(w: World): string {
  switch (w.phase) {
    case 'preseason': return 'Start the season'; case 'regular': return `Play week ${w.week + 1}`; case 'ccg': return 'Play title games';
    case 'bowls': return ['Play bowls', 'Play quarterfinals', 'Play semifinals', 'Play the final'][w.step]!;
    case 'recap': return 'See who leaves'; case 'leaving': return 'Open the portal'; case 'portal': return w.step === 3 ? 'Go to signing day' : 'Next portal week';
    case 'signing': return 'Run training'; case 'training': return w.year - w.startYear + 1 >= LAST_SEASONS ? 'Dynasty complete' : `Start ${w.year + 1}`;
  }
}

/** Permanent position changes are an offseason job. */
export const canMove = (w: World, id: number): string | null => { const p = w.players[id]; return !p || p.teamId !== w.userTeam ? 'He is not on your roster.' : !['portal', 'signing', 'training', 'preseason'].includes(w.phase) ? 'Position changes open after the season, from the portal until preseason ends.' : p.moved === w.year ? 'He already changed position this year.' : null; };
export function moveTo(w: World, id: number, pos: Pos): string | null {
  const e = canMove(w, id); if (e) return e; const p = w.players[id]!; if (p.pos === pos) return 'He already plays there.';
  const d = w.teams[p.teamId]!.depth; for (const k in d) d[k as Pos] = d[k as Pos].filter((i) => i !== id);
  movePlayer(p, pos); p.moved = w.year; rate(w, true); return null;
}
export const overLimit = (w: World) => Math.max(0, Object.values(w.players).filter((p) => p.teamId === w.userTeam).length - 85);
/** Lets the staff cut the lowest-rated depth down to 85. */
export function staffCuts(w: World): void { cache.clear(); cutDown(w, w.userTeam); rate(w, true); }
/** Moves the world one step. Returns a reason when it cannot move yet. */
export function advance(w: World): string | null {
  const rng = rngOf(w); cache.clear();
  switch (w.phase) {
    case 'preseason': {
      const over = overLimit(w); if (over && !w.autoRecruit) return `Your roster is ${over} over the limit of 85. Cut ${over === 1 ? 'a player' : 'players'} first.`;
      if (over) { cutDown(w, w.userTeam); rate(w, true); }
      w.recruiting.hoursUsed = {}; /* scouting hours of the preseason are their own */ w.phase = 'regular'; w.week = 0; return null;
    }
    case 'regular':
      playWeek(w, rng, w.week); w.week++;
      if (w.week > 13) { w.phase = 'ccg'; w.week = 14; makeConfChampionships(w); } return null;
    case 'ccg': playWeek(w, rng, 14); w.phase = 'bowls'; w.step = 0; w.week = 15; makePostseason(w, rng); return null;
    case 'bowls':
      playWeek(w, rng, 15 + w.step);
      if (w.step < 3) { w.step++; w.week++; advancePostseason(w, w.step); } else recap(w, rng); return null;
    case 'recap':
      if (w.fired) return 'You were let go. Accept one of the job offers to keep coaching.';
      w.leavers = computeLeavers(w, rng); w.phase = 'leaving'; return null;
    case 'leaving': {
      const a = w.archive.at(-1); const draft = runDraft(w, w.leavers.filter((l) => !l.persuaded), rng); if (a) a.draft = draft; induct(w);
      const from = new Map(w.leavers.map((l) => [l.playerId, l.teamId])), movers = removeLeavers(w); for (const p of movers) p.teamId = from.get(p.id)!;
      w.phase = 'portal'; w.step = 0; openPortal(w, movers, rng); rate(w, true); return null;
    }
    case 'portal': recruit(w, rng); if (w.step < 3) { w.step++; return null; } sign(w, rng); return null;
    case 'signing': train(w, rng); return null;
    case 'training':
      if (w.year - w.startYear + 1 >= LAST_SEASONS) return `${LAST_SEASONS} seasons are in the books. This dynasty is complete.`;
      w.year++; openYear(w, rng); return null;
  }
}
function recap(w: World, rng: Rng): void {
  const res = finalAwards(w); updateRecords(w); w.archive.push(archiveSeason(w, res));
  for (const a of res.awards) { w.news.unshift({ year: w.year, week: 19, kind: 'award', text: `${a.label} (${TEAMS[a.teamId]!.name}) wins the ${a.name}`, teamId: a.teamId, big: a.name.startsWith('Heisman') }); const c = w.coaches[w.teams[a.teamId]!.hc]; if (c) coachXp(w, c, 'award'); }
  w.phase = 'recap'; w.step = 0; recordTrophies(w);
  const dp = evaluateGoals(w); carousel(w, rng); endOfYearProgram(w, rng, dp);
  // Offers still on the table were paid with last year's points: charge them to the new budget, or a refund would carry points over.
  for (const t of w.teams) for (const plan of Object.values(w.recruiting.boards[t.id] ?? {})) { if (plan.nil > t.dp) plan.nil = 0; t.dp -= plan.nil; t.dpSpent.recruitNil += plan.nil; }
}
function sign(w: World, rng: Rng): void {
  w.phase = 'signing'; w.step = 0;
  const signed = signClass(w, rng); growPipelines(w, signed); const a = w.archive.at(-1); if (a) a.classRanks = w.lastClass.map((c) => c.teamId);
  const n: Record<number, number> = {}; for (const p of signed) n[p.teamId] = (n[p.teamId] ?? 0) + 1;
  for (const t in n) { const c = w.coaches[w.teams[t]!.hc]; if (c) coachXp(w, c, 'recruitSigned', n[t]); }
  const best = w.lastClass[0]; if (best) { w.teams[best.teamId]!.allTime.no1Classes++; w.news.unshift({ year: w.year, week: 20, kind: 'recruit', text: `${TEAMS[best.teamId]!.name} signs the No. 1 class of ${w.year}`, teamId: best.teamId, big: true }); }
}
/** Training for everyone who was in college this season. High school and junior college signees just arrived. */
function train(w: World, rng: Rng): void {
  const fresh = new Set<number>(), moved = new Map<number, number>();
  for (const k in w.recruiting.recruits) { const r = w.recruiting.recruits[k]!; if (r.kind === 'transfer') moved.set(r.player.id, r.fromTeam!); else fresh.add(r.player.id); }
  const rs = rosters(w); w.training = [];
  for (const t of w.teams) {
    const m = modsFor(w, t.id), b0 = growth(rs[t.id]!.filter((p) => !fresh.has(p.id) && p.year < 3)); const mine: TrainingResult[] = [];
    for (const p of rs[t.id]!) {
      if (fresh.has(p.id)) continue;
      mine.push(offseasonTraining(p, rng, m));
      const to = p.teamId; p.teamId = moved.get(p.id) ?? to; const out = advanceYear(p, w.year); p.teamId = to;
      if (out === 'graduates') delete w.players[p.id];
    }
    payGrowth(w, t, b0, growth(rs[t.id]!.filter((p) => !fresh.has(p.id))));
    for (const k in CAMP_MIN) { const pos = k as Pos; for (let n = rs[t.id]!.filter((p) => p.pos === pos && w.players[p.id]).length; n < CAMP_MIN[pos]; n++) { const p = walkOn(TEAMS[t.id]!, pos, rng, () => w.nextId++); w.players[p.id] = p; } }
    if (t.id === w.userTeam) w.training = mine.sort((a, b) => b.after - b.before - (a.after - a.before));
    else cutDown(w, t.id);
  }
  rate(w, true); w.phase = 'training'; w.step = 0;
}
