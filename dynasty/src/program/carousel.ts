import { clamp } from '../core/util';
import { TEAMS } from '../data/teams';
import type { Coach, Role, TeamState, World } from '../core/types';
import type { Rng } from '../core/rng';
import { coordinatorCost, INTEREST_HIT } from './economy';
import { coachName, contractPoints, generateCoach, isFirstYear, justHired } from './coaches';
import { makeGoals } from './goals';
import { spend } from './team';
import { recordCoachSeasons } from './year';

const ids = (world: World) => () => world.nextId++;
const slot = (r: Role) => (r === 'HC' ? 'hc' : r === 'OC' ? 'oc' : 'dc') as 'hc' | 'oc' | 'dc';
const news = (world: World, text: string, teamId: number, big = false) => { world.news.push({ year: world.year, week: world.week, kind: 'coach', text, teamId, big }); };

/** The only way a coach changes jobs: keeps both sides of the link in step. */
export function assign(world: World, c: Coach, teamId: number | null, role: Role): void {
  if (c.teamId !== null) { const old = world.teams[c.teamId]!, k = slot(c.role); if (old[k] === c.id) { if (k === 'hc') old.hc = -1; else old[k] = null; } }
  c.teamId = teamId; c.role = role;
  if (teamId === null) return;
  const t = world.teams[teamId]!, k = slot(role), prev = t[k];
  if (prev !== null && prev !== -1 && prev !== c.id) { const p = world.coaches[prev]; if (p) p.teamId = null; }
  t[k] = c.id; c.contract = 4; c.security = Math.max(c.security, 62);
  if (teamId !== world.userTeam || c.isUser === false) applyScheme(world, t, c);
}
function applyScheme(world: World, t: TeamState, c: Coach): void {
  if (t.id === world.userTeam) return;
  if (c.role === 'HC' || c.role === 'OC') t.strategy.offense = c.offense;
  if (c.role === 'HC' || c.role === 'DC') t.strategy.defense = c.defense;
}

/** Fills every empty chair at world creation. */
export function staffTeams(world: World, rng: Rng): void {
  for (const t of world.teams) {
    const seed = TEAMS[t.id]!;
    for (const r of t.recent) if (r.year < 0) r.year += world.year; // initTeam writes them relative to the first season
    for (const role of ['HC', 'OC', 'DC'] as const) {
      const cur = t[slot(role)]; if (cur !== null && cur !== -1) continue;
      const c = generateCoach(rng, ids(world), { role, teamId: t.id, prestige: clamp(t.prestige * (role === 'HC' ? 0.85 : 0.6) + rng.normal(6, 9), 3, 97), year: world.year, tenure: rng.int(0, 5), offense: role === 'DC' ? undefined : seed.offense, pipeline: rng.chance(0.5) ? seed.state : undefined });
      world.coaches[c.id] = c; const scheme = t.strategy.offense;
      c.teamId = null; const sec = c.security, con = c.contract; assign(world, c, t.id, role); c.security = sec; c.contract = con;
      t.strategy.offense = role === 'DC' ? scheme : seed.offense;
    }
  }
  fillPool(world, rng);
}
/** Free agents waiting for a call. Keeps the save small: long lists are trimmed from the bottom. */
function fillPool(world: World, rng: Rng): void {
  const free = Object.values(world.coaches).filter((c) => c.teamId === null && !c.isUser).sort((a, b) => b.prestige - a.prestige || a.id - b.id);
  for (const c of free.slice(60)) delete world.coaches[c.id];
  for (const role of ['HC', 'OC', 'DC'] as const) for (let n = free.slice(0, 60).filter((c) => c.role === role).length; n < 10; n++) { const c = generateCoach(rng, ids(world), { role, prestige: rng.range(3, 32) }); world.coaches[c.id] = c; }
}

