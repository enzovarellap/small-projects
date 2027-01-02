import type { EndHow, Frame, MapId, MatchPlayer, Nade, PlayerRound, RoundEvent, Side, Site, Tactic } from '../core/types';
import type { Rng } from '../core/rng';
import { distTo, gap, navOf, nextTo, type Nav, type NavRoute } from './nav';
import { GUN_IX, GUN_LIST, WEAPONS, type Gun } from './weapons';
import { ecoWeight } from './rating';
import { winProb } from './winprob';

/** Ajustes do motor, calibrados em engine.calib.test.ts. */
export const K = {
  /** quanto cada ponto de habilidade muda a precisão e a reação (s) */ skill: 0.0095, react: 0.001,
  /** vantagem de quem espera parado e custo de quem chega andando (s) */ hold: 0.1, move: 0.09, cover: 0.8,
  head: 0.185, acc: 1, awp: 1.18, smoke: 150,
};
/** A malha não mostra caixas e cantos: quanto a posição de defesa protege em cada mapa (menor = mais coberta). */
export const GRIP: Record<MapId, number> = { de_mirage: 1.22, de_inferno: 0.77, de_nuke: 1.12, de_dust2: 0.86, de_ancient: 0.82, de_anubis: 0.88, de_cache: 0.9, de_overpass: 0.92, de_train: 1.02, de_cbble: 1 };
let grip = 1;
const DT = 0.25, ROUND = 115, FUSE = 40, PLANT = 3.2;
export interface Fighter { p: MatchPlayer; g: PlayerRound; /** soma à habilidade: mapa, pausa */ edge: number }
export interface RoundOut {
  winner: Side; how: EndHow; duration: number; plant: Site | null; events: RoundEvent[]; frames: Frame[];
  kills: Float64Array; ecoK: Float64Array; dmg: Float64Array; ecoDmg: Float64Array; assists: Float64Array; swing: Float64Array; alive: Uint8Array; kast: Uint8Array; award: Float64Array;
  /** rota usada em rush e exec */ route: string | null; /** índices, -1 = ninguém */ openK: number; openD: number; clutch: number; gear: PlayerRound[];
}

// Estado do round em vetores reaproveitados: nada é alocado por tick. Índices 0 a 4 = time 0, 5 a 9 = time 1.
const f64 = (n = 10) => new Float64Array(n), i32 = (n = 10) => new Int32Array(n), u8 = (n = 10) => new Uint8Array(n);
const sd = u8(), hp = f64(), arm = i32(), kit = u8(), gun = i32(), sec = i32(), val = f64(), ammo = i32();
const px = f64(), py = f64(), pz = f64(), ox = f64(), oy = f64(), fx = f64(), fy = f64();
const U = i32(), W = i32(), prog = f64(), len = f64(), goal = i32(), node = i32(), walk = u8(), moving = u8(), still = f64(), startAt = f64(), busy = f64();
const target = i32(), nextShot = f64(), blind = f64(), blindBy = i32(), contact = f64(), ready = f64(100), lost = f64(100), hurt = f64(100), eff = f64();
const sFire = f64(), sAwp = f64(), sOpen = f64(), sClutch = f64(), sTrade = f64(), sUtil = f64(), sEntry = f64();
const nades = [i32(), i32(), i32(), i32()], NADES: Nade[] = ['smoke', 'flash', 'he', 'fire'];
const phase = i32(), rt = i32(), pi = i32(), stageN = i32(), goAt = f64(), spot = i32(), peek = f64(), order = i32();
const home = i32(), holdN = i32(), watch = i32(), mode = i32(), rotAt = f64();
const seenT = f64(), seenN = i32(), killAt = f64(), killedBy = i32(), diedAt = f64(), lastAllyDeath = f64(2);
const kills = f64(), ecoK = f64(), dmg = f64(), ecoDmg = f64(), assists = f64(), swing = f64(), award = f64(), alive = u8(), kast = u8();
const nx: Int16Array[] = new Array(10);
// fumaças e fogo ativos, granadas no ar
const MAXN = 48, smX = f64(MAXN), smY = f64(MAXN), smZ = f64(MAXN), smEnd = f64(MAXN), frN = i32(MAXN), frEnd = f64(MAXN), frBy = i32(MAXN), airT = f64(MAXN), airK = i32(MAXN), airN = i32(MAXN), airBy = i32(MAXN);
let smC = 0, frC = 0, airC = 0;
const drN = i32(32), drG = i32(32); let drC = 0;

let V: Nav, rng: Rng, F: Fighter[], ev: RoundEvent[], T = 0;
let nT = 0, nCT = 0, hpT = 0, hpCT = 0, eqT = 0, eqCT = 0;
let bomb = -1, bombN = -1, bombX = 0, bombY = 0, bombZ = 0, planted = -1, plantSite: Site | null = null, planter = -1, actEnd = 0, defuser = -1, lastKill = 0;
let openK = -1, openD = -1, clutchT = -1, clutchC = -1;
let tac: Tactic, site: Site = 'A', plantN = 0, committed = false, goT = 0, commitAt = 0, utilDone = false, mainR = 0, retakeGo = 0, smart = 0.5, ctSmart = 0.5;

const live = (i: number): boolean => hp[i]! > 0;
const isT = (i: number): boolean => sd[i] === 0;
const G = (i: number): Gun => GUN_LIST[gun[i]!]!;

