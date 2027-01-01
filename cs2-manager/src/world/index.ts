import { yearOf, toDay, weekday, toIso } from '../core/date';
import { Rng } from '../core/rng';
import type { Decision, GameEvent, LiveSeries, MapId, MapResult, MapState, MatchTeam, Orders, Player, RoundResult, Series, Side, StatLine, World } from '../core/types';
import { MAP_NAME } from '../data';
import * as club from '../club';
import * as eng from '../engine';
import * as ppl from '../players';
import * as season from '../season';

export interface NewGame { seed: number; manager: string; team?: string; create?: { name: string; tag: string; color: string; region: 'europe' | 'americas' | 'asia' } }
export const START = toDay('2027-01-04');
export const SAVE_V = 1;

export function newWorld(o: NewGame): World {
  const rng = Rng.fromSeed(o.seed);
  const w: World = { v: 1, seed: o.seed, rng: rng.s, day: START, year: 2027, nextId: 1, manager: o.manager, userTeam: 0, teams: {}, players: {}, events: [], pool: season.initialPool(), decisions: [], news: [], ledger: [], flags: {}, fired: false };
  club.setupTeams(w, rng, START);
  if (o.create) w.userTeam = club.createOrg(w, o.create.name, o.create.tag, o.create.color, o.create.region, 150_000, rng);
  else w.userTeam = Object.values(w.teams).find((t) => t.name === o.team)?.id ?? Object.values(w.teams)[0]!.id;
  season.updateRanking(w);
  w.events = season.seasonEvents(2027).filter((e) => e.end >= START);
  club.addNews(w, 'club', `${w.teams[w.userTeam]!.name} começa o ano com você no comando.`, w.userTeam);
  const d = club.makeDecision(w, rng); if (d && !w.decisions.includes(d)) w.decisions.push(d);
  return w;
}

const mTeam = (w: World, id: number, map: MapId): MatchTeam => { const t = w.teams[id]!; return { id, name: t.name, tag: t.tag, players: club.lineup(w, id).map(ppl.toMatchPlayer), mapSkill: t.maps[map] }; };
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
  if (w.decisions[0]) return { kind: 'decision', d: w.decisions[0] };
  endDay(w, rng); return w.fired ? { kind: 'fired' } : { kind: 'day' };
}

function morning(w: World, rng: Rng) {
  for (const ev of w.events) if (ev.status === 'next' && ev.start <= w.day) {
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
    ppl.afterMap(p, m.stats[k]!, { won: m.winner === side, oppOvr: ovr[1 - side]!, teamOvr: ovr[side]!, day: w.day }, rng);
  }
  const tot: Record<string, StatLine> = {};
  for (const m of s.maps) for (const k in m.stats) eng.addLine(tot[k] ??= eng.emptyLine(), m.stats[k]!);
  for (const k in tot) if (w.players[+k]?.teamId === s.winner && eng.rating(tot[k]!) > best) { best = eng.rating(tot[k]!); s.mvp = +k; }
  // jogar um mapa ensina o mapa, mais na derrota
  for (const m of s.maps) ids.forEach((t, i) => { const T = w.teams[t]!; T.maps[m.map] = Math.min(99, +(T.maps[m.map] + (m.winner === i ? 0.3 : 0.5) * (1 - T.maps[m.map] / 110)).toFixed(2)); });
  w.flags[`played${s.a}`] = w.day; w.flags[`played${s.b}`] = w.day;
  if (ids.includes(w.userTeam)) {
    const o = s.a === w.userTeam ? s.b : s.a, me = s.a === w.userTeam ? 0 : 1, won = s.winner === w.userTeam;
    club.addNews(w, 'match', `${won ? 'Vitória' : 'Derrota'} por ${wins[me]} a ${wins[1 - me]} contra ${w.teams[o]!.name}. ${s.stage}, ${ev.cal.name}.`, w.userTeam);
    const T = w.teams[w.userTeam]!; T.fans = Math.max(0, Math.min(100, T.fans + (won ? 0.6 : -0.3)));
  }
  if (season.applySeries(ev, s, w, rng).finished) {
    for (const p of ev.placing) for (const t of p.teams) if (p.prize && w.teams[t]) club.prize(w, t, p.prize, `${ev.cal.name}: ${p.place}`);
    const c = ev.champion ? w.teams[ev.champion] : undefined, mvp = ev.mvp ? w.players[ev.mvp] : undefined;
    if (c && (ev.cal.tier !== 'B' || c.id === w.userTeam)) club.addNews(w, 'event', `${c.name} vence ${ev.cal.name}.${mvp ? ` MVP: ${mvp.nick}.` : ''}`, c.id);
  }
}

