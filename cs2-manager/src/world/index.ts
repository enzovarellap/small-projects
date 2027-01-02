import { fmtDay, yearOf, toDay, weekday, toIso } from '../core/date';
import { Rng } from '../core/rng';
import { MAP_IDS } from '../core/types';
import type { Decision, GameEvent, LiveSeries, MapId, MapResult, MapState, MatchTeam, Orders, Player, RoundResult, Series, Side, StatLine, World } from '../core/types';
import { COLORS, MAP_NAME } from '../data';
import * as club from '../club';
import * as eng from '../engine';
import * as ppl from '../players';
import * as season from '../season';
import * as career from '../career';
import { offersFired } from '../career/jobs';
import * as scout from '../scout';

export interface NewGame { seed: number; manager: string; team?: string; create?: { name: string; tag: string; color: string; region: 'europe' | 'americas' | 'asia' } }
export const START = toDay('2027-01-04');
export const SAVE_V = 2;
/** o que a v2 trouxe: olheiro, técnico, metas, propostas e livro do ano, tudo zerado */
const fresh2 = (): Pick<World, 'scout' | 'coach' | 'goals' | 'offers' | 'books'> => ({ scout: scout.emptyScout(), coach: career.emptyCoach(), goals: [], offers: [], books: [] });
/** Save da v1 abre na v2: o mundo continua igual e o que é novo começa do zero. Partida no meio volta para o veto. */
/** Saves de antes da Train e da Cobblestone: os times ganham preparo nelas, perto da própria média, e elas entram na reserva. */
function newMaps(w: World): World {
  const late = MAP_IDS.filter((m) => !w.pool?.active?.includes(m) && !w.pool?.reserve?.includes(m)); if (!w.pool?.reserve || !w.teams) return w;
  w.pool.reserve.push(...late);
  for (const t of Object.values(w.teams)) { const had = Object.values(t.maps), mid = had.reduce((a, b) => a + b, 0) / Math.max(1, had.length); MAP_IDS.forEach((m, i) => { t.maps[m] ??= Math.round(Math.max(5, Math.min(95, mid - 5 + ((t.id * 7 + i * 13) % 17) - 8))); }); }
  return w;
}
export function upgrade(raw: unknown): World { const w = newMaps(toV2(raw)); if (!w.flags.base && Object.values(w.teams).some((t) => t.results.length)) w.flags.base = 1; return w; }
function toV2(raw: unknown): World {
  const w = raw as World & { v: number };
  if ((w.v as number) !== 1) return w as World;
  Object.assign(w, fresh2(), { v: 2 }); for (const t of Object.values(w.teams)) if (t.real) t.color = COLORS[t.name] ?? t.color; if (w.live && !w.live.pool) delete w.live;
  const rng = new Rng(w.rng); career.startCareer(w, rng);
  // O ano já jogado entra no histórico do técnico; quem foi demitido na versão antiga também recebe propostas.
  const h = w.coach.history.at(-1), me = w.userTeam;
  if (h) for (const e of w.events) if (e.year === h.year) for (const s of e.series) if (s.winner !== undefined && (s.a === me || s.b === me)) { if (s.winner === me) h.w++; else h.l++; }
  if (w.fired) offersFired(w, rng);
  return w;
}

export function newWorld(o: NewGame): World {
  const rng = Rng.fromSeed(o.seed);
  const w: World = { v: 2, ...fresh2(), seed: o.seed, rng: rng.s, day: START, year: 2027, nextId: 1, manager: o.manager, userTeam: 0, teams: {}, players: {}, events: [], pool: season.initialPool(), decisions: [], news: [], ledger: [], flags: {}, fired: false };
  club.setupTeams(w, rng, START);
  if (o.create) w.userTeam = club.createOrg(w, o.create.name, o.create.tag, o.create.color, o.create.region, 150_000, rng);
  else w.userTeam = Object.values(w.teams).find((t) => t.name === o.team)?.id ?? Object.values(w.teams)[0]!.id;
  season.updateRanking(w);
  w.events = season.seasonEvents(2027).filter((e) => e.end >= START);
  club.addNews(w, 'club', `${w.teams[w.userTeam]!.name} começa o ano com você no comando.`, w.userTeam);
  career.startCareer(w, rng);
  const d = club.makeDecision(w, rng); if (d && !w.decisions.includes(d)) w.decisions.push(d);
  return w;
}

