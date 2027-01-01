import { clamp, meets, money } from '../core/util';
import { TEAMS } from '../data/teams';
import type { Leaver, Player, Pos, SeasonArchive, World } from '../core/types';
import type { Rng } from '../core/rng';
import { coachXp } from './coaches';
import { gradeFor, STARTERS } from './grades';
import { modsFor } from './mods';
import { rosterIndex, spend } from './team';
import { willRedshirt } from '../players/progress';

export const PORTAL_TARGET = 2000;
const ROSTER_FLOOR = 46;
type Why = 'Transfer: playing time' | 'Transfer: dealbreaker' | 'Transfer: money';

export const canGoPro = (p: Player) => p.year === 2 || (p.year === 1 && p.redshirt);
/** Transfer risk. NFL risk depends on the national pool, see computeLeavers. */
export function leavingRisk(world: World, p: Player): { risk: number; reason: Why | 'NFL Draft' | 'None' } {
  const t = world.teams[p.teamId]; if (!t) return { risk: 0, reason: 'None' };
  const i = t.depth[p.pos]?.indexOf(p.id) ?? -1, bench = (i < 0 ? 3 : i) - STARTERS[p.pos] + 1;
  const time = bench <= 0 ? 0.03 : (p.year === 0 ? 0.12 : p.year === 1 ? 0.24 : 0.3) * (bench === 1 ? 0.75 : 1) * (p.stars >= 4 ? 1.25 : 1);
  let deal = 0;
  if (p.dealbreaker) { const g = gradeFor(world, t.id, p, p.dealbreaker.key); if (!meets(g, p.dealbreaker.min)) deal = clamp(0.15 + (p.dealbreaker.min - g) * 0.012, 0.15, 0.5); }
  const nil = p.nilExpected >= 5 ? clamp(1 - p.nil / p.nilExpected, 0, 1) * clamp(0.1 + p.nilExpected / 250, 0.1, 0.45) : 0;
  const raised = p.nilExpected > 0 && p.nil > p.nilExpected ? clamp(p.nil / p.nilExpected - 1, 0, 1) * 0.5 : 0;
  const risk = (1 - (1 - time) * (1 - deal) * (1 - nil)) * (1 - raised) * (1 - modsFor(world, t.id).retention / 100);
  const top = Math.max(time, deal, nil);
  return { risk: clamp(risk, 0, 0.95), reason: top === deal && deal > 0 ? 'Transfer: dealbreaker' : top === nil && nil > 0 ? 'Transfer: money' : 'Transfer: playing time' };
}

const DRAFT_POS: Partial<Record<Pos, number>> = { QB: 3, LT: 2, LE: 2, RE: 2, CB: 1.5, WR: 1.5, RT: 1, DT: 1, FB: -7, K: -14, P: -15, TE: -0.5, LG: -1, RG: -1, C: -1 };
export const draftScore = (world: World, p: Player) => p.ovr + (DRAFT_POS[p.pos] ?? 0) + (p.attrs.spd - 80) * 0.04 + (p.dev * 0.6) + modsFor(world, p.teamId).draftStock * 0.08;
/** Projected round for anyone who could be drafted this year, by id. */
export function draftProjection(world: World): Map<number, number> {
  const pool = Object.values(world.players).filter((p) => p.teamId >= 0 && (p.year === 3 || canGoPro(p))).map((p) => ({ p, s: draftScore(world, p) })).sort((a, b) => b.s - a.s || a.p.id - b.p.id);
  // Only about six in ten of the top names come out, so the projection reaches deeper than 224.
  return new Map(pool.slice(0, 340).map((x, i) => [x.p.id, Math.min(7, 1 + Math.floor(i / 48))]));
}

