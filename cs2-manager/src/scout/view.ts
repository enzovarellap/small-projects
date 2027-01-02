/** O que o usuário pode saber de um jogador. `Player.pot` só é lido aqui, e sai daqui como faixa. */
import type { Player, ScoutState, World } from '../core/types';
import { clamp } from '../club/base';
import { ageOn } from '../players';

export const emptyScout = (): ScoutState => ({ used: 0, targets: [], know: {}, report: [] });

/** Sorteio fixo de 0 a 1: mesma semente e mesmas chaves, mesmo número. */
export function roll(...keys: number[]): number {
  let a = 0x9e3779b9;
  for (const k of keys) { a = Math.imul(a ^ k, 0x85ebca6b); a ^= a >>> 13; a = Math.imul(a, 0xc2b2ae35); a ^= a >>> 16; }
  a = Math.imul(a ^ 0x5bd1e995, 0x21f0aaad); a ^= a >>> 15;
  return (a >>> 0) / 4294967296;
}
type Level = 0 | 1 | 2 | 3 | 4;
/** O que todo mundo sabe, sem olheiro. */
function fame(w: World, p: Player): Level {
  const t = p.teamId === null ? undefined : w.teams[p.teamId];
  if (t && t.id === w.userTeam) return p.squad === 'main' ? 3 : 2;
  return !p.real ? 0 : t && p.squad === 'main' && t.rank <= 30 ? 2 : 1;
}
/** O que o mercado sabe: igual para todo mundo, mesmo quando o jogador é seu. */
const fameOut = (w: World, p: Player): Level => { const t = p.teamId === null ? undefined : w.teams[p.teamId]; return !p.real ? 0 : t && p.squad === 'main' && t.rank <= 30 ? 2 : 1; };
/** 0 a 4: quanto se sabe do jogador. */
export const knowOf = (w: World, p: Player): Level => clamp(Math.floor(Math.max(w.scout.know[p.id] ?? 0, fame(w, p))), 0, 4) as Level;

interface Stage { wide: number; key: number; /** chance de errar */ miss: number }
/**
 * Faixa inteira em volta da verdade, uma etapa por nível. Cada etapa fica dentro da anterior e em lugar sorteado,
 * então comparar relatórios não entrega o número. Quem erra, erra por 1 a 4 pontos e continua errando até a chance cair.
 */
function span(truth: number, stages: Stage[], keys: number[]): [number, number] {
  const luck = roll(...keys, 501), up = roll(...keys, 502) < 0.5;
  let out: [number, number] | null = null, good = false;
  for (const s of stages) {
    const r = roll(...keys, s.key, s.wide);
    if (luck < s.miss) { const off = 1 + Math.floor(r * Math.min(4, 1 + s.wide / 4)), lo = up || truth + off + s.wide > 99 ? truth - off - s.wide : truth + off; out = [lo, lo + s.wide]; good = false; continue; }
    const a = Math.max(truth - s.wide, good ? out![0] : -99), b = Math.min(truth, good ? out![1] - s.wide : 999), lo = a + Math.floor(r * (b - a + 1));
    out = [lo, lo + s.wide]; good = true;
  }
  return out!;
}

const OVR_WIDE = [8, 5, 3, 0, 0], POT_WIDE = [26, 20, 15, 11, 8], MISS = [0.15, 0.13, 0.1, 0.07, 0.05];
function ovrAt(w: World, p: Player, level: number): { lo: number; hi: number } {
  const t = p.teamId === null ? undefined : w.teams[p.teamId];
  if (level >= 3 || (t && (t.id === w.userTeam || (p.real && p.squad === 'main' && t.rank <= 50)))) return { lo: p.ovr, hi: p.ovr };
  const [lo, hi] = span(p.ovr, OVR_WIDE.slice(0, level + 1).map((wide, key) => ({ wide, key, miss: 0 })), [w.seed, p.id, 1]);
  return { lo: clamp(lo, 1, 99), hi: clamp(hi, 1, 99) };
}
/** OVR visível: um número só para quem é conhecido, faixa para os outros. */
export const ovrView = (w: World, p: Player): { lo: number; hi: number } => ovrAt(w, p, knowOf(w, p));
export const mid = (r: { lo: number; hi: number }): number => Math.round((r.lo + r.hi) / 2);

/** Com a idade há menos o que adivinhar. */
const AGE_WIDE = (age: number): number => (age <= 22 ? 1 : age === 23 ? 0.7 : age === 24 ? 0.6 : age === 25 ? 0.5 : age <= 28 ? 0.35 : 0.2);
function potAt(w: World, p: Player, level: number, sight: number): { lo: number; hi: number } {
  const age = ageOn(p, w.day), f = AGE_WIDE(age), least = age <= 22 ? 5 : age <= 25 ? 4 : 2, wide = (v: number): number => Math.max(least, Math.round(v * f));
  const st: Stage[] = POT_WIDE.slice(0, level + 1).map((v, key) => ({ wide: wide(v), key, miss: MISS[key]! }));
  if (sight > 0) st.push({ wide: wide(POT_WIDE[level]! * (1 - 0.4 * Math.min(1, sight))), key: 9, miss: MISS[level]! });
  let [lo, hi] = span(p.pot, st, [w.seed, p.id, 2, Math.round(f * 100)]);
  // o teto nunca é menor que o jogo que já se vê
  const now = ovrAt(w, p, level); lo = Math.max(lo, now.lo); hi = Math.max(hi, now.hi, lo + least);
  if (hi > 99) { hi = 99; lo = Math.min(lo, 99 - least); }
  return { lo, hi };
}
export interface PotView { lo: number; hi: number; sure: Level; label: string }
/** Faixa do teto. Pode errar, e o erro é sempre o mesmo para o mesmo jogador e nível. */
export function potView(w: World, p: Player): PotView {
  const sure = knowOf(w, p), r = potAt(w, p, sure, w.coach?.mods?.scoutSight ?? 0), m = (r.lo + r.hi) / 2, age = ageOn(p, w.day), now = mid(ovrView(w, p));
  const label = sure === 0 && age <= 25 ? 'Ninguém sabe' : age >= 28 || r.hi - now <= 2 ? 'Já no auge' : m >= 86 ? 'Pode virar estrela' : m >= 79 ? 'Promissor' : m >= 72 ? 'Bom titular' : m >= 64 ? 'Bom reserva' : 'Teto baixo';
  return { ...r, sure, label };
}
/** Como o mercado vê o jogador, sem o olheiro do usuário. Preço, salário e rivais usam só isto: nenhum deles entrega o teto. */
export function publicView(w: World, p: Player): Player {
  const k = fameOut(w, p), ovr = mid(ovrAt(w, p, k));
  return { ...p, ovr, pot: Math.max(ovr, mid(potAt(w, p, k, 0))) };
}
/** Ordem de força sem entregar o OVR de quem só aparece em faixa. */
export const byPublic = (w: World) => (a: Player, b: Player): number => mid(ovrView(w, b)) - mid(ovrView(w, a)) || a.id - b.id;
/** Desconhecido: nem o OVR é público. */
export const isUnknown = (w: World, p: Player): boolean => { const r = ovrAt(w, p, fame(w, p)); return r.lo !== r.hi; };