const mTeam = (w: World, id: number, map: MapId): MatchTeam => { const t = w.teams[id]!, up = id === w.userTeam ? 1 + w.coach.mods.gameday : 1; return { id, name: t.name, tag: t.tag, players: club.lineup(w, id).map((p) => { const m = ppl.toMatchPlayer(p); m.cond *= up; return m; }), mapSkill: t.maps[map], bond: t.bond?.v ?? 60 }; };
const avg = (p: Player[]) => p.reduce((a, x) => a + x.ovr, 0) / Math.max(1, p.length);
/** chance de o time a ganhar um mapa do time b, média do pool */
export const odds = (w: World, a: number, b: number): number => { const m = w.pool.active; return m.reduce((s, x) => s + eng.predict(mTeam(w, a, x), mTeam(w, b, x)), 0) / m.length; };
/** quem não escolheu o mapa escolhe o lado: quase sempre CT */
const startSide = (pick: 0 | 1 | null, rng: Rng): Side => (pick === null ? rng.chance(0.5) : rng.chance(pick === 0 ? 0.2 : 0.8)) ? 'CT' : 'T';
const liveEvents = (w: World) => w.events.filter((e) => e.status === 'live');

export type Step =
  | { kind: 'work' }                                   // ainda há jogo dos outros hoje
  | { kind: 'match'; ev: GameEvent; s: Series }        // é a vez do usuário
  | { kind: 'decision'; d: Decision }
  | { kind: 'off' }                                    // fim de temporada espera você
  | { kind: 'day' }                                    // o dia virou
  | { kind: 'fired' };

const drawVeto = (w: World, ev: GameEvent, s: Series, rng: Rng) => eng.veto({ skills: w.teams[s.a]!.maps }, { skills: w.teams[s.b]!.maps }, season.poolOf(ev, w), s.bo, rng);

/** Um pedaço pequeno de trabalho (no máximo uma série dos outros), para a tela não travar. */
export function step(w: World): Step {
  if (w.fired) return { kind: 'fired' };
  const rng = new Rng(w.rng);
  if (w.flags.morning !== w.day) { morning(w, rng); w.flags.morning = w.day; }
  let mine: { ev: GameEvent; s: Series } | null = null;
  for (const ev of liveEvents(w)) for (const s of season.dueSeries(ev, w.day)) {
    if (s.a === w.userTeam || s.b === w.userTeam) { mine ??= { ev, s }; continue; }
    const veto = s.veto = drawVeto(w, ev, s, rng);
    const need = Math.ceil(s.bo / 2), wins = [0, 0];
    for (const v of veto) {
      if (v.act === 'ban' || wins[0]! >= need || wins[1]! >= need) continue;
      const pick = v.act === 'decider' ? null : v.team;
      const r = eng.toResult(eng.finishMap(eng.newMap(mTeam(w, s.a, v.map), mTeam(w, s.b, v.map), v.map, rng.int(1, 2 ** 31 - 1), startSide(pick, rng))), pick);
      s.maps.push(r); wins[r.winner]!++;
    }
    closeSeries(w, ev, s, rng); return { kind: 'work' };
  }
  if (mine) return { kind: 'match', ...mine };
  if (w.off?.wait) return { kind: 'off' };
  if (w.decisions[0]) return { kind: 'decision', d: w.decisions[0] };
  endDay(w, rng); return w.fired ? { kind: 'fired' } : { kind: 'day' };
}

function morning(w: World, rng: Rng) {
  for (const ev of season.sendInvites(w, rng)) club.addNews(w, 'event', `Convite aceito: ${ev.cal.name}, a partir de ${fmtDay(ev.start)}.`, w.userTeam);
  for (const ev of w.events) if (ev.status === 'next' && ev.start <= w.day) {
    for (const x of season.checkCore(w, ev)) if (x.team === w.userTeam) club.addNews(w, 'event', `Menos de três jogadores do convite seguem no time. ${w.teams[x.by]!.name} fica com sua vaga em ${ev.cal.name}.`, w.userTeam);
    season.startEvent(ev, w, rng);
    if (ev.cal.tier !== 'B' || ev.teams.includes(w.userTeam)) club.addNews(w, 'event', `Começa ${ev.cal.name}${ev.teams.includes(w.userTeam) ? '. Seu time está dentro.' : '.'}`);
  }
}