const fits = (c: Coach, t: TeamState) => c.prestige + c.level * 0.25 + (c.almaMater === t.id ? 8 : 0) + (c.pipeline === TEAMS[t.id]!.state ? 4 : 0);
function findCoach(world: World, t: TeamState, role: Role, rng: Rng): Coach {
  const want = t.prestige * (role === 'HC' ? 0.8 : 0.55);
  let best: Coach | null = null, top = -1e9;
  for (const c of Object.values(world.coaches)) {
    if (c.isUser || c.teamId === t.id && !(role === 'HC' && c.role !== 'HC')) continue;
    const from = c.teamId === null ? null : world.teams[c.teamId]!;
    if (role === 'HC') { if (c.role === 'HC' && from && from.prestige > t.prestige - 12) continue; if (c.role !== 'HC' && c.prestige < want - 22) continue; }
    else if (c.role !== role || (from && from.prestige > t.prestige - 12)) continue;
    if (from && c.teamId !== t.id && isFirstYear(c, world.year)) continue;
    const s = fits(c, t) - Math.max(0, c.prestige - want - 25) * 1.2 - (from ? 4 : 0) + rng.normal(0, 6);
    if (s > top) { top = s; best = c; }
  }
  if (!best || top < want - 30) { best = generateCoach(rng, ids(world), { role, prestige: clamp(want + rng.normal(0, 8), 3, 90) }); world.coaches[best.id] = best; }
  return best;
}
/** Fills open chairs from the most attractive job down. A hire may open another chair, which is filled in turn. */
function fillAll(world: World, rng: Rng): void {
  for (let pass = 0; pass < 400; pass++) {
    let open: { t: TeamState; role: Role } | null = null;
    for (const t of world.teams) for (const role of ['HC', 'OC', 'DC'] as const) {
      const v = t[slot(role)]; if (v !== null && v !== -1) continue;
      if (!open || (role === 'HC' && open.role !== 'HC') || ((role === 'HC') === (open.role === 'HC') && t.prestige > open.t.prestige)) open = { t, role };
    }
    if (!open) return;
    const { t, role } = open;
    // After many moves stop poaching, so the chain always ends.
    const c = pass < 250 ? findCoach(world, t, role, rng) : (() => { const n = generateCoach(rng, ids(world), { role, prestige: t.prestige * 0.5 }); world.coaches[n.id] = n; return n; })();
    const from = c.teamId; assign(world, c, t.id, role);
    if (role === 'HC') news(world, `${TEAMS[t.id]!.name} hires ${coachName(c)} as head coach${from !== null && from !== t.id ? ` from ${TEAMS[from]!.name}` : ''}`, t.id, t.prestige > 60);
  }
}

const userFit = (world: World, u: Coach, t: TeamState) => u.prestige + 10 + (world.interestedIn.includes(t.id) ? 8 : 0) + (u.almaMater === t.id ? 6 : 0) - t.prestige * 0.85;
/** Every chair is filled when this returns. Teams in world.jobOffers still want the user: takeJob replaces the coach they just hired. */
export function carousel(world: World, rng: Rng): void {
  const user = world.coaches[world.userCoach]!; world.jobOffers = []; world.fired = false;
  recordCoachSeasons(world, rng);
  const opened = new Set<number>();
  for (const c of Object.values(world.coaches)) {
    if (c.isUser) continue;
    if (c.age >= 60 && rng.chance((c.age - 59) * 0.05)) {
      if (c.teamId !== null && c.role === 'HC') { opened.add(c.teamId); news(world, `${coachName(c)} retires after ${c.w} wins`, c.teamId, c.w > 120); }
      assign(world, c, null, c.role); delete world.coaches[c.id]; continue;
    }
    if (c.teamId === null || isFirstYear(c, world.year)) continue;
    const t = world.teams[c.teamId]!;
    if (c.role === 'HC') {
      const shield = clamp((c.prestige - t.prestige) * 0.15, -4, 8), line = 32 - shield;
      if (c.security < line && rng.chance(0.85) || (c.contract <= 0 && c.security < 45)) { opened.add(t.id); news(world, `${TEAMS[t.id]!.name} fires ${coachName(c)}`, t.id, t.prestige > 60); assign(world, c, null, 'HC'); c.prestige = Math.max(1, c.prestige - 6); }
    } else if (t.id !== world.userTeam && rng.chance(0.08)) assign(world, c, null, c.role);
  }
  if (user.teamId !== null && !isFirstYear(user, world.year) && (user.security < 20 || (user.contract <= 0 && user.security < 35))) {
    world.fired = true; news(world, `${TEAMS[user.teamId]!.name} fires ${coachName(user)}`, user.teamId, true); assign(world, user, null, 'HC'); user.prestige = Math.max(1, user.prestige - 6);
  }
  const old = world.userTeam;
  fillAll(world, rng);
  // HC jobs that changed hands, including those opened by a chain of hires.
  for (const t of world.teams) if (t.id !== old && justHired(world.coaches[t.hc]!)) opened.add(t.id);
  const picks = [...opened].filter((id) => id !== old).map((id) => ({ t: world.teams[id]!, fit: userFit(world, user, world.teams[id]!) })).filter((x) => x.fit > 0 || world.fired).sort((a, b) => b.t.prestige - a.t.prestige || a.t.id - b.t.id);
  const offers = (world.fired ? picks.filter((x) => x.t.prestige < Math.max(25, world.teams[old]!.prestige)) : picks).slice(0, 6).map((x) => x.t);
  if (world.fired && offers.length < 3) for (const t of world.teams.slice().sort((a, b) => a.prestige - b.prestige || a.id - b.id)) { if (offers.length >= 3) break; if (t.id !== old && !offers.includes(t)) offers.push(t); }
  world.jobOffers = offers.map((t) => ({ teamId: t.id, points: contractPoints(t.prestige, user.prestige), years: rng.int(3, 5) }));
  fillPool(world, rng);
}