// ---------- movimento ----------
function setGoal(i: number, n: number, slow = 0): void {
  walk[i] = slow; if (goal[i] === n) return;
  goal[i] = n; nx[i] = nextTo(V, n);
  if (U[i] !== W[i] && V.edge[W[i]! * V.n + U[i]!]) {
    const D = distTo(V, n);
    if (prog[i]! + D[U[i]!]! < len[i]! - prog[i]! + D[W[i]!]!) { const u = U[i]!; U[i] = W[i]!; W[i] = u; prog[i] = len[i]! - prog[i]!; }
  }
}
const there = (i: number): boolean => U[i] === W[i] && U[i] === goal[i];
function inFire(n: number): boolean { for (let k = 0; k < frC; k++) if (frEnd[k]! > T && gap(V, n, frN[k]!) < 160) return true; return false; }
function step(i: number, dist: number): void {
  while (dist > 0) {
    if (U[i] === W[i]) {
      if (U[i] === goal[i]) break;
      const n = nx[i]![U[i]!]!; if (n < 0) break;
      if (frC > 0 && !inFire(U[i]!) && inFire(n)) break;
      W[i] = n; prog[i] = 0; len[i] = gap(V, U[i]!, n);
    }
    const left = len[i]! - prog[i]!;
    if (dist < left) { prog[i]! += dist; dist = 0; } else { dist -= left; U[i] = W[i]!; prog[i] = 0; len[i] = 0; }
  }
  place(i);
}
function place(i: number): void {
  const u = U[i]!, w = W[i]!, f = len[i]! > 0 ? prog[i]! / len[i]! : 0;
  px[i] = V.x[u]! + (V.x[w]! - V.x[u]!) * f + ox[i]!; py[i] = V.y[u]! + (V.y[w]! - V.y[u]!) * f + oy[i]!; pz[i] = V.z[u]! + (V.z[w]! - V.z[u]!) * f;
  node[i] = f < 0.5 ? u : w;
}
function face(i: number, x: number, y: number): void { const dx = x - px[i]!, dy = y - py[i]!, d = Math.sqrt(dx * dx + dy * dy); if (d > 1) { fx[i] = dx / d; fy[i] = dy / d; } }
function move(i: number): void {
  const tg = target[i]!, g = G(i); let v = 0;
  if (T < startAt[i]! || planter === i || defuser === i || busy[i]! > T) v = 0;
  // atravessa a linha de visão longa em vez de parar para trocar tiro
  else if (tg >= 0 && crossing(i) && dist3(i, tg) > 850) v = g.speed;
  else if (tg >= 0) v = g.cat === 'smg' && dist3(i, tg) < 700 && T > contact[i]! + 0.3 ? 90 : 0;
  else if (T - contact[i]! < 0.45 && !(mode[i] === 3)) v = 0;
  else v = walk[i] ? 115 : T < 14 && contact[i]! < 0 ? 250 : g.speed;
  if (v > 0 && blind[i]! > T) v *= 0.5;
  const was = U[i]! * 1000 + W[i]! + prog[i]!;
  if (v > 0 && !there(i)) { step(i, v * DT); if (tg < 0) { if (U[i] !== W[i]) face(i, V.x[W[i]!]! + ox[i]!, V.y[W[i]!]! + oy[i]!); else if (there(i)) look(i); } }
  else if (tg < 0 && T - contact[i]! > 2.5 && there(i)) look(i);
  moving[i] = was !== U[i]! * 1000 + W[i]! + prog[i]! ? 1 : 0;
  if (moving[i]) still[i] = T + DT;
}
const crossing = (i: number): boolean => isT(i) && phase[i] === 0 && !committed && G(i).cat !== 'sniper' && goal[i] === stageN[i] && !there(i);
function look(i: number): void { const w = watch[i]!; if (w >= 0 && w !== node[i]) face(i, V.x[w]!, V.y[w]!); }
function dist3(i: number, j: number): number { const a = px[i]! - px[j]!, b = py[i]! - py[j]!, c = pz[i]! - pz[j]!; return Math.sqrt(a * a + b * b + c * c); }

// ---------- visão ----------
function smoked(i: number, j: number): boolean {
  for (let k = 0; k < smC; k++) {
    if (smEnd[k]! <= T) continue;
    const ax = px[i]!, ay = py[i]!, bx = px[j]! - ax, by = py[j]! - ay, L = bx * bx + by * by; if (L < 22000) continue;
    let u = ((smX[k]! - ax) * bx + (smY[k]! - ay) * by) / L; u = u < 0 ? 0 : u > 1 ? 1 : u;
    const qx = ax + bx * u - smX[k]!, qy = ay + by * u - smY[k]!, z = pz[i]! + (pz[j]! - pz[i]!) * u;
    if (qx * qx + qy * qy < K.smoke * K.smoke && Math.abs(z - smZ[k]!) < 170) return true;
  }
  return false;
}
/** Habilidade neste duelo: pontaria ou sniper, puxada pelo que a situação pede. */
function skillNow(i: number): number {
  const snip = G(i).cat === 'sniper', base = snip ? sAwp[i]! * 0.8 + sFire[i]! * 0.2 : sFire[i]!; let s = base, t = isT(i), mine = t ? nT : nCT, his = t ? nCT : nT;
  if (openK < 0) s += (sOpen[i]! - base) * 0.9;
  if (mine === 1 && his >= 1) s += (sClutch[i]! - base) * 0.9;
  else if (T - lastAllyDeath[sd[i]!]! < 4) s += (sTrade[i]! - base) * 0.75;
  if (t && committed && planted < 0 && moving[i]) s += (sEntry[i]! - base) * 0.7;
  if (hp[i]! < 40) s -= 2;
  return s * 0.5 + F[i]!.p.ovr * F[i]!.p.cond * 0.5 + F[i]!.edge;
}
function spotted(i: number, j: number, k: number, jit: number): void {
  const d = dist3(i, j), dx = (px[j]! - px[i]!) / (d + 1), dy = (py[j]! - py[i]!) / (d + 1), dot = dx * fx[i]! + dy * fy[i]!, e = skillNow(i);
  let r = 0.3 + (rng.next() + rng.next() - 1) * 0.11 - K.react * (e - 78);
  if (T - lost[k]! < 1.5) r *= 0.65;
  else {
    if (dot < 0.5) r += 0.22 + rng.next() * 0.5 + (walk[j] && moving[j] ? 0.2 : 0);
    else if (!moving[i] && T - still[i]! > 0.5) r -= K.hold;
    if (moving[i]) r += K.move + (G(i).cat === 'sniper' ? 0.14 : 0);
  }
  if (d > 1300) r += Math.min(0.25, (d - 1300) / 4000);
  ready[k] = T + jit + Math.max(0.1, r);
  seenT[j] = T; seenN[j] = node[j]!;
}
function sightOne(i: number, j: number, vis: boolean, jit: number): void {
  const k = i * 10 + j;
  if (!vis || blind[i]! > T + DT) { if (ready[k]! > 0) { ready[k] = 0; lost[k] = T; if (target[i] === j) target[i] = -1; } return; }
  if (ready[k] === 0) spotted(i, j, k, jit); else { seenT[j] = T; seenN[j] = node[j]!; }
}
/** Mira em quem vai estar pronto para acertar primeiro. */
function aim(i: number, t: number): void {
  let best = -1, b = 1e9; for (let j = 0; j < 10; j++) { const r = ready[i * 10 + j]!; if (r > 0 && hp[j]! > 0 && sd[j] !== sd[i]) { const v = Math.max(r, t) + dist3(i, j) / 6000; if (v < b) { b = v; best = j; } } }
  target[i] = best; if (best < 0) return;
  eff[i] = skillNow(i); nextShot[i] = Math.max(ready[i * 10 + best]!, t, busy[i]!, blind[i]!, nextShot[i]!); contact[i] = T; face(i, px[best]!, py[best]!);
}
function sight(): void {
  const n = V.n;
  for (let i = 0; i < 10; i++) { if (!live(i) || !isT(i)) continue;
    for (let j = 0; j < 10; j++) { if (!live(j) || isT(j)) continue;
      const vis = V.los[node[i]! * n + node[j]!] === 1 && !(smC > 0 && smoked(i, j)), a = i * 10 + j, b = j * 10 + i;
      if (!vis && ready[a] === 0 && ready[b] === 0) continue;
      const jit = ready[a] === 0 || ready[b] === 0 ? rng.next() * DT : 0;
      sightOne(i, j, vis, jit); sightOne(j, i, vis, jit);
    } }
  // só escolhe o alvo depois de ver todos: a ordem da lista não pode favorecer ninguém
  for (let i = 0; i < 10; i++) if (live(i) && target[i]! < 0) aim(i, T);
}

