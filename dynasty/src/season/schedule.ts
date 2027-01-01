import type { Game, World } from '../core/types';
import type { Rng } from '../core/rng';
import { CONFS, TEAMS } from '../data/teams';
import { miles } from '../core/util';
import { RIVALRIES, rivalryOf, teamIdByName } from './rivalries';

/**
 * Three steps: pick who plays whom (a 12-regular graph), put games in weeks (edge coloring), pick hosts.
 * Week 13 takes a matching first, so the other weeks need degree <= 12 in 13 colors, which Vizing's theorem always allows.
 */
interface Edge { a: number; b: number; conf: boolean; locked: boolean; week: number; home: number }
const WEEKS = 13; // weeks 0..12 are colored, 13 is rivalry week
const ND = teamIdByName('Notre Dame');
const isPower = (t: number) => t === ND || CONFS[TEAMS[t]!.conf].power;

export function buildSchedule(world: World, rng: Rng): Game[] {
  const n = TEAMS.length;
  const adj: Map<number, Edge>[] = TEAMS.map(() => new Map());
  const edges = new Set<Edge>();
  const add = (a: number, b: number, conf: boolean, locked = false) => { const e: Edge = { a, b, conf, locked, week: -1, home: a }; edges.add(e); adj[a]!.set(b, e); adj[b]!.set(a, e); };
  const del = (e: Edge) => { edges.delete(e); adj[e.a]!.delete(e.b); adj[e.b]!.delete(e.a); };
  const linked = (a: number, b: number) => adj[a]!.has(b);

  // 1a. Conference games: circulant graph over a shuffled order, then rivalries swapped in without changing degrees.
  for (const conf of Object.keys(CONFS) as (keyof typeof CONFS)[]) {
    const ids = rng.shuffle(TEAMS.filter((t) => t.conf === conf).map((t) => t.id));
    const m = ids.length; const k = Math.min(CONFS[conf].games, m - 1);
    if (k <= 0) continue;
    for (let d = 1; d <= k >> 1; d++) for (let i = 0; i < m; i++) if (!linked(ids[i]!, ids[(i + d) % m]!)) add(ids[i]!, ids[(i + d) % m]!, true);
    if (k % 2) for (let i = 0; i < m >> 1; i++) add(ids[i]!, ids[i + (m >> 1)]!, true); // odd sizes leave one team a game short, filled outside
    for (const r of RIVALRIES) {
      if (TEAMS[r.a]!.conf !== conf || TEAMS[r.b]!.conf !== conf) continue;
      const cur = adj[r.a]!.get(r.b);
      if (cur) { cur.locked = true; continue; }
      const xs = rng.shuffle([...adj[r.a]!.values()].filter((e) => !e.locked)); const ys = rng.shuffle([...adj[r.b]!.values()].filter((e) => !e.locked));
      swap: for (const ex of xs) for (const ey of ys) {
        const x = ex.a === r.a ? ex.b : ex.a; const y = ey.a === r.b ? ey.b : ey.a;
        if (x === y || linked(x, y)) continue;
        del(ex); del(ey); add(r.a, r.b, true, true); add(x, y, true); break swap;
      }
    }
  }

  // 1b. Nonconference games.
  const need = TEAMS.map((t) => 12 - adj[t.id]!.size);
  const ok = (a: number, b: number) => a !== b && !linked(a, b) && (TEAMS[a]!.conf !== TEAMS[b]!.conf || TEAMS[a]!.conf === 'IND');
  const addNon = (a: number, b: number, locked: boolean) => { add(a, b, false, locked); need[a]!--; need[b]!--; };
  for (const r of RIVALRIES) if (need[r.a]! > 0 && need[r.b]! > 0 && ok(r.a, r.b) && rng.chance(r.freq)) addNon(r.a, r.b, true);
  const acc = rng.shuffle(TEAMS.filter((t) => t.conf === 'ACC').map((t) => t.id));
  for (const id of acc) if (adj[ND]!.size < 7 && need[id]! > 1 && ok(ND, id)) addNon(ND, id, false);
  const fit = (a: number, b: number) => {
    const A = TEAMS[a]!, B = TEAMS[b]!; const pa = isPower(a), pb = isPower(b);
    const tier = a === ND || b === ND ? (pa && pb ? 5 : 1.5) : pa && pb ? 0.9 : pa || pb ? 5 : 1.6;
    return (need[b]! * tier) / (1 + miles(A.lat, A.lon, B.lat, B.lon) / 500);
  };
  for (;;) {
    let a = -1; let best = 0;
    for (let t = 0; t < n; t++) { const v = need[t]! > 0 ? need[t]! + (t === ND ? 20 : 0) + (isPower(t) ? 3 : 0) + rng.next() : 0; if (v > best) { best = v; a = t; } }
    if (a < 0) break;
    const c: number[] = []; for (let b = 0; b < n; b++) if (need[b]! > 0 && ok(a, b)) c.push(b);
    if (c.length) { addNon(a, rng.weighted(c, (b) => fit(a, b)), false); continue; }
    // Dead end: split an existing game x-y between the teams that still need one.
    let b = need[a]! >= 2 ? a : -1;
    if (b < 0) for (let t = 0; t < n; t++) if (t !== a && need[t]! > 0) b = t;
    if (b < 0) break; // odd total, cannot happen with the real conference sizes
    for (const e of rng.shuffle([...edges].filter((q) => !q.conf && !q.locked))) {
      const [x, y] = ok(a, e.a) && ok(b, e.b) ? [e.a, e.b] : [e.b, e.a];
      if (!ok(a, x) || !ok(b, y)) continue;
      del(e); need[x]!++; need[y]!++; addNon(a, x, false); addNon(b, y, false); break;
    }
  }

  // 2. Weeks.
  const at: (Edge | null)[][] = TEAMS.map(() => Array<Edge | null>(WEEKS + 1).fill(null));
  const set = (e: Edge, w: number) => { e.week = w; at[e.a]![w] = e; at[e.b]![w] = e; };
  const tryLast = (e: Edge | undefined) => { if (e && !at[e.a]![WEEKS] && !at[e.b]![WEEKS]) set(e, WEEKS); };
  for (const r of RIVALRIES) if (r.main) tryLast(adj[r.a]!.get(r.b));
  const mix = rng.shuffle([...edges]);
  for (const e of mix) if (e.conf) tryLast(e);
  for (const e of mix) tryLast(e);
  for (const e of mix) if (e.week < 0) colorEdge(e, at, adj, rng);
  settleWeeks(at, rng);

  // 3. Hosts: preference first, then reverse paths until everyone has 5 to 7 home games.
  const home = Array<number>(n).fill(0);
  const list = [...edges];
  const confHome = Array<number>(n).fill(0);
  for (const e of list) {
    const r = e.locked ? rivalryOf(e.a, e.b) : undefined;
    if (r) e.home = world.year % 2 ? r.a : r.b;
    else if (e.conf) e.home = confHome[e.a]! === confHome[e.b]! ? (rng.chance(0.5) ? e.a : e.b) : confHome[e.a]! < confHome[e.b]! ? e.a : e.b;
    else if (isPower(e.a) !== isPower(e.b)) e.home = isPower(e.a) === rng.chance(0.92) ? e.a : e.b;
    else e.home = rng.chance(0.5) ? e.a : e.b;
    home[e.home]!++; if (e.conf) confHome[e.home]!++;
  }
  const repair = (from: number, dir: 1 | -1): boolean => {
    // dir 1: `from` hosts too many, walk along its home games to a team that can take one more. dir -1: the mirror.
    for (const useLocked of [false, true]) {
      const back = new Map<number, Edge | null>([[from, null]]); const q = [from];
      for (let i = 0; i < q.length; i++) {
        const u = q[i]!;
        if (u !== from && (dir === 1 ? home[u]! < 6 : home[u]! > 6)) {
          let v = u;
          for (let e = back.get(v); e; e = back.get(v)) { const p = e.a === v ? e.b : e.a; e.home = dir === 1 ? v : p; v = p; }
          home[from]! -= dir; home[u]! += dir; return true;
        }
        for (const e of adj[u]!.values()) { const v = e.a === u ? e.b : e.a; if ((e.home === u) !== (dir === 1) || back.has(v) || (e.locked && !useLocked)) continue; back.set(v, e); q.push(v); }
      }
    }
    return false;
  };
  for (let t = 0; t < n; t++) { while (home[t]! > 7 && repair(t, 1)); while (home[t]! < 5 && repair(t, -1)); }

  const games: Game[] = list.map((e) => {
    const r = rivalryOf(e.a, e.b); const away = e.home === e.a ? e.b : e.a;
    return { id: 0, year: world.year, week: e.week, kind: 'reg', home: e.home, away, neutral: !!r?.venue, conf: e.conf, ...(r ? { rivalry: r.name } : {}), ...(r?.venue ? { venue: r.venue } : {}), played: false, hs: 0, as: 0, ot: 0 };
  });
  games.sort((x, y) => x.week - y.week || x.home - y.home);
  for (const g of games) g.id = world.nextId++;
  return games;
}

