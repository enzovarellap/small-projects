import type { Recruit, RecruitAction, World } from '../core/types';
import { DEV_NAMES } from '../core/types';
import { clamp, money } from '../core/util';
import { PITCHES } from '../players/pitches';
import { deps } from './deps';
import { ACTION_HOURS, BOARD_MAX, RECRUIT_CAP, SCHOLARSHIP_HOURS, SCOUT_HOURS, actionHours, dropPlan, emptyPlan, hoursLeft, isOpenSeason, isPreseason, nilExpectedFor, planOf, rosterRoom, state, takeBack, visitHours, visitsAllowed } from './rules';
import { startingInfluence } from './interest';

/** Every function here returns null when it worked, or the reason it was refused. */
type Result = string | null;
const LATE: readonly RecruitAction[] = ['soft', 'hard', 'sway'];
const find = (w: World, id: number): Recruit | undefined => w.recruiting.recruits[id];
const ACTIVE = 'Recruiting is closed right now.';

function available(w: World, t: number, id: number): Result {
  const r = find(w, id);
  if (!r) return 'That prospect is no longer available.';
  if (r.signed) return 'That prospect has already signed.';
  if (r.stage === 'committed') return r.committedTo === t ? 'He is already hard committed to you.' : 'He is hard committed to another school.';
  if (!isPreseason(w) && !isOpenSeason(w)) return ACTIVE;
  return null;
}
function planned(w: World, t: number, id: number): Result {
  const e = available(w, t, id); if (e) return e;
  return planOf(w, t, id) ? null : 'Add him to your board first.';
}
function contact(w: World, t: number, id: number): Result {
  const e = planned(w, t, id); if (e) return e;
  return isPreseason(w) ? 'Only scouting is allowed in the preseason.' : null;
}
const pay = (w: World, t: number, h: number) => { w.recruiting.hoursUsed[t] = (w.recruiting.hoursUsed[t] ?? 0) + h; };
const short = (w: World, t: number, h: number): Result => { const l = hoursLeft(w, t); return h > l ? `Not enough recruiting hours: needs ${h}, you have ${Math.max(0, l)}.` : null; };

export function canAdd(w: World, t: number, id: number): Result {
  const e = available(w, t, id); if (e) return e;
  if (planOf(w, t, id)) return 'He is already on your board.';
  if (Object.keys(w.recruiting.boards[t] ?? {}).length >= BOARD_MAX) return `Your board is full (${BOARD_MAX}).`;
  const r = find(w, id)!;
  if (r.stage !== 'open' && !r.top.includes(t)) return 'You are not on his list of finalists.';
  return null;
}
export function addToBoard(w: World, t: number, id: number): Result {
  const e = canAdd(w, t, id); if (e) return e;
  const r = find(w, id)!;
  (w.recruiting.boards[t] ??= {})[id] = emptyPlan();
  r.influence[t] ??= startingInfluence(w, t, r);
  return null;
}
export function removeFromBoard(w: World, t: number, id: number): Result {
  const plan = planOf(w, t, id), r = find(w, id); if (!plan) return 'He is not on your board.';
  if (r && r.stage !== 'committed') takeBack(w, t, r, plan, 0);
  dropPlan(w, t, id); return null;
}