// ---------- tiro ----------
function wpNow(): number {
  // defuse em andamento que termina a tempo
  if (defuser >= 0 && actEnd <= plantedAt + FUSE) { if (nT === 0) return 0; const p = winProb(T, nT, nCT, hpT, hpCT, eqT, eqCT, plantedAt + FUSE - T, true, 0), q = Math.max(0, 1 - (actEnd - T) / 10); return p * (1 - 0.75 * q); }
  return winProb(T, nT, nCT, hpT, hpCT, eqT, eqCT, planted >= 0 ? plantedAt + FUSE - T : ROUND - T, planted >= 0, anyKit() ? 5 : 10);
}
let plantedAt = 0;
function anyKit(): boolean { for (let i = 0; i < 10; i++) if (!isT(i) && live(i) && kit[i]) return true; return false; }
function shoot(i: number, t: number): void {
  const j = target[i]!, g = G(i), d = dist3(i, j), snip = g.cat === 'sniper';
  if (moving[i] && d > 850 && crossing(i)) { nextShot[i] = t + DT; return; }
  let p = g.acc * K.acc * Math.exp(-Math.pow(d / g.range, 1.4)) * Math.exp(K.skill * (eff[i]! - 78));
  if (snip) p *= (d < 250 ? 0.65 : 1) * (g.id === 'awp' ? K.awp : 1); else if (d < 300 && g.cat !== 'heavy') p *= 1.2;
  if (moving[j]) p *= 0.8; else if (!isT(j) && mode[j] === 0 && U[j] === holdN[j] && W[j] === holdN[j]) p *= K.cover * grip; else if (T - still[j]! > 0.5 && target[j]! >= 0) p *= K.cover;
  nextShot[i] = t + g.gap * (snip || g.cat === 'heavy' ? 1 : 1 + Math.min(1.6, d / 1400)) * (0.9 + rng.next() * 0.2); contact[i] = T;
  if (--ammo[i]! <= 0) { ammo[i] = g.clip; nextShot[i] = t + 2.4; }
  if (rng.next() >= Math.min(0.95, p)) return;
  const h = snip ? 0.1 : g.cat === 'heavy' ? 0.1 : K.head + (eff[i]! - 78) * 0.0018, u = rng.next(), ar = arm[j]!; let x = g.dmg, hs = false;
  if (u < h) { hs = true; x *= g.head * (ar === 2 ? g.pen : 1); }
  else { const q = rng.next(); if (q < 0.16) x *= 0.75; else x *= (q < 0.36 ? 1.25 : 1) * (ar ? g.pen : 1); }
  x *= Math.pow(g.fall, d / 500); damage(i, j, x, g.id, hs, t);
  if (hp[j]! > 0 && target[j]! < 0) { const k = j * 10 + i; if (ready[k]! > t + 0.3) ready[k] = t + 0.3; face(j, px[i]!, py[i]!); contact[j] = T; }
}
function damage(i: number, j: number, x: number, w: string, hs: boolean, t: number): void {
  x = Math.min(hp[j]!, Math.max(1, Math.round(x))); const ew = ecoWeight(val[i]!, val[j]!), before = wpNow();
  hp[j]! -= x; if (isT(j)) hpT -= x; else hpCT -= x;
  if (sd[i] !== sd[j]) { dmg[i]! += x; ecoDmg[i]! += x * ew; hurt[i * 10 + j]! += x; }
  if (hp[j]! <= 0) die(i, j, w, hs, t, before, ew);
}
function die(i: number, j: number, w: string, hs: boolean, t: number, before: number, ew: number): void {
  hp[j] = 0; lastKill = t; const tj = isT(j);
  if (tj) { nT--; eqT -= val[j]! / 1000; } else { nCT--; eqCT -= val[j]! / 1000; }
  const after = wpNow(), dW = Math.abs(after - before); let as = -1, most = 39;
  for (let a = 0; a < 10; a++) if (a !== i && sd[a] !== sd[j] && hurt[a * 10 + j]! > most) { most = hurt[a * 10 + j]!; as = a; }
  if (as < 0 && blind[j]! > T - 0.5 && blindBy[j]! >= 0 && blindBy[j] !== i) as = blindBy[j]!;
  // troca: quem morreu agora tinha acabado de matar um colega
  const tr = killAt[j]! > t - 5 && killedBy[j]! >= 0 && sd[killedBy[j]!] === sd[i];
  let mine = 1; if (as >= 0) { mine -= 0.25; swing[as]! += dW * 0.25; assists[as]!++; kast[as] = 1; }
  if (tr) { mine -= 0.15; swing[killedBy[j]!]! += dW * 0.15; }
  for (let a = 0; a < 10; a++) if (killedBy[a] === -1 && diedAt[a]! > t - 5 && a !== j && victimOf[a] === j) kast[a] = 1;
  swing[i]! += dW * mine; swing[j]! -= dW; kills[i]!++; ecoK[i]! += ew; kast[i] = 1; award[i]! += WEAPONS[w]!.award;
  if (openK < 0) { openK = i; openD = j; }
  killAt[i] = t; killedBy[i] = j; killedBy[j] = -1; victimOf[j] = i; diedAt[j] = t; lastAllyDeath[sd[j]!] = t;
  ev.push({ t: r2(t), type: 'kill', killer: F[i]!.p.id, victim: F[j]!.p.id, ...(as >= 0 ? { assist: F[as]!.p.id } : {}), weapon: w, hs, pos: [r0(px[j]!), r0(py[j]!), r0(pz[j]!)], wp: [r3(before), r3(after)], trade: tr });
  if (GUN_LIST[gun[j]!]!.tier >= 2 && drC < 32) { drN[drC] = node[j]!; drG[drC++] = gun[j]!; }
  target[j] = -1; for (let a = 0; a < 10; a++) { ready[a * 10 + j] = 0; ready[j * 10 + a] = 0; if (target[a] === j) { target[a] = -1; nextShot[a] = Math.max(nextShot[a]!, t + 0.16 + rng.next() * 0.2); aim(a, t); } }
  if (bomb === j) { bomb = -1; bombN = node[j]!; bombX = px[j]!; bombY = py[j]!; bombZ = pz[j]!; }
  if (planter === j) planter = -1; if (defuser === j) defuser = -1;
  if (nT === 1 && clutchT < 0 && nCT >= 1) clutchT = last(0); if (nCT === 1 && clutchC < 0 && nT >= 1) clutchC = last(1);
}
const victimOf = i32();
/** arredonda sem deixar -0, que o JSON não guarda */
const r0 = (v: number): number => Math.round(v) + 0;
const last = (s: number): number => { for (let i = 0; i < 10; i++) if (live(i) && sd[i] === s) return i; return -1; };
const r2 = (v: number): number => Math.round(v * 100) / 100, r3 = (v: number): number => Math.round(v * 1000) / 1000;
/** Tiros do tick em ordem de tempo: quem fica pronto antes atira antes. */
function combat(): void {
  const end = T + DT;
  for (let guard = 0; guard < 400; guard++) {
    let b = -1, t = end; for (let i = 0; i < 10; i++) if (hp[i]! > 0 && target[i]! >= 0 && nextShot[i]! < t) { t = nextShot[i]!; b = i; }
    if (b < 0) return;
    shoot(b, Math.max(t, T)); if (nT === 0 || nCT === 0) return;
  }
}

