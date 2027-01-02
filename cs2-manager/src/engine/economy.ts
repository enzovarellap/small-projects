import type { Buy, EndHow, MapState, MatchPlayer, Nade, PlayerRound, Side, WeaponId } from '../core/types';
import { GUNS, WEAPONS } from './weapons';

export const START_MONEY = 800, OT_MONEY = 12500, MAX_MONEY = 16000;
const VEST = 650, HELMET = 350, KIT = 400;
const NADE_PRICE = (n: Nade, side: Side): number => (n === 'smoke' ? 300 : n === 'flash' ? 200 : n === 'he' ? 300 : side === 'T' ? 400 : 500);
const price = (w: WeaponId): number => WEAPONS[w]!.price;
const tier = (w: WeaponId): number => GUNS[w]!.tier;

// ---------- rounds e lados ----------
export const nextRound = (s: MapState): number => s.score[0] + s.score[1] + 1;
/** Trocas de lado até o round n: no intervalo e no meio de cada prorrogação. */
function swaps(n: number): number { if (n <= 24) return n > 12 ? 1 : 0; const k = n - 25; return 1 + Math.floor(k / 6) + (k % 6 >= 3 ? 1 : 0); }
export function sideOf(s: MapState, team: 0 | 1, round = nextRound(s)): Side { const t = (s.start0 === 'T') === (swaps(round) % 2 === 0); return t === (team === 0) ? 'T' : 'CT'; }
/** Primeiro round de um período: dinheiro e derrotas voltam ao início. */
export const opensHalf = (n: number): boolean => n === 1 || n === 13 || (n >= 25 && (n - 25) % 3 === 0);
export const isPistol = (n: number): boolean => n === 1 || n === 13;
export const winTarget = (s: MapState): number => { const m = Math.min(s.score[0], s.score[1]); return m < 12 ? 13 : 16 + 3 * Math.floor((m - 12) / 3); };
export function lossBonus(s: MapState, team: 0 | 1): number { return opensHalf(nextRound(s)) ? 1900 : 1400 + 500 * Math.min(4, s.loss[team]); }

export const freshGear = (side: Side, money: number): PlayerRound => { const p = side === 'T' ? 'glock' : 'usp_silencer'; return { money, weapon: p, pistol: p, armor: 0, kit: false, nades: [] }; };
export function openHalf(s: MapState, n: number): void {
  s.loss = [1, 1]; if (n > 1) s.half.push([0, 0]);
  for (const t of [0, 1] as const) for (const p of s.teams[t].players) s.econ[p.id] = freshGear(sideOf(s, t, n), n > 24 ? OT_MONEY : START_MONEY);
}
export const gearValue = (g: PlayerRound, side: Side): number => price(g.weapon) + (g.pistol !== g.weapon ? price(g.pistol) : 0) + (g.armor === 2 ? 1000 : g.armor ? VEST : 0) + (g.kit ? KIT : 0) + g.nades.reduce((a, x) => a + NADE_PRICE(x, side), 0);

// ---------- compra ----------
interface Cart { g: PlayerRound; cost: number; p: MatchPlayer }
const rifleOf = (side: Side, p: MatchPlayer): WeaponId => (side === 'T' ? 'ak47' : p.id % 5 < 3 ? 'm4a1_silencer' : 'm4a1');
function pay(c: Cart, v: number, keep = 0): boolean { if (c.g.money - v < keep) return false; c.g.money -= v; c.cost += v; return true; }
function arm(c: Cart, w: WeaponId, keep = 0): boolean {
  const gun = GUNS[w]!; if (tier(c.g.weapon) >= gun.tier || !pay(c, gun.cat === 'pistol' && c.g.pistol === w ? 0 : price(w), keep)) return false;
  if (gun.cat === 'pistol') c.g.pistol = w;
  c.g.weapon = w; return true;
}
function armor(c: Cart, lvl: 1 | 2, keep = 0): void {
  if (c.g.armor === 0) { if (lvl === 2 && pay(c, VEST + HELMET, keep)) { c.g.armor = 2; return; } if (pay(c, VEST, keep)) c.g.armor = 1; }
  else if (c.g.armor === 1 && lvl === 2 && pay(c, HELMET, keep)) c.g.armor = 2;
}
function nades(c: Cart, side: Side, want: Nade[], keep = 0): void {
  const have = (n: Nade): number => c.g.nades.filter((x) => x === n).length;
  for (const n of want) { const need = want.filter((x) => x === n).length; if (c.g.nades.length < 4 && have(n) < need && pay(c, NADE_PRICE(n, side), keep)) c.g.nades.push(n); }
}
const isAwper = (p: MatchPlayer): boolean => p.role === 'AWP';
const armed = (g: PlayerRound): boolean => tier(g.weapon) >= 3;