/** Everyone who wants to leave. Nobody is removed until removeLeavers. */
export function computeLeavers(world: World, rng: Rng): Leaver[] {
  const out: Leaver[] = [], proj = draftProjection(world), roster = rosterIndex(world);
  const stay = world.teams.map(() => 0), maybe: { p: Player; risk: number; reason: Leaver['reason'] }[] = [];
  const posLeft = world.teams.map(() => ({}) as Partial<Record<Pos, number>>);
  for (const t of world.teams) {
    const draftStay = modsFor(world, t.id).draftStay;
    for (const id of roster[t.id]!) {
      const p = world.players[id]!;
      if (p.year === 3 && !willRedshirt(p)) { out.push({ playerId: id, teamId: t.id, reason: (proj.get(id) ?? 9) <= 7 ? 'NFL Draft' : 'Graduated', persuadable: false }); continue; }
      const round = canGoPro(p) ? proj.get(id) : undefined;
      if (round) {
        let c = [0, 0.85, 0.55, 0.32, 0.18, 0.1, 0.05, 0.03][round]! * (1 - draftStay / 100);
        if (p.dealbreaker?.key === 'proPotential') c *= 1.25;
        if (p.nilExpected > 0 && p.nil > p.nilExpected) c *= 0.8;
        if (rng.chance(c)) { out.push({ playerId: id, teamId: t.id, reason: 'NFL Draft', persuadable: true }); continue; }
      }
      stay[t.id]!++; posLeft[t.id]![p.pos] = (posLeft[t.id]![p.pos] ?? 0) + 1;
      if (p.pos === 'K' || p.pos === 'P') continue;
      const r = leavingRisk(world, p); maybe.push({ p, risk: r.risk, reason: r.reason as Leaver['reason'] });
    }
  }
  // Scaled so the portal stays near its real size without losing the differences between players and programs.
  const scale = clamp(PORTAL_TARGET / Math.max(1, maybe.reduce((a, m) => a + m.risk, 0)), 0.5, 1.8);
  for (const m of maybe) {
    const id = m.p.teamId;
    if (stay[id]! <= ROSTER_FLOOR || (posLeft[id]![m.p.pos] ?? 0) <= 1) continue;
    if (!rng.chance(Math.min(0.95, m.risk * scale))) continue;
    stay[id]!--; posLeft[id]![m.p.pos]!--; out.push({ playerId: m.p.id, teamId: id, reason: m.reason, persuadable: true });
  }
  return out;
}

export const PERSUASIONS = 5;
export const persuadeChance = (world: World, l: Leaver, extraNil: number): number => {
  const p = world.players[l.playerId]!;
  return clamp((l.reason === 'NFL Draft' ? 0.15 : 0.3) + 0.45 * Math.min(1, extraNil / Math.max(10, p.nilExpected)) + modsFor(world, l.teamId).retention / 250, 0.05, 0.85);
};
/** One try per player, five per team a year. Extra NIL is only paid if he stays. */
export function persuade(world: World, playerId: number, rng: Rng, extraNil = 0): { error: string | null; stayed: boolean } {
  const no = (error: string) => ({ error, stayed: false }), l = world.leavers.find((x) => x.playerId === playerId), p = world.players[playerId];
  if (world.phase !== 'leaving') return no('Players can only be persuaded in the Players Leaving stage');
  if (!l || !p) return no('This player is not leaving');
  if (!l.persuadable) return no('Out of eligibility');
  if (l.attempted) return no('You already talked to this player');
  if (world.leavers.filter((x) => x.teamId === l.teamId && x.attempted).length >= PERSUASIONS) return no(`Only ${PERSUASIONS} conversations per year`);
  extraNil = Math.max(0, Math.round(extraNil));
  const t = world.teams[l.teamId]!; if (extraNil > t.dp) return no(`Not enough money: needs ${money(extraNil)}, has ${money(t.dp)}`);
  l.attempted = true; l.persuaded = rng.chance(persuadeChance(world, l, extraNil));
  if (l.persuaded) { spend(t, extraNil, 'rosterNil'); p.nil += extraNil; }
  return { error: null, stayed: l.persuaded };
}