// ---------- granadas ----------
function toss(i: number, kind: number, n: number, delay = 0): boolean {
  if (nades[kind]![i]! <= 0 || airC >= MAXN || target[i]! >= 0) return false;
  nades[kind]![i]!--; busy[i] = Math.max(busy[i]!, T + delay * 0.2 + 0.5);
  airT[airC] = T + delay + 1.1; airK[airC] = kind; airN[airC] = n; airBy[airC++] = i; return true;
}
function land(): void {
  for (let a = 0; a < airC; a++) {
    if (airT[a]! > T) continue;
    const k = airK[a]!, n = airN[a]!, by = airBy[a]!, X = V.x[n]!, Y = V.y[n]!, Z = V.z[n]!, q = sUtil[by]! / 80; airC--;
    airT[a] = airT[airC]!; airK[a] = airK[airC]!; airN[a] = airN[airC]!; airBy[a] = airBy[airC]!; a--;
    ev.push({ t: r2(T), type: 'nade', nade: NADES[k]!, by: F[by]!.p.id, pos: [X, Y, Z], dur: k === 0 ? 18 : k === 3 ? 7 : 0 });
    if (k === 0 && smC < MAXN) { smX[smC] = X; smY[smC] = Y; smZ[smC] = Z; smEnd[smC++] = T + 18; }
    else if (k === 3 && frC < MAXN) { frN[frC] = n; frEnd[frC] = T + 7; frBy[frC++] = by; }
    for (let j = 0; j < 10; j++) {
      if (!live(j) || sd[j] === sd[by]) continue;
      const d = Math.hypot(px[j]! - X, py[j]! - Y, pz[j]! - Z);
      if (k === 1 && d < 1500 && V.los[node[j]! * V.n + n]) {
        const dot = ((X - px[j]!) * fx[j]! + (Y - py[j]!) * fy[j]!) / (d + 1), dur = (0.5 + rng.next() * 1.9) * q * (1 - d / 2600) * (dot > 0.2 ? 1 : 0.3);
        if (dur > 0.35) { blind[j] = T + dur; blindBy[j] = by; nextShot[j] = Math.max(nextShot[j]!, T + dur); target[j] = -1; for (let e = 0; e < 10; e++) if (ready[j * 10 + e]! > 0) { ready[j * 10 + e] = 0; lost[j * 10 + e] = -9; } }
      } else if (k === 2 && d < 350) { damage(by, j, 75 * q * (1 - d / 380) * (arm[j] ? 0.6 : 1), 'he', false, T); if (nT === 0 || nCT === 0) return; }
      else if (k === 3 && d < 170 && target[j]! < 0) flee(j, n);
    }
  }
}
function flee(j: number, n: number): void {
  const u = node[j]!; let best = u, far = gap(V, u, n);
  for (let e = V.start[u]!; e < V.start[u + 1]!; e++) { const w = V.adj[e]!, d = gap(V, w, n); if (d > far && d < 420) { far = d; best = w; } }
  if (best !== u) { setGoal(j, best); if (!isT(j) && mode[j] === 0) holdN[j] = best; else if (isT(j) && phase[j] !== 2) { if (phase[j]! >= 3) spot[j] = best; else stageN[j] = best; } }
}
function burn(): void {
  for (let k = 0; k < frC; k++) if (frEnd[k]! > T) for (let j = 0; j < 10; j++) {
    if (!live(j) || sd[j] === sd[frBy[k]!]) continue;
    const n = frN[k]!, dx = px[j]! - V.x[n]!, dy = py[j]! - V.y[n]!; if (dx * dx + dy * dy < 21000 && Math.abs(pz[j]! - V.z[n]!) < 90) { damage(frBy[k]!, j, 6, 'fire', false, T); if (nT === 0 || nCT === 0) return; }
  }
}

