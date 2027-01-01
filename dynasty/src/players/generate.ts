import { ATTRS, POSITIONS, type Dev, type Player, type Pos, type Recruit, type TeamSeed, type Year } from '../core/types';
import { Rng } from '../core/rng';
import { clamp, miles } from '../core/util';
import { GROUPS, KEYS, KEY_OF, archetypesFor, computeOvr, rawOvr } from './groups';
import { FIRST, LAST, TOWNS, type Town } from './names';
import { DEALBREAKER_WEIGHT, PITCHES, type Pitch } from './pitches';
import { autoDepth, teamRatingsRaw } from './depth';

type Stars = 1 | 2 | 3 | 4 | 5;
const DEV_TABLE: Record<Stars, number[]> = { 1: [95, 5, 0, 0], 2: [90, 10, 0, 0], 3: [60, 35, 5, 0], 4: [35, 40, 20, 5], 5: [0, 25, 50, 25] };
const CAP: Record<Stars, [number, number]> = { 1: [8, 16], 2: [8, 18], 3: [10, 20], 4: [14, 20], 5: [16, 20] };
const PITCH_W = new Map(PITCHES.map((p) => [p, p.motivations.reduce((s, m) => s + (DEALBREAKER_WEIGHT[m] ?? 0), 0) || 7]));
const PWR = PITCHES.map((p) => PITCH_W.get(p)!);
const NUMS: Partial<Record<Pos, [number, number]>> = { QB: [1, 19], HB: [1, 34], FB: [30, 48], WR: [1, 19], TE: [80, 89], K: [90, 99], P: [90, 99], CB: [1, 31], FS: [1, 36], SS: [1, 36], LOLB: [5, 55], MLB: [5, 55], ROLB: [5, 55] };
const isOL = (p: Pos) => p === 'LT' || p === 'LG' || p === 'C' || p === 'RG' || p === 'RT';

/** Moves every rating along its slope until the overall is exactly `ovr`. */
export function setOvr(p: Player, ovr: number): void {
  for (let n = 0; n < 12; n++) {
    const d = ovr - rawOvr(p.pos, p.attrs); if (Math.abs(d) < 0.3) break;
    for (const k of KEYS[p.pos]) p.attrs[k.attr] = clamp(p.attrs[k.attr] + d * k.slope, 12, k.max);
  }
  for (const k of KEYS[p.pos]) p.attrs[k.attr] = Math.round(p.attrs[k.attr] * 10) / 10;
  p.ovr = computeOvr(p.pos, p.attrs);
}
const rollDev = (rng: Rng, stars: Stars, shift = 0): Dev => clamp(rng.weighted([0, 1, 2, 3], (i) => DEV_TABLE[stars][i]!) + shift, 0, 3) as Dev;

function makePlayer(rng: Rng, id: number, pos: Pos, ovr: number, stars: Stars, dev: Dev, year: Year, town: Town, entry = ovr): Player {
  const arch = rng.weighted(archetypesFor(pos), (a) => (pos === 'QB' && a.name === 'Pure Runner' && stars === 5 ? 0 : a.w));
  const attrs = {} as Player['attrs']; for (const a of ATTRS) attrs[a] = rng.int(18, 34);
  for (const k of KEYS[pos]) attrs[k.attr] = k.base + k.slope * (ovr - 70) + rng.normal(0, 2.2 + 2 * k.slope);
  for (const [a, d] of arch.mod) attrs[a] += d;
  for (const k of KEYS[pos]) attrs[k.attr] = clamp(attrs[k.attr], 12, k.max);
  const pitch = pickPitch(rng), ht = clamp(Math.round(rng.normal(arch.ht, 1.3)), 66, 82), wt = Math.round(arch.wt + (ht - arch.ht) * 4 + rng.normal(0, arch.wt * 0.03));
  const nr = NUMS[pos] ?? (isOL(pos) ? [50, 79] : [40, 99]);
  const p: Player = {
    id, first: rng.pick(FIRST), last: rng.pick(LAST), pos, num: rng.int(nr[0]!, nr[1]!), year, redshirt: false, ht, wt,
    city: town.city, state: town.state, lat: town.lat, lon: town.lon, stars, dev, archetype: arch.name, attrs, ovr, levels: [], caps: [], xp: 0, sp: 0,
    teamId: -1, health: 100, injury: null, form: 0, practice: 'full', motivations: [...pitch.motivations], dealbreaker: dealbreaker(rng, pitch, stars),
    nil: 0, nilExpected: 0, stats: {}, career: [], awards: [], draft: null,
  };
  setOvr(p, ovr); fillLevels(p, rng, entry);
  return p;
}
function fillLevels(p: Player, rng: Rng, entry: number): void {
  const [lo, hi] = CAP[p.stars];
  p.levels = GROUPS[p.pos].map((g) => {
    let s = 0, w = 0; for (const a of g.attrs) { const k = KEY_OF[p.pos][a]!; s += k.w * (p.attrs[a] - k.base); w += k.w * k.slope; }
    const gap = clamp(s / w, -25, 25) + 70 - p.ovr; // group above or below the player's overall
    return clamp(Math.round((entry + gap - 40) / 3.6 + (p.ovr - entry) / 2), 0, 20);
  });
  p.caps = p.levels.map((l) => Math.max(l, Math.min(20, rng.int(lo, hi) + (p.dev === 2 ? rng.int(1, 2) : p.dev === 3 ? 2 : p.dev))));
}
const pickPitch = (rng: Rng): Pitch => rng.weighted(PITCHES, (_, i) => PWR[i]!);
/** One of the three motivations, asking for a better grade the better the player is. About 1 in 100 has none. */
function dealbreaker(rng: Rng, pitch: Pitch, stars: number): Player['dealbreaker'] {
  const keys = pitch.motivations.filter((m) => DEALBREAKER_WEIGHT[m]);
  if (!keys.length) return null;
  return { key: rng.weighted(keys, (m) => DEALBREAKER_WEIGHT[m]!), min: 14 + stars * 8 + rng.int(0, 15) };
}