/** Toggles interest in a job. Showing interest costs a little job security. */
export function expressInterest(world: World, teamId: number): string | null {
  const i = world.interestedIn.indexOf(teamId);
  if (i >= 0) { world.interestedIn.splice(i, 1); return null; }
  if (teamId === world.userTeam) return 'This is your current team';
  if (!world.teams[teamId]) return 'Unknown team';
  if (world.interestedIn.length >= 6) return 'You can show interest in up to 6 jobs';
  const u = world.coaches[world.userCoach]!; u.security = clamp(u.security - INTEREST_HIT, 0, 100);
  world.interestedIn.push(teamId); return null;
}
export function takeJob(world: World, teamId: number, rng: Rng): string | null {
  const o = world.jobOffers.find((x) => x.teamId === teamId); if (!o) return 'This team has not offered you a job';
  const u = world.coaches[world.userCoach]!, old = world.userTeam;
  assign(world, u, teamId, 'HC'); u.contract = o.years; u.security = 65; u.points += o.points;
  world.userTeam = teamId; world.fired = false; world.jobOffers = []; world.interestedIn = [];
  fillAll(world, rng);
  for (const id of [teamId, old]) { world.teams[id]!.ad.goals = []; makeGoals(world, id, rng); }
  news(world, `${coachName(u)} takes over at ${TEAMS[teamId]!.name}`, teamId, true); return null;
}

export function coordinatorPool(world: World, teamId: number, role: 'OC' | 'DC'): { coach: Coach; cost: number }[] {
  const t = world.teams[teamId]!;
  return Object.values(world.coaches)
    .filter((c) => !c.isUser && c.role === role && c.teamId !== teamId && (c.teamId === null || world.teams[c.teamId]!.prestige < t.prestige + 5))
    .map((coach) => ({ coach, cost: coordinatorCost(coach.level, coach.prestige, t.prestige, coach.teamId === null) }))
    .sort((a, b) => b.coach.prestige - a.coach.prestige || a.coach.id - b.coach.id).slice(0, 40);
}
export function hireCoordinator(world: World, teamId: number, role: 'OC' | 'DC', candidateId: number, rng: Rng): string | null {
  if (world.phase === 'regular') return 'Coordinators can only change after the regular season';
  const pick = coordinatorPool(world, teamId, role).find((x) => x.coach.id === candidateId); if (!pick) return 'This coach is not available';
  const err = spend(world.teams[teamId]!, pick.cost, 'staff'); if (err) return err;
  assign(world, pick.coach, teamId, role); fillAll(world, rng);
  news(world, `${TEAMS[teamId]!.name} hires ${coachName(pick.coach)} as ${role}`, teamId); return null;
}