function carts(s: MapState, team: 0 | 1): Cart[] {
  const n = nextRound(s), side = sideOf(s, team, n), open = opensHalf(n);
  return s.teams[team].players.map((p) => { const e = open ? undefined : s.econ[p.id], g = e ? { ...e, nades: [...e.nades] } : freshGear(side, n > 24 ? OT_MONEY : START_MONEY); return { g, cost: 0, p }; });
}
/** Compra do time inteiro, sem sorteio: a prévia da tela é exatamente o que acontece. */
export function buyTeam(s: MapState, team: 0 | 1, buy: Buy): Cart[] {
  const n = nextRound(s), side = sideOf(s, team, n), cs = carts(s, team), bonus = lossBonus(s, team);
  const cheap: WeaponId = side === 'T' ? 'tec9' : 'fiveseven', mid: WeaponId = side === 'T' ? 'galilar' : 'famas', smg: WeaponId = side === 'T' ? 'mac10' : 'mp9';
  if (isPistol(n)) {
    if (buy === 'eco') return cs;
    for (const c of cs) {
      const r = c.p.role;
      if (r === 'Support' || r === 'IGL') { if (side === 'CT' && pay(c, KIT)) c.g.kit = true; nades(c, side, side === 'CT' ? ['flash', 'flash'] : ['smoke', 'flash', 'flash']); }
      else if (r === 'Lurk' && c.p.id % 2) { arm(c, 'p250'); nades(c, side, ['flash', 'flash']); }
      else armor(c, 1);
    }
    return cs;
  }
  if (buy === 'eco') {
    // só gasta o que não atrapalha a compra completa do próximo round
    for (const c of cs) {
      const spare = Math.min(1300, c.g.money + bonus - 4100), keep = c.g.money - spare;
      if (spare <= 0) continue;
      arm(c, c.p.attrs.fire > 78 ? 'deagle' : 'p250', keep); arm(c, 'p250', keep); armor(c, 1, keep); if (spare > 1100) nades(c, side, ['flash'], keep);
    }
    return cs;
  }
  const full = buy === 'full';
  for (const c of cs) {
    const needV = c.g.armor ? 0 : VEST, main = rifleOf(side, c.p);
    // com rifle na mão e colegas sem arma, o AWP espera: o rifle vale mais para o time
    const poor = cs.filter((o) => o !== c && !armed(o.g) && o.g.money < price(rifleOf(side, o.p)) + VEST).length;
    if (isAwper(c.p) && !(armed(c.g) && poor >= 2) && arm(c, 'awp', needV)) { /* AWP na mão */ }
    else if (!arm(c, main, needV) && !armed(c.g)) { if (!(isAwper(c.p) && !full && arm(c, 'ssg08', needV)) && !arm(c, mid, needV) && !arm(c, smg, needV)) arm(c, cheap, needV); }
    armor(c, 1);
  }
  // drops: quem tem sobra arma quem está sem rifle
  for (const c of cs) {
    if (armed(c.g)) continue;
    const w = rifleOf(side, c.p), rich = cs.filter((o) => o !== c && armed(o.g) && o.g.money >= price(w) + 300).sort((a, b) => b.g.money - a.g.money)[0];
    if (!rich || !pay(rich, price(w))) continue;
    c.g.weapon = w; armor(c, 1);
  }
  // AWP em grupo: um colega rico paga o AWP e fica com o rifle que o AWPer comprou
  for (const c of cs) {
    if (!isAwper(c.p) || !armed(c.g) || c.g.weapon === 'awp' || !cs.every((o) => armed(o.g))) continue;
    const gap = price('awp') - price(c.g.weapon), rich = cs.filter((o) => o !== c && o.g.money >= gap + 500).sort((a, b) => b.g.money - a.g.money)[0];
    if (rich && pay(rich, gap)) c.g.weapon = 'awp';
  }
  for (const c of cs) {
    const r = c.p.role;
    if (side === 'T') armor(c, 2);
    if (side === 'CT' && !c.g.kit && pay(c, KIT, r === 'Support' || r === 'IGL' ? 0 : 500)) c.g.kit = true;
    nades(c, side, r === 'Support' || r === 'IGL' ? ['smoke', 'flash', 'flash', 'fire'] : r === 'AWP' ? ['smoke', 'flash', 'flash'] : ['smoke', 'flash', 'he', 'fire']);
    if (side === 'CT') armor(c, 2);
    if (GUNS[c.g.pistol]!.tier < 1.3 && c.g.money > 7000 && pay(c, price(cheap))) c.g.pistol = cheap;
  }
  return cs;
}
export function buyPreview(s: MapState, team: 0 | 1, buy: Buy): Record<number, { weapon: WeaponId; armor: 0 | 1 | 2; nades: Nade[]; cost: number; left: number }> {
  return Object.fromEntries(buyTeam(s, team, buy).map((c) => [c.p.id, { weapon: c.g.weapon, armor: c.g.armor, nades: c.g.nades, cost: c.cost, left: c.g.money }]));
}
/** Lógica da IA: compra completa se dá, senão olha o que sobra no round seguinte. `r` é um sorteio de 0 a 1. */
export function chooseBuy(s: MapState, team: 0 | 1, r: number): Buy {
  const n = nextRound(s); if (opensHalf(n)) return 'full';
  const side = sideOf(s, team, n), cs = carts(s, team), need = price(side === 'T' ? 'ak47' : 'm4a1') + VEST + 200;
  let ok = 0, pool = 0, cash = 0;
  for (const c of cs) { const has = armed(c.g), v = c.g.money + (has ? need - 400 : 0) + (c.g.armor ? VEST : 0); if (v >= need) ok++; pool += Math.min(v, need + 3000); cash += c.g.money / 5; }
  if (ok >= 4 || (ok >= 3 && pool >= need * 5.2)) return 'full';
  const target = winTarget(s), last = n === 12 || n === 24 || (n > 24 && (n - 25) % 3 === 2) || s.score[team === 0 ? 1 : 0] === target - 1;
  if (last) return 'force';
  const prevWon = s.rounds.at(-1)?.winner === team;
  if (prevWon && cash >= 1700) return 'force';
  const bonus = lossBonus(s, team);
  if (bonus + Math.max(0, cash - 2900) >= 3900) return 'force';
  return r < (isPistol(n - 1) ? 0.4 : cash > 2300 ? 0.35 : 0.12) ? 'force' : 'eco';
}
export function buyLabel(s: MapState, want: Buy, cs: Cart[]): Buy {
  if (want !== 'full' || isPistol(nextRound(s))) return want;
  return cs.filter((c) => armed(c.g)).length >= 3 ? 'full' : 'force';
}

// ---------- fim de round ----------
/** Dinheiro de time no fim do round. `lived[i]` e `planted` só importam para o lado T. */
export function teamReward(won: boolean, side: Side, how: EndHow, planted: boolean, lossCount: number, lived: boolean): number {
  if (won) return how === 'bomb' || how === 'defuse' ? 3500 : 3250;
  if (side === 'T' && how === 'time' && lived) return 0;
  return 1400 + 500 * Math.min(4, lossCount) + (side === 'T' && planted ? 600 : 0);
}