/* ---------- Rosters ---------- */
export const ROSTER: Record<Pos, number> = { QB: 4, HB: 5, FB: 1, WR: 11, TE: 5, LT: 3, LG: 3, C: 3, RG: 3, RT: 3, LE: 4, RE: 4, DT: 7, LOLB: 4, MLB: 5, ROLB: 4, CB: 8, FS: 3, SS: 3, K: 1, P: 1 };
const SLOTS: Partial<Record<Pos, number>> = { WR: 3, DT: 2, CB: 3 };
/** 85 players whose best lineup rates within 1 of the program's rating. */
export function generateRoster(seed: TeamSeed, rng: Rng, nextId: () => number): Player[] {
  const towns = TOWNS.map((t) => ({ t, w: t.w * (0.06 + Math.exp(-miles(seed.lat, seed.lon, t.lat, t.lon) / 260)) * (t.state === seed.state ? 3 : 1) }));
  const level = 77 + (seed.ovr - 77) / 1.2, out: Player[] = [], used = new Set<string>();
  for (const pos of POSITIONS) for (let i = 0; i < ROSTER[pos]; i++) {
    const back = Math.max(0, i - ((SLOTS[pos] ?? 1) - 1)), target = clamp(Math.round(level - (back ? 4 + 2.6 * back : 0) + rng.normal(0, back ? 2.5 : 3)), 46, 97);
    const year = rng.weighted([0, 1, 2, 3] as Year[], (y) => (back === 0 ? [6, 20, 34, 40] : back === 1 ? [20, 32, 28, 20] : [48, 30, 14, 8])[y]!);
    const entry = target - [0, 4, 8, 11][year]!, s = entry + rng.normal(0, 2);
    let stars: Stars = s >= 78 ? 5 : s >= 70.5 ? 4 : s >= 62 ? 3 : s >= 54 ? 2 : 1;
    if ((pos === 'FB' || pos === 'K' || pos === 'P') && stars > 3) stars = 3;
    const dev = Math.max(rollDev(rng, stars), target >= 90 ? 1 + +rng.chance(0.5) : 0) as Dev;
    const p = makePlayer(rng, nextId(), pos, target, stars, dev, year, rng.weighted(towns, (t) => t.w).t, entry);
    p.redshirt = year > 0 && rng.chance(0.3); p.teamId = seed.id;
    for (let g = 0; g < 40 && used.has((isDef(pos) ? 'D' : 'O') + p.num); g++) p.num = rng.int(1, 99);
    used.add((isDef(pos) ? 'D' : 'O') + p.num); out.push(p);
  }
  for (let n = 0; n < 8; n++) {
    const d = seed.ovr - teamRatingsRaw(out, autoDepth(out)).ovr; if (Math.abs(d) < 0.45) break;
    const step = Math.sign(d) * Math.max(1, Math.round(Math.abs(d) / 1.2)); for (const p of out) setOvr(p, clamp(p.ovr + step, 42, 98));
  }
  return out;
}
/** Fewest players a team may take into camp at each position. Walk-ons fill the rest. */
export const CAMP_MIN: Record<Pos, number> = { QB: 2, HB: 2, FB: 1, WR: 4, TE: 2, LT: 1, LG: 1, C: 1, RG: 1, RT: 1, LE: 1, RE: 1, DT: 2, LOLB: 1, MLB: 2, ROLB: 1, CB: 3, FS: 1, SS: 1, K: 1, P: 1 };
export function walkOn(seed: TeamSeed, pos: Pos, rng: Rng, nextId: () => number): Player {
  const p = makePlayer(rng, nextId(), pos, clamp(Math.round(rng.normal(57, 3)), 48, 64), 1, 0, 0, rng.pick([...TOWNS].sort((a, b) => miles(seed.lat, seed.lon, a.lat, a.lon) - miles(seed.lat, seed.lon, b.lat, b.lon)).slice(0, 4)));
  p.teamId = seed.id; return p;
}
const isDef = (p: Pos) => ['LE', 'RE', 'DT', 'LOLB', 'MLB', 'ROLB', 'CB', 'FS', 'SS'].includes(p);

