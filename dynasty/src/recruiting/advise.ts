import type { HelpLevel, Pos, Recruit, World } from '../core/types';
import { clamp, letter, money, MOTIVATION_LABEL } from '../core/util';
import { team as seed } from '../data/teams';
import { deps } from './deps';
import { pipelineLevel, prestigeFit, startingInfluence } from './interest';
import { dealbreakerOk, distance, isOpenSeason, isPreseason, needs, nilExpectedFor, planOf, rosterRoom, SCOUT_HOURS, state, talentStars, visitHours } from './rules';
import { bestMove, makeMove, rivalOf } from './status';
import { addToBoard, canAdd, canScout, canVisit, offerScholarship, removeFromBoard, scheduleVisit, scout, scoutView, setNil, visitWeeks } from './user';

export const helpOf = (w: World): HelpLevel => w.help ?? 'some';
/** A board this size is what a normal week of hours can really work. */
export const BOARD_GOAL = 20;
export type Chance = 'Good shot' | 'Toss-up' | 'Long shot';
export interface Target { r: Recruit; chance: Chance; why: string[]; score: number }

/** How far you trail the best other school for him. Negative when you lead. Null before anyone has talked to him. */
export function trailing(w: World, t: number, r: Recruit): number | null {
  let top = -1; for (const k in r.influence) if (+k !== t) top = Math.max(top, r.influence[k as unknown as number]!);
  return top < 0 ? null : top - (r.influence[t] ?? startingInfluence(w, t, r));
}
/** Measured over every school in simulated seasons: 5 ahead signs about two in three, within 10 about one in four, further back one in seven. */
export function chanceOf(w: World, t: number, r: Recruit): Chance { const g = trailing(w, t, r) ?? 0; return g <= -5 ? 'Good shot' : g <= 10 ? 'Toss-up' : 'Long shot'; }
const WORTH = [0, 8, 28, 50, 74, 95];
/** Who to chase. Never uses anything scouting has not shown you. */
export function targets(w: World, t: number, n = 12, pos?: Pos): Target[] {
  const need = needs(w, t), s = state(w, t), out: Target[] = [], per: Partial<Record<Pos, number>> = {};
  for (const id in w.recruiting.boards[t] ?? {}) { const p = w.recruiting.recruits[id]?.player.pos; if (p) per[p] = (per[p] ?? 0) + 1; }
  for (const id in w.recruiting.recruits) {
    const r = w.recruiting.recruits[id]!, p = r.player; if ((pos && p.pos !== pos) || need[p.pos] <= 0 || r.stage === 'committed' || (r.stage !== 'open' && !r.top.includes(t)) || planOf(w, t, r.id)) continue;
    const stars = talentStars(r), fit = prestigeFit(s.prestige, stars); if (fit < 0.5 || !dealbreakerOk(w, t, r) || canAdd(w, t, r.id)) continue;
    const view = scoutView(r), mid = view.ovr ?? (view.ovrRange[0] + view.ovrRange[1]) / 2, pipe = pipelineLevel(s, p), chance = chanceOf(w, t, r), known = view.gem === 1 ? 10 : view.gem === -1 ? -14 : 0;
    const score = (WORTH[stars]! * 0.75 + clamp((mid - 45) * 2.6, 0, 100) * 0.25 + known) * fit + Math.min(4, need[p.pos]) * 7 - (trailing(w, t, r) ?? 0) * 1.1 + pipe * 1.5; out.push({ r, chance, score, why: [] });
  }
  out.sort((a, b) => b.score - a.score || a.r.id - b.r.id); const pick: Target[] = [];
  // one spare per open place first, then up to double when that does not fill the list
  for (const room of [(k: Pos) => need[k] + 1, (k: Pos) => need[k] * 2 + 1]) for (const x of out) {
    if (pick.length >= n) break; const p = x.r.player, have = per[p.pos] ?? 0; if (x.why.length || (!pos && have >= room(p.pos))) continue; per[p.pos] = have + 1;
    const mi = Math.round(distance(t, p)), pipe = pipelineLevel(s, p), d = p.dealbreaker, at = x.r.top.indexOf(t);
    x.why = [`You need ${need[p.pos]} ${p.pos}`, at === 0 ? 'You lead' : at > 0 ? `You are No. ${at + 1} on his list` : '', pipe >= 3 ? `Level ${pipe} pipeline in ${p.state}` : '', mi < 250 ? `${mi} miles from home` : '', d ? `Your ${MOTIVATION_LABEL[d.key].toLowerCase()} is good enough` : ''].filter(Boolean).slice(0, 3); pick.push(x);
  }
  return pick;
}

