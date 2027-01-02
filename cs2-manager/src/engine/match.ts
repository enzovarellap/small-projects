import type { Buy, MapId, MapResult, MapState, MatchTeam, Orders, PlayerRound, RoundResult, Side, Tactic } from '../core/types';
import { Rng } from '../core/rng';
import { MAPS } from '../data';
import { buyLabel, buyTeam, chooseBuy, MAX_MONEY, nextRound, openHalf, opensHalf, sideOf, teamReward, freshGear, winTarget } from './economy';
import { emptyLine, roundRating } from './rating';
import { simRound, type Fighter } from './round';

const other = (t: 0 | 1): 0 | 1 => (t === 0 ? 1 : 0);
export function newMap(a: MatchTeam, b: MatchTeam, map: MapId, seed: number, start0: Side): MapState {
  const s: MapState = { map, teams: [a, b], rng: Rng.fromSeed(seed).s, start0, score: [0, 0], half: [[0, 0]], rounds: [], loss: [1, 1], econ: {}, stats: {}, pauses: [4, 4], boost: [0, 0], winner: null };
  for (const t of s.teams) for (const p of t.players) s.stats[p.id] = { ...emptyLine(), maps: 1 };
  openHalf(s, 1); return s;
}
/** Derrotas seguidas até agora. */
function streak(s: MapState, team: 0 | 1): number { let n = 0; for (let i = s.rounds.length - 1; i >= 0 && s.rounds[i]!.winner !== team; i--) n++; return n; }
export function callPause(s: MapState, team: 0 | 1): boolean {
  if (s.winner !== null || s.pauses[team] <= 0 || s.boost[team] > 0) return false;
  s.pauses[team]--; s.boost[team] = 1.2 + 0.5 * Math.min(4, streak(s, team)); return true;
}
/** O que o time acrescenta à pontaria de cada um, em pontos de OVR: preparo no mapa, capitão e funções. */
export function teamEdge(t: MatchTeam): number {
  const igl = t.players.filter((p) => p.role === 'IGL').sort((a, b) => b.attrs.util - a.attrs.util)[0], n: Record<string, number> = {};
  for (const p of t.players) n[p.role] = (n[p.role] ?? 0) + 1;
  const clash = Object.values(n).reduce((s, v) => s + Math.max(0, v - 2), 0);
  return (t.mapSkill - 50) * 0.08 + ((t.bond ?? 60) - 60) * 0.04 + (igl ? (igl.attrs.util - 75) * 0.04 : -1.5) - clash + (n.AWP ? 0 : -1);
}
/** Quanto o CT já leu do ataque: rota repetida nos últimos quatro rounds do mesmo lado. 0 = nada. */
export function readOf(s: MapState, ct: 0 | 1, n = nextRound(s)): { route: string; site: 'A' | 'B'; level: number; pace: number } | null {
  const T = s.rounds.filter((r) => r.n > n - 6 && sideOf(s, ct, r.n) === 'CT').slice(-4); if (sideOf(s, ct, n) !== 'CT' || T.length < 2) return null;
  const c: Record<string, number> = {}; let pace = 0;
  for (const r of T) { const t = r.tactic.T; if (t.kind !== 'default') pace++; if ('route' in t && t.route) c[t.route] = (c[t.route] ?? 0) + 1; }
  const [route, level] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] ?? ['', 0], site = MAPS[s.map].routes.find((r) => r.id === route)?.site ?? 'A';
  return { route, site, level, pace };
}
/** Pausa do computador: depois de três derrotas seguidas ou no ponto do mapa do outro. Guarda uma até o round 18. */
function autoPause(s: MapState, team: 0 | 1): void {
  const lost = streak(s, team), n = nextRound(s); if (lost < 2 || s.pauses[team] < 1 || (s.pauses[team] === 1 && n < 18)) return;
  if (lost % 3 === 0 || s.score[other(team)] === winTarget(s) - 1) callPause(s, team);
}
function chooseTactic(s: MapState, team: 0 | 1, side: Side, buy: Buy, rng: Rng): Tactic {
  const n = nextRound(s), u = rng.next();
  if (side === 'T') return { kind: n === 1 || n === 13 ? (u < 0.35 ? 'rush' : u < 0.75 ? 'exec' : 'default') : buy === 'eco' ? (u < 0.45 ? 'rush' : u < 0.65 ? 'exec' : 'default') : u < 0.13 ? 'rush' : u < 0.48 ? 'exec' : 'default' };
  // repete o bomb que vem apanhando
  let a = 0, b = 0; for (const r of s.rounds.slice(-5)) if (r.plant && sideOf(s, team, r.n) === 'CT') { if (r.plant === 'A') a++; else b++; }
  const rd = readOf(s, team), iq = (s.teams[team].players.find((p) => p.role === 'IGL')?.attrs.util ?? 60) / 80, more = rd && rd.level >= 2 ? Math.min(0.5, rd.level * 0.14 * iq) : 0;
  const st = 0.08 + (buy === 'eco' ? 0.12 : 0), pa = st + Math.max(0, a - b) * 0.05 + (rd?.site === 'A' ? more : 0), pb = st + Math.max(0, b - a) * 0.05 + (rd?.site === 'B' ? more : 0);
  return { kind: u < pa ? 'stackA' : u < pa + pb ? 'stackB' : u < pa + pb + 0.13 ? 'aggro' : 'hold' };
}
/** Pontos de OVR que a defesa ganha por repetição do ataque. */
export const READ = { route: 5, pace: 2.5 };
const valid = (t: Tactic | undefined, side: Side): t is Tactic => !!t && (side === 'T') === (t.kind === 'rush' || t.kind === 'exec' || t.kind === 'default');

