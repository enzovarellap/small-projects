import type { MapId, Site } from '../core/types';
import { MAPS } from '../data';

export interface NavRoute { id: string; site: Site; path: number[]; /** comprimento até cada nó */ cum: number[]; /** último índice ainda fora da vista das posições de defesa */ safe: number }
export interface Nav {
  n: number; x: Float32Array; y: Float32Array; z: Float32Array; los: Uint8Array; /** quantos nós cada nó vê */ expo: Float32Array; /** distância média de visão */ reach: Float32Array;
  start: Int32Array; adj: Int16Array; edge: Uint8Array;
  dist: (Float32Array | undefined)[]; next: (Int16Array | undefined)[]; rStart: Int32Array; rAdj: Int16Array; rLen: Float32Array;
  routes: NavRoute[]; site: Record<Site, number>; siteNodes: Record<Site, number[]>; hold: Record<Site, number[]>; spawnT: number[]; spawnCT: number[];
  /** posição entre os dois bombs, para quem roda */ mid: number[]; /** nós que veem cada nó de bomb, menos expostos primeiro */ post: Map<number, number[]>;
}
/** Teto de alcance da vista. Na Train todos os ângulos do bomb A se cruzam; sem teto o round acaba antes do plantio. */
export const SIGHT: Partial<Record<MapId, number>> = { de_train: 600 };
const cache: Partial<Record<MapId, Nav>> = {};
export function navOf(id: MapId): Nav { return (cache[id] ??= build(id)); }

function build(id: MapId): Nav {
  const m = MAPS[id], n = m.nodes.length, x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = m.nodes[i]!; x[i] = p[0]!; y[i] = p[1]!; z[i] = p[2]!; }
  const raw = atob(m.los), los = new Uint8Array(n * n), cap = SIGHT[id] ?? 1e9, expo = new Float32Array(n), reach = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const k = i * n + j; if (!((raw.charCodeAt(k >> 3) >> (7 - (k & 7))) & 1)) continue;
    const d = Math.hypot(x[i]! - x[j]!, y[i]! - y[j]!); if (d > cap) continue;
    los[k] = 1; expo[i]!++; reach[i]! += d;
  }
  for (let i = 0; i < n; i++) { reach[i]! /= Math.max(1, expo[i]!); expo[i]! /= n; }
  const E = m.edges.length / 2, start = new Int32Array(n + 1), rStart = new Int32Array(n + 1), adj = new Int16Array(E), rAdj = new Int16Array(E), rLen = new Float32Array(E), edge = new Uint8Array(n * n);
  for (let e = 0; e < E; e++) { start[m.edges[e * 2]! + 1]!++; rStart[m.edges[e * 2 + 1]! + 1]!++; }
  for (let i = 0; i < n; i++) { start[i + 1]! += start[i]!; rStart[i + 1]! += rStart[i]!; }
  const a = start.slice(), b = rStart.slice();
  for (let e = 0; e < E; e++) {
    const u = m.edges[e * 2]!, v = m.edges[e * 2 + 1]!, d = Math.hypot(x[u]! - x[v]!, y[u]! - y[v]!, z[u]! - z[v]!);
    adj[a[u]!++] = v; rLen[b[v]!] = d; rAdj[b[v]!++] = u; edge[u * n + v] = 1;
    if (d < 230) { los[u * n + v] = 1; los[v * n + u] = 1; } // vizinhos colados sempre se veem
  }
  // só planta dentro do bomb: a malha às vezes inclui a beirada vizinha
  const inside = (s: Site): number[] => { const zone = m.zones.indexOf(`Bombsite${s}`), l = m.siteNodes[s].filter((i) => m.nodes[i]![3] === zone); return l.length >= 5 ? l : m.siteNodes[s]; };
  const nav: Nav = { n, x, y, z, los, expo, reach, start, adj, edge, dist: new Array(n), next: new Array(n), rStart, rAdj, rLen, routes: [], site: m.site, siteNodes: { A: inside('A'), B: inside('B') }, hold: m.hold, spawnT: m.spawn.T, spawnCT: m.spawn.CT, mid: [], post: new Map() };
  for (const r of m.routes) {
    const cum = [0]; for (let i = 1; i < r.path.length; i++) cum.push(cum[i - 1]! + gap(nav, r.path[i - 1]!, r.path[i]!));
    const hs = m.hold[r.site], len = cum.at(-1)!; let safe = 1;
    for (let i = 1; i < r.path.length - 2 && cum[i]! < len * 0.82; i++) { if (cum[i]! > len * 0.3 && hs.some((h) => los[h * n + r.path[i]!])) break; safe = i; }
    nav.routes.push({ id: r.id, site: r.site, path: r.path, cum, safe });
  }
  const dA = distTo(nav, m.site.A), dB = distTo(nav, m.site.B), far = distTo(nav, m.spawn.T[0]!);
  nav.mid = [...new Set([...m.hold.A, ...m.hold.B])].sort((p, q) => dA[p]! + dB[p]! - far[p]! * 0.1 - (dA[q]! + dB[q]! - far[q]! * 0.1)).slice(0, 4);
  for (const s of ['A', 'B'] as const) for (const k of nav.siteNodes[s]) {
    const d = distTo(nav, k), c: number[] = [];
    for (let i = 0; i < n; i++) if (i !== k && los[i * n + k] && d[i]! > 200 && d[i]! < 1500) c.push(i);
    nav.post.set(k, c.sort((p, q) => expo[p]! - expo[q]!));
  }
  return nav;
}
export function gap(v: Nav, a: number, b: number): number { const dx = v.x[a]! - v.x[b]!, dy = v.y[a]! - v.y[b]!, dz = v.z[a]! - v.z[b]!; return Math.sqrt(dx * dx + dy * dy + dz * dz); }

const hk = new Float32Array(40000), hv = new Int16Array(40000);
/** Distância andando de cada nó até `t`. Calculada na primeira vez que alguém vai para lá. */
export function distTo(v: Nav, t: number): Float32Array {
  const got = v.dist[t]; if (got) return got;
  const D = new Float32Array(v.n).fill(1e9), N = new Int16Array(v.n).fill(-1); let size = 1;
  D[t] = 0; N[t] = t; hk[0] = 0; hv[0] = t;
  while (size > 0) {
    const d: number = hk[0]!, u: number = hv[0]!; size--;
    if (size > 0) {
      const k = hk[size]!, w = hv[size]!; let i = 0;
      for (;;) { let c = i * 2 + 1; if (c >= size) break; if (c + 1 < size && hk[c + 1]! < hk[c]!) c++; if (hk[c]! >= k) break; hk[i] = hk[c]!; hv[i] = hv[c]!; i = c; }
      hk[i] = k; hv[i] = w;
    }
    if (d > D[u]!) continue;
    const end: number = v.rStart[u + 1]!;
    for (let e: number = v.rStart[u]!; e < end; e++) {
      const w: number = v.rAdj[e]!, nd: number = Math.fround(d + v.rLen[e]!); if (nd >= D[w]!) continue;
      D[w] = nd; N[w] = u; let i = size++;
      while (i > 0) { const p = (i - 1) >> 1; if (hk[p]! <= nd) break; hk[i] = hk[p]!; hv[i] = hv[p]!; i = p; }
      hk[i] = nd; hv[i] = w;
    }
  }
  v.dist[t] = D; v.next[t] = N; return D;
}
export function nextTo(v: Nav, t: number): Int16Array { if (!v.next[t]) distTo(v, t); return v.next[t]!; }