export function canToggle(w: World, t: number, id: number, a: RecruitAction): Result {
  const e = contact(w, t, id); if (e) return e;
  const plan = planOf(w, t, id)!, r = find(w, id)!;
  if (plan.actions.includes(a)) return null;
  if (LATE.includes(a) && r.stage === 'open') return 'Unlocks when he names his Top 5.';
  const kept = (a === 'soft' || a === 'hard') ? plan.actions.filter((x) => x !== 'soft' && x !== 'hard') : plan.actions;
  const sum = kept.reduce((s, x) => s + ACTION_HOURS[x], 0) + ACTION_HOURS[a];
  if (sum > RECRUIT_CAP) return `A prospect can take ${RECRUIT_CAP} hours a week.`;
  return short(w, t, sum - actionHours(plan));
}
/** Turns a weekly action on or off. Soft and hard sell replace each other. */
export function toggleAction(w: World, t: number, id: number, a: RecruitAction): Result {
  const e = canToggle(w, t, id, a); if (e) return e;
  const plan = planOf(w, t, id)!;
  if (plan.actions.includes(a)) { plan.actions = plan.actions.filter((x) => x !== a); return null; }
  if (a === 'soft' || a === 'hard') { plan.actions = plan.actions.filter((x) => x !== 'soft' && x !== 'hard'); plan.pitch ??= PITCHES[0]!.key; }
  if (a === 'sway') plan.swayTo ??= plan.pitch ?? PITCHES[0]!.key;
  plan.actions.push(a); return null;
}
export function setPitch(w: World, t: number, id: number, key: string): Result {
  const e = contact(w, t, id); if (e) return e;
  if (!PITCHES.some((p) => p.key === key)) return 'Unknown pitch.';
  planOf(w, t, id)!.pitch = key; return null;
}
export function setSway(w: World, t: number, id: number, key: string): Result {
  const e = contact(w, t, id); if (e) return e;
  if (!PITCHES.some((p) => p.key === key)) return 'Unknown pitch.';
  planOf(w, t, id)!.swayTo = key; return null;
}
export function canOffer(w: World, t: number, id: number): Result {
  const e = planned(w, t, id); if (e) return e;
  if (isPreseason(w)) return 'Scholarships open in Week 0.';
  if (planOf(w, t, id)!.scholarship) return 'He already has your offer.';
  if (rosterRoom(w, t) <= 0) return 'Your roster is projected to be full (85).';
  return short(w, t, SCHOLARSHIP_HOURS);
}
export function offerScholarship(w: World, t: number, id: number): Result {
  const e = canOffer(w, t, id); if (e) return e;
  const plan = planOf(w, t, id)!; const r = find(w, id)!; plan.scholarship = true; plan.fresh = !r.asked?.includes(t); if (plan.fresh) (r.asked ??= []).push(t); pay(w, t, SCHOLARSHIP_HOURS); return null;
}
export function setNil(w: World, t: number, id: number, amount: number): Result {
  const e = contact(w, t, id); if (e) return e;
  const plan = planOf(w, t, id)!, r = find(w, id)!, s = state(w, t);
  if (!Number.isFinite(amount) || amount < 0) return 'Enter a valid amount.';
  const v = Math.round(amount), expected = nilExpectedFor(w, t, r), max = Math.max(10, expected * 2);
  if (v > max) return `The most you can offer him is ${max} (twice what he expects).`;
  const diff = v - plan.nil;
  if (diff > 0 && s.dp <= 0) return 'You have no money left.';
  if (diff > s.dp) return `Not enough money: needs ${money(diff)}, you have ${money(s.dp)}.`;
  if (diff < 0) takeBack(w, t, r, plan, v);
  s.dp -= diff; s.dpSpent.recruitNil = Math.max(0, s.dpSpent.recruitNil + diff); plan.nil = v; return null;
}
/** Upcoming home weeks where a visit still fits. */
export function visitWeeks(w: World, t: number): number[] {
  return w.schedule.filter((g) => g.year === w.year && !g.played && !g.neutral && g.home === t && g.week >= w.week && visitorsIn(w, t, g.week) < visitsAllowed(w, t)).map((g) => g.week);
}
export function visitorsIn(w: World, t: number, week: number): number {
  let n = 0; const b = w.recruiting.boards[t]; for (const id in b) if (b[id as unknown as number]!.visitWeek === week) n++; return n;
}
export function canVisit(w: World, t: number, id: number, week?: number): Result {
  const e = contact(w, t, id); if (e) return e;
  const r = find(w, id)!, plan = planOf(w, t, id)!;
  if (r.stage === 'open') return 'Visits unlock when he names his Top 5.';
  if (plan.visitWeek !== null) return 'His visit is already scheduled.';
  if (r.visits.some((v) => v.teamId === t && v.done)) return 'He has already visited your campus.';
  if (w.phase === 'portal') return 'No games left this year to host a visit.';
  if (week !== undefined) {
    if (!w.schedule.some((g) => g.year === w.year && g.week === week && g.home === t && !g.neutral && !g.played) || week < w.week) return 'You have no home game that week.';
    if (visitorsIn(w, t, week) >= visitsAllowed(w, t)) return `You can host ${visitsAllowed(w, t)} visitors a week.`;
  } else if (!visitWeeks(w, t).length) return 'No open home game to host him.';
  return short(w, t, visitHours(t, r));
}
export function scheduleVisit(w: World, t: number, id: number, week: number): Result {
  const e = canVisit(w, t, id, week); if (e) return e;
  planOf(w, t, id)!.visitWeek = week; pay(w, t, visitHours(t, find(w, id)!)); return null;
}
export function canScout(w: World, t: number, id: number): Result {
  const r = find(w, id); if (!r) return 'That prospect is no longer available.';
  if (r.signed || r.stage === 'committed') return 'He is already committed.';
  if (!isPreseason(w) && !isOpenSeason(w)) return ACTIVE;
  if (r.kind === 'transfer' || r.scouted >= 1) return 'He is fully scouted.';
  return short(w, t, SCOUT_HOURS);
}
/** One ten hour session. Four reveal everything; scouting abilities need fewer. */
export function scout(w: World, t: number, id: number): Result {
  const e = canScout(w, t, id); if (e) return e;
  const r = find(w, id)!; pay(w, t, SCOUT_HOURS);
  r.scouted = Math.min(1, r.scouted + 0.25 * (1 + deps().modsFor(w, t).scouting / 100));
  if (r.scouted > 0.99) r.scouted = 1;
  return null;
}

/** What the user is allowed to see. Ratings start as a wide range around a stable, hidden offset. */
export function scoutView(r: Recruit) {
  const full = r.kind === 'transfer' || r.scouted >= 1 || r.signed, o = r.player.ovr;
  const width = full ? 0 : Math.round(14 * (1 - r.scouted)) + 2, shift = full ? 0 : Math.round((((r.id * 2654435761) >>> 0) / 4294967296) * width);
  const seen = full ? 3 : clamp(r.knownMotivations, 0, 3);
  return {
    full, ovr: full ? o : null, ovrRange: [Math.max(40, o - shift), Math.min(99, o - shift + width)] as [number, number],
    dev: full ? DEV_NAMES[r.player.dev] : null, gem: full ? r.gem : null,
    motivations: r.player.motivations.map((m, i) => (i < seen ? m : null)), pitch: seen >= 3 ? r.pitch : null, dealbreaker: r.player.dealbreaker,
  };
}
