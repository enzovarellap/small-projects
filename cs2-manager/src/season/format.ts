import type { GameEvent, Rng, Series, World } from '../core/types';
import { invite } from './invite';
import { awardPoints } from './ranking';
import { stateOf, type EventState, type Stage } from './state';
import { swissPairs, table, type Row } from './swiss';

const KO_LABEL: Record<number, string> = { 32: '16 avos', 16: 'Oitavas', 8: 'Quartas', 4: 'Semifinal', 2: 'Final' };
const KO_ORDER = [32, 16, 8, 4, 2].map((n) => KO_LABEL[n]!);
/** Total de rodadas; cada uma ocupa um dia. */
const ROUNDS = { single8: 3, single32: 5, swiss16: 8, groups16: 6, major32: 18 } as const;

/** Uma rodada por dia. As três últimas fecham o evento em dias seguidos; o resto se espalha antes, com folga se couber. */
function schedule(from: number, end: number, rounds: number): number[] {
  const first = Math.min(from, end - rounds + 1);
  const spread = (n: number, a: number, b: number) => Array.from({ length: n }, (_, i) => (n === 1 ? a : a + Math.round((i * (b - a)) / (n - 1))));
  if (rounds <= 3) return spread(rounds, first, end);
  const n = rounds - 3;
  return [...spread(n, first, Math.max(first + n - 1, end - 4)), end - 2, end - 1, end];
}

/** 1, 8, 4, 5, 2, 7, 3, 6: os dois melhores só se cruzam na final. */
function bracketOrder(n: number): number[] {
  let order = [0];
  while (order.length < n) order = order.flatMap((s) => [s, order.length * 2 - 1 - s]);
  return order;
}

const elite = (ev: GameEvent): boolean => ev.cal.tier === 'S' || ev.cal.tier === 'Major';

function add(ev: GameEvent, w: World, stage: string, round: number, bo: Series['bo'], a: number, b: number): void {
  const st = ev.st as unknown as EventState;
  ev.series.push({ id: w.nextId++, eventId: ev.id, day: st.days[st.step]!, stage, round, bo, a, b, maps: [] });
}

/** `line` já na ordem da chave: vizinhos se enfrentam. */
function koRound(ev: GameEvent, w: World, line: number[]): void {
  const { ko } = ev.st as unknown as EventState;
  for (let i = 0; i < line.length; i += 2) {
    const [a, b] = [line[i]!, line[i + 1]!].sort((x, y) => ko.indexOf(x) - ko.indexOf(y));
    add(ev, w, KO_LABEL[line.length]!, 1, line.length === 2 && elite(ev) ? 5 : 3, a!, b!);
  }
}

function startKo(ev: GameEvent, w: World, seeds: number[], line = bracketOrder(seeds.length).map((i) => seeds[i]!)): void {
  (ev.st as unknown as EventState).ko = seeds;
  koRound(ev, w, line);
}

function swissRound(ev: GameEvent, w: World, stage: Stage): void {
  const round = 1 + Math.max(0, ...ev.series.filter((s) => s.stage === stage.label).map((s) => s.round));
  for (const p of swissPairs(stage, ev.series)) add(ev, w, stage.label, round, ev.cal.tier === 'S' || p.decisive ? 3 : 1, p.a, p.b);
}

function startSwiss(ev: GameEvent, w: World, label: string, seeds: number[]): void {
  const stage: Stage = { label, kind: 'swiss', seeds };
  (ev.st as unknown as EventState).stages.push(stage);
  swissRound(ev, w, stage);
}

export function startEvent(ev: GameEvent, w: World, rng: Rng): void {
  if (ev.status !== 'next') return;
  invite(ev, w, rng);
  const st: EventState = { pool: [...w.pool.active], days: schedule(Math.max(ev.start, w.day), ev.end, ROUNDS[ev.cal.format]), step: 0, stages: [], ko: [] };
  ev.st = st as unknown as Record<string, unknown>;
  ev.status = 'live';
  const t = ev.teams;
  switch (ev.cal.format) {
    case 'single8': case 'single32': startKo(ev, w, [...t]); break;
    case 'swiss16': startSwiss(ev, w, 'Suíço', [...t]); break;
    case 'major32': startSwiss(ev, w, 'Fase 1', t.slice(16)); break;
    case 'groups16':
      for (let g = 0; g < 4; g++) {
        const seeds = [g, 7 - g, 8 + g, 15 - g].map((i) => t[i]!);
        const label = `Grupo ${'ABCD'[g]}`;
        st.stages.push({ label, kind: 'groups', seeds });
        add(ev, w, label, 1, 3, seeds[0]!, seeds[3]!);
        add(ev, w, label, 1, 3, seeds[1]!, seeds[2]!);
      }
  }
}