/** Misra and Gries: colors one more edge with max degree + 1 colors, always succeeds. */
function colorEdge(e0: Edge, at: (Edge | null)[][], adj: Map<number, Edge>[], rng: Rng): void {
  const u = e0.a;
  const free = (v: number, c: number) => !at[v]![c];
  const aFree = (v: number) => { const o: number[] = []; for (let c = 0; c < WEEKS; c++) if (!at[v]![c]) o.push(c); return o.length > 1 && o[0] === 0 ? o[rng.int(1, o.length - 1)]! : rng.pick(o); };
  const col = (v: number) => adj[u]!.get(v)!.week;
  const fan = [e0.b]; const inFan = new Set(fan);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [v, e] of adj[u]!) if (!inFan.has(v) && e.week >= 0 && e.week < WEEKS && free(fan[fan.length - 1]!, e.week)) { fan.push(v); inFan.add(v); grew = true; break; }
  }
  const c = aFree(u); const d = aFree(fan[fan.length - 1]!);
  if (c !== d) flip(u, d, c, at);
  let w = -1;
  for (let i = 0; i < fan.length; i++) {
    if (i > 0 && !free(fan[i - 1]!, col(fan[i]!))) break;
    if (free(fan[i]!, d)) { w = i; break; }
  }
  if (w < 0) throw new Error('Edge coloring failed');
  for (let i = 0; i < w; i++) { const next = adj[u]!.get(fan[i + 1]!)!; const wk = next.week; at[u]![wk] = null; at[fan[i + 1]!]![wk] = null; next.week = -1; const e = adj[u]!.get(fan[i]!)!; e.week = wk; at[u]![wk] = e; at[fan[i]!]![wk] = e; }
  const last = adj[u]!.get(fan[w]!)!; last.week = d; at[u]![d] = last; at[fan[w]!]![d] = last;
}

