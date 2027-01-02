/** Metas da diretoria: três por metade do ano, a primeira firme. */
import { academyOf, addNews, clamp, round2, rosterOf } from '../club/base';
import { monthlyBudget } from '../club/finance';
import { usd } from '../core/money';
import type { EventTier, GameEvent, Goal, Rng, World } from '../core/types';
import { tierLabel } from '../season';
import { QUOTA } from '../season/invite';
import { addXp, TRUST0 } from './tree';
import { halfFor, type Half } from './when';

const MIN_MAPS = 10, STAR = 1.1;
const since = (w: World): number => +(w.flags['ca:since'] ?? w.day);
/** Quem chega à academy no meio do semestre também conta. Titular rebaixado e promovido de novo, não. */
export function trackKids(w: World): void {
  const has = new Set(kidsOf(w)), old = new Set(String(w.flags['ca:old'] ?? '').split(',').map(Number)), add = academyOf(w, w.userTeam).filter((p) => !has.has(p.id) && !old.has(p.id));
  if (add.length) w.flags['ca:kids'] = [...has, ...add.map((p) => p.id)].join(',');
}
const kidsOf = (w: World): number[] => String(w.flags['ca:kids'] ?? '').split(',').filter(Boolean).map(Number);
/** Posição em que o time saiu do evento. */
const posIn = (e: GameEvent, team: number): number => { let pos = 1; for (const p of e.placing) { if (p.teams.includes(team)) return pos; pos += p.teams.length; } return 99; };
const ended = (w: World, tier: string): GameEvent[] => w.events.filter((e) => e.status === 'done' && e.cal.tier === tier && e.end >= since(w) && e.teams.includes(w.userTeam));

/** Medida de hoje. Chaves com ":" levam o nível do torneio. */
export function measure(w: World, key: string): number {
  const me = w.userTeam, [k, tier = ''] = key.split(':');
  switch (k) {
    case 'rank': return w.teams[me]!.rank;
    case 'cash': return w.teams[me]!.money;
    case 'wins': { let n = 0; for (const e of w.events) if (e.end >= since(w)) for (const s of e.series) if (s.winner === me && s.day >= since(w)) n++; return n; }
    case 'top8': return ended(w, tier).filter((e) => posIn(e, me) <= 8).length;
    case 'top4': return ended(w, tier).filter((e) => posIn(e, me) <= 4).length;
    case 'win': return ended(w, tier).filter((e) => e.champion === me).length;
    case 'major': return w.events.filter((e) => e.cal.tier === 'Major' && e.status !== 'next' && e.end >= since(w) && e.teams.includes(me)).length;
    case 'kid': return kidsOf(w).filter((id) => { const p = w.players[id]; return p?.teamId === me && p.squad === 'main'; }).length;
    case 'stars': return [...rosterOf(w, me), ...academyOf(w, me)].filter((p) => p.season.maps >= MIN_MAPS && p.season.rsum / p.season.rounds >= STAR).length;
    default: return 0;
  }
}
/** Só fecham no último dia: o número pode voltar atrás. */
const late = (key: string): boolean => key === 'rank' || key === 'cash' || key === 'stars';
const met = (g: Goal): boolean => (g.key === 'rank' ? g.now <= g.target : g.now >= g.target);

/** Para a tela: barra de 0 a 100 e o número de hoje. */
export function goalView(g: Goal): { pct: number; now: string } {
  const pct = g.key === 'rank' ? (100 * g.target) / Math.max(1, g.now) : (100 * g.now) / Math.max(1, g.target);
  return { pct: g.status === 'done' || met(g) ? 100 : clamp(pct, 0, 97), now: g.key === 'rank' ? `Hoje: ${g.now}º` : g.key === 'cash' ? `Hoje: ${usd(g.now)}` : `${g.now} de ${g.target}` };
}

