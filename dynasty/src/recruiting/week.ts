import type { Game, Motivation, Recruit, RecruitStage, Trail, World } from '../core/types';
import type { Rng } from '../core/rng';
import { clamp, MOTIVATION_LABEL } from '../core/util';
import { team as seed } from '../data/teams';
import { deps } from './deps';
import { pipelineLevel, prestigeFit } from './interest';
import { DEALBREAKER_CAP, ROSTER_MAX, actionHours, dealbreakerOk, dropPlan, nilExpectedFor, pitchMotivations, planOf, projectedRosters, state, talentStars, weeklyHours, type Plan, type RosterCount } from './rules';

export const STAGE_LABEL: Record<RecruitStage, string> = { open: 'Open', top5: 'Top 5', top3: 'Top 3', verbal: 'Verbal Commit', committed: 'Hard Commit' };
/** Weekly influence of a hard sell on the ideal pitch by average grade. C, C+, B and A are measured in the game; the ends are ours. */
const SELL: readonly [number, number][] = [[0, 1], [25, 4], [50, 9], [57, 11], [70, 14], [90, 20], [100, 22]];
export function sellPower(grade: number): number {
  for (let i = 1; i < SELL.length; i++) { const [x1, y1] = SELL[i]!, [x0, y0] = SELL[i - 1]!; if (grade <= x1) return y0 + ((grade - x0) / (x1 - x0)) * (y1 - y0); }
  return 22;
}
/** how much a pitch counts by how many of his three motivations it sells */
const MATCH = [0.05, 0.2, 0.5, 1];
/** lower rated prospects need less convincing */
const EASE = [0, 1.6, 1.4, 1.1, 0.84, 0.7];
const PIPE_BONUS = [0, 0.02, 0.05, 0.08, 0.14, 0.2];
const INSTANT = [0, 0.1, 0.08, 0.06, 0.04, 0.02];
const overlap = (r: Recruit, pitch: string, wants: readonly Motivation[] = r.player.motivations) => pitchMotivations(pitch).filter((m) => wants.includes(m)).length;

/** NIL effect a week: +11 at twice the expected amount, about +1 at ten percent over, a penalty when short. */
export function nilInfluence(offer: number, expected: number): number {
  if (expected <= 0) return offer > 0 ? Math.min(4, offer * 0.4) : 0;
  const ratio = offer / expected;
  return ratio >= 1 ? Math.min(ratio - 1, 1) * (expected <= 10 ? 4.2 : 11) : -4 * (1 - ratio);
}

/** What the coach may be told: counts only the wishes he has uncovered, so numbers on screen never give the others away. */
export const previewGain = (w: World, t: number, r: Recruit, plan: Plan): number => weeklyGain(w, t, r, plan, r.player.motivations.slice(0, r.knownMotivations));
/** Expected influence one plan adds this week, before luck. */
export function weeklyGain(w: World, t: number, r: Recruit, plan: Plan, wants: readonly Motivation[] = r.player.motivations): number {
  const d = deps(), s = state(w, t), mods = d.modsFor(w, t), avg = wants.length ? wants.reduce((x, m) => x + d.gradeFor(w, t, r.player, m), 0) / wants.length : 50;
  let g = 0;
  for (const a of plan.actions) {
    if (a === 'social') g += 1; else if (a === 'dm') g += 2; else if (a === 'friends') g += 5; else if (a === 'house') g += 9 + 3 * clamp((avg - 40) / 50, 0, 1);
    else if (a === 'sway') g += 1;
    else if (plan.pitch) {
      const sold = pitchMotivations(plan.pitch); let sum = 0; for (const m of sold) sum += d.gradeFor(w, t, r.player, m);
      const match = r.swayed[t] === plan.pitch ? 1 : MATCH[overlap(r, plan.pitch, wants)]!;
      g += sellPower(sum / Math.max(1, sold.length)) * match * (a === 'soft' ? 0.5 : 1);
    }
  }
  if (plan.scholarship) g += 2;
  g *= prestigeFit(s.prestige, talentStars(r)) * (1 + mods.recruitInfluence / 100) * (1 + PIPE_BONUS[pipelineLevel(s, r.player)]!);
  const nil = plan.scholarship || plan.nil ? nilInfluence(plan.nil, nilExpectedFor(w, t, r)) : 0;
  g += nil > 0 ? nil * (1 + mods.nilInfluence / 100) : nil;
  if (g > 0) {
    g *= EASE[talentStars(r)]!;
    if (w.phase === 'portal') g *= 2.8; // condensed window
    if (r.stage === 'verbal' && r.committedTo === t) g *= 1.2 + 0.03 * pipelineLevel(s, r.player) + s.prestige / 1000;
    if (!dealbreakerOk(w, t, r)) g *= 0.4;
  }
  return g;
}