export const dueSeries = (ev: GameEvent, day: number): Series[] =>
  ev.status === 'live' ? ev.series.filter((s) => s.winner === undefined && s.day <= day) : [];

const loserOf = (s: Series): number => (s.winner === s.a ? s.b : s.a);
const through = (rows: Row[]): number[] => rows.filter((r) => r.status === 'through').map((r) => r.team);

export function applySeries(ev: GameEvent, s: Series, w: World, _rng: Rng): { finished: boolean } {
  if (ev.status !== 'live') return { finished: ev.status === 'done' };
  if (s.winner === undefined || ev.series.some((x) => x.winner === undefined)) return { finished: false };
  const st = ev.st as unknown as EventState;
  const last = ev.series.at(-1)!;
  if (last.stage === 'Final') { finish(ev, w, last); return { finished: true }; }
  st.step++;

  if (st.ko.length) {
    koRound(ev, w, ev.series.filter((x) => x.stage === last.stage).map((x) => x.winner!));
    return { finished: false };
  }
  if (ev.cal.format === 'groups16') { groupStep(ev, w, st, last.round); return { finished: false }; }

  const stage = st.stages.at(-1)!, rows = table(stage, ev.series);
  if (rows.some((r) => r.status === 'in')) swissRound(ev, w, stage);
  else if (stage.label === 'Fase 1') startSwiss(ev, w, 'Fase 2', [...ev.teams.slice(8, 16), ...through(rows)]);
  else if (stage.label === 'Fase 2') startSwiss(ev, w, 'Fase 3', [...ev.teams.slice(0, 8), ...through(rows)]);
  else startKo(ev, w, through(rows));
  return { finished: false };
}

/** Dupla eliminação de quatro: abertura, vencedores e perdedores, decisivo. */
function groupStep(ev: GameEvent, w: World, st: EventState, round: number): void {
  if (round < 3) {
    for (const g of st.stages) {
      const [x, y] = ev.series.filter((s) => s.stage === g.label && s.round === round) as [Series, Series];
      if (round === 1) { add(ev, w, g.label, 2, 3, x.winner!, y.winner!); add(ev, w, g.label, 2, 3, loserOf(x), loserOf(y)); }
      else add(ev, w, g.label, 3, 3, loserOf(x), y.winner!);
    }
    return;
  }
  const [a, b, c, d] = st.stages.map((g) => through(table(g, ev.series))) as [number[], number[], number[], number[]];
  // Times do mesmo grupo ficam em lados opostos da chave.
  startKo(ev, w, [a, b, c, d].flatMap((g) => g[0]!).concat([a, b, c, d].map((g) => g[1]!)), [a[0]!, b[1]!, c[0]!, d[1]!, b[0]!, a[1]!, d[0]!, c[1]!]);
}

// ---------- fim do evento ----------
/** Parte do prêmio por time, conforme a posição; o total é normalizado. */
const share = (pos: number): number => (pos === 1 ? 40 : pos === 2 ? 16 : pos <= 4 ? 8 : pos <= 8 ? 4 : pos <= 16 ? 1.5 : pos <= 24 ? 0.75 : 0.4);