/** Edges of the two-week chain that contains v. */
function chain(v: number, a: number, b: number, at: (Edge | null)[][]): Edge[] {
  const out = new Set<Edge>();
  for (const start of [a, b]) {
    let x = v, c = start;
    for (let e = at[x]![c]; e && !out.has(e); e = at[x]![c]) { out.add(e); x = e.a === x ? e.b : e.a; c = c === a ? b : a; }
  }
  return [...out];
}
function flip(v: number, a: number, b: number, at: (Edge | null)[][], es = chain(v, a, b, at)): void {
  for (const e of es) { if (at[e.a]![e.week] === e) at[e.a]![e.week] = null; if (at[e.b]![e.week] === e) at[e.b]![e.week] = null; }
  for (const e of es) { e.week = e.week === a ? b : a; }
  for (const e of es) { at[e.a]![e.week] = e; at[e.b]![e.week] = e; }
}
/** Nonconference early, conference late, week 0 nearly empty. Chain swaps keep the schedule valid. */
function settleWeeks(at: (Edge | null)[][], rng: Rng): void {
  const cost = (e: Edge, w: number) => (w === 0 ? 6 : 0) + (e.conf ? Math.max(0, 4 - w) : Math.max(0, w - 3) * 0.8);
  for (let i = 0; i < 14000; i++) {
    const v = rng.int(0, at.length - 1); const a = rng.int(0, WEEKS - 1); const b = rng.int(0, WEEKS - 1);
    if (a === b) continue;
    const es = chain(v, a, b, at); let d = 0;
    for (const e of es) d += cost(e, e.week === a ? b : a) - cost(e, e.week);
    if (d < 0 || (d === 0 && rng.chance(0.5))) flip(v, a, b, at, es);
  }
}