/** Takes leavers off their teams, gives back unused NIL, returns the transfers for the portal. */
export function removeLeavers(world: World): Player[] {
  const portal: Player[] = [];
  for (const l of world.leavers) {
    const p = world.players[l.playerId]; if (!p || l.persuaded) continue;
    const t = world.teams[l.teamId]!;
    t.dp += p.nil; t.dpSpent.rosterNil = Math.max(0, t.dpSpent.rosterNil - p.nil); p.nil = 0;
    for (const pos in t.depth) { const d = t.depth[pos as Pos], i = d.indexOf(p.id); if (i >= 0) d.splice(i, 1); }
    delete world.players[p.id]; p.teamId = -1;
    if (l.reason.startsWith('Transfer')) portal.push(p);
  }
  return portal;
}

/** 7 rounds of 32. Call before removeLeavers. Writes the archive entry of this year and the drafted counts. */
export function runDraft(world: World, leavers: Leaver[], rng: Rng): SeasonArchive['draft'] {
  const pool = leavers.filter((l) => !l.persuaded && (l.reason === 'NFL Draft' || l.reason === 'Graduated')).map((l) => ({ l, p: world.players[l.playerId]! })).filter((x) => x.p)
    .map((x) => ({ ...x, s: draftScore(world, x.p) + rng.normal(0, 1.6) })).sort((a, b) => b.s - a.s || a.p.id - b.p.id).slice(0, 224);
  const list: SeasonArchive['draft'] = pool.map(({ p }, i) => {
    const round = Math.floor(i / 32) + 1; p.draft = { year: world.year, round, pick: i + 1 };
    const t = world.teams[p.teamId]!; t.allTime.drafted++; const last = t.recent[t.recent.length - 1]; if (last) last.drafted++;
    const hc = world.coaches[t.hc]; if (hc) coachXp(world, hc, 'drafted');
    return { pick: i + 1, round, playerId: p.id, name: `${p.first} ${p.last}`, pos: p.pos, teamId: p.teamId, ovr: p.ovr };
  });
  const arch = world.archive.find((a) => a.year === world.year); if (arch) arch.draft = list;
  const first = list[0]; if (first) world.news.unshift({ year: world.year, week: world.week, kind: 'program', text: `${first.name} (${first.pos}, ${TEAMS[first.teamId]!.name}) goes first in the NFL Draft`, teamId: first.teamId, big: true });
  return list;
}

const KEEP: Record<Pos, number> = { QB: 2, HB: 3, FB: 1, WR: 6, TE: 2, LT: 2, LG: 2, C: 2, RG: 2, RT: 2, LE: 2, RE: 2, DT: 4, LOLB: 2, MLB: 2, ROLB: 2, CB: 5, FS: 2, SS: 2, K: 1, P: 1 };
/** Who would be released to get down to the limit: lowest rated first, protecting depth and young talent. */
export function cutList(world: World, teamId: number, limit = 85): number[] {
  const list = Object.values(world.players).filter((p) => p.teamId === teamId), over = list.length - limit; if (over <= 0) return [];
  const count: Partial<Record<Pos, number>> = {}; for (const p of list) count[p.pos] = (count[p.pos] ?? 0) + 1;
  const value = (p: Player) => p.ovr + (3 - p.year) * 2.5 + p.dev * 2, cut: number[] = [];
  const sorted = list.sort((a, b) => value(a) - value(b) || a.id - b.id);
  for (const strict of [true, false]) for (const p of sorted) { if (cut.length >= over) break; if (cut.includes(p.id) || (strict && count[p.pos]! <= KEEP[p.pos])) continue; cut.push(p.id); count[p.pos]!--; }
  return cut;
}
/** Lets a player go: his NIL comes back and he leaves every depth list. */
export function releasePlayer(world: World, id: number): void {
  const p = world.players[id]; if (!p) return; const t = world.teams[p.teamId];
  if (t) { t.dp += p.nil; t.dpSpent.rosterNil = Math.max(0, t.dpSpent.rosterNil - p.nil); for (const pos in t.depth) { const d = t.depth[pos as Pos], i = d.indexOf(id); if (i >= 0) d.splice(i, 1); } }
  delete world.players[id];
}
export function cutDown(world: World, teamId: number, limit = 85): number[] {
  const cut = cutList(world, teamId, limit);
  for (const id of cut) releasePlayer(world, id);
  return cut;
}