function closeSeries(w: World, ev: GameEvent, s: Series, rng: Rng) {
  const wins = [0, 0]; for (const m of s.maps) wins[m.winner]!++;
  s.winner = wins[0]! > wins[1]! ? s.a : s.b;
  const ids = [s.a, s.b], ovr = ids.map((t) => avg(club.lineup(w, t)));
  let best = -1;
  for (const m of s.maps) for (const k in m.stats) {
    const p = w.players[+k]; if (!p) continue; const side = p.teamId === s.a ? 0 : 1;
    (p.last10 ??= []).push(Math.round(eng.rating(m.stats[k]!) * 100) / 100); if (p.last10.length > 10) p.last10.shift();
    ppl.afterMap(p, m.stats[k]!, { won: m.winner === side, oppOvr: ovr[1 - side]!, teamOvr: ovr[side]!, day: w.day }, rng);
  }
  const tot: Record<string, StatLine> = {};
  for (const m of s.maps) for (const k in m.stats) eng.addLine(tot[k] ??= eng.emptyLine(), m.stats[k]!);
  for (const k in tot) if (w.players[+k]?.teamId === s.winner && eng.rating(tot[k]!) > best) { best = eng.rating(tot[k]!); s.mvp = +k; }
  // jogar um mapa ensina o mapa, mais na derrota
  for (const m of s.maps) ids.forEach((t, i) => { const T = w.teams[t]!; T.maps[m.map] = Math.min(99, +(T.maps[m.map] + (m.winner === i ? 0.3 : 0.5) * (1 - T.maps[m.map] / 110)).toFixed(2)); });
  for (const t of ids) club.bondUp(w, t);
  for (const p of Object.values(w.players)) if (p.teamId === w.userTeam && ids.includes(w.userTeam)) { const n = s.maps.filter((m) => m.stats[p.id]).length; if (n) p.load = Math.min(100, (p.load ?? 0) + 3.5 * n); }
  w.flags[`played${s.a}`] = w.day; w.flags[`played${s.b}`] = w.day;
  if (ids.includes(w.userTeam)) {
    const o = s.a === w.userTeam ? s.b : s.a, me = s.a === w.userTeam ? 0 : 1, won = s.winner === w.userTeam;
    club.addNews(w, 'match', `${won ? 'Vitória' : 'Derrota'} por ${wins[me]} a ${wins[1 - me]} contra ${w.teams[o]!.name}. ${s.stage}, ${ev.cal.name}.`, w.userTeam);
    const T = w.teams[w.userTeam]!; T.fans = Math.max(0, Math.min(100, T.fans + (won ? (T.fans > club.fanGoal(T.rank) ? 0.2 : 0.6) : -0.3)));
  }
  if (ids.includes(w.userTeam)) for (const m of s.maps) scout.countPromise(w, new Set(Object.keys(m.stats).map(Number)), 1);
  career.careerSeries(w, ev, s);
  if (season.applySeries(ev, s, w, rng).finished) {
    for (const p of ev.placing) for (const t of p.teams) if (p.prize && w.teams[t]) club.prize(w, t, p.prize, `${ev.cal.name}: ${p.place}`);
    const c = ev.champion ? w.teams[ev.champion] : undefined, mvp = ev.mvp ? w.players[ev.mvp] : undefined;
    if (c && (ev.cal.tier !== 'B' || c.id === w.userTeam)) club.addNews(w, 'event', `${c.name} vence ${ev.cal.name}.${mvp ? ` MVP: ${mvp.nick}.` : ''}`, c.id);
  }
}