function visitDelta(g: Game, t: number, stadium: number, rng: Rng): number {
  const mine = g.home === t ? g.hs : g.as, theirs = g.home === t ? g.as : g.hs;
  const mood = 0.8 + stadium / 300;
  if (mine > theirs) return rng.range(24, 33) * mood;
  return theirs - mine <= 7 ? rng.range(2, 6) * mood : -rng.range(1, 4);
}

const say = (w: World, r: Recruit, text: string, t: number | undefined, big: boolean) => {
  r.news.push(text); if (r.news.length > 8) r.news.shift();
  w.news.unshift({ year: w.year, week: w.week, kind: 'recruit', text, ...(t === undefined ? {} : { teamId: t }), big });
};
const title = (r: Recruit) => `${talentStars(r)}★ ${r.player.pos} ${r.player.first} ${r.player.last}`;

/** Final decision: money is spent, every other board is cleared. */
export function commit(w: World, r: Recruit, t: number, how: string): void {
  r.stage = 'committed'; r.committedTo = t; r.top = [t, ...r.top.filter((x) => x !== t)].slice(0, 3); r.influence[t] = 100;
  const plan = planOf(w, t, r.id);
  r.player.nil = plan?.nil ?? 0;
  for (const k in w.recruiting.boards) { const id = Number(k); if (id === t) { const b = w.recruiting.boards[id]!; delete b[r.id]; } else dropPlan(w, id, r.id); }
  const text = `${title(r)} ${how} ${seed(t).name}.`;
  if (talentStars(r) >= 4 || t === w.userTeam) say(w, r, text, t, talentStars(r) === 5 || t === w.userTeam); else r.news.push(text);
}

function cut(w: World, r: Recruit, size: number): void {
  const keep = new Set(r.top.slice(0, size));
  if (w.userTeam >= 0 && planOf(w, w.userTeam, r.id) && !keep.has(w.userTeam)) say(w, r, `${title(r)} cut his list to ${size} and ${seed(w.userTeam).name} did not make it.`, w.userTeam, false);
  for (const k in r.influence) if (!keep.has(Number(k))) { delete r.influence[k as unknown as number]; dropPlan(w, Number(k), r.id); }
  r.top = r.top.slice(0, size);
}
const order = (r: Recruit) => { r.top = Object.keys(r.influence).map(Number).sort((a, b) => r.influence[b]! - r.influence[a]! || a - b); };