export interface Tip { kind: 'offer' | 'action' | 'money' | 'visit' | 'scout' | 'drop'; r: Recruit; title: string; why: string; cost: string; /** week of the visit, or money points */ n?: number }
/** The one thing to do next for a prospect on your board. Null when his week is set. */
export function tipFor(w: World, t: number, r: Recruit): Tip | null {
  const plan = planOf(w, t, r.id); if (!plan || r.stage === 'committed') return null; const name = `${r.player.pos} ${r.player.last}`;
  if (r.stage !== 'open' && !r.top.includes(t)) return { kind: 'drop', r, title: `Let ${name} go`, why: 'You are off his list. Free the place.', cost: '' };
  const d = r.player.dealbreaker; if (d && !dealbreakerOk(w, t, r)) return { kind: 'drop', r, title: `Let ${name} go`, why: `He wants ${letter(d.min)} in ${MOTIVATION_LABEL[d.key].toLowerCase()}, you have ${letter(deps().gradeFor(w, t, r.player, d.key))}. He cannot sign.`, cost: '' };
  if (isPreseason(w)) return r.scouted < 1 && !canScout(w, t, r.id) ? { kind: 'scout', r, title: `Scout ${name}`, why: r.scouted ? `${Math.round(r.scouted * 100)}% known so far.` : 'Find out if he is a gem or a bust before you spend on him.', cost: `${SCOUT_HOURS}h` } : null;
  if (!isOpenSeason(w)) return null; const rv = rivalOf(r, t), gap = (rv === null ? 0 : r.influence[rv] ?? 0) - (r.influence[t] ?? 0);
  if (gap > 38) return { kind: 'drop', r, title: `Let ${name} go`, why: `${seed(rv!).name} leads you by ${Math.round(gap)}. Spend the hours on someone else.`, cost: '' };
  const m = bestMove(w, t, r); if (m?.action === 'offer') return { kind: 'offer', r, title: `Offer ${name}`, why: 'Without an offer he cannot pick you.', cost: `${m.hours}h` };
  const expect = nilExpectedFor(w, t, r); if (plan.scholarship && plan.nil < expect && state(w, t).dp >= expect - plan.nil) return { kind: 'money', r, title: `Offer ${name} ${money(expect)}`, why: `That is what he expects.${plan.nil ? ` You have ${money(plan.nil)} on the table.` : ' Offering nothing costs you influence every week.'}`, cost: money(expect - plan.nil), n: expect };
  if (r.stage !== 'open' && plan.visitWeek === null) { const g = visitWeeks(w, t).filter((k) => !canVisit(w, t, r.id, k)).map((k) => ({ k, g: w.schedule.find((x) => x.week === k && x.home === t)! })).filter((x) => x.g).sort((a, b) => w.teams[a.g.away]!.ovr - w.teams[b.g.away]!.ovr || a.k - b.k)[0]; if (g) return { kind: 'visit', r, title: `Bring ${name} to campus`, why: `Week ${g.k + 1} against ${seed(g.g.away).name}, the home game you are most likely to win.`, cost: `${visitHours(t, r)}h`, n: g.k }; }
  return m ? { kind: 'action', r, title: `${m.label}: ${name}`, why: `${m.swap ? 'A better use of his week. ' : ''}About +${m.gain.toFixed(1)} a week.`, cost: `${m.hours > 0 ? '+' : ''}${m.hours}h` } : null;
}
/** Your board from the one that matters most down. */
export function boardOrder(w: World, t: number): Recruit[] {
  const late = { open: 0, top5: 10, top3: 20, verbal: 26, committed: 0 }, need = needs(w, t);
  const v = (r: Recruit) => talentStars(r) * 9 + late[r.stage] + (r.influence[t] ?? 0) * 0.4 + clamp(need[r.player.pos], 0, 4) * 3 + (r.committedTo === t ? 40 : 0);
  return Object.keys(w.recruiting.boards[t] ?? {}).map((i) => w.recruiting.recruits[+i]).filter((r): r is Recruit => !!r && r.stage !== 'committed').map((r) => [r, v(r)] as const).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id).map(([r]) => r);
}
export const tips = (w: World, t: number): Tip[] => boardOrder(w, t).map((r) => tipFor(w, t, r)).filter((x): x is Tip => !!x);
export function applyTip(w: World, t: number, tip: Tip): string | null {
  const id = tip.r.id; switch (tip.kind) {
    case 'drop': return removeFromBoard(w, t, id); case 'scout': return scout(w, t, id); case 'offer': return offerScholarship(w, t, id); case 'money': return setNil(w, t, id, tip.n!); case 'visit': return scheduleVisit(w, t, id, tip.n!);
    case 'action': return makeMove(w, t, id);
  }
}
/** Full help: drop the lost causes, fill the board, then spend the week from the top down. Returns what it did. */
export function setWeek(w: World, t: number): { dropped: number; added: number; moves: number } {
  const done = { dropped: 0, added: 0, moves: 0 };
  for (const x of tips(w, t)) if (x.kind === 'drop' && x.r.committedTo !== t && !applyTip(w, t, x)) done.dropped++;
  const size = Object.keys(w.recruiting.boards[t] ?? {}).length; if (size < BOARD_GOAL && rosterRoom(w, t) > 0) for (const x of targets(w, t, BOARD_GOAL - size)) if (!addToBoard(w, t, x.r.id)) done.added++;
  // offers, money and visits first, then the week is planned again from nothing: what worked last month may not now
  const order = boardOrder(w, t), board = w.recruiting.boards[t] ?? {}, was = new Map(order.map((r) => [r.id, [...board[r.id]!.actions].sort().join()])); if (isOpenSeason(w)) for (const r of order) board[r.id]!.actions = [];
  for (const r of order) for (let i = 0; i < 6; i++) { const x = tipFor(w, t, r); if (!x || x.kind === 'drop' || x.kind === 'action' || applyTip(w, t, x)) break; done.moves++; }
  if (isOpenSeason(w)) for (const r of order) { if (dealbreakerOk(w, t, r)) makeMove(w, t, r.id); if ([...board[r.id]!.actions].sort().join() !== was.get(r.id)) done.moves++; }
  return done;
}