// ---------- plano do T ----------
const routeOf = (i: number): NavRoute => V.routes[rt[i]!]!;
/** Pontos para esperar juntos sem ser visto do bomb. */
function stages(r: NavRoute, back = 0): number[] {
  const key = r.id + back, got = stageCache.get(V)?.[key]; if (got) return got;
  const c = r.path[Math.max(1, r.safe - back)]!, D = distTo(V, c), hs = V.hold[r.site], out: number[] = [];
  const E = distTo(V, V.site[r.site]), lim = E[c]! - 120; // nunca já dentro do bomb
  for (let n = 0; n < V.n; n++) if (D[n]! < 650 && E[n]! > lim && !hs.some((h) => V.los[h * V.n + n])) out.push(n);
  out.sort((a, b) => D[a]! - D[b]!); const pickd: number[] = [c]; for (const n of out) if (pickd.length < 6 && pickd.every((q) => gap(V, q, n) > 85)) pickd.push(n);
  let m = stageCache.get(V); if (!m) { m = {}; stageCache.set(V, m); } m[key] = pickd; return pickd;
}
const stageCache = new WeakMap<Nav, Record<string, number[]>>();
function toStage(i: number, r: number, back = 0): void {
  rt[i] = r; phase[i] = 0; const st = stages(V.routes[r]!, back); let used = 0;
  for (const n of st) { let taken = false; for (let j = 0; j < 10; j++) if (j !== i && live(j) && isT(j) && stageN[j] === n) taken = true; if (!taken) break; used++; }
  stageN[i] = st[Math.min(used, st.length - 1)]!; const ro = V.routes[r]!; if (T < 1 && back === 0 && ro.safe > 3) { phase[i] = 1; pi[i] = 2; setGoal(i, ro.path[2]!); } else setGoal(i, stageN[i]!); watch[i] = ro.path[Math.min(ro.path.length - 1, ro.safe + 2)]!;
}
const pickRoute = (ok: (r: NavRoute) => boolean): number => { const ix = V.routes.map((_, i) => i).filter((i) => ok(V.routes[i]!)); return rng.weighted(ix, (i) => 1 / Math.sqrt(V.routes[i]!.cum.at(-1)!)); };
function planT(list: number[]): void {
  const byId = tac.kind !== 'hold' && 'route' in tac && tac.route ? V.routes.findIndex((r) => r.id === tac_route()) : -1;
  mainR = byId >= 0 ? byId : pickRoute(() => true); site = V.routes[mainR]!.site; choosePlant();
  if (tac.kind === 'rush') {
    committed = true; goT = 0;
    for (const i of list) { rt[i] = mainR; phase[i] = 2; pi[i] = Math.min(2, routeOf(i).path.length - 1); startAt[i] = order[i]! * 0.4; setGoal(i, routeOf(i).path[pi[i]!]!); }
  } else if (tac.kind === 'exec') {
    const other = V.routes.findIndex((r, k) => k !== mainR && r.site === site), split = other >= 0 && rng.chance(0.45);
    for (const i of list) { startAt[i] = order[i]! * 0.35; toStage(i, split && order[i]! % 2 === 1 && bomb !== i ? other : mainR); }
    if (byId < 0 && rng.chance(0.35)) { const k = list.find((i) => F[i]!.p.role === 'Lurk'); if (k !== undefined && k !== bomb) toStage(k, pickRoute((r) => r.site !== site)); }
    commitAt = rng.range(20, 46);
  } else {
    // espalha: duas duplas em rotas diferentes e um sozinho, de preferência o lurker
    const rs = rng.shuffle(V.routes.map((_, k) => k).filter((k) => k !== mainR)), alone = (i: number): number => { const r = F[i]!.p.role; return i === bomb ? -1 : r === 'Lurk' ? 3 : r === 'AWP' || r === 'Rifle' ? 1 + rng.next() : rng.next(); };
    let solo = list[0]!, top = -2; for (const i of list) { const v = alone(i); if (v > top) { top = v; solo = i; } }
    let k = bomb === solo ? 0 : 1; for (const i of list) { startAt[i] = order[i]! * 0.3; toStage(i, i === solo ? (rs[1] ?? rs[0]!) : i === bomb ? mainR : k++ % 3 === 1 ? mainR : rs[0]!); }
    commitAt = rng.range(38, 66); if (byId >= 0) fixedSite = true;
  }
}
let fixedSite = false;
const tac_route = (): string | undefined => (tac as { route?: string }).route;
function choosePlant(): void { const c = V.siteNodes[site]; plantN = c[Math.min(c.length - 1, Math.floor(rng.next() * rng.next() * 7))]!; assignSpots(); }
function assignSpots(): void {
  const c = V.siteNodes[site]; let k = Math.floor(rng.next() * c.length);
  for (let i = 0; i < 10; i++) if (isT(i)) { let n = c[k++ % c.length]!; if (n === plantN) n = c[k++ % c.length]!; spot[i] = i === bomb ? plantN : n; }
}
/** O capitão lê o que apareceu: menos CTs vistos e mais abates de um lado puxam o ataque para lá. */
function commit(): void {
  committed = true;
  if (tac.kind === 'default' && !fixedSite) {
    let a = rng.normal(0, 1.3) + (site === 'A' ? 0.4 : -0.4); const dA = distTo(V, V.site.A), dB = distTo(V, V.site.B);
    for (let j = 0; j < 10; j++) if (!isT(j)) { const s = (live(j) ? seenT[j]! > T - 15 : diedAt[j]! > T - 20) ? 1 : 0; if (!s) continue; const n = live(j) ? seenN[j]! : node[j]!, nearA = dA[n]! < dB[n]!; a += (nearA === live(j) ? -1 : 1) * (0.5 + smart); }
    const s: Site = a > 0 ? 'A' : 'B'; if (s !== site) { site = s; choosePlant(); }
  }
  let eta = 0;
  for (let i = 0; i < 10; i++) {
    if (!live(i) || !isT(i)) continue;
    if (routeOf(i).site !== site) {
      if (F[i]!.p.role === 'Lurk' && i !== bomb && nT > 2) { phase[i] = 5; goAt[i] = T + 14; continue; }
      let best = -1, b = 1e9; V.routes.forEach((r, k) => { if (r.site === site) { const d = distTo(V, r.path[r.safe]!)[node[i]!]!; if (d < b) { b = d; best = k; } } });
      toStage(i, best);
    }
    eta = Math.max(eta, distTo(V, stageN[i]!)[node[i]!]! / 215);
  }
  goT = T + Math.min(24, eta + 1.5);
}
function danger(r: NavRoute): number[] {
  const tail = r.path.slice(r.safe + 1), sc = V.hold[r.site].map((h) => { let c = 0; for (const n of tail) c += V.los[h * V.n + n]!; return [h, c] as const; });
  return sc.sort((a, b) => b[1] - a[1]).map((q) => q[0]);
}
function execute(): void {
  utilDone = true; const r = V.routes[mainOf()]!, dn = danger(r), entry = r.path[Math.min(r.path.length - 1, r.safe + 2)]!; let s = 0, f = 0, h = 0, m = 0;
  const near = (i: number, n: number) => Math.hypot(px[i]! - V.x[n]!, py[i]! - V.y[n]!) < 2100;
  for (let i = 0; i < 10; i++) {
    if (!live(i) || !isT(i) || phase[i] === 5) continue;
    const a = dn[s % dn.length]!; if (s < 3 && near(i, a) && toss(i, 0, a, s * 0.3)) s++;
    const b = dn[(s + m + 1) % dn.length]!; if (m < 2 && near(i, b) && toss(i, 3, b, 0.6 + m * 0.4)) m++;
    const c = dn[h % 3]!; if (h < 2 && near(i, c) && toss(i, 2, c, 1)) h++;
    const fl = f % 2 ? r.path[r.path.length - 1]! : entry; if (f < 4 && near(i, fl) && toss(i, 1, fl, 0.9 + f * 0.7)) f++;
  }
}
const mainOf = (): number => { if (V.routes[mainR]!.site === site) return mainR; for (let i = 0; i < 10; i++) if (live(i) && isT(i) && routeOf(i).site === site) return rt[i]!; return V.routes.findIndex((r) => r.site === site); };
function thinkT(): void {
  if (planted >= 0) { postT(); return; }
  if (planter >= 0) return; // ninguém muda de bomb com a bomba sendo plantada
  if (saving) return;
  // sem chance de virar: guarda a arma boa para o próximo round
  if (!saveAsked && T > 75 && nT <= 2 && nCT - nT >= 2) {
    saveAsked = true; let gun4 = false; for (let i = 0; i < 10; i++) if (live(i) && isT(i) && G(i).tier >= 3) gun4 = true;
    if (gun4 && rng.chance(0.55)) { saving = true; for (let i = 0; i < 10; i++) if (live(i) && isT(i)) { phase[i] = 7; setGoal(i, V.spawnT[i % 5]!, 1); } return; }
  }
  if (!committed && (T >= commitAt || (nT - nCT >= 2 && T > 15) || nT <= 2)) commit();
  // capitão bom muda o lado quando a entrada dá errado e ainda há tempo
  if (committed && utilDone && T < 72 && nT >= 2 && nT <= 3 && nCT - nT >= 1 && !regroup && T - lastKill > 2 && rng.chance(0.12 * smart)) { regroup = true; site = site === 'A' ? 'B' : 'A'; choosePlant(); fixedSite = true; utilDone = false; for (let i = 0; i < 10; i++) if (live(i) && isT(i)) phase[i] = 0; commit(); }
  let fetch = -1;
  if (bomb < 0) { const D = distTo(V, bombN); let b = 1e9; for (let i = 0; i < 10; i++) if (live(i) && isT(i) && D[node[i]!]! < b) { b = D[node[i]!]!; fetch = i; } }
  const go = committed && T >= goT; if (go && !utilDone && tac.kind !== 'rush') { execute(); for (let i = 0; i < 10; i++) if (live(i) && isT(i) && phase[i]! < 2) { phase[i] = 2; pi[i] = Math.min(routeOf(i).safe + 1, routeOf(i).path.length - 1); goAt[i] = T + 1.6 + order[i]! * 0.4; } }
  for (let i = 0; i < 10; i++) {
    if (!live(i) || !isT(i)) continue;
    if (i === fetch) { setGoal(i, bombN); continue; }
    const ph = phase[i]!;
    if (ph === 1) continue; // ainda a caminho, pela rota escolhida
    if (ph < 2) {
      const r = routeOf(i); if (tac.kind === 'default' && !committed && there(i)) { if (peek[i]! > 0 && T > peek[i]!) { peek[i] = 0; setGoal(i, stageN[i]!, 1); } else if (peek[i] === 0 && T > 16 && rng.chance(0.03)) { peek[i] = T + 2.2; setGoal(i, r.path[Math.min(r.safe + 1, r.path.length - 1)]!, 1); } }
      else if (peek[i] === 0) setGoal(i, stageN[i]!, T > 12 && distTo(V, stageN[i]!)[node[i]!]! < 500 ? 1 : 0);
      else if (T > peek[i]! + 2) { peek[i] = 0; }
    } else if (ph === 5) { if (T > goAt[i]!) { phase[i] = 3; setGoal(i, spot[i]!); } }
  }
}
let regroup = false, saving = false, saveAsked = false;
/** Anda nó a nó pela rota; roda em todo tick para a corrida não parar. */
function runT(i: number): void {
  const ph = phase[i]!;
  if (ph === 1) {
    if (bomb < 0 && goal[i] === bombN && !there(i)) return;
    const r = routeOf(i); if (pi[i]! >= r.safe) { phase[i] = 0; setGoal(i, stageN[i]!); return; }
    setGoal(i, r.path[pi[i]!]!); if (distTo(V, goal[i]!)[node[i]!]! < 90 || there(i)) { pi[i]!++; setGoal(i, r.path[pi[i]!]!); }
    return;
  }
  if (ph === 2) {
    if (T < goAt[i]! || (bomb < 0 && goal[i] === bombN && !there(i))) return;
    const r = routeOf(i); if (tac.kind === 'rush' && !utilDone && pi[i]! >= r.safe) execute();
    if (pi[i]! >= r.path.length - 2) { phase[i] = 3; setGoal(i, bomb === i ? plantN : spot[i]!); return; }
    setGoal(i, r.path[pi[i]!]!); if (distTo(V, goal[i]!)[node[i]!]! < 90 || there(i)) { pi[i]!++; setGoal(i, r.path[pi[i]!]!); }
  } else if (ph === 3) { if (bomb === i) setGoal(i, plantN); else if (goal[i] !== spot[i] && !(bomb < 0 && goal[i] === bombN)) setGoal(i, spot[i]!); if (there(i)) watch[i] = nextTo(V, V.spawnCT[0]!)[nextTo(V, V.spawnCT[0]!)[node[i]!]!]!; }
}
function postT(): void {
  const c = V.post.get(plantN)!;
  for (let i = 0; i < 10; i++) {
    if (!live(i) || !isT(i) || phase[i] === 6) continue;
    phase[i] = 6; let best = spot[i]!, b = 1e9;
    for (let q = 0; q < c.length; q++) { const n = c[q]!; let bad = false; for (let j = 0; j < 10; j++) if (j !== i && live(j) && isT(j) && phase[j] === 6 && gap(V, spot[j]!, n) < 190) bad = true; if (bad) continue; const s = distTo(V, n)[node[i]!]! + V.expo[n]! * 6000 + Math.abs(gap(V, n, plantN) - 600) * 0.5 + rng.next() * 350; if (s < b) { b = s; best = n; } }
    spot[i] = best; setGoal(i, best); watch[i] = plantN;
  }
  // ouviu o defuse: quem não vê a bomba vai olhar
  if (defuser >= 0) for (let i = 0; i < 10; i++) if (live(i) && isT(i) && !V.los[node[i]! * V.n + plantN] && goal[i] !== plantN) setGoal(i, plantN);
}

