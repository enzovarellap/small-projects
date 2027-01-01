import type { Series } from '../core/types';
import type { Stage } from './state';

export interface Row { team: number; w: number; l: number; status: 'in' | 'out' | 'through' }

/** Ordem de prioridade do livro de regras da Valve para grupos de seis, por posição no grupo. */
const SIX = ['162534', '162435', '152634', '152436', '142635', '142536', '162345', '152346', '132645', '132546', '142356', '132456', '123645', '123546', '123456'];

/** Tabela da fase, melhor primeiro: vitórias, derrotas, Buchholz, seed. */
export function table(stage: Stage, series: Series[]): Row[] {
  const limit = stage.kind === 'swiss' ? 3 : 2;
  const rec = new Map(stage.seeds.map((t) => [t, { w: 0, l: 0, opps: [] as number[] }]));
  for (const s of series) {
    if (s.stage !== stage.label || s.winner === undefined) continue;
    const loser = s.winner === s.a ? s.b : s.a, W = rec.get(s.winner), L = rec.get(loser);
    if (!W || !L) continue;
    W.w++; W.opps.push(loser); L.l++; L.opps.push(s.winner);
  }
  const rows = stage.seeds.map((team, seed) => {
    const r = rec.get(team)!;
    const buch = r.opps.reduce((sum, o) => sum + rec.get(o)!.w - rec.get(o)!.l, 0);
    const status: Row['status'] = r.w >= limit ? 'through' : r.l >= limit ? 'out' : 'in';
    return { team, w: r.w, l: r.l, status, buch, seed };
  });
  rows.sort((a, b) => b.w - a.w || a.l - b.l || b.buch - a.buch || a.seed - b.seed);
  return rows.map(({ team, w, l, status }) => ({ team, w, l, status }));
}

/** Melhor contra pior, sem repetir confronto. null = impossível sem repetir. */
function pairUp(group: number[], met: (a: number, b: number) => boolean): [number, number][] | null {
  if (!group.length) return [];
  if (group.length === 6) {
    for (const row of SIX) {
      const pairs = [0, 2, 4].map((i): [number, number] => [group[+row[i]! - 1]!, group[+row[i + 1]! - 1]!]);
      if (pairs.every(([a, b]) => !met(a, b))) return pairs;
    }
    return null;
  }
  const [top, ...rest] = group;
  for (let i = rest.length - 1; i >= 0; i--) {
    if (met(top!, rest[i]!)) continue;
    const tail = pairUp(rest.filter((_, j) => j !== i), met);
    if (tail) return [[top!, rest[i]!], ...tail];
  }
  return null;
}

/** Confrontos da próxima rodada: mesma campanha joga entre si. */
export function swissPairs(stage: Stage, series: Series[]): { a: number; b: number; decisive: boolean }[] {
  const mine = series.filter((s) => s.stage === stage.label);
  if (!mine.length) return stage.seeds.slice(0, 8).map((a, i) => ({ a, b: stage.seeds[i + 8]!, decisive: false }));
  const played = new Set(mine.flatMap((s) => [`${s.a}-${s.b}`, `${s.b}-${s.a}`]));
  const alive = table(stage, series).filter((r) => r.status === 'in');
  const out: { a: number; b: number; decisive: boolean }[] = [];
  for (const wins of [2, 1, 0]) {
    const rows = alive.filter((r) => r.w === wins);
    if (!rows.length) continue;
    const ids = rows.map((r) => r.team);
    const pairs = pairUp(ids, (a, b) => played.has(`${a}-${b}`)) ?? pairUp(ids, () => false)!;
    for (const [a, b] of pairs) out.push({ a, b, decisive: wins === 2 || rows[0]!.l === 2 });
  }
  return out;
}