type Made = [key: string, target: number, text: string] | null;
/** Três metas para o time e o momento. Também guarda quem está na academy, para a meta de subir jogador. */
export function goalsFor(w: World, rng: Rng, h: Half = halfFor(w)): Goal[] {
  const t = w.teams[w.userTeam]!, r = t.rank, kids = academyOf(w, t.id);
  w.flags['ca:since'] = w.day; w.flags['ca:old'] = rosterOf(w, t.id).map((p) => p.id).join(','); w.flags['ca:kids'] = kids.map((p) => p.id).join(',');
  // Torneios que ainda dá para jogar inteiros. Em dezembro o calendário do ano seguinte não existe ainda: vale o padrão.
  const open = (tier: EventTier): number => { const next = w.events.filter((e) => e.status === 'next' && e.start >= w.day && e.end <= h.by); return next.length ? next.filter((e) => e.cal.tier === tier).length : tier === 'Major' ? 1 : tier === 'S' ? 8 : tier === 'A' ? 2 : 3; };
  const months = Math.max(1, Math.round((h.by - w.day) / 30)), tier: EventTier = r <= 16 ? 'S' : r <= 34 ? 'A' : 'B', label = tierLabel(tier);
  const art = h.key.endsWith('1') ? 'o semestre' : 'o ano';
  const rank = (): Made => { const to = r <= 12 ? r + 2 : r > 90 ? r - 1 : Math.round(r * 1.04); return ['rank', to, `Terminar ${art} entre os ${to} primeiros do ranking`]; };
  const wins = (): Made => { const ev = open(tier), to = Math.max(2, Math.round(ev * (r <= 4 ? 3 : r <= 16 ? 1.8 : r <= 60 ? 1.8 : 1))); return ev ? ['wins', to, `Vencer ${to} séries`] : null; };
  const top8 = (): Made => (open(tier) > 1 && r > 8 ? [`top8:${tier}`, 1, `Ficar entre os 8 melhores de um torneio ${label}`] : null);
  const top4 = (): Made => (open(tier) > 1 && r <= 34 ? [`top4:${tier}`, 1, `Ficar entre os 4 melhores de um torneio ${label}`] : null);
  const win = (): Made => (open(tier) > 1 && (r <= 4 || (r >= 17 && r <= 20) || (r >= 35 && r <= 50)) ? [`win:${tier}`, 1, `Vencer um torneio ${label}`] : null);
  // Vaga do Major é por região: a meta só aparece para quem está perto do corte.
  const near = Object.values(w.teams).filter((x) => x.region === t.region && x.rank < r).length / QUOTA[t.region];
  const major = (): Made => (open('Major') && near >= 0.65 && near <= 1.3 ? ['major', 1, 'Classificar para o Major'] : null);
  const deep = (): Made => (open('Major') && r <= 12 ? ['top8:Major', 1, 'Ficar entre os 8 melhores do Major'] : null);
  const cash = (): Made => { const net = monthlyBudget(w, t.id).net, to = t.money <= 0 ? 0 : round2(Math.max(0, t.money + net * months * (net > 0 ? 0.6 : 1.1))); return ['cash', to, to > 0 ? `Terminar ${art} com ${usd(to)} em caixa` : `Terminar ${art} com o caixa positivo`]; };
  const kid = (): Made => (kids.length ? ['kid', 1, 'Subir um jogador da academy para o time principal'] : null);
  const stars = (): Made => (r <= 5 ? ['stars', 2, 'Ter dois jogadores com rating acima de 1,10'] : ['stars', 1, 'Ter um jogador com rating acima de 1,10']);
  const out: Goal[] = [], add = (m: Made, firm: boolean, xp: number): void => { if (m && !out.some((g) => g.key === m[0])) out.push({ key: m[0], text: m[2], target: m[1], now: measure(w, m[0]), by: h.by, firm, xp, status: 'active' }); };
  add(r <= 60 ? rank() : wins() ?? rank(), true, 150);
  for (const f of rng.shuffle([top8, top4, win, major, deep, wins])) { if (out.length >= 2) break; add(f(), false, 110); }
  for (const f of rng.shuffle([cash, kid, stars, rank])) { if (out.length >= 3) break; add(f(), false, 80); }
  return out;
}
export function newHalf(w: World, rng: Rng): void {
  const h = halfFor(w); w.goals = goalsFor(w, rng, h);
  w.flags['ca:half'] = h.key; w.flags['ca:rank0'] = w.teams[w.userTeam]!.rank;
}

const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const close = (w: World, g: Goal): void => { g.status = 'done'; addXp(w, g.xp); addNews(w, 'club', `Meta cumprida: ${low(g.text)}.`, w.userTeam); };
/** Mede todo dia. Meta de contagem fecha na hora. Depois do limite o número fica como estava na véspera. */
export function trackGoals(w: World): void {
  for (const g of w.goals) if (g.status === 'active' && w.day <= g.by) { g.now = measure(w, g.key); if (!late(g.key) && met(g)) close(w, g); }
}
/** Fecha a metade: o que sobrou vira cumprido ou não, e a confiança muda. Devolve a variação. */
export function settleGoals(w: World): number {
  let d = 0;
  for (const g of w.goals) {
    if (g.status === 'active') { if (met(g)) close(w, g); else { g.status = 'failed'; addNews(w, 'club', `Meta não cumprida: ${low(g.text)}.`, w.userTeam); } }
    d += g.status === 'done' ? (g.firm ? 10 : 5) : g.firm ? -15 : -3;
  }
  const r = w.teams[w.userTeam]!.rank, r0 = +(w.flags['ca:rank0'] ?? r);
  d += clamp(((r0 - r) / Math.max(r0, r, 8)) * 16, -8, 8);
  const c = w.coach, was = c.trust;
  c.trust = Math.round(clamp(was + d - (was - TRUST0) * 0.1, 0, 100));
  w.flags['ca:set'] = w.flags['ca:half'] ?? '';
  return c.trust - was;
}
