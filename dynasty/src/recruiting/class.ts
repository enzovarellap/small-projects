import type { Player, Pos, Recruit, World } from '../core/types';
import { POSITIONS } from '../core/types';
import type { Rng } from '../core/rng';
import { clamp } from '../core/util';
import { team as seed } from '../data/teams';
import { deps } from './deps';
import { bestPitch, expectedNil, prestigeFit, seedInterest } from './interest';
import { ROSTER_MAX, SIBLING, TARGET_DEPTH, planOf, projectedRosters, refund, talentStars } from './rules';
import { commit } from './week';

/** A new class for world.year, every school's interest seeded, boards empty. */
export function startClass(w: World, rng: Rng): void {
  const recruits: Record<number, Recruit> = {};
  w.recruiting = { year: w.year, recruits, boards: Object.fromEntries(w.teams.map((t) => [t.id, {}])), hoursUsed: {}, portalOpen: false };
  for (const r of deps().generateRecruitClass(rng, () => w.nextId++, w.year)) {
    r.stage = 'open'; r.committedTo = null; r.signed = false; r.scouted = 0; r.knownMotivations = 0; r.visits = []; r.news = []; r.swayed = {};
    r.nilExpected ||= expectedNil(r);
    seedInterest(w, r, rng); recruits[r.id] = r;
  }
}

/** Opens the portal: leavers (teamId still set to the old school) join the undecided high school prospects. */
export function openPortal(w: World, leavers: Player[], rng: Rng): void {
  const rec = w.recruiting; rec.portalOpen = true; rec.hoursUsed = {};
  const byPos: Record<string, number> = {};
  [...leavers].sort((a, b) => b.ovr - a.ovr).forEach((p, i) => {
    const from = p.teamId; delete w.players[p.id]; p.teamId = -1; p.nil = 0; delete p.wantsRedshirt;
    byPos[p.pos] = (byPos[p.pos] ?? 0) + 1;
    const r: Recruit = {
      id: w.nextId++, player: p, kind: 'transfer', fromTeam: from, natRank: i + 1, posRank: byPos[p.pos]!, stateRank: 0, gem: 0, pitch: bestPitch(p), stage: 'open', influence: {}, top: [], committedTo: null,
      nilExpected: p.nilExpected, swayed: {}, scouted: 1, knownMotivations: 3, signed: false, visits: [], news: [`Entered the transfer portal from ${seed(from).name}.`],
    };
    r.nilExpected = Math.max(r.nilExpected, expectedNil(r)); seedInterest(w, r, rng, from); rec.recruits[r.id] = r;
  });
}

/** Ranking value of one signee, close to how the services weigh stars and national rank. */
export function signeeValue(r: Recruit): number {
  const s = talentStars(r), frac = r.kind === 'transfer' ? clamp((r.player.ovr - 60) / 35, 0, 1) : clamp(1 - r.natRank / 4100, 0, 1);
  return [0, 2, 5, 11, 20, 29][s]! + frac * 4;
}
export interface ClassRank { teamId: number; rank: number; points: number; signees: number[]; commits: number; nil: number; stars: [number, number, number, number, number] }
/** Live class rankings: signees plus verbal and hard commits. Sorted best first. */
export function classRankings(w: World): ClassRank[] {
  const by: Recruit[][] = w.teams.map(() => []);
  for (const k in w.recruiting.recruits) { const r = w.recruiting.recruits[k]!; if (r.committedTo !== null) by[r.committedTo]!.push(r); }
  const out = by.map((list, teamId): ClassRank => {
    const v = list.map(signeeValue).sort((a, b) => b - a), stars: ClassRank['stars'] = [0, 0, 0, 0, 0];
    let nil = 0; for (const r of list) { stars[talentStars(r) - 1]!++; nil += r.stage === 'committed' ? r.player.nil : planOf(w, teamId, r.id)?.nil ?? 0; }
    return { teamId, rank: 0, points: Math.round(v.reduce((s, x, i) => s + x * Math.exp(-(i * i) / 242), 0) * 100) / 100, signees: list.map((r) => r.player.id), commits: list.length, nil, stars };
  }).sort((a, b) => b.points - a.points || a.teamId - b.teamId);
  out.forEach((c, i) => { c.rank = i + 1; }); return out;
}

/**
 * National signing day. Verbals lock, the undecided pick a school that has room, then every CPU and user
 * roster is filled to 85 by position need. Returns the signed players, already in world.players.
 */
