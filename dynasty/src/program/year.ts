import { clamp } from '../core/util';
import { CONFS, TEAMS } from '../data/teams';
import type { TeamState, World } from '../core/types';
import type { Rng } from '../core/rng';
import { coachXp, contractPoints, spendPoints } from './coaches';
import { FACILITY, SHARE } from './economy';
import { expectedWins, makeGoals } from './goals';
import { refreshGrades } from './grades';
import { EQUIPMENT, STAFF } from './mods';
import { buyEquipment, equipmentSlots, hireStaff, openFacilities, refreshBudgets, requestFacility, seasonPayout, seedPrestige, staffCost, staffSlots, wantedFacility } from './team';
import { STATES } from './states';

/** How good the season was, on the prestige scale. */
export function seasonPerformance(t: TeamState, s: { cfpGames: number; title: boolean; confTitle: boolean }): number {
  const pct = t.w / Math.max(1, t.w + t.l);
  return clamp(5 + pct * 48 + CONFS[TEAMS[t.id]!.conf].prestige * 0.24 + (t.rank ? (26 - t.rank) * 0.6 : 0) + (s.confTitle ? 5 : 0) + s.cfpGames * 2 + (s.title ? 10 : 0), 0, 100);
}
function seasonFacts(world: World, id: number) {
  let cfpGames = 0, title = false, confTitle = false;
  for (const g of world.schedule) {
    if (!g.played || g.kind === 'reg' || g.kind === 'bowl' || (g.home !== id && g.away !== id)) continue;
    const win = (g.home === id) === (g.hs > g.as);
    if (g.kind === 'ccg') confTitle ||= win; else { cfpGames++; if (g.kind === 'natty') title ||= win; }
  }
  return { cfpGames, title, confTitle };
}

/** Closes the season of every coach. carousel() calls it first, so people who are fired or move still get credit for the year. */
export function recordCoachSeasons(world: World, rng: Rng): void {
  for (const t of world.teams) {
    const f = seasonFacts(world, t.id), perf = seasonPerformance(t, f), over = t.w - expectedWins(world, t.id);
    for (const id of [t.hc, t.oc, t.dc]) {
      const c = id === null ? undefined : world.coaches[id]; if (!c) continue;
      c.history.push({ year: world.year, teamId: t.id, role: c.role, w: t.w, l: t.l }); if (c.history.length > 35) c.history.shift();
      if (c.role === 'HC') { c.w += t.w; c.l += t.l; if (f.title) c.titles++; if (f.confTitle) c.confTitles++; }
      c.prestige = clamp(c.prestige + (perf - c.prestige) * 0.1 + over * 0.7, 1, 99); c.age++; c.contract--;
      c.points += contractPoints(t.prestige, c.prestige);
      if (c.contract <= 1 && c.security >= 45) c.contract += 3;
      if (!c.isUser) spendPoints(c, rng);
    }
  }
}

/**
 * Recap, after evaluateGoals and carousel and while team records still hold the season that ended.
 * goalDp is what evaluateGoals returned.
 */
export function endOfYearProgram(world: World, rng: Rng, goalDp: number[] = []): void {
  const extra: number[] = [];
  for (const t of world.teams) {
    const f = seasonFacts(world, t.id), perf = seasonPerformance(t, f);
    extra.push(seasonPayout(world, t.id) + (goalDp[t.id] ?? 0));
    t.recent.push({ year: world.year, w: t.w, l: t.l, rank: t.rank, ...f, drafted: 0 }); if (t.recent.length > 5) t.recent.shift();
    t.allTime.w += t.w; t.allTime.l += t.l; if (f.title) t.allTime.titles++; if (f.confTitle) t.allTime.confTitles++; if (f.cfpGames) t.allTime.cfp++;
    // Results move prestige, and a weaker pull toward the historic level stops a runaway over 30 years.
    t.prestige = clamp(t.prestige + (perf - t.prestige) * 0.13 + (seedPrestige(TEAMS[t.id]!) - t.prestige) * 0.05, 2, 100);
    for (const code in STATES) { const lv = t.pipelines[code] ?? 0, roll = rng.next(); if (t.id === world.userTeam) continue; if (lv > 0 && lv < 5 && roll < (perf > t.prestige + 4 ? 0.05 : 0.015)) t.pipelines[code] = lv + 1; else if (lv > 1 && code !== TEAMS[t.id]!.state && roll > (perf < t.prestige - 4 ? 0.95 : 0.985)) t.pipelines[code] = lv - 1; }
  }
  for (const c of Object.values(world.coaches)) if (c.teamId === null) { c.age++; c.prestige = Math.max(1, c.prestige - 1); }
  const ups = refreshGrades(world);
  for (const t of world.teams) { const hc = world.coaches[t.hc]; if (hc && ups[t.id]) coachXp(world, hc, 'gradeUp', ups[t.id]); }
  refreshBudgets(world, extra);
  cpuProgram(world, rng);
}

/** Preseason: buildings open, grades and goals refresh, CPU teams hire and buy. Needs the new schedule for win goals. */
export function startSeasonProgram(world: World, rng: Rng): void {
  openFacilities(world); refreshGrades(world); cpuProgram(world, rng); refreshGrades(world);
  for (const t of world.teams) makeGoals(world, t.id, rng);
}

/** CPU choices. What it does depends on the phase: facilities at the recap, staff, gear and style in the preseason. */
export function cpuProgram(world: World, rng: Rng): void {
  for (const t of world.teams) {
    if (t.id === world.userTeam) continue;
    const reserve = t.dpBudget * SHARE.recruitingReserve;
    if (world.phase === 'recap') {
      const want = wantedFacility(t.prestige + 6);
      if (t.facility < want && t.dp - FACILITY[t.facility]!.upgrade > reserve && rng.chance(0.5)) requestFacility(world, t.id, 1);
      else if (t.facility > wantedFacility(t.prestige + 14)) requestFacility(world, t.id, -1);
    } else if (world.phase === 'preseason') {
      let left = Math.min(t.dpBudget * SHARE.staff - t.dpSpent.staff, t.dp - reserve);
      const open = rng.shuffle(STAFF.filter((s) => !t.staff.some((x) => x.type === s.type)));
      for (let slots = staffSlots(t) - t.staff.length; slots > 0 && open.length; slots--) {
        for (const tier of [4, 3, 2, 1] as const) { const c = staffCost(world, t.id, tier); if (c <= left / slots) { if (!hireStaff(world, t.id, open.pop()!.type, tier)) left -= c; break; } }
      }
      let gear = Math.min(t.dpBudget * SHARE.equipment, t.dp - reserve);
      for (const e of rng.shuffle(EQUIPMENT.slice())) { if (t.equipment.length >= equipmentSlots(t)) break; if (e.cost <= gear && !buyEquipment(world, t.id, e.key)) gear -= e.cost; }
      const s = t.strategy, edge = t.off - t.def;
      s.aggression = clamp(Math.round(50 + edge * 2 + rng.normal(0, 8)), 15, 85); s.blitz = clamp(Math.round(s.blitz + rng.normal(0, 6)), 15, 80); s.tempo = clamp(Math.round(s.tempo + rng.normal(0, 5)), 10, 95); s.coverage = clamp(Math.round(s.coverage + rng.normal(0, 5)), 15, 85);
    }
  }
}