// ---------- plano do CT ----------
/** Primeiro ponto de cada rota que se vê daqui: é para lá que se mira. */
function watchOf(n: number, s: Site | null, avoid: number): number {
  let best = -1, b = -1; for (let k = 0; k < V.routes.length; k++) { const r = V.routes[k]!; if (s && r.site !== s) continue;
    for (let q = Math.max(1, r.safe - 2); q < r.path.length; q++) { const m = r.path[q]!; if (m !== n && V.los[n * V.n + m] && gap(V, n, m) > 250) { const v = rng.next() + (k === avoid ? -0.8 : 0); if (v > b) { b = v; best = m; } break; } } }
  return best >= 0 ? best : nextTo(V, V.spawnT[0]!)[n]!;
}
const SITES: Site[] = ['A', 'B'];
function takeHold(i: number, s: number): void {
  const H = V.hold[SITES[s]!]; let best = H[0]!, b = -1;
  for (let q = 0; q < H.length; q++) {
    const h = H[q]!; let w = 1 / (q + 2.5); if (G(i).cat === 'sniper') w *= 0.4 + V.reach[h]! / 900;
    for (let j = 0; j < 10; j++) if (j !== i && live(j) && !isT(j) && (holdN[j] === h || gap(V, holdN[j]!, h) < 200)) w = 0;
    if (h === holdN[i]) w = 0;
    w *= 0.15 + rng.next(); if (w > b) { b = w; best = h; }
  }
  home[i] = s; holdN[i] = best; watch[i] = watchOf(best, SITES[s]!, -1); setGoal(i, best);
}
function planCT(list: number[], t: Tactic): void {
  const slots = t.kind === 'stackA' ? [0, 1, 0, 0, 0] : t.kind === 'stackB' ? [1, 0, 1, 1, 1] : [0, 1, 0, 1, 2], who = [...list];
  if (rng.chance(0.3)) { const a = rng.int(0, 4), b = rng.int(0, 4); [who[a], who[b]] = [who[b]!, who[a]!]; }
  const aw = who.findIndex((i) => G(i).cat === 'sniper'); if (aw >= 0 && slots[4] === 2 && rng.chance(0.5)) [who[aw], who[4]] = [who[4]!, who[aw]!];
  who.forEach((i, k) => {
    holdN[i] = -1; mode[i] = 0; const s = slots[k]!;
    if (s === 2) { const q = rng.int(0, Math.min(2, V.mid.length - 1)); home[i] = 2; holdN[i] = V.mid[q]!; watch[i] = watchOf(holdN[i]!, null, -1); setGoal(i, holdN[i]!); } else takeHold(i, s);
  });
  if (t.kind === 'aggro') {
    const k = 2; for (let q = 0; q < k; q++) { const i = who[q === 2 ? 4 : q]!, r = V.routes[pickRoute((x) => home[i] === 2 || x.site === SITES[home[i]!])]!; mode[i] = 4; rotAt[i] = rng.range(24, 38); pushN[i] = r.path[Math.min(r.path.length - 2, r.safe + 1)]!; watch[i] = r.path[Math.max(0, r.safe - 2)]!; setGoal(i, pushN[i]!); }
  }
}
const pushN = i32();
function thinkCT(): void {
  const dA = distTo(V, V.site.A), dB = distTo(V, V.site.B); let a = 0, b = 0, hotBomb = -1;
  for (let j = 0; j < 10; j++) {
    if (isT(j)) { if (live(j) && seenT[j]! > T - 7) { const n = seenN[j]!, s = dA[n]! < dB[n]! ? 0 : 1, d = s ? dB[n]! : dA[n]!; if (d < 2300) { if (s) b++; else a++; if (bomb === j && d < 1500) hotBomb = s; } } }
    else if (!live(j) && diedAt[j]! > T - 9 && home[j]! < 2) { if (home[j]) b += 0.8; else a += 0.8; }
  }
  const hot = planted >= 0 ? (plantSite === 'A' ? 0 : 1) : a >= b ? 0 : 1, lvl = Math.max(a, b), diff = Math.abs(a - b);
  if (planted >= 0) retake();
  for (let i = 0; i < 10; i++) {
    if (!live(i) || isT(i)) continue;
    const m = mode[i]!;
    if (m === 4) { if (T > rotAt[i]! || hp[i]! < 60 || lvl >= 3) { mode[i] = 0; setGoal(i, holdN[i]!); watch[i] = watchOf(holdN[i]!, home[i]! < 2 ? SITES[home[i]!]! : null, -1); } continue; }
    if (planted >= 0) continue;
    if (m === 1) { if (T > rotAt[i]!) { mode[i] = 0; takeHold(i, pushN[i]!); } continue; }
    if (target[i]! < 0 && home[i] !== hot && (hotBomb === hot ? diff >= 1 : home[i] === 2 ? lvl >= 2 && diff >= 1 : lvl >= 3 && diff >= 1.5)) { mode[i] = 1; pushN[i] = hot; rotAt[i] = T + Math.max(0.5, rng.normal(3 - ctSmart * 1.6, 1)); continue; }
    if (there(i) && target[i]! < 0 && T - contact[i]! > 2) {
      if (hp[i]! < 45 && lvl >= 2 && rng.chance(0.3) && home[i]! < 2) takeHold(i, home[i]!);
      else if (T > 15 && rng.chance(0.05)) { const w = V.adj[V.start[node[i]!]! + Math.floor(rng.next() * (V.start[node[i]! + 1]! - V.start[node[i]!]!))]!; if (gap(V, w, node[i]!) < 260 && V.edge[w * V.n + node[i]!]) setGoal(i, w, 1); }
    } else if (there(i) && goal[i] !== holdN[i]) setGoal(i, holdN[i]!, 1);
    if (there(i) && goal[i] !== holdN[i] && rng.chance(0.35)) setGoal(i, holdN[i]!, 1);
    if (lvl >= 2 && target[i]! < 0 && T > busy[i]! + 2 && there(i)) throwCT(i);
  }
}
function throwCT(i: number): void {
  for (let j = 0; j < 10; j++) {
    if (!live(j) || !isT(j) || seenT[j]! < T - 3) continue;
    const n = seenN[j]!, d = Math.hypot(px[i]! - V.x[n]!, py[i]! - V.y[n]!); if (d < 350 || d > 1700) continue;
    const u = rng.next(); if (u < 0.3 ? toss(i, 3, n) : u < 0.55 ? toss(i, 2, n) : u < 0.75 ? toss(i, 1, n) : u < 0.85 ? toss(i, 0, n) : false) return;
  }
}
function retake(): void {
  const D = distTo(V, plantN), left = plantedAt + FUSE - T; let eta = 0, kitted = false;
  for (let i = 0; i < 10; i++) if (live(i) && !isT(i) && mode[i] !== 3) { eta = Math.max(eta, D[node[i]!]! / 220); if (kit[i]) kitted = true; }
  const need = kitted ? 5 : 10;
  if (retakeGo === 0) { retakeGo = T + Math.min(Math.max(0, eta - 3.5) + 1, Math.max(0, left - need - 9)); for (let i = 0; i < 10; i++) if (live(i) && !isT(i) && target[i]! < 0) { if (toss(i, 1, plantN, Math.max(0, retakeGo - T))) break; } }
  for (let i = 0; i < 10; i++) {
    if (!live(i) || isT(i) || mode[i] === 3) continue;
    const hopeless = nT > 0 && ((nCT === 1 && nT >= 3) || (nCT === 2 && nT >= 4) || (nCT <= 2 && nT > nCT && left < 20 && !kitted) || (nCT === 1 && nT === 2 && left < 15)) && target[i]! < 0 && D[node[i]!]! > 500 && rng.chance(0.4 - sClutch[i]! / 500);
    if (hopeless || (D[node[i]!]! / 225 + (kit[i] ? 5 : 10) > left + 0.3 && defuser !== i && target[i]! < 0)) { mode[i] = 3; let b = -1, n = V.spawnCT[i % 5]!; for (const q of [...V.spawnCT, ...V.hold.A, ...V.hold.B]) if (D[q]! > b && D[q]! < 4200) { b = D[q]!; n = q; } setGoal(i, n); watch[i] = plantN; continue; }
    if (mode[i] !== 2) { mode[i] = 2; }
    if (T < retakeGo && D[node[i]!]! < 850) setGoal(i, U[i]!); else setGoal(i, plantN);
    watch[i] = plantN;
  }
}