export function signClass(w: World, rng: Rng): Player[] {
  const rec = w.recruiting, counts = projectedRosters(w);
  const room = (t: number) => ROSTER_MAX - counts.total[t]!, need = (t: number, p: Pos) => TARGET_DEPTH[p] - counts.pos[t]![p];
  const join = (r: Recruit, t: number) => { counts.total[t]!++; counts.pos[t]![r.player.pos]++; commit(w, r, t, 'signed with'); };
  const list = Object.values(rec.recruits).sort((a, b) => talentStars(b) - talentStars(a) || a.natRank - b.natRank);
  for (const r of list) if (r.stage === 'verbal') commit(w, r, r.committedTo!, 'signed with');
  for (const r of list) { // undecided prospects take their best real option
    if (r.stage === 'committed') continue;
    const t = r.top.find((x) => planOf(w, x, r.id)?.scholarship && room(x) > 0 && (need(x, r.player.pos) > 0 || talentStars(r) >= 4)) ?? r.top.find((x) => x !== w.userTeam && room(x) > 0 && need(x, r.player.pos) > 0);
    if (t !== undefined) join(r, t);
  }
  const move = (r: Recruit, p: Pos) => { const pl = r.player; pl.pos = p; const f = deps().computeOvr; if (f) pl.ovr = f(p, pl.attrs); };
  const fits = (r: Recruit, p: Pos) => r.player.pos === p || SIBLING[r.player.pos] === p;
  // fill real holes first, one player per school per lap so nobody hoards
  const free: Partial<Record<Pos, Recruit[]>> = {};
  for (const r of list) if (r.stage !== 'committed') (free[r.player.pos] ??= []).push(r);
  const grab = (t: number, p: Pos): boolean => {
    const prestige = w.teams[t]!.prestige; let best: Recruit | null = null, score = -1;
    for (const q of [p, SIBLING[p]]) for (const r of (q ? free[q]?.slice(0, 25) ?? [] : [])) {
      if (!fits(r, p) || r.fromTeam === t) continue;
      const s = prestigeFit(prestige, talentStars(r)) * 40 + r.player.ovr * 0.5 - (q === p ? 0 : 4) + rng.range(0, 6); if (s > score) { score = s; best = r; }
    }
    if (!best) return false;
    const src = free[best.player.pos]!; src.splice(src.indexOf(best), 1);
    if (best.player.pos !== p) move(best, p); join(best, t); return true;
  };
  const teams = w.teams.map((s) => s.id).sort((a, b) => w.teams[b]!.prestige - w.teams[a]!.prestige);
  for (let lap = 0, moved = true; moved && lap < ROSTER_MAX; lap++) {
    moved = false;
    for (const t of teams) {
      if (room(t) <= 0) continue;
      const wants = POSITIONS.filter((p) => need(t, p) > 0).sort((a, b) => need(t, b) / TARGET_DEPTH[b] - need(t, a) / TARGET_DEPTH[a]);
      if (wants.some((p) => grab(t, p))) { moved = true; continue; }
      const any = POSITIONS.filter((p) => p !== 'K' && p !== 'P' && p !== 'FB' && free[p]?.length).sort((a, b) => need(t, b) - need(t, a))[0];
      if (any && grab(t, any)) moved = true;
    }
  }

  const signed: Player[] = [];
  const numbers = new Map<number, Set<number>>();
  for (const k in w.players) { const p = w.players[k]!; if (p.teamId >= 0) { let s = numbers.get(p.teamId); if (!s) numbers.set(p.teamId, (s = new Set())); s.add(p.num); } }
  for (const r of list) {
    if (r.stage !== 'committed') continue;
    const p = r.player, t = r.committedTo!; r.signed = true;
    p.teamId = t; p.nilExpected = Math.max(p.nil, r.nilExpected);
    const used = numbers.get(t) ?? new Set<number>(); for (let i = 0; used.has(p.num) && i < 99; i++) p.num = (p.num % 99) + 1; used.add(p.num); numbers.set(t, used);
    w.players[p.id] = p; signed.push(p);
  }
  for (const t in rec.boards) for (const id in rec.boards[t]) refund(w, Number(t), rec.boards[t as unknown as number]![id as unknown as number]!);
  rec.boards = Object.fromEntries(w.teams.map((t) => [t.id, {}])); rec.hoursUsed = {}; rec.portalOpen = false;
  w.lastClass = classRankings(w).map(({ teamId, rank, points, signees }) => ({ teamId, rank, points, signees }));
  for (const k in rec.recruits) if (!rec.recruits[k]!.signed) delete rec.recruits[k]; // the rest walk on elsewhere
  return signed;
}