function endDay(w: World, rng: Rng) {
  const today = w.day, rest = club.dayOf(w, w.flags[`played${w.userTeam}`] === w.day, rng);
  const five = new Set(Object.values(w.teams).flatMap((t) => club.lineup(w, t.id).map((p) => p.id)));
  for (const p of Object.values(w.players)) {
    const t = p.teamId ? w.teams[p.teamId] : undefined, mine = p.teamId === w.userTeam;
    const was = p.ovr, ch = ppl.dailyTick(p, { training: t ? (p.squad === 'academy' ? t.facilities.academy : t.facilities.training) : 1, played: !!t && five.has(p.id) && w.flags[`played${t.id}`] === today, rest: mine && rest, day: today, ...(mine ? { boost: w.coach.mods.trainXp, energy: w.coach.mods.energy } : {}) }, rng);
    if (mine && ch?.up && p.ovr > was) club.addNews(w, 'player', `${p.nick} sobe para ${p.ovr} de OVR.`);
  }
  w.day++;
  const iso = toIso(w.day);
  if (iso.endsWith('-01')) club.monthly(w, rng);
  if (iso.endsWith('-07-01') || iso.endsWith('-01-01')) {
    const h = iso.endsWith('-07-01') ? 1 : 2, y = h === 1 ? yearOf(w.day) : yearOf(w.day) - 1;
    for (const p of Object.values(w.players)) ppl.halfSeason(p, y, h, p.teamId ? w.teams[p.teamId]?.tag ?? '' : '');
  }
  if (iso.endsWith('-07-01')) club.farewell(w, rng);
  if (yearOf(w.day) !== w.year) {
    club.generation(w, rng); club.dividend(w);
    w.year = yearOf(w.day);
    w.events = [...w.events.filter((e) => e.status !== 'done' || e.year >= w.year - 2).map((e) => slim(w, e)), ...season.seasonEvents(w.year)];
  }
  if (weekday(w.day) === 1) {
    season.updateRanking(w); club.cpuMoves(w, rng); scout.scoutMonday(w, rng);
    for (const e of w.events) if (e.status === 'done' && e.end < w.day - 21) slim(w, e);
  }
  for (const t of Object.values(w.teams)) club.ensureFive(w, t.id, rng);
  const r = season.rotatePool(w, rng); if (r) club.addNews(w, 'map', `${MAP_NAME[r.in]} entra no map pool e ${MAP_NAME[r.out]} sai.`);
  career.careerDay(w, rng); career.offTick(w, rng);
  // uma decisão por semana, mais ou menos; em dia de jogo, não
  if (!w.decisions.length && w.day >= +(w.flags.nextDecision ?? 0)) { const d = club.makeDecision(w, rng); if (d && !w.decisions.includes(d)) w.decisions.push(d); w.flags.nextDecision = w.day + rng.int(5, 8); }
}
/** evento velho guarda placar e colocação, sem a estatística de cada mapa */
function slim(w: World, e: GameEvent): GameEvent { if (e.status === 'done') for (const s of e.series) { if ((s.a === w.userTeam || s.b === w.userTeam) && s.day > w.day - 200) continue; delete s.veto; for (const m of s.maps) { m.stats = {}; delete m.five; } } return e; }

export function decide(w: World, id: string, choice: string): string { return club.applyDecision(w, id, choice, new Rng(w.rng)); }