// ---------- bomba ----------
function bombTick(): EndHow | null {
  if (planted < 0) {
    if (bomb < 0) { for (let i = 0; i < 10; i++) if (live(i) && isT(i) && target[i]! < 0 && node[i] === bombN) { bomb = i; spot[i] = plantN; if (committed && phase[i] !== 2) { phase[i] = 3; setGoal(i, plantN); } else if (phase[i]! < 2) setGoal(i, stageN[i]!); break; } }
    if (planter >= 0) {
      if (target[planter]! >= 0 && actEnd - T > 0.8) planter = -1;
      else if (T >= actEnd) {
        planted = plantN; plantedAt = T; plantSite = site; bombX = px[planter]!; bombY = py[planter]!; bombZ = pz[planter]!; bombN = plantN; award[planter]! += 300; bomb = -1;
        ev.push({ t: r2(T), type: 'plant', by: F[planter]!.p.id, site, pos: [r0(bombX), r0(bombY), r0(bombZ)] }); planter = -1; postT(); return null;
      }
    } else if (bomb >= 0 && phase[bomb] === 3 && node[bomb] === plantN && U[bomb] === W[bomb] && target[bomb]! < 0 && (T - contact[bomb]! > 0.7 || T > 104)) { planter = bomb; actEnd = T + PLANT; }
    return T >= ROUND ? 'time' : null;
  }
  if (T >= plantedAt + FUSE) { ev.push({ t: r2(T), type: 'explode' }); return 'bomb'; }
  if (defuser >= 0) {
    if (T >= actEnd) { award[defuser]! += 300; ev.push({ t: r2(T), type: 'defuse', by: F[defuser]!.p.id }); return 'defuse'; }
    if (target[defuser]! >= 0 && actEnd - T > 1.2) defuser = -1;
  } else {
    let hot = false; for (let j = 0; j < 10; j++) if (live(j) && isT(j) && seenT[j]! > T - 1.2) hot = true;
    for (let i = 0; i < 10; i++) if (live(i) && !isT(i) && target[i]! < 0 && node[i] === plantN && U[i] === W[i] && (!hot || plantedAt + FUSE - T < 13)) { defuser = i; actEnd = T + (kit[i] ? 5 : 10); break; }
  }
  return null;
}
function hear(): void {
  for (let j = 0; j < 10; j++) {
    if (!live(j) || !moving[j] || walk[j]) continue;
    for (let i = 0; i < 10; i++) if (live(i) && sd[i] !== sd[j] && dist3(i, j) < 900) { if (seenT[j]! < T) { seenT[j] = T; seenN[j] = node[j]!; } break; }
  }
}
function loot(): void {
  for (let d = 0; d < drC; d++) for (let i = 0; i < 10; i++) {
    if (!live(i) || target[i]! >= 0 || gap(V, node[i]!, drN[d]!) > 170) continue;
    const g = GUN_LIST[drG[d]!]!, mine = G(i); if (g.tier <= mine.tier + 0.05 || (g.cat === 'sniper' && mine.tier >= 3 && F[i]!.p.role !== 'AWP')) continue;
    const old = gun[i]!; setGun(i, drG[d]!); busy[i] = T + 0.8; if (GUN_LIST[old]!.cat === 'pistol') { drC--; drG[d] = drG[drC]!; drN[d] = drN[drC]!; d--; break; } drG[d] = old;
  }
}
function setGun(i: number, g: number): void { const a = WEAPONS[GUN_LIST[gun[i]!]!.id]!.price, b = WEAPONS[GUN_LIST[g]!.id]!.price; gun[i] = g; ammo[i] = GUN_LIST[g]!.clip; val[i]! += b - a; if (isT(i)) eqT += (b - a) / 1000; else eqCT += (b - a) / 1000; }

