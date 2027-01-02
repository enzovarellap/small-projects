/** Melhores do ano. Player.season zera em julho e a estatística dos mapas some três semanas depois do torneio,
 *  então cada torneio do ano é somado uma vez, quando acaba, em flags['ca:top']. */
import { clamp } from '../club/base';
import type { EventTier, GameEvent, World } from '../core/types';
import { yearOf } from '../core/date';

/** mapas, rounds, soma de rating, peso, soma com peso, títulos, MVPs */
type Row = [number, number, number, number, number, number, number];
interface Tally { y: number; ev: string[]; p: Record<number, Row> }
const WEIGHT: Record<EventTier, number> = { Major: 1.3, S: 1, A: 0.5, B: 0.3 }, LEVEL: Record<EventTier, number> = { Major: 1.03, S: 1, A: 0.9, B: 0.82 };
const fix = (v: number): number => Math.round(v * 1000) / 1000;
const row = (t: Tally, id: number): Row => (t.p[id] ??= [0, 0, 0, 0, 0, 0, 0]);

function level(w: World): (team: number) => number {
  const by: Record<number, number[]> = {};
  for (const id in w.players) { const p = w.players[id]!; if (p.teamId !== null && p.squad === 'main') (by[p.teamId] ??= []).push(p.ovr); }
  return (t) => { const v = (by[t] ?? [70]).sort((a, b) => b - a).slice(0, 5); return v.reduce((a, b) => a + b, 0) / v.length; };
}
function harvest(w: World, t: Tally, e: GameEvent, ovr: (team: number) => number): void {
  const won = new Set<number>();
  for (const s of e.series) for (const m of s.maps) for (const k in m.stats) {
    const l = m.stats[k]!, p = w.players[+k]; if (!p || !l.rounds) continue;
    const a = ovr(s.a), b = ovr(s.b), opp = p.teamId === s.a ? b : p.teamId === s.b ? a : (a + b) / 2;
    const x = row(t, +k), wt = (WEIGHT[e.cal.tier] * l.rounds) / 22, adj = LEVEL[e.cal.tier] * (1 + clamp((opp - 82) * 0.006, -0.1, 0.06));
    x[0]++; x[1] += l.rounds; x[2] = fix(x[2] + l.rsum); x[3] = fix(x[3] + wt); x[4] = fix(x[4] + wt * adj * (l.rsum / l.rounds));
    if (e.champion !== undefined && p.teamId === e.champion) won.add(+k);
  }
  for (const id of won) row(t, id)[5]++;
  if (e.mvp !== undefined && t.p[e.mvp]) t.p[e.mvp]![6]++;
}
function read(w: World): Tally {
  const raw = w.flags['ca:top'], t = typeof raw === 'string' ? (JSON.parse(raw) as Tally) : null;
  return t && t.y === w.year ? t : { y: w.year, ev: [], p: {} };
}
/** Uma vez por dia: guarda o torneio que acabou. */
export function keepTop(w: World): void {
  const raw = w.flags['ca:top'], seen = typeof raw === 'string' ? raw : '';
  // Barato nos dias sem torneio acabando: só abre a conta se houver um que ainda não está nela.
  if (!w.events.some((e) => e.year === w.year && e.status === 'done' && !seen.includes(`"${e.id}"`))) return;
  const t = read(w), ovr = level(w);
  for (const e of w.events) if (e.year === w.year && e.status === 'done' && !t.ev.includes(e.id)) { harvest(w, t, e, ovr); t.ev.push(e.id); }
  w.flags['ca:top'] = JSON.stringify(t);
}
/** Save antigo no meio do ano: parte do que o jogador guardou, com peso médio, menos o torneio que ainda corre. */
export function seedTop(w: World): void {
  const done = w.events.filter((e) => e.year === w.year && e.status === 'done');
  if (w.flags['ca:top'] !== undefined || !done.length) return;
  const live: Tally = { y: w.year, ev: [], p: {} }, t: Tally = { y: w.year, ev: done.map((e) => e.id), p: {} }, ovr = level(w);
  for (const e of w.events) if (e.status === 'live') harvest(w, live, e, ovr);
  for (const p of Object.values(w.players)) {
    const h = p.history.find((x) => x.year === w.year && x.half === 1), hm = h?.maps ?? 0, off = live.p[p.id];
    const maps = p.season.maps + hm - (off?.[0] ?? 0), rounds = p.season.rounds + hm * 22 - (off?.[1] ?? 0), rsum = p.season.rsum + hm * 22 * (h?.rating ?? 0) - (off?.[2] ?? 0);
    if (maps > 0 && rounds > 0) t.p[p.id] = [maps, Math.round(rounds), fix(rsum), fix((rounds / 22) * 0.7), fix((rsum / 22) * 0.7 * (1 + clamp((p.ovr - 82) * 0.006, -0.15, 0.05))), 0, 0];
  }
  w.flags['ca:top'] = JSON.stringify(t);
}

export interface TopRow { id: number; nick: string; team: string; rating: number; maps: number; titles: number; /** nota que ordena a lista */ score: number }
function table(w: World, minShare: number): TopRow[] {
  const t = read(w), ovr = level(w);
  for (const e of w.events) if (e.year === w.year && e.status !== 'next' && !t.ev.includes(e.id)) harvest(w, t, e, ovr);
  const most = Math.max(0, ...Object.values(t.p).map((x) => x[0])), min = clamp(most * minShare, 3, 40), out: TopRow[] = [];
  for (const k in t.p) {
    const x = t.p[k]!, p = w.players[+k]; if (!p || x[0] < min) continue;
    // O 0,92 com peso 10 segura quem jogou pouco ou só torneio pequeno.
    out.push({ id: p.id, nick: p.nick, team: p.teamId === null ? 'Sem time' : w.teams[p.teamId]?.name ?? '', rating: Math.round((x[2] / x[1]) * 100) / 100, maps: x[0], titles: x[5], score: (x[4] + 9.2) / (x[3] + 10) + x[5] * 0.008 + x[6] * 0.02 });
  }
  return out.sort((a, b) => b.score - a.score || a.id - b.id);
}
/** Melhores do ano corrente, na mesma conta do prêmio. */
export const topPlayers = (w: World, n: number): TopRow[] => table(w, 0.35).slice(0, n);
/** Melhor até 20 anos em seu primeiro ano cheio. No primeiro ano do jogo, quem já era conhecido não conta: o histórico dele começa vazio. */
export function bestRookie(w: World): TopRow | undefined {
  const old = new Set(w.books.map((b) => b.rookie?.id));
  return table(w, 0.25).find((r) => { const p = w.players[r.id]!; return yearOf(w.day) - p.born <= 20 && (w.books.length > 0 || p.est || !p.real) && !old.has(r.id) && !p.history.some((h) => h.year < w.year && h.maps >= 15); });
}