export function playRound(s: MapState, orders?: [Orders | undefined, Orders | undefined], opts?: { replay?: boolean; /** time que você dirige: o computador não pede pausa por ele */ user?: 0 | 1 }): RoundResult {
  if (s.winner !== null) throw new Error('mapa já terminou');
  const n = nextRound(s), rng = new Rng(s.rng), side0 = sideOf(s, 0, n), sides: [Side, Side] = [side0, side0 === 'T' ? 'CT' : 'T'];
  if (n > 1 && opensHalf(n) && s.half.length < halfIndex(n) + 1) openHalf(s, n);
  for (const t of [0, 1] as const) if (opts?.user !== t) autoPause(s, t);
  const buys: Buy[] = [], tacs: Tactic[] = [], load: Record<number, PlayerRound> = {}, fs: Fighter[] = [];
  // ataque lido: a defesa já espera na hora e no lugar certo
  const lead = ([0, 1] as const).map((t) => { const r = readOf(s, t, n), o = orders?.[other(t)]?.tactic; return !r ? 0 : Math.max(0, r.pace - 2) * READ.pace + (o && 'route' in o && o.route === r.route ? Math.max(0, r.level - 1) * READ.route : 0); });
  for (const t of [0, 1] as const) {
    const auto = chooseBuy(s, t, rng.next()), want = orders?.[t]?.buy ?? auto, cs = buyTeam(s, t, want);
    buys.push(buyLabel(s, want, cs));
    const at = chooseTactic(s, t, sides[t], want, rng), o = orders?.[t]?.tactic; tacs.push(valid(o, sides[t]) ? o : at);
    for (const c of cs) { load[c.p.id] = c.g; fs.push({ p: c.p, g: c.g, edge: teamEdge(s.teams[t]) + s.boost[t] + lead[t]! }); }
  }
  const tT = side0 === 'T' ? 0 : 1, o = simRound(s.map, fs, side0, tacs[tT]!, tacs[other(tT)]!, rng, !!opts?.replay);
  const winner: 0 | 1 = o.winner === side0 ? 0 : 1; s.boost = [0, 0];
  const deadT = fs.reduce((c, _, i) => c + ((i < 5) === (side0 === 'T') && !o.alive[i] ? 1 : 0), 0);
  fs.forEach((f, i) => {
    const t: 0 | 1 = i < 5 ? 0 : 1, sd = sides[t], lived = !!o.alive[i], won = t === winner, l = s.stats[f.p.id]!, k = o.kills[i]!;
    l.rounds++; l.k += k; l.d += lived ? 0 : 1; l.a += o.assists[i]!; l.dmg += o.dmg[i]!; l.kast += o.kast[i]!; l.swing += o.swing[i]!;
    if (o.openK === i) l.ok++; if (o.openD === i) l.od++; if (o.clutch === i) l.clutch++;
    l.rsum += roundRating(o.ecoK[i]!, o.ecoDmg[i]!, lived, !!o.kast[i], k, o.swing[i]!);
    const money = Math.min(MAX_MONEY, f.g.money + o.award[i]! + teamReward(won, sd, o.how, o.plant !== null, s.loss[t], lived) + (sd === 'CT' ? 50 * deadT : 0));
    s.econ[f.p.id] = lived ? { ...o.gear[i]!, money } : freshGear(sd, money);
  });
  s.loss[winner] = Math.max(0, s.loss[winner] - 1); s.loss[other(winner)] = Math.min(4, s.loss[other(winner)] + 1);
  s.score[winner]++; s.half.at(-1)![winner]++;
  const target = s.score[winner], rival = s.score[other(winner)];
  if (target >= 13 && target - rival >= 2 && (rival < 12 || (target - 12) % 3 === 1)) s.winner = winner;
  const tt: Tactic = o.route === null ? tacs[tT]! : { kind: tacs[tT]!.kind as 'rush' | 'exec', route: o.route };
  const res: RoundResult = { n, winner, winnerSide: o.winner, how: o.how, side0, duration: o.duration, plant: o.plant, buys: [buys[0]!, buys[1]!], tactic: { T: tt, CT: tacs[other(tT)]! }, events: o.events, load };
  s.rounds.push(res);
  // o dinheiro do próximo período já aparece na tela entre os rounds
  if (s.winner === null && opensHalf(n + 1)) openHalf(s, n + 1);
  return opts?.replay ? { ...res, replay: { ids: fs.map((f) => f.p.id), frames: o.frames } } : res;
}
const halfIndex = (n: number): number => (n <= 24 ? (n > 12 ? 1 : 0) : 2 + Math.floor((n - 25) / 3));
export function finishMap(s: MapState): MapState { while (s.winner === null) playRound(s); return s; }
/** Um código por round: letra maiúscula = time 0 venceu. E = eliminação, B = bomba, D = desarme, X = tempo. */
const HOW = { elim: 'e', bomb: 'b', defuse: 'd', time: 'x' } as const;
const histOf = (s: MapState): string => (s.start0 === 'T' ? 'T' : 'C') + s.rounds.map((r) => (r.winner === 0 ? HOW[r.how].toUpperCase() : HOW[r.how])).join('');
export interface HistRound { n: number; winner: 0 | 1; side: 'T' | 'CT'; how: 'elim' | 'bomb' | 'defuse' | 'time' }
/** Lê o histórico guardado. Lado de quem venceu: troca no 13º e, na prorrogação, a cada três rounds. */
export function readHist(h: string): HistRound[] {
  const name = { e: 'elim', b: 'bomb', d: 'defuse', x: 'time' } as const;
  return [...h.slice(1)].map((c, i) => {
    const how = name[c.toLowerCase() as keyof typeof name], winner = c === c.toUpperCase() ? 0 as const : 1 as const;
    return { n: i + 1, winner, how, side: how === 'bomb' ? 'T' as const : how === 'elim' ? sideAt(h, i, winner) : 'CT' as const };
  });
}
const sideAt = (h: string, i: number, team: 0 | 1): 'T' | 'CT' => { const flip = i < 24 ? i >= 12 : Math.floor((i - 24 + 3) / 6) % 2 === 0; return (h[0] === 'T') !== flip === (team === 0) ? 'T' : 'CT'; };
export function toResult(s: MapState, pick: 0 | 1 | null): MapResult {
  if (s.winner === null) throw new Error('mapa ainda em andamento');
  return { map: s.map, score: [s.score[0], s.score[1]], winner: s.winner, stats: Object.fromEntries(Object.entries(s.stats).map(([k, v]) => [k, { ...v }])), pick, hist: histOf(s), five: [s.teams[0].players.map((p) => p.id), s.teams[1].players.map((p) => p.id)] };
}