// ---------- série do usuário ----------
export const liveOf = (w: World): { ev: GameEvent; s: Series; l: LiveSeries } | null => { const l = w.live; if (!l) return null; const ev = w.events.find((e) => e.id === l.eventId)!; return { ev, s: ev.series.find((x) => x.id === l.seriesId)!, l }; };
export function beginSeries(w: World, ev: GameEvent, s: Series): void {
  w.live = { eventId: ev.id, seriesId: s.id, user: s.a === w.userTeam ? 0 : 1, veto: [], results: [], fast: 0, maps: [], pool: season.poolOf(ev, w) };
  vetoCpu(w);
}
const skill = (w: World, id: number) => ({ skills: w.teams[id]!.maps });
/** vez do usuário no veto; null = veto pronto */
export function vetoNow(w: World): { act: 'ban' | 'pick'; left: MapId[]; /** do melhor para o pior, pelo analista */ tip: MapId[] } | null {
  const { s, l } = liveOf(w)!, t = eng.vetoTurn(l.pool, s.bo, l.veto); if (!t) return null;
  return { act: t.act === 'p' ? 'pick' : 'ban', left: t.left, tip: eng.vetoRank(skill(w, l.user ? s.b : s.a), skill(w, l.user ? s.a : s.b), t.left, t.act) };
}
/** o computador joga até chegar a vez do usuário ou o veto acabar */
function vetoCpu(w: World): void {
  const { s, l } = liveOf(w)!, rng = new Rng(w.rng), ids = [s.a, s.b];
  for (let t = eng.vetoTurn(l.pool, s.bo, l.veto); t && t.team !== l.user; t = eng.vetoTurn(l.pool, s.bo, l.veto)) l.veto = eng.vetoApply(l.pool, s.bo, l.veto, eng.vetoChoice(skill(w, ids[t.team]!), skill(w, ids[1 - t.team]!), t.left, t.act, rng));
  if (!eng.vetoTurn(l.pool, s.bo, l.veto)) l.maps = l.veto.filter((v) => v.act !== 'ban').map((v) => ({ map: v.map, pick: v.act === 'decider' ? null : v.team }));
}
export function vetoUser(w: World, map: MapId): void { const { s, l } = liveOf(w)!; l.veto = eng.vetoApply(l.pool, s.bo, l.veto, map); vetoCpu(w); }
/** o analista faz o veto todo */
export function vetoAuto(w: World): void { for (let t = vetoNow(w); t; t = vetoNow(w)) vetoUser(w, t.tip[0]!); }
export const winsOf = (r: MapResult[]): [number, number] => [r.filter((x) => x.winner === 0).length, r.filter((x) => x.winner === 1).length];
export const seriesOver = (w: World): boolean => { const L = liveOf(w); if (!L) return false; const [a, b] = winsOf(L.l.results), n = Math.ceil(L.s.bo / 2); return a >= n || b >= n; };
/** O outro time escolheu o mapa: o lado inicial é seu. */
export const sideChoice = (w: World): boolean => { const l = w.live!, p = l.maps[l.results.length]?.pick; return p !== null && p !== undefined && p !== l.user; };
export function beginMap(w: World, side?: Side): MapState {
  const { s, l } = liveOf(w)!, m = l.maps[l.results.length]!, rng = new Rng(w.rng);
  return l.state = eng.newMap(mTeam(w, s.a, m.map), mTeam(w, s.b, m.map), m.map, rng.int(1, 2 ** 31 - 1), side && sideChoice(w) ? (l.user === 0 ? side : side === 'T' ? 'CT' : 'T') : startSide(m.pick, rng));
}
export function playUserRound(w: World, o: Orders | undefined, replay: boolean): RoundResult {
  const l = w.live!; return eng.playRound(l.state!, l.user === 0 ? [o, undefined] : [undefined, o], { replay, user: l.user });
}
/** Joga sozinho até o próximo momento que pede uma ordem, um clutch do time ou o fim do mapa. */
export function runToMoment(w: World): { rounds: number; clutch?: { r: RoundResult; id: number; vs: number; from: number } } {
  const l = w.live!, st = l.state!; let rounds = 0;
  while (st.winner === null && !eng.momentOf(st, l.user)) {
    const r = eng.playRound(st, undefined, { replay: true, user: l.user }), c = eng.clutchOf(r, st.teams, l.user); rounds++;
    if (c && eng.worthSeeing(c, r.n)) return { rounds, clutch: { r, id: c.id, vs: c.vs, from: c.from } };
  }
  return { rounds };
}
export function simRestOfMap(w: World): void { eng.finishMap(w.live!.state!); }
/** guarda o mapa acabado e libera o próximo */
export function closeMap(w: World): void { const l = w.live!, st = l.state!; if (st.winner === null) throw Error('mapa em andamento'); l.results.push(eng.toResult(st, l.maps[l.results.length]!.pick)); delete l.state; }
export function closeUserSeries(w: World): void {
  const { ev, s, l } = liveOf(w)!; s.maps = l.results; s.veto = l.veto; delete w.live; closeSeries(w, ev, s, new Rng(w.rng));
}