function frame(out: Frame[]): void {
  const pos: number[] = [], h: number[] = [];
  for (let i = 0; i < 10; i++) { pos.push(r0(px[i]!), r0(py[i]!), r0(pz[i]!)); h.push(Math.round(hp[i]!)); }
  out.push({ t: r2(T), pos, hp: h, wp: r3(wpNow()), bomb: bomb >= 0 ? F[bomb]!.p.id : 0 });
}
/** Amostras do estado para conferir a tabela de chance; só o teste de calibração liga. */
export const probe: { on: ((a: number[]) => void) | null } = { on: null };

export function simRound(map: MapId, fs: Fighter[], sideOf0: Side, tT: Tactic, tCT: Tactic, r: Rng, replay: boolean): RoundOut {
  V = navOf(map); grip = GRIP[map]; rng = r; F = fs; ev = []; T = 0; tac = tT; const frames: Frame[] = [];
  for (const a of [kills, ecoK, dmg, ecoDmg, assists, swing, award, ready, hurt, blind, still, startAt, busy, nextShot, peek, goAt, prog, len, rotAt]) a.fill(0);
  for (const a of [lost, contact, seenT, killAt, diedAt, lastAllyDeath]) a.fill(-99);
  kast.fill(0); alive.fill(0); moving.fill(0); walk.fill(0); mode.fill(0); phase.fill(0); pi.fill(0); stageN.fill(-1); killedBy.fill(-1); victimOf.fill(-1); blindBy.fill(-1); target.fill(-1); watch.fill(-1); goal.fill(-1); holdN.fill(-1); spot.fill(-1); home.fill(0);
  smC = frC = airC = drC = 0; nT = nCT = 5; hpT = hpCT = 500; eqT = eqCT = 0; bomb = bombN = planted = planter = defuser = openK = openD = clutchT = clutchC = -1; plantSite = null; plantedAt = retakeGo = actEnd = lastKill = goT = commitAt = 0;
  committed = utilDone = regroup = fixedSite = saving = saveAsked = false;
  const Ts: number[] = [], Cs: number[] = [];
  for (let i = 0; i < 10; i++) {
    const { p, g } = F[i]!, t = (i < 5) === (sideOf0 === 'T'), k = i % 5, c = p.cond, at = p.attrs;
    sd[i] = t ? 0 : 1; (t ? Ts : Cs).push(i); hp[i] = 100; arm[i] = g.armor; kit[i] = g.kit ? 1 : 0; gun[i] = GUN_IX[g.weapon]!; sec[i] = GUN_IX[g.pistol]!; ammo[i] = G(i).clip;
    val[i] = WEAPONS[g.weapon]!.price + (g.armor === 2 ? 1000 : g.armor ? 650 : 0) + g.nades.length * 250; if (t) eqT += val[i]! / 1000; else eqCT += val[i]! / 1000;
    sFire[i] = at.fire * c; sAwp[i] = at.awp * c; sOpen[i] = at.open * c; sClutch[i] = at.clutch * c; sTrade[i] = at.trade * c; sUtil[i] = at.util * c; sEntry[i] = at.entry * c;
    for (let q = 0; q < 4; q++) nades[q]![i] = 0; for (const n of g.nades) nades[NADES.indexOf(n)]![i]!++;
    const an = (k / 5) * Math.PI * 2 + (t ? 0 : 0.6); ox[i] = Math.cos(an) * 26; oy[i] = Math.sin(an) * 26;
    U[i] = W[i] = (t ? V.spawnT : V.spawnCT)[k]!; place(i); fx[i] = 1; fy[i] = 0;
  }
  const iq = (l: number[]): number => { let b = 0, s = 0; for (const i of l) { s += sUtil[i]!; if (F[i]!.p.role === 'IGL') b = sUtil[i]!; } return Math.min(1, Math.max(0, ((b || s / 5) * 0.6 + (s / 5) * 0.4 - 40) / 55)); };
  smart = iq(Ts); ctSmart = iq(Cs);
  const pr = (i: number): number => { const x = F[i]!.p; return sEntry[i]! + (x.role === 'Entry' ? 25 : x.role === 'AWP' ? -25 : x.role === 'Lurk' ? -15 : x.role === 'IGL' ? -10 : 0); };
  const ord = [...Ts].sort((a, b) => pr(b) - pr(a)); ord.forEach((i, k) => { order[i] = k; });
  bomb = ord[2]!; bombN = -1;
  planT(Ts); planCT(Cs, tCT);
  let how: EndHow | null = null;
  for (let tick = 0; ; tick++) {
    T = tick * DT;
    if (replay && tick % 2 === 0) frame(frames);
    how = bombTick(); if (how) break;
    if (airC) land(); if (frC && nT && nCT) burn();
    if (tick % 4 === 0) { hear(); thinkT(); if (drC) loot(); } else if (tick % 4 === 2) thinkCT();
    if (probe.on && tick % 12 === 6 && nT && nCT) probe.on([T, nT, nCT, hpT, hpCT, eqT, eqCT, planted >= 0 ? plantedAt + FUSE - T : ROUND - T, planted >= 0 ? 1 : 0]);
    for (let i = 0; i < 10; i++) if (live(i)) { if (isT(i)) runT(i); move(i); }
    if (nT && nCT) { sight(); combat(); }
    if (nCT === 0 || (nT === 0 && planted < 0)) { how = 'elim'; break; }
  }
  const winner: Side = how === 'bomb' ? 'T' : how === 'defuse' || how === 'time' ? 'CT' : nCT === 0 ? 'T' : 'CT', end = how === 'elim' ? lastKill : T;
  ev.sort((a, b) => a.t - b.t); ev.push({ t: r2(end), type: 'end', winner, how });
  if (replay) { const last = frames.at(-1)!; T = end; if (r2(end) <= last.t) frames.pop(); frame(frames); frames.at(-1)!.wp = winner === 'T' ? 1 : 0; }
  // quem venceu e está de arma fraca pega a melhor do chão
  for (let i = 0; i < 10; i++) { if (!live(i)) continue; alive[i] = 1; kast[i] = 1; if ((sd[i] === 0) !== (winner === 'T')) continue; for (let d = 0; d < drC; d++) { const g = GUN_LIST[drG[d]!]!; if (g.tier > G(i).tier + 0.5 && (g.cat !== 'sniper' || F[i]!.p.role === 'AWP' || G(i).tier < 3) && distTo(V, drN[d]!)[node[i]!]! < 1400) { const old = gun[i]!; gun[i] = drG[d]!; drG[d] = old; } } }
  const gear = F.map((f, i): PlayerRound => ({ ...f.g, weapon: GUN_LIST[gun[i]!]!.id, pistol: GUN_LIST[sec[i]!]!.id, nades: NADES.flatMap((n, q) => new Array<Nade>(nades[q]![i]!).fill(n)) }));
  const cl = winner === 'T' ? clutchT : clutchC;
  return { winner, how, duration: r2(end), plant: plantSite, events: ev, frames, kills, ecoK, dmg, ecoDmg, assists, swing, alive, kast, award, route: tac.kind === 'default' ? null : V.routes[mainR]!.id, openK, openD, clutch: cl >= 0 && live(cl) ? cl : -1, gear };
}
