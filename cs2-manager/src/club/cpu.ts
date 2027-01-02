import { usd } from '../core/money';
import type { Rng } from '../core/rng';
import { toIso } from '../core/date';
import type { Player, World } from '../core/types';
import { ageOn, valueOf } from '../players';
import { publicView } from '../scout/view';
import { academyOf, addNews, fillCpu, isLocked, pay, place, rosterOf, strength } from './base';
import { buildDecision } from './decisions';
import { restock } from './finance';

/** Janela forte: janeiro, junho, julho e dezembro. */
export const inWindow = (day: number): boolean => ['01', '06', '07', '12'].includes(toIso(day).slice(5, 7));
/** O que o clube enxerga: nível de hoje, mais o futuro de quem é jovem, menos a idade. */
const worth = (w: World, p: Player): number => { const a = ageOn(p, w.day); return p.ovr + (a < 23 ? 0.3 * Math.max(0, p.pot - p.ovr) : 0) - Math.max(0, a - 28) * 0.8; };
export function cpuMoves(w: World, rng: Rng): void {
  const hot = inWindow(w.day);
  for (let n = hot ? rng.int(2, 4) : rng.chance(0.45) ? 1 : 0; n > 0; n--) deal(w, rng);
  for (const t of Object.values(w.teams)) {
    if (t.id === w.userTeam) continue;
    fillCpu(w, t, rng);
    if (isLocked(w, t.id)) continue;
    const main = rosterOf(w, t.id), worst = main.at(-1)!, kids = academyOf(w, t.id);
    for (const k of kids) if (ageOn(k, w.day) > 21 && k.ovr <= worst.ovr) place(w, k, null, 'free');
    const k = kids.find((x) => x.teamId === t.id && x.ovr > worst.ovr - 5 && worth(w, x) > worth(w, worst) && (x.role === worst.role || (worst.role !== 'AWP' && worst.role !== 'IGL')));
    if (k && rng.chance(0.15)) {
      place(w, k, t.id, 'main', 730); place(w, worst, null, 'free');
      if (t.rank <= 30) addNews(w, 'transfer', `${t.name} sobe ${k.nick} da academy no lugar de ${worst.nick}.`, t.id);
    } else if (main.length > 6) place(w, worst, null, 'free');
  }
  restock(w, rng);
  if (rng.chance(hot ? 0.12 : 0.03) && !w.decisions.some((d) => d.data.kind === 'offer')) { const d = buildDecision(w, 'offer', rng); if (d) w.decisions.push(d); }
}

function deal(w: World, rng: Rng): void {
  const buyers = Object.values(w.teams).filter((t) => t.id !== w.userTeam && !isLocked(w, t.id)); if (!buyers.length) return;
  const t = rng.weighted(buyers, (x) => 1 / Math.sqrt(x.rank)), main = rosterOf(w, t.id), out = main[Math.min(4, main.length - 1)], level = strength(w, t.id);
  if (!out) return;
  const cost = (p: Player): number => (p.teamId === null ? 0 : Math.round((valueOf(p, w.day) * 1.25) / 1000) * 1000), fixed = out.role === 'AWP' || out.role === 'IGL';
  const pool = Object.values(w.players).filter((p) => worth(w, p) > worth(w, out) + 0.5 && p.ovr > out.ovr - 5 && p.ovr <= out.ovr + 9 && p.squad !== 'academy' && p.teamId !== w.userTeam && p.teamId !== t.id
    && (fixed ? p.role === out.role : p.role !== 'AWP' && p.role !== 'IGL') && ageOn(p, w.day) < 33 && cost(p) <= t.money * 0.6 && (p.teamId === null || (!isLocked(w, p.teamId) && strength(w, p.teamId) < level + 1)));
  if (!pool.length) return;
  const p = rng.weighted(pool, (x) => (x.role === out.role ? 3 : 1) * (worth(w, x) - worth(w, out)) * (x.teamId === null ? 2 : 1)), from = p.teamId === null ? undefined : w.teams[p.teamId]!, price = cost(p);
  // A notícia sai pelo valor público, arredondado: o preço real entrega o teto.
  const seen = valueOf(publicView(w, p), w.day) * 1.25, step = seen >= 1e6 ? 1e5 : seen >= 1e5 ? 5e4 : 1e4, about = Math.max(step, Math.round(seen / step) * step);
  place(w, p, t.id, 'main', rng.int(1, 3) * 365); p.morale = Math.max(p.morale, 70);
  const loud = t.rank <= 30 || p.ovr >= 78;
  if (from) {
    pay(w, t.id, -price, ''); pay(w, from.id, price, '');
    // Quem sai entra na troca: os dois times seguem com cinco.
    place(w, out, from.id, 'main', rng.int(1, 2) * 365);
    if (loud) addNews(w, 'transfer', `${t.name} compra ${p.nick} de ${from.name} por cerca de ${usd(about)}. ${out.nick} vai na troca.`, t.id);
  } else { place(w, out, null, 'free'); if (loud) addNews(w, 'transfer', `${t.name} fecha com ${p.nick}. ${out.nick} fica livre.`, t.id); }
}
