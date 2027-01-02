/** Carreira do técnico: árvore, metas, emprego e fim de temporada. Tudo puro sobre o World. */
import { addNews } from '../club/base';
import type { EventTier, GameEvent, Rng, Series, World } from '../core/types';
import { newHalf, settleGoals, trackGoals, trackKids } from './goals';
import { offersFired, offersUp } from './jobs';
import { keepTop, seedTop } from './top';
import { addXp, emptyCoach, sumMods } from './tree';
import { halfOver, seasonDone, seasonYear, stint } from './when';

export { BRANCHES, buyNode, canBuy, emptyCoach, levelInfo, NODE, NODES, zeroMods, type Branch, type TreeNode } from './tree';
export { goalsFor, goalView } from './goals';
export { takeJob } from './jobs';
export { CAMPS, campDone, campMaps, campOf, keepLeaver, OFF_STEPS, offDeadline, offDone, offTick, persuade, persuadeChance, setCamp, type Camp, type Talk } from './off';
export { topPlayers, type TopRow } from './top';
export { seasonYear } from './when';

/** Mundo novo ou save antigo: preenche o que falta e não mexe no que já existe. Pode rodar sempre ao abrir. */
export function startCareer(w: World, rng: Rng): void {
  w.coach ??= emptyCoach(); w.goals ??= []; w.offers ??= []; w.books ??= [];
  w.coach.mods = sumMods(w.coach.nodes);
  seedTop(w);
  if (!w.coach.history.length) stint(w, seasonYear(w));
  if (!w.goals.length && !w.off) newHalf(w, rng);
}

const WIN: Record<EventTier, number> = { Major: 30, S: 24, A: 20, B: 18 }, TITLE: Record<EventTier, number> = { Major: 300, S: 150, A: 80, B: 50 };
const levelNews = (w: World, from: number): void => { const c = w.coach; if (c.level > from) addNews(w, 'club', `Você chegou ao nível ${c.level} e tem ${c.points} ${c.points === 1 ? 'ponto' : 'pontos'} para a árvore.`, w.userTeam); };
/** Depois de cada série do usuário, com s.winner preenchido. Tanto faz chamar antes ou depois de season.applySeries. */
export function careerSeries(w: World, ev: GameEvent, s: Series): void {
  const me = w.userTeam; if (s.winner === undefined || (s.a !== me && s.b !== me)) return;
  const c = w.coach, h = stint(w, ev.year), won = s.winner === me, t = w.teams[me]!, o = w.teams[s.a === me ? s.b : s.a]!, level = c.level;
  // Cada dobro de posição no ranking muda a conta em 25%.
  const hard = Math.max(0.6, Math.min(2, 1 + Math.log2(Math.max(1, t.rank) / Math.max(1, o.rank)) * 0.25));
  if (won) { c.w++; h.w++; } else { c.l++; h.l++; }
  h.to = t.rank; addXp(w, WIN[ev.cal.tier] * (won ? hard : 0.4));
  if (won && s.stage === 'Final') {
    c.titles++; h.titles++; addXp(w, TITLE[ev.cal.tier]);
    w.flags['ca:titles'] = [w.flags['ca:titles'], ev.cal.name].filter(Boolean).join('|');
  }
  levelNews(w, level);
}

const FIRE = 15, WARN = 32;
/** Por que o cargo foi perdido, para a tela. */
export const firedWhy = (w: World): 'divida' | 'metas' => (w.flags['ca:why'] === 'metas' ? 'metas' : 'divida');
/** No fim de cada dia, com w.day já virado e antes de offTick. Precisa rodar também no dia em que monthly demite. */
export function careerDay(w: World, rng: Rng): void {
  keepTop(w);
  const c = w.coach, level = c.level, key = String(w.flags['ca:half'] ?? ''), me = w.teams[w.userTeam]!;
  trackKids(w); trackGoals(w);
  if (key && w.flags['ca:set'] !== key && halfOver(w, key)) {
    const d = settleGoals(w), r = me.rank, r0 = +(w.flags['ca:rank0'] ?? r);
    if (c.trust < FIRE && !w.flags['ca:warn']) c.trust = FIRE + 3; // ninguém cai sem aviso
    if (c.trust < FIRE) { w.fired = true; w.flags['ca:why'] = 'metas'; addNews(w, 'club', `${me.name} encerra seu contrato: as metas não foram cumpridas.`, me.id); }
    else if (c.trust < WARN) { w.flags['ca:warn'] = 1; addNews(w, 'club', 'A diretoria avisa: mais um semestre assim e você perde o cargo.', me.id); }
    else delete w.flags['ca:warn'];
    if (!w.fired && (d >= 8 || (r <= r0 * 0.75 && r0 - r >= 3)) && rng.chance(0.75)) offersUp(w, rng);
  }
  levelNews(w, level);
  // A metade nova começa na hora em julho; em dezembro espera o fim das etapas.
  const waiting = !!w.off || (seasonDone(w) && w.flags['ca:off'] !== w.year);
  if (!w.fired && !waiting && w.flags['ca:set'] === w.flags['ca:half']) newHalf(w, rng);
  if (w.fired) { if (w.flags['ca:out'] !== w.day) { offersFired(w, rng); w.flags['ca:out'] = w.day; } }
  else w.offers = w.offers.filter((o) => o.until >= w.day && o.team !== w.userTeam && w.teams[o.team]);
}
