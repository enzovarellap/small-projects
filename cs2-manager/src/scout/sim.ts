/** Só para os testes: mundo pequeno e um jogador automático. */
import { toDay, toIso } from '../core/date';
import { Rng } from '../core/rng';
import type { Player, World } from '../core/types';
import { academyOf, cpuMoves, createOrg, demote, MAX_ACADEMY, MAX_MAIN, monthly, monthlyBudget, promote, releasePlayer, rosterOf, setupTeams } from '../club';
import { ageOn, dailyTick, teamOvr } from '../players';
import { addTarget, askOf, dropTarget, emptyScout, hoursLeft, knowOf, listTargets, odds, offer, ovrView, potView, scoutMonday, startSearch, togglePlan } from './index';

export const DAY = toDay('2027-01-04');
export function world(user: number | 'new' = 'new', seed = 1): World {
  const rng = Rng.fromSeed(seed);
  const w = { v: 2, seed, rng: rng.s, day: DAY, year: 2027, nextId: 1, manager: 'x', userTeam: 0, teams: {}, players: {}, events: [], pool: { active: [], reserve: [], nextChange: 99999, log: [] }, decisions: [], news: [], ledger: [], flags: {}, fired: false, scout: emptyScout(), goals: [], offers: [], books: [] } as unknown as World;
  setupTeams(w, rng, DAY);
  w.userTeam = user === 'new' ? createOrg(w, 'Nova', 'NOVA', '#ff8800', 'americas', 150e3, rng) : Object.values(w.teams).find((t) => t.rank === user)!.id;
  return w;
}
export const me = (w: World) => w.teams[w.userTeam]!;
const m2 = (r: { lo: number; hi: number }): number => (r.lo + r.hi) / 2;
/** Vale a pena? Só usa o que a tela mostra. */
function worth(w: World, p: Player): number {
  const v = potView(w, p), now = m2(ovrView(w, p)), age = ageOn(p, w.day), main = rosterOf(w, w.userTeam), fifth = main[4]?.ovr ?? 50, a = askOf(w, p);
  if (a.fee + a.wage * 3 > me(w).money * 0.6 || (monthlyBudget(w, w.userTeam).net - a.wage * 1.2) * 18 + me(w).money - a.fee < 0) return -99;
  const kid = age <= 20 && now < fifth;
  if (kid) return academyOf(w, w.userTeam).length < MAX_ACADEMY ? (m2(v) - Math.max(74, fifth + 3)) * 0.8 : -99;
  const same = main.find((x) => x.role === p.role); return p.role === 'AWP' || p.role === 'IGL' ? (same ? now - same.ovr : 9) : now - fifth;
}
export function autoWeek(w: World): void {
  for (const t of [...w.scout.targets]) if (!t.offer && worth(w, w.players[t.id]!) <= 0) dropTarget(w, t.id);
  const L = listTargets(w, { kind: 'caixa' }).map((p) => ({ p, v: worth(w, p) })).filter((x) => x.v > 1).sort((a, b) => b.v - a.v);
  for (const { p } of L) { if (w.scout.targets.length >= 4) break; addTarget(w, p.id); }
  if (!w.scout.search && me(w).money > 40e3) startSearch(w, 'americas');
  for (const t of w.scout.targets) {
    const p = w.players[t.id]!, want = knowOf(w, p) < 3 ? ['demo', 'talk', 'visit'] as const : ['visit', 'talk'] as const;
    for (const a of want) if (!t.plan.includes(a) && hoursLeft(w) > 0) togglePlan(w, t.id, a);
    const kid = ageOn(p, w.day) <= 20 && m2(ovrView(w, p)) < (rosterOf(w, w.userTeam)[4]?.ovr ?? 50), ask = askOf(w, p), terms = { wage: Math.round(ask.wage * 1.2), years: 2, promise: kid ? 'academy' : 'titular' } as const;
    if (!t.offer && (odds(w, t, terms).pct >= 50 || t.due !== undefined)) { if (!kid && rosterOf(w, w.userTeam).length >= MAX_MAIN) cut(w); offer(w, t.id, terms); }
  }
}
function cut(w: World): void { const x = rosterOf(w, w.userTeam).at(-1)!; if (!demote(w, x.id).ok) releasePlayer(w, x.id); }
export interface Log { signed: { id: number; promise: string; ovr: number; fee: number }[]; lost: number; refused: number; hours: number; offers: number; free: number[]; found: number; seenFound: number }
export function year(w: World, on: boolean, weeks = 52): Log {
  const rng = new Rng(w.rng), g: Log = { signed: [], lost: 0, refused: 0, hours: 0, offers: 0, free: [], found: 0, seenFound: 0 };
  for (let i = 0; i < weeks; i++) {
    if (on) autoWeek(w);
    for (let d = 0; d < 7; d++) { for (const p of Object.values(w.players)) { const t = p.teamId ? w.teams[p.teamId] : undefined; dailyTick(p, { training: t ? (p.squad === 'academy' ? t.facilities.academy : t.facilities.training) : 1, played: false, rest: false, day: w.day }, rng); } w.day++; if (toIso(w.day).endsWith('-01')) monthly(w, rng); }
    cpuMoves(w, rng); scoutMonday(w, rng);
    for (const r of w.scout.report) { if (r.text.includes('assinou com você')) { const p = w.players[r.player!]!; g.signed.push({ id: p.id, promise: p.squad, ovr: p.ovr, fee: 0 }); } if (/escolheu|levou/.test(r.text)) g.lost++; if (r.text.includes('recusou sua')) g.refused++; if (r.text.startsWith('Achado')) g.found++; }
    g.free.push(Object.values(w.players).filter((p) => p.squad === 'free').length);
    for (const k of academyOf(w, w.userTeam)) if (k.ovr > (rosterOf(w, w.userTeam)[4]?.ovr ?? 0)) { if (rosterOf(w, w.userTeam).length >= MAX_MAIN) cut(w); promote(w, k.id); }
  }
  return g;
}
export const five = (w: World): number => teamOvr([...rosterOf(w, w.userTeam), ...academyOf(w, w.userTeam)]);