type Before = Map<number, { stage: RecruitStage; to: number | null; offered: boolean; fit: boolean }>;
/** Notes the user's board before the week, because lost prospects drop off it. */
function watch(w: World): Before {
  const m: Before = new Map(), t = w.userTeam, b = w.recruiting.boards[t] ?? {};
  for (const k in w.recruiting.recruits) { const r = w.recruiting.recruits[k]!; delete r.prev; if (!b[r.id]) continue; r.prev = { ...r.influence }; m.set(r.id, { stage: r.stage, to: r.committedTo, offered: b[r.id]!.scholarship, fit: dealbreakerOk(w, t, r) }); }
  return m;
}
/** What the week did to the user's board, good news first, each with its reason. */
function report(w: World, before: Before): Trail[] {
  const t = w.userTeam, out: Trail[] = [], rank = { won: 0, verbal: 1, flip: 2, step: 3, lost: 4 };
  for (const [id, b] of before) {
    const r = w.recruiting.recruits[id]!, who = title(r), mine = Math.round(r.prev?.[t] ?? 0), add = (kind: Trail['kind'], text: string) => out.push({ id, kind, text });
    const why = (to: number) => !b.offered ? 'You had no offer out.' : !b.fit ? `You miss his dealbreaker, ${MOTIVATION_LABEL[r.player.dealbreaker!.key].toLowerCase()}.` : `They had ${Math.round(r.prev?.[to] ?? 0)} going into the week, you had ${mine}.`;
    if (r.stage === 'committed' && b.stage !== 'committed') { if (r.committedTo === t) add('won', `${who} is locked in.`); else add('lost', `${who} picked ${seed(r.committedTo!).name}. ${b.to === r.committedTo ? 'He had already given his word.' : why(r.committedTo!)}`); }
    else if (r.committedTo !== b.to) {
      if (r.committedTo === t) add('verbal', `${who} gave you his word. Keep working until he reaches 100.`);
      else if (b.to === t) add('lost', `${who} backed out of his commitment to you.`);
      else if (r.committedTo === null) add('flip', `${who} backed out of ${seed(b.to!).name}. He is open again.`);
      else add('lost', `${who} gave his word to ${seed(r.committedTo).name}. ${why(r.committedTo)}${r.top.includes(t) ? ' You can still flip him.' : ''}`);
    } else if (r.stage !== b.stage) { if (r.top.includes(t)) add('step', `${who} has you in his ${STAGE_LABEL[r.stage]}.`); else add('lost', `${who} cut you from his ${STAGE_LABEL[r.stage]}. ${b.offered ? `You were at ${mine}.` : 'You had no offer out.'}`); }
  }
  return out.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

/**
 * One week of recruiting. Call after this week's games are final and before world.week moves on,
 * so visits see their result. CPU boards should already be set (cpuBoards).
 */
export function recruitingWeek(w: World, rng: Rng): void {
  const rec = w.recruiting, d = deps(), portal = w.phase === 'portal';
  const counts: RosterCount = projectedRosters(w);
  const room = (t: number) => ROSTER_MAX - counts.total[t]!;
  const take = (r: Recruit, t: number, n: 1 | -1) => { counts.total[t]! += n; counts.pos[t]![r.player.pos] += n; };
  const games = new Map<number, Game>();
  for (const g of w.schedule) if (g.year === w.year && g.week === w.week && g.played && !g.neutral) games.set(g.home, g);

  const watched = watch(w);

  // 1. influence
  for (const s of w.teams) {
    const board = rec.boards[s.id]; if (!board) continue;
    let hours = weeklyHours(w, s.id) - (rec.hoursUsed[s.id] ?? 0);
    for (const k in board) {
      const r = rec.recruits[k as unknown as number], plan = board[k as unknown as number]! as Plan;
      if (!r || r.stage === 'committed' || r.signed) { dropPlan(w, s.id, Number(k)); continue; }
      const cost = actionHours(plan);
      const live = cost <= hours ? plan : { ...plan, actions: [] }; if (live === plan) hours -= cost;
      let gain = weeklyGain(w, s.id, r, live) * rng.range(0.9, 1.1);
      plan.counted = plan.nil;
      if (plan.visitWeek !== null && plan.visitWeek <= w.week) {
        const g = games.get(s.id);
        if (g && plan.visitWeek === w.week) {
          const delta = visitDelta(g, s.id, s.grades.stadiumAtmosphere, rng) * (gain < 0 ? 0.8 : 1); gain += delta;
          r.visits.push({ teamId: s.id, week: w.week, done: true, delta: Math.round(delta) });
          if (s.id === w.userTeam) say(w, r, `${title(r)} visited ${seed(s.id).name} for a ${g.hs > g.as ? 'win' : 'loss'}: ${delta >= 0 ? '+' : ''}${Math.round(delta)} influence.`, s.id, false);
        }
        plan.visitWeek = null;
      }
      if (live.actions.includes('sway') && plan.swayTo && r.swayed[s.id] !== plan.swayTo && rng.chance([0.05, 0.1, 0.25, 0.45][overlap(r, plan.swayTo)]! * (1 + d.modsFor(w, s.id).recruitInfluence / 200))) {
        r.swayed[s.id] = plan.swayTo; plan.actions = plan.actions.filter((a) => a !== 'sway');
        if (s.id === w.userTeam) say(w, r, `${title(r)} now buys into your pitch.`, s.id, false);
      }
      if (s.id === w.userTeam) for (const a of live.actions) { const p = a === 'social' ? 0.35 : a === 'dm' ? 0.6 : a === 'friends' ? 0.9 : a === 'house' ? 1 : 0; if (r.knownMotivations < 3 && rng.chance(p)) r.knownMotivations++; }
      r.influence[s.id] = clamp((r.influence[s.id] ?? 0) + gain, 0, 100);
    }
  }

  // 2. decisions, best prospects first
  const list = Object.values(rec.recruits).sort((a, b) => a.natRank - b.natRank);
  for (const r of list) {
    if (r.signed || r.stage === 'committed') continue;
    const gate = (t: number) => {
      const plan = planOf(w, t, r.id) as Plan | undefined, mine = r.committedTo === t;
      if (r.influence[t]! > DEALBREAKER_CAP && (!plan?.scholarship || !dealbreakerOk(w, t, r))) r.influence[t] = DEALBREAKER_CAP;
      return !!plan?.scholarship && (mine || room(t) > 0) && dealbreakerOk(w, t, r);
    };
    const ready: number[] = []; for (const k in r.influence) if (planOf(w, Number(k), r.id) && gate(Number(k))) ready.push(Number(k));
    order(r);
    // a dream offer can end it on the spot
    let done = false;
    for (const t of ready) {
      const plan = planOf(w, t, r.id) as Plan | undefined; if (!plan?.fresh) continue; plan.fresh = false;
      if (!done && r.committedTo === null && r.top[0] === t && rng.chance(INSTANT[talentStars(r)]!)) { take(r, t, 1); commit(w, r, t, 'committed on the spot to'); done = true; }
    }
    if (done) continue;

    if (r.stage === 'verbal') {
      const c = r.committedTo!, rival = r.top.find((t) => t !== c && ready.includes(t));
      if (!ready.includes(c) || (rival !== undefined && r.influence[rival]! > r.influence[c]!)) {
        take(r, c, -1); r.committedTo = null; r.stage = 'top3';
        say(w, r, `${title(r)} decommitted from ${seed(c).name}${rival !== undefined ? ` with ${seed(rival).name} now in front` : ''}.`, c, talentStars(r) >= 4 || c === w.userTeam);
      } else if (r.influence[c]! >= 100) commit(w, r, c, 'locked in his commitment to');
      continue;
    }
    if (r.stage === 'open') {
      if (r.influence[r.top[0]!]! >= 35) { r.stage = 'top5'; cut(w, r, 5); }
      else { // the public list holds ten; schools recruiting him stay in the race below it
        for (const t of r.top.slice(10)) if (!planOf(w, t, r.id)) delete r.influence[t];
        r.top = r.top.slice(0, 10);
      }
    }
    if (r.stage === 'top5' && r.influence[r.top[0]!]! >= 75) { r.stage = 'top3'; cut(w, r, 3); }
    if (r.stage === 'top3') {
      const in3 = r.top.filter((t) => ready.includes(t)), lead = in3[0];
      if (lead === undefined || r.influence[lead]! < 100) continue;
      const close = in3.slice(1).filter((t) => r.influence[t]! >= 92);
      if (close.length && rng.chance(0.4)) continue; // too close to call this week
      const win = rng.weighted([lead, ...close], (t) => (r.influence[t]! - 85) * (0.7 + state(w, t).prestige / 200));
      take(r, win, 1);
      if (portal) { commit(w, r, win, 'committed to'); continue; }
      r.stage = 'verbal'; r.committedTo = win;
      for (const t of r.top) r.influence[t] = t === win ? 50 : Math.min(42, r.influence[t]! * 0.45);
      order(r);
      if (talentStars(r) >= 4 || win === w.userTeam || planOf(w, w.userTeam, r.id)) say(w, r, `${title(r)} verbally committed to ${seed(win).name}.`, win, talentStars(r) === 5 || win === w.userTeam);
    }
  }
  rec.hoursUsed = {}; rec.trail = report(w, watched);
}