function finish(ev: GameEvent, w: World, final: Series): void {
  const st = ev.st as unknown as EventState;
  const tiers: number[][] = [[final.winner!], [loserOf(final)]];
  for (const label of [...KO_ORDER].reverse().slice(1)) tiers.push(ev.series.filter((s) => s.stage === label).map(loserOf));
  if (ev.cal.format === 'groups16') {
    const rows = st.stages.map((g) => table(g, ev.series));
    tiers.push(rows.map((r) => r[2]!.team), rows.map((r) => r[3]!.team));
  } else {
    for (const g of [...st.stages].reverse()) {
      const out = table(g, ev.series).filter((r) => r.status === 'out');
      for (const wins of [2, 1, 0]) tiers.push(out.filter((r) => r.w === wins).map((r) => r.team));
    }
  }
  const full = tiers.filter((t) => t.length);
  let pos = 1, sum = 0;
  const spots = full.map((teams) => { const from = pos; pos += teams.length; sum += share(from) * teams.length; return { teams, from, to: pos - 1 }; });
  ev.placing = spots.map(({ teams, from, to }) => ({
    place: from === to ? `${from}º` : `${from}º-${to}º`, teams, prize: Math.floor((ev.cal.prize * share(from)) / sum / 50) * 50,
  }));
  // O arredondamento sobra para o campeão, e a soma fecha com o prêmio anunciado.
  ev.placing[0]!.prize += ev.cal.prize - ev.placing.reduce((x, p) => x + p.prize * p.teams.length, 0);

  ev.status = 'done';
  ev.champion = final.winner!;
  const mvp = bestOf(ev, w, ev.champion);
  if (mvp !== undefined) { ev.mvp = mvp; medal(w, mvp, 'mvp'); }
  ev.evp = evps(ev, w, mvp); for (const id of ev.evp) medal(w, id, 'evp');
  delete ev.core;
  awardPoints(ev, w, final.day);
  w.teams[ev.champion]?.trophies.push({ day: final.day, event: ev.cal.name, tier: ev.cal.tier });
}

const medal = (w: World, id: number, k: 'mvp' | 'evp'): void => { const p = w.players[id]; if (p) (p.medals ??= { mvp: 0, evp: 0 })[k]++; };
/** Até cinco dos quatro melhores times, com rating 1,15 ou mais no torneio. */
function evps(ev: GameEvent, w: World, mvp?: number): number[] {
  const top = new Set(ev.placing.flatMap((p) => p.teams).slice(0, 4)), sum = new Map<number, { rounds: number; rsum: number }>();
  for (const s of ev.series) for (const m of s.maps) for (const [id, l] of Object.entries(m.stats)) { const x = sum.get(+id) ?? { rounds: 0, rsum: 0 }; x.rounds += l.rounds; x.rsum += l.rsum; sum.set(+id, x); }
  return [...sum].filter(([id, x]) => id !== mvp && x.rounds >= 60 && top.has(w.players[id]?.teamId ?? -1) && x.rsum / x.rounds >= 1.15).sort((a, b) => b[1].rsum / b[1].rounds - a[1].rsum / a[1].rounds || a[0] - b[0]).slice(0, 5).map(([id]) => id);
}
function bestOf(ev: GameEvent, w: World, team: number): number | undefined {
  const sum = new Map<number, { rounds: number; rsum: number }>();
  for (const s of ev.series) {
    if (s.a !== team && s.b !== team) continue;
    for (const m of s.maps) for (const [id, l] of Object.entries(m.stats)) {
      if (w.players[+id]?.teamId !== team) continue;
      const x = sum.get(+id) ?? { rounds: 0, rsum: 0 };
      sum.set(+id, { rounds: x.rounds + l.rounds, rsum: x.rsum + l.rsum });
    }
  }
  // Reserva que jogou pouco não leva.
  const most = Math.max(0, ...[...sum.values()].map((x) => x.rounds));
  const able = [...sum].filter(([, x]) => x.rounds > 0 && x.rounds * 2 >= most);
  able.sort(([i, x], [j, y]) => y.rsum / y.rounds - x.rsum / x.rounds || i - j);
  return able[0]?.[0];
}

// ---------- leitura para a tela ----------
export const standings = (ev: GameEvent): { stage: string; rows: Row[] }[] =>
  (stateOf(ev).stages ?? []).map((g) => ({ stage: g.label, rows: table(g, ev.series) }));

export const bracket = (ev: GameEvent): { round: string; series: Series[] }[] =>
  KO_ORDER.map((round) => ({ round, series: ev.series.filter((s) => s.stage === round) })).filter((r) => r.series.length);

export function nextSeriesOf(w: World, teamId: number): { ev: GameEvent; s: Series } | null {
  let best: { ev: GameEvent; s: Series } | null = null;
  for (const ev of w.events) {
    if (ev.status !== 'live') continue;
    for (const s of ev.series) if (s.winner === undefined && (s.a === teamId || s.b === teamId) && (!best || s.day < best.s.day)) best = { ev, s };
  }
  return best;
}