const force = (t: MatchTeam): number => { let x = 0; for (const p of t.players) x += p.ovr * p.cond; return x / Math.max(1, t.players.length) + teamEdge(t); };
/** Chance de um mapa sem simular. Inclinação ajustada contra o simulador. */
export const PREDICT = { slope: 0.168 };
export function predict(a: MatchTeam, b: MatchTeam): number { return 1 / (1 + Math.exp(-PREDICT.slope * (force(a) - force(b)))); }

function copy(s: MapState, rng: number[]): MapState {
  return { ...s, rng, score: [...s.score], half: s.half.map((h) => [...h] as [number, number]), rounds: s.rounds.slice(-6), loss: [...s.loss], econ: { ...s.econ }, stats: Object.fromEntries(Object.keys(s.stats).map((k) => [k, emptyLine()])), pauses: [...s.pauses], boost: [...s.boost] };
}
/** Sementes iguais para todas as ordens do mesmo round: a comparação entre táticas fica menos ruidosa. */
export function forecast(s: MapState, team: 0 | 1, o: Orders): number {
  if (s.winner !== null) return s.winner === team ? 1 : 0;
  const N = 48; let w = 0; const seed = (s.rng[0]! ^ (s.rng[1]! << 1)) >>> 0;
  for (let i = 0; i < N; i++) { const c = copy(s, Rng.fromSeed(seed + i * 7919).s), r = playRound(c, team === 0 ? [o, undefined] : [undefined, o], { user: team }); if (r.winner === team) w++; }
  return (w + 2) / (N + 4);
}

