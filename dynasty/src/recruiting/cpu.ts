import type { Recruit, World } from '../core/types';
import type { Rng } from '../core/rng';
import { clamp } from '../core/util';
import { startingInfluence, prestigeFit } from './interest';
import { ACTION_HOURS, BOARD_MAX, RECRUIT_CAP, ROSTER_MAX, SCHOLARSHIP_HOURS, dealbreakerOk, dropPlan, emptyPlan, isOpenSeason, needs, nilExpectedFor, projectedRosters, talentStars, visitHours, visitsAllowed, weeklyHours, type Plan } from './rules';
import { averageGrade } from './interest';

const BASE = [0, 8, 28, 50, 74, 95];
/** How good CPU staffs think he is: mostly the star rating, with a partly right eye for the real thing. */
const quality = (r: Recruit) => BASE[talentStars(r)]! * 0.75 + clamp((r.player.ovr - 45) * 2.6, 0, 100) * 0.25;
const leader = (r: Recruit) => r.influence[r.top[0]!] ?? 0;

/** CPU staffs choose targets, spend the week's hours, offer scholarships, NIL and visits. */
export function cpuBoards(w: World, rng: Rng, opts: { autoUser?: boolean } = {}): void {
  if (!isOpenSeason(w)) return;
  const rec = w.recruiting, counts = projectedRosters(w), portal = w.phase === 'portal';
  const pool: Recruit[][] = w.teams.map(() => []), open: Recruit[] = [];
  for (const k in rec.recruits) {
    const r = rec.recruits[k]!; if (r.signed || r.stage === 'committed') continue;
    if (r.stage === 'open') open.push(r);
    for (const t of r.top) pool[t]!.push(r);
  }
  for (const s of w.teams) {
    const t = s.id; if (t === w.userTeam && !opts.autoUser) continue;
    const board = (rec.boards[t] ??= {}), need = needs(w, t, counts), room = ROSTER_MAX - counts.total[t]!;
    const mine = (r: Recruit) => r.committedTo === t;
    // drop lost causes and filled positions
    for (const k in board) {
      const r = rec.recruits[k as unknown as number];
      if (!r || r.signed || r.stage === 'committed') { dropPlan(w, t, Number(k)); continue; }
      if (mine(r)) continue;
      const gap = leader(r) - (r.influence[t] ?? 0);
      if (gap > 38 || need[r.player.pos] <= -2 || room <= 0 || (need[r.player.pos] <= 0 && talentStars(r) <= 2)) dropPlan(w, t, Number(k));
    }
    const perPos: Record<string, number> = {}; let size = 0;
    for (const k in board) { const r = rec.recruits[k as unknown as number]!; perPos[r.player.pos] = (perPos[r.player.pos] ?? 0) + 1; size++; }
    if (room > 0) {
      const score = (r: Recruit) => quality(r) * prestigeFit(s.prestige, talentStars(r)) + clamp(need[r.player.pos], -2, 4) * 7 - (leader(r) - (r.influence[t] ?? 5)) * 1.1;
      const limit = (r: Recruit) => Math.max(0, need[r.player.pos]) * 2 + (talentStars(r) >= 4 ? 2 : 1);
      const fill = (from: Recruit[]) => {
        for (const [r] of from.map((x) => [x, score(x)] as const).sort((a, b) => b[1] - a[1])) {
          if (size >= BOARD_MAX) break;
          const pos = r.player.pos;
          if (board[r.id] || need[pos] <= -2 || (perPos[pos] ?? 0) >= limit(r) || !dealbreakerOk(w, t, r)) continue;
          board[r.id] = emptyPlan(); r.influence[t] ??= startingInfluence(w, t, r); perPos[pos] = (perPos[pos] ?? 0) + 1; size++;
        }
      };
      fill(pool[t]!);
      if (size < 22 && open.length) fill(Array.from({ length: 80 }, () => rng.pick(open)).filter((r, i, a) => !r.top.includes(t) && a.indexOf(r) === i && prestigeFit(s.prestige, talentStars(r)) > 0.75));
    }

    // spend the hours on the most valuable winnable targets
    let hours = weeklyHours(w, t) - (rec.hoursUsed[t] ?? 0), slots = Math.max(0, room), spent = rec.hoursUsed[t] ?? 0;
    const stageBonus = { open: 0, top5: 12, top3: 24, verbal: 30, committed: 0 };
    const ranked = Object.keys(board).map((k) => rec.recruits[Number(k)]!).map((r) => [r, (mine(r) ? 60 : 0) + quality(r) + stageBonus[r.stage] + (r.influence[t] ?? 0) * 0.45 + clamp(need[r.player.pos], 0, 4) * 4] as const).sort((a, b) => b[1] - a[1]).map(([r]) => r);
    const home = portal ? [] : w.schedule.filter((g) => g.year === w.year && !g.played && !g.neutral && g.home === t && g.week >= w.week && g.week <= w.week + 4);
    const guests: Record<number, number> = {}; for (const k in board) { const v = board[k as unknown as number]!.visitWeek; if (v !== null) guests[v] = (guests[v] ?? 0) + 1; }
    const reserve = s.dpBudget * 0.12, chase = Math.max(6, slots);
    ranked.forEach((r, i) => {
      const plan = board[r.id]! as Plan; plan.actions = []; plan.pitch = r.pitch;
      if (!plan.scholarship && hours >= SCHOLARSHIP_HOURS && slots > 0 && i < chase * 1.6) { plan.scholarship = true; plan.fresh = true; hours -= SCHOLARSHIP_HOURS; spent += SCHOLARSHIP_HOURS; }
      const late = r.stage !== 'open';
      if (late && !mine(r) && plan.visitWeek === null && home.length && !r.visits.some((v) => v.teamId === t)) {
        const cost = visitHours(t, r), options = home.filter((g) => (guests[g.week] ?? 0) < visitsAllowed(w, t));
        if (options.length && hours >= cost + 50) {
          const g = options.reduce((a, b) => (w.teams[a.away]!.ovr + a.week <= w.teams[b.away]!.ovr + b.week ? a : b));
          plan.visitWeek = g.week; guests[g.week] = (guests[g.week] ?? 0) + 1; hours -= cost; spent += cost;
        }
      }
      let cap = RECRUIT_CAP;
      const add = (a: keyof typeof ACTION_HOURS) => { const h = ACTION_HOURS[a]; if (h <= cap && h <= hours) { plan.actions.push(a); cap -= h; hours -= h; } };
      if (late) { const g = averageGrade(w, t, r.player); if (g < 45) add('house'); else { add('hard'); if (!plan.actions.length) add('soft'); } add('dm'); add('social'); }
      else { add('house'); add('friends'); add('dm'); add('social'); }
      // NIL: meet the expectation, go over it in a tight race for a top talent
      const expect = nilExpectedFor(w, t, r);
      if (plan.scholarship && expect > 0 && i < chase * 1.4) {
        const fight = late && talentStars(r) >= 4 && leader(r) - (r.influence[t] ?? 0) < 20;
        const want = Math.round(expect * (fight ? 1.35 : 1)), diff = want - plan.nil;
        if (diff > 0 && s.dp - diff >= reserve) { plan.nil = want; s.dp -= diff; s.dpSpent.recruitNil += diff; }
      }
    });
    rec.hoursUsed[t] = spent;
  }
}