function endDay(w: World, rng: Rng) {
  const today = w.day, rest = w.flags.rest === today;
  const five = new Set(Object.values(w.teams).flatMap((t) => club.lineup(w, t.id).map((p) => p.id)));
  for (const p of Object.values(w.players)) {
    const t = p.teamId ? w.teams[p.teamId] : undefined, mine = p.teamId === w.userTeam;
    const ch = ppl.dailyTick(p, { training: t ? (p.squad === 'academy' ? t.facilities.academy : t.facilities.training) : 1, played: !!t && five.has(p.id) && w.flags[`played${t.id}`] === today, rest: mine && rest, day: today }, rng);
    if (mine && ch?.up) club.addNews(w, 'player', `${p.nick} subiu em ${ppl.attrLabel[ch.up]}: ${p.attrs[ch.up]}.`);
  }
  w.day++;
  const iso = toIso(w.day);
  if (iso.endsWith('-01')) club.monthly(w, rng);
  if (iso.endsWith('-07-01') || iso.endsWith('-01-01')) {
    const h = iso.endsWith('-07-01') ? 1 : 2, y = h === 1 ? yearOf(w.day) : yearOf(w.day) - 1;
    for (const p of Object.values(w.players)) ppl.halfSeason(p, y, h, p.teamId ? w.teams[p.teamId]?.tag ?? '' : '');
  }
  if (yearOf(w.day) !== w.year) {
    w.year = yearOf(w.day);
    w.events = [...w.events.filter((e) => e.status !== 'done' || e.year >= w.year - 2).map(slim), ...season.seasonEvents(w.year)];
  }
  if (weekday(w.day) === 1) {
    season.updateRanking(w); club.cpuMoves(w, rng);
    for (const e of w.events) if (e.status === 'done' && e.end < w.day - 21) slim(e);
  }
  for (const t of Object.values(w.teams)) club.ensureFive(w, t.id, rng);
  const r = season.rotatePool(w, rng); if (r) club.addNews(w, 'map', `${MAP_NAME[r.in]} entra no map pool e ${MAP_NAME[r.out]} sai.`);
  // uma decisão a cada três ou quatro dias; em dia de jogo, não
  if (!w.decisions.length && w.day >= +(w.flags.nextDecision ?? 0)) { const d = club.makeDecision(w, rng); if (d && !w.decisions.includes(d)) w.decisions.push(d); w.flags.nextDecision = w.day + rng.int(3, 4); }
}
/** evento velho guarda placar e colocação, sem a estatística de cada mapa */
function slim(e: GameEvent): GameEvent { if (e.status === 'done') for (const s of e.series) { delete s.veto; for (const m of s.maps) m.stats = {}; } return e; }

export function decide(w: World, id: string, choice: string): string { return club.applyDecision(w, id, choice, new Rng(w.rng)); }

// ---------- série do usuário ----------
export const liveOf = (w: World): { ev: GameEvent; s: Series; l: LiveSeries } | null => { const l = w.live; if (!l) return null; const ev = w.events.find((e) => e.id === l.eventId)!; return { ev, s: ev.series.find((x) => x.id === l.seriesId)!, l }; };
export function beginSeries(w: World, ev: GameEvent, s: Series): void {
  const rng = new Rng(w.rng), veto = drawVeto(w, ev, s, rng);
  w.live = { eventId: ev.id, seriesId: s.id, user: s.a === w.userTeam ? 0 : 1, veto, results: [], fast: 0, maps: veto.filter((v) => v.act !== 'ban').map((v) => ({ map: v.map, pick: v.act === 'decider' ? null : v.team })) };
}
export const winsOf = (r: MapResult[]): [number, number] => [r.filter((x) => x.winner === 0).length, r.filter((x) => x.winner === 1).length];
export const seriesOver = (w: World): boolean => { const L = liveOf(w); if (!L) return false; const [a, b] = winsOf(L.l.results), n = Math.ceil(L.s.bo / 2); return a >= n || b >= n; };
export function beginMap(w: World): MapState {
  const { s, l } = liveOf(w)!, m = l.maps[l.results.length]!, rng = new Rng(w.rng);
  return l.state = eng.newMap(mTeam(w, s.a, m.map), mTeam(w, s.b, m.map), m.map, rng.int(1, 2 ** 31 - 1), startSide(m.pick, rng));
}
export function playUserRound(w: World, o: Orders | undefined, replay: boolean): RoundResult {
  const l = w.live!; return eng.playRound(l.state!, l.user === 0 ? [o, undefined] : [undefined, o], { replay });
}
export function simRestOfMap(w: World): void { eng.finishMap(w.live!.state!); }
/** guarda o mapa acabado e libera o próximo */
export function closeMap(w: World): void { const l = w.live!, st = l.state!; if (st.winner === null) throw Error('mapa em andamento'); l.results.push(eng.toResult(st, l.maps[l.results.length]!.pick)); delete l.state; }
export function closeUserSeries(w: World): void {
  const { ev, s, l } = liveOf(w)!; s.maps = l.results; s.veto = l.veto; delete w.live; closeSeries(w, ev, s, new Rng(w.rng));
}
