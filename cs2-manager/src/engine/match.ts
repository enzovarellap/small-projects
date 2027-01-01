import type { Buy, MapId, MapResult, MapState, MatchTeam, Orders, PlayerRound, RoundResult, Side, Tactic } from '../core/types';
import { Rng } from '../core/rng';
import { buyLabel, buyTeam, chooseBuy, MAX_MONEY, nextRound, openHalf, opensHalf, sideOf, teamReward, freshGear } from './economy';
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
function chooseTactic(s: MapState, team: 0 | 1, side: Side, buy: Buy, rng: Rng): Tactic {
  const n = nextRound(s), u = rng.next();
  if (side === 'T') return { kind: n === 1 || n === 13 ? (u < 0.35 ? 'rush' : u < 0.75 ? 'exec' : 'default') : buy === 'eco' ? (u < 0.45 ? 'rush' : u < 0.65 ? 'exec' : 'default') : u < 0.13 ? 'rush' : u < 0.48 ? 'exec' : 'default' };
  // repete o bomb que vem apanhando
  let a = 0, b = 0; for (const r of s.rounds.slice(-5)) if (r.plant && sideOf(s, team, r.n) === 'CT') { if (r.plant === 'A') a++; else b++; }
  const st = 0.08 + (buy === 'eco' ? 0.12 : 0), pa = st + Math.max(0, a - b) * 0.05, pb = st + Math.max(0, b - a) * 0.05;
  return { kind: u < pa ? 'stackA' : u < pa + pb ? 'stackB' : u < pa + pb + 0.13 ? 'aggro' : 'hold' };
}
const valid = (t: Tactic | undefined, side: Side): t is Tactic => !!t && (side === 'T') === (t.kind === 'rush' || t.kind === 'exec' || t.kind === 'default');

export function playRound(s: MapState, orders?: [Orders | undefined, Orders | undefined], opts?: { replay?: boolean }): RoundResult {
  if (s.winner !== null) throw new Error('mapa já terminou');
  const n = nextRound(s), rng = new Rng(s.rng), side0 = sideOf(s, 0, n), sides: [Side, Side] = [side0, side0 === 'T' ? 'CT' : 'T'];
  if (n > 1 && opensHalf(n) && s.half.length < halfIndex(n) + 1) openHalf(s, n);
  const buys: Buy[] = [], tacs: Tactic[] = [], load: Record<number, PlayerRound> = {}, fs: Fighter[] = [];
  for (const t of [0, 1] as const) {
    const auto = chooseBuy(s, t, rng.next()), want = orders?.[t]?.buy ?? auto, cs = buyTeam(s, t, want);
    buys.push(buyLabel(s, want, cs));
    const at = chooseTactic(s, t, sides[t], want, rng), o = orders?.[t]?.tactic; tacs.push(valid(o, sides[t]) ? o : at);
    for (const c of cs) { load[c.p.id] = c.g; fs.push({ p: c.p, g: c.g, edge: (s.teams[t].mapSkill - 50) * 0.04 + s.boost[t] }); }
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
export function toResult(s: MapState, pick: 0 | 1 | null): MapResult {
  if (s.winner === null) throw new Error('mapa ainda em andamento');
  return { map: s.map, score: [s.score[0], s.score[1]], winner: s.winner, stats: Object.fromEntries(Object.entries(s.stats).map(([k, v]) => [k, { ...v }])), pick };
}

const force = (t: MatchTeam): number => { let x = 0; for (const p of t.players) x += p.ovr * p.cond; return x / Math.max(1, t.players.length) + (t.mapSkill - 50) * 0.04; };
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
  for (let i = 0; i < N; i++) { const c = copy(s, Rng.fromSeed(seed + i * 7919).s), r = playRound(c, team === 0 ? [o, undefined] : [undefined, o]); if (r.winner === team) w++; }
  return (w + 2) / (N + 4);
}