/* ---------- Recruit class ---------- */
export const CLASS_SIZE = 4100;
export const STAR_COUNT: Record<Stars, number> = { 5: 32, 4: 298, 3: 994, 2: 1771, 1: 1005 };
const POS_PCT: Record<Pos, number> = { WR: 17.7, HB: 11.4, CB: 7.5, QB: 6.5, MLB: 5.4, RT: 5.4, ROLB: 5.3, DT: 5.3, RE: 5.2, TE: 4.4, RG: 3.5, FS: 3.1, LOLB: 2.7, LE: 2.7, LT: 2.6, P: 2.5, C: 1.9, LG: 1.8, K: 1.8, SS: 1.8, FB: 1.4 };
/** mean, sd, min, max of the shown overall */
const OVR: Record<Stars, [number, number, number, number]> = { 5: [79, 1.9, 75, 84], 4: [74.5, 2.4, 69, 81], 3: [66.4, 3.3, 57, 81], 2: [58.8, 4.2, 47, 76], 1: [51.5, 4.2, 42, 69] };
const GEMS: Record<Stars, [number, number, number, number]> = { 5: [2, 4, 2, 6], 4: [30, 50, 40, 65], 3: [125, 175, 150, 200], 2: [5, 20, 20, 50], 1: [5, 15, 20, 35] };
/** 4,100 prospects with the mined mix. `player.stars` is the public rating; `gem` is the hidden truth. */
export function generateRecruitClass(rng: Rng, nextId: () => number, _year: number): Recruit[] {
  const positions: Pos[] = []; for (const p of POSITIONS) for (let i = Math.round((POS_PCT[p] * CLASS_SIZE) / 100); i > 0; i--) positions.push(p);
  while (positions.length > CLASS_SIZE) positions.splice(positions.indexOf('WR'), 1); while (positions.length < CLASS_SIZE) positions.push('WR');
  rng.shuffle(positions);
  const pool = { top: positions.filter((p) => p !== 'FB' && p !== 'K' && p !== 'P') , low: positions.filter((p) => p === 'FB' || p === 'K' || p === 'P') };
  const five: Pos[] = [], rest: Pos[] = []; for (const p of pool.top) (five.length < 32 && p !== 'C' ? five : rest).push(p);
  const four = rest.splice(0, 298), others = rng.shuffle([...rest, ...pool.low]);
  const out: (Recruit & { shown: number })[] = []; let oi = 0;
  for (const stars of [5, 4, 3, 2, 1] as Stars[]) {
    const n = STAR_COUNT[stars], [blo, bhi, glo, ghi] = GEMS[stars], busts = rng.int(blo, bhi), gems = rng.int(glo, ghi), [m, sd, lo, hi] = OVR[stars];
    // shuffled, or the order they are created in gives the verdict away: every list breaks ties by it
    const verdict = rng.shuffle(Array.from({ length: n }, (_, i): -1 | 0 | 1 => (i < busts ? -1 : i < busts + gems ? 1 : 0)));
    for (let i = 0; i < n; i++) {
      const pos = stars === 5 ? five[i]! : stars === 4 ? four[i]! : others[oi++]!;
      const gem = verdict[i]!;
      const shown = clamp(rng.normal(m, sd), lo, hi), ovr = clamp(Math.round(shown + gem * (stars === 5 ? rng.range(1, 3) : rng.range(3, 7))), lo, hi);
      const u = rng.next(), kind: Recruit['kind'] = stars <= 3 && u < (371 / 3770) ? 'juco' : 'hs', year: Year = kind === 'hs' ? 0 : u < 229 / 3770 ? 1 : 2;
      const p = makePlayer(rng, nextId(), pos, ovr, stars, rollDev(rng, stars, gem), year, rng.weighted(TOWNS, (t) => t.w));
      const pitch = PITCHES.find((x) => x.motivations.every((v, j) => v === p.motivations[j]))!;
      out.push({ shown: stars * 100 + shown + rng.normal(0, 1), id: p.id, player: p, kind, natRank: 0, posRank: 0, stateRank: 0, gem, pitch: pitch.key, stage: 'open', influence: {}, top: [], committedTo: null, nilExpected: 0, swayed: {}, scouted: 0, knownMotivations: 0, signed: false, visits: [], news: [] });
    }
  }
  out.sort((a, b) => b.shown - a.shown);
  const pr: Record<string, number> = {}, sr: Record<string, number> = {};
  return out.map(({ shown: _, ...r }, i) => { r.natRank = i + 1; r.posRank = pr[r.player.pos] = (pr[r.player.pos] ?? 0) + 1; r.stateRank = sr[r.player.state] = (sr[r.player.state] ?? 0) + 1; return r; });
}
