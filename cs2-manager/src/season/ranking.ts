import type { EventTier, GameEvent, World } from '../core/types';

const LIFE = 365;
const TIER_PTS: Record<EventTier, number> = { Major: 500, S: 300, A: 90, B: 45 };

/** Os pontos iniciais viram um resultado comum, para caducar junto com os outros. */
export function ensureBase(w: World): void {
  // Uma vez só: sem a marca, time parado um ano ganhava de novo os pontos que tinham caducado.
  if (w.flags.base) return; w.flags.base = 1;
  for (const t of Object.values(w.teams)) if (!t.results.length && t.points > 0) t.results.push({ day: w.day, pts: t.points });
}

/** Colocação × peso do evento × força de quem o time venceu. */
export function awardPoints(ev: GameEvent, w: World, day: number): void {
  ensureBase(w);
  const strength = (id: number) => Math.exp(-((w.teams[id]?.rank || 200) - 1) / 40);
  let pos = 1;
  for (const p of ev.placing) {
    for (const id of p.teams) {
      const beaten = ev.series.filter((s) => s.winner === id).map((s) => strength(s.a === id ? s.b : s.a));
      // Só aparecer não pontua: sem isso, org fraca com vaga certa sobe por presença.
      if (!beaten.length || ((ev.cal.tier === 'A' || ev.cal.tier === 'B') && pos > 8)) continue;
      const opp = beaten.reduce((x, y) => x + y, 0) / beaten.length;
      w.teams[id]?.results.push({ day, pts: Math.round((TIER_PTS[ev.cal.tier] / pos) * (0.5 + 0.7 * opp) * 10) / 10 });
    }
    pos += p.teams.length;
  }
}

/** Um pouco de peso para a força do elenco: separa quem não pontuou no ano. */
function squadPts(w: World): Record<number, number> {
  const by: Record<number, number[]> = {};
  for (const p of Object.values(w.players)) if (p.teamId !== null && p.squad === 'main') (by[p.teamId] ??= []).push(p.ovr);
  return Object.fromEntries(Object.entries(by).map(([id, v]) => { const five = v.sort((a, b) => b - a).slice(0, 5); return [id, Math.max(0, five.reduce((a, b) => a + b, 0) / five.length - 50) * 0.5]; }));
}
export function updateRanking(w: World): void {
  ensureBase(w); const squad = squadPts(w);
  const rows = Object.values(w.teams).map((t) => {
    t.results = t.results.filter((r) => w.day - r.day < LIFE);
    return { t, raw: (squad[t.id] ?? 0) + t.results.reduce((sum, r) => sum + r.pts * Math.min(1, 1 - (w.day - r.day) / LIFE), 0) };
  });
  rows.sort((a, b) => b.raw - a.raw || (a.t.rank || 1e9) - (b.t.rank || 1e9) || a.t.id - b.t.id);
  const top = rows[0]?.raw || 1;
  rows.forEach(({ t, raw }, i) => { t.prevRank = t.rank || i + 1; t.rank = i + 1; t.points = Math.round((1000 * raw) / top); });
}
