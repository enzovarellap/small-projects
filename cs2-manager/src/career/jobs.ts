/** Propostas de emprego e a troca de time. */
import { addNews, ensureFive, no, OK, type Res } from '../club/base';
import { toDay } from '../core/date';
import type { JobOffer, Rng, Team, World } from '../core/types';
import { newHalf } from './goals';
import { refit } from './off';
import { TRUST0 } from './tree';
import { seasonDone, seasonYear, stint } from './when';

const liveEvent = (w: World, team: number): string | undefined => w.events.find((e) => e.status === 'live' && e.teams.includes(team))?.cal.name;
const draw = (from: Team[], n: number, rng: Rng, weight: (t: Team) => number): Team[] => { const pool = [...from], out: Team[] = []; while (out.length < n && pool.length) { const t = rng.weighted(pool, weight); pool.splice(pool.indexOf(t), 1); out.push(t); } return out.sort((a, b) => a.rank - b.rank); };
const idle = (w: World): Team[] => Object.values(w.teams).filter((t) => t.id !== w.userTeam && !liveEvent(w, t.id));

/** Campanha acima do esperado: um ou dois times melhores ligam. */
export function offersUp(w: World, rng: Rng): void {
  const r = w.teams[w.userTeam]!.rank, r0 = +(w.flags['ca:rank0'] ?? r), pool = idle(w).filter((t) => t.rank >= r * 0.35 && t.rank <= r * 0.85);
  const why = r < r0 ? `Viu seu time sair do ${r0}º para o ${r}º lugar` : 'Gostou de como você cumpriu as metas';
  const until = seasonDone(w) ? toDay(`${w.year + 1}-01-05`) : w.day + 21;
  w.offers = draw(pool, rng.int(1, 2), rng, (t) => t.rank).map((t): JobOffer => ({ team: t.id, until, why }));
  if (w.offers.length) addNews(w, 'club', `${w.offers.map((o) => w.teams[o.team]!.name).join(' e ')} ${w.offers.length > 1 ? 'querem' : 'quer'} você como técnico.`, w.userTeam);
}
/** Demitido: de um a três times mais fracos chamam. */
export function offersFired(w: World, rng: Rng): void {
  const r = w.teams[w.userTeam]!.rank, all = idle(w), worse = all.filter((t) => t.rank > r).sort((a, b) => a.rank - b.rank);
  let pool = worse.filter((t) => t.rank >= r * 1.15 + 3 && t.rank <= r * 2.2 + 20);
  if (!pool.length) pool = worse.slice(0, 10);
  if (!pool.length) pool = all.sort((a, b) => b.rank - a.rank).slice(0, 10);
  w.offers = draw(pool, rng.int(1, 3), rng, () => 1).map((t): JobOffer => ({ team: t.id, until: w.day + 30, why: 'Está sem técnico e topa recomeçar com você' }));
}

/** Aceita a proposta e muda de time. O antigo passa a ser tocado pelo jogo. */
export function takeJob(w: World, teamId: number, rng: Rng): Res {
  const to = w.teams[teamId], old = w.teams[w.userTeam]!;
  if (!to || to.id === old.id) return no('Time não encontrado');
  if (!w.offers.some((o) => o.team === teamId)) return no('Esse time não fez proposta');
  if (w.live) return no('Termine a partida antes de mudar de time');
  // Demitido não espera: o dia não anda até ele escolher.
  const here = w.fired ? undefined : liveEvent(w, old.id), there = liveEvent(w, to.id);
  if (here) return no(`${old.name} ainda joga ${here}`);
  if (there) return no(`${to.name} ainda joga ${there}`);
  const sy = seasonYear(w), last = w.coach.history.at(-1);
  if (last && last.team === old.name) last.to = old.rank;

  w.userTeam = to.id; w.fired = false; w.ledger = []; w.decisions = []; w.offers = [];
  for (const p of Object.values(w.players)) if (p.teamId === old.id || p.teamId === to.id) { delete p.bench; delete p.focus; delete w.flags[`in${p.id}`]; }
  old.money = Math.max(old.money, 30e3); to.money = Math.max(to.money, 30e3);
  for (const k of ['redMonths', 'rest', 'ca:why', 'ca:warn']) delete w.flags[k];
  ensureFive(w, old.id, rng); ensureFive(w, to.id, rng);
  if (w.scout) { w.scout.targets = []; w.scout.used = 0; delete w.scout.search; }
  w.coach.trust = TRUST0; stint(w, sy); newHalf(w, rng); refit(w);
  addNews(w, 'club', `${to.name} contrata ${w.manager}, que deixa ${old.name}.`, to.id);
  return OK;
}
