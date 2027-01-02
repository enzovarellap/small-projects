import { BORN, KNOWN } from '../data';
import { toDay, yearOf } from '../core/date';
import { ATTRS, type Attr, type Attrs, type MatchPlayer, type Player, type Role, type StatLine, type Team } from '../core/types';
import { Rng } from '../core/rng';
import { inventNick } from './nicks';
export { inventNick, isRealNick } from './nicks';

const at = (fire: number, awp: number, open: number, clutch: number, trade: number, util: number, entry: number): Attrs => ({ fire, awp, open, clutch, trade, util, entry });
export const OVR_WEIGHTS: Record<Role, Attrs> = {
  AWP: at(0.25, 0.25, 0.15, 0.1, 0.1, 0.1, 0.05),
  IGL: at(0.18, 0.02, 0.08, 0.14, 0.18, 0.3, 0.1),
  Entry: at(0.28, 0.02, 0.22, 0.06, 0.14, 0.08, 0.2),
  Rifle: at(0.32, 0.02, 0.14, 0.14, 0.18, 0.1, 0.1),
  Support: at(0.18, 0.02, 0.07, 0.14, 0.23, 0.28, 0.08),
  Lurk: at(0.27, 0.02, 0.12, 0.25, 0.16, 0.13, 0.05),
};
/** distância típica entre cada atributo e o OVR; o awp de quem não é AWP é sorteado à parte */
const PROFILE: Record<Role, Attrs> = {
  AWP: at(0, 5, 2, -1, -4, -8, -12), IGL: at(-5, 0, -5, 0, 0, 9, -3), Entry: at(3, 0, 4, -7, -1, -9, 6),
  Rifle: at(4, 0, 0, 0, 1, -6, -2), Support: at(-4, 0, -7, 1, 4, 8, -4), Lurk: at(1, 0, -2, 7, -2, -2, -9),
};
export const attrLabel: Record<Attr, string> = { fire: 'Poder de fogo', awp: 'Sniper', open: 'Abertura', clutch: 'Clutch', trade: 'Trade', util: 'Utilitária', entry: 'Entrada' };
export const roleLabel: Record<Role, string> = { AWP: 'AWP', IGL: 'IGL', Entry: 'Entry', Rifle: 'Rifle', Support: 'Support', Lurk: 'Lurk' };

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/** interpolação linear por pontos [x, y] em ordem de x */
function curve(pts: readonly (readonly [number, number])[], x: number): number {
  let p = pts[0]!;
  if (x <= p[0]) return p[1];
  for (const q of pts) { if (x <= q[0]) return q[0] === p[0] ? q[1] : p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]); p = q; }
  return p[1];
}
const raw = (role: Role, a: Attrs): number => ATTRS.reduce((s, k) => s + OVR_WEIGHTS[role][k] * a[k], 0);
// O 1e-9 tira o ruído de ponto flutuante dos meios exatos.
export const computeOvr = (role: Role, attrs: Attrs): number => clamp(Math.round(raw(role, attrs) + 1e-9), 0, 99);
const emptyLine = (): StatLine => ({ maps: 0, rounds: 0, k: 0, d: 0, a: 0, dmg: 0, kast: 0, swing: 0, ok: 0, od: 0, clutch: 0, rsum: 0 });

/** Sorteia atributos com a cara da função e fecha no OVR pedido. */
export function setAttrsFor(p: Player, ovr: number, rng: Rng): void {
  const target = clamp(Math.round(ovr), 1, 99), w = OVR_WEIGHTS[p.role], a = { ...p.attrs };
  const free = ATTRS.filter((k) => k !== 'awp' || p.role === 'AWP');
  for (const k of ATTRS) a[k] = free.includes(k) ? target + PROFILE[p.role][k] + clamp(rng.normal(0, 3), -7, 7) : clamp(rng.range(18, 42) + target * 0.2, 5, 70);
  for (let i = 0; i < 40; i++) {
    for (const k of ATTRS) a[k] = clamp(a[k], 1, 99);
    const err = target - raw(p.role, a), open = free.filter((k) => (err > 0 ? a[k] < 99 : a[k] > 1));
    const sum = open.reduce((s, k) => s + w[k], 0);
    if (Math.abs(err) < 1e-6 || !sum) break;
    for (const k of open) a[k] += err / sum;
  }
  for (const k of ATTRS) a[k] = clamp(Math.round(a[k]), 1, 99);
  for (let i = 0; i < 200; i++) {
    const err = target - raw(p.role, a), dir = err > 0 ? 1 : -1;
    if (Math.abs(err) < 0.15) break;
    const step = (keys: readonly Attr[]): Attr | undefined => keys.filter((k) => a[k] + dir >= 1 && a[k] + dir <= 99 && Math.abs(err - dir * w[k]) < Math.abs(err)).sort((x, y) => Math.abs(err - dir * w[x]) - Math.abs(err - dir * w[y]))[0];
    const k = step(free) ?? step(ATTRS);
    if (!k) break;
    a[k] += dir;
  }
  p.attrs = a; p.ovr = computeOvr(p.role, a);
}

/** Só o ano de nascimento é conhecido: conta a partir de 1º de julho. */
const ageExact = (born: number, day: number): number => (day - toDay(`${born}-07-01`)) / 365.25;
export const ageOn = (p: Player, day: number): number => Math.floor(ageExact(p.born, day) + 0.003);
const bornFor = (age: number, day: number): number => { let b = yearOf(day) - age; while (Math.floor(ageExact(b, day) + 0.003) < age) b--; return b; };

const blank = (id: number, nick: string, role: Role): Player => ({
  id, nick, real: true, est: false, country: '', born: 2000, role, attrs: at(50, 50, 50, 50, 50, 50, 50), ovr: 50, pot: 50, form: 0, morale: 65, energy: 92,
  teamId: null, squad: 'free', salary: 0, contractEnd: 0, season: emptyLine(), xp: {}, history: [],
});
const RANK_OVR = [[1, 84], [10, 80], [20, 77], [30, 75], [50, 70], [100, 62], [200, 55]] as const;
export function playerFor(nick: string, teamRank: number, rng: Rng, id: number, day: number): Player {
  const k = Object.hasOwn(KNOWN, nick) ? KNOWN[nick] : undefined, p = blank(id, nick, k?.role ?? 'Rifle');
  const real = Object.hasOwn(BORN, nick) ? BORN[nick] : undefined;
  let ovr: number;
  if (k) { p.country = k.country; p.born = real?.[0] ?? k.born; p.pot = k.pot; ovr = k.ovr; }
  else {
    let age = rng.int(18, 28);
    p.est = true; p.born = bornFor(age, day);
    if (real) { p.born = real[0]; p.country = real[1]; age = ageOn(p, day); }
    ovr = Math.round(curve(RANK_OVR, teamRank) + clamp(rng.normal(0, 2), -4, 4));
    p.pot = clamp(ovr + Math.round(clamp((24 - age) * 1.1 + rng.normal(0, 2), 0, 12)), ovr, 95);
  }
  setAttrsFor(p, ovr, rng); p.pot = Math.max(p.pot, p.ovr); p.salary = wageOf(p);
  return p;
}

/** Um AWP e um IGL por time. Só mexe em quem é estimado; sem sorteio externo, para dar sempre o mesmo resultado. */
export function fillRoles(players: Player[]): void {
  const est = players.filter((p) => p.est).sort((a, b) => a.id - b.id);
  if (!est.length) return;
  const rng = Rng.fromSeed(est.reduce((s, p) => (Math.imul(s, 31) + p.id) | 0, 7));
  const count = (r: Role): number => players.filter((p) => p.role === r).length;
  const put = (p: Player, r: Role): void => { if (p.role !== r) { const o = p.ovr; p.role = r; setAttrsFor(p, o, rng); } };
  const other = (): Role => { const r = (['Rifle', 'Entry', 'Lurk', 'Support'] as Role[]).sort((a, b) => count(a) - count(b)); return r[0]!; };
  for (const r of ['AWP', 'IGL'] as const) for (const p of [...est].reverse()) if (p.role === r && count(r) > 1) put(p, other());
  for (const r of ['AWP', 'IGL'] as const) {
    if (count(r)) continue;
    const c = est.filter((p) => p.role !== 'AWP' && p.role !== 'IGL');
    if (!c.length) continue;
    put(r === 'IGL' ? c.sort((a, b) => a.born - b.born || a.id - b.id)[0]! : rng.pick(c), r);
  }
  for (const p of est) if (p.role !== 'AWP' && p.role !== 'IGL' && count(p.role) > 1) { const r = other(); if (count(r) < count(p.role) - 1 || !count(r)) put(p, r); }
}

const COUNTRIES: Record<Team['region'], string[]> = {
  europe: ['DK', 'SE', 'FR', 'DE', 'PL', 'RU', 'UA', 'FI', 'NO', 'PT', 'ES', 'RS', 'CZ', 'TR', 'RO', 'GB', 'NL', 'LT'],
  americas: ['BR', 'BR', 'BR', 'AR', 'US', 'US', 'CA', 'CL', 'UY'], asia: ['CN', 'MN', 'AU', 'KZ', 'IN', 'ID', 'NZ'],
};
const ROLE_ODDS: readonly Role[] = ['AWP', 'AWP', 'IGL', 'Entry', 'Entry', 'Rifle', 'Rifle', 'Rifle', 'Support', 'Support', 'Lurk', 'Lurk'];
/** Jogador inventado da academy. level: nível da academy, 1 a 5. */
export function makeProspect(rng: Rng, id: number, day: number, level: number, region: Team['region']): Player {
  const p = blank(id, inventNick(rng), rng.pick(ROLE_ODDS)), age = rng.int(16, 19), lv = clamp(level, 1, 5);
  p.real = false; p.country = rng.pick(COUNTRIES[region]); p.born = bornFor(age, day); p.squad = 'academy';
  const ovr = Math.round(clamp(45 + (age - 16) * 1.5 + lv * 1.5 + rng.normal(0, 3.5), 45, 66));
  setAttrsFor(p, ovr, rng);
  p.pot = Math.round(clamp(68 + lv * 2 + rng.normal(0, 7), ovr + 4, 94));
  p.salary = wageOf(p); p.morale = 75;
  return p;
}
export function makeFreeAgent(rng: Rng, id: number, day: number, ovr: number, role?: Role, region?: Team['region']): Player {
  const p = blank(id, inventNick(rng), role ?? rng.pick(ROLE_ODDS)), age = rng.int(18, 29);
  p.real = false; p.country = rng.pick(COUNTRIES[region ?? rng.pick(['europe', 'americas', 'asia'] as const)]); p.born = bornFor(age, day);
  setAttrsFor(p, ovr, rng);
  p.pot = clamp(p.ovr + Math.round(clamp((25 - age) * 1.2 + rng.normal(0, 2), 0, 14)), p.ovr, 92);
  p.salary = wageOf(p); p.morale = 55;
  return p;
}

const round2 = (v: number): number => { const m = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / m) * m; };
const POT_SHARE = [[16, 0.65], [17, 0.6], [18, 0.5], [19, 0.38], [21, 0.35], [23, 0.25], [26, 0.1], [28, 0]] as const;
const AGE_VALUE = [[26, 1], [28, 0.8], [30, 0.5], [33, 0.25], [36, 0.12]] as const;
/** Valor de mercado em dólares. */
export function valueOf(p: Player, day: number): number {
  const age = ageOn(p, day), e = p.ovr + Math.max(0, p.pot - p.ovr) * curve(POT_SHARE, age);
  return Math.max(5000, round2(120e3 * Math.exp(0.179 * (Math.min(e, 90) - 75.3) + 0.14 * Math.max(0, e - 90)) * curve(AGE_VALUE, age) * (1 + p.form * 0.02)));
}
const WAGE = [[40, 250], [62, 2500], [75, 10000], [85, 30000], [96, 90000], [99, 120000]].map(([o, v]) => [o!, Math.log(v!)] as const);
/** Salário mensal em dólares. */
export const wageOf = (p: Player): number => (p.squad === 'academy' ? 1000 : Math.max(1000, round2(Math.exp(curve(WAGE, p.ovr)))));
export const ovrTier = (ovr: number): 'elite' | 'tier1' | 'tier2' | 'base' => (ovr >= 90 ? 'elite' : ovr >= 80 ? 'tier1' : ovr >= 65 ? 'tier2' : 'base');
/** média dos cinco melhores, com uma casa */
export const teamOvr = (players: Player[]): number => { const o = players.map((p) => p.ovr).sort((a, b) => b - a).slice(0, 5); return o.length ? Math.round((o.reduce((s, v) => s + v, 0) / o.length) * 10) / 10 : 0; };

/** Multiplicador do dia: forma, moral e energia. */
export const condOf = (p: Player): number => clamp(1 + p.form * 0.008 + (p.morale - 60) * 0.0009 + (p.energy - 75) * 0.0008, 0.92, 1.08);
export const toMatchPlayer = (p: Player): MatchPlayer => ({ id: p.id, nick: p.nick, role: p.role, attrs: { ...p.attrs }, ovr: p.ovr, cond: condOf(p) });

// ---------- evolução ----------
// Um ponto de xp vale um ponto de atributo.
const GROW = [[16, 1], [20, 1], [22, 0.8], [24, 0.5], [26, 0.28], [28, 0.1], [29.5, 0]] as const;
/** OVR perdido por ano */
const FALL = [[28.5, 0], [30, 0.8], [32, 1.2], [34, 1.65], [37, 2.9], [42, 4]] as const;
const FALL_BY: Attrs = at(1.6, 1, 1.4, 0.2, 0.6, 0, 1.4);
/** Quem lidera cai mais tarde: conta como quatro anos mais novo na queda. */
const fallAge = (p: Player, age: number): number => age - (p.role === 'IGL' ? 4 : 0);
/** Sem o dia no contexto, usa a última meia temporada do histórico. */
function ageNow(p: Player, day?: number): number {
  if (day !== undefined) return ageExact(p.born, day);
  const h = p.history.at(-1);
  return (h ? h.year + (h.half === 1 ? 0.75 : 1.25) : 2027.25) - p.born - 0.5;
}
const addXp = (p: Player, k: Attr, v: number): void => { p.xp[k] = clamp((p.xp[k] ?? 0) + v, -3, 3); };
/** Espalha `total` pontos de OVR pelos atributos; `bias` puxa para o que foi praticado. */
function grow(p: Player, total: number, bias: Partial<Attrs>): void {
  const w = OVR_WEIGHTS[p.role], b = (k: Attr): number => (k === 'awp' && p.role !== 'AWP' ? 0.25 : 1);
  const norm = ATTRS.reduce((s, k) => s + w[k] * b(k), 0);
  for (const k of ATTRS) addXp(p, k, (total * b(k) * (bias[k] ?? 1)) / norm);
}
export function afterMap(p: Player, line: StatLine, ctx: { won: boolean; oppOvr: number; teamOvr: number; day?: number }, rng: Rng): void {
  for (const k of Object.keys(line) as (keyof StatLine)[]) p.season[k] += line[k];
  const r = line.rounds ? line.rsum / line.rounds : 1, expected = clamp(1 + (p.ovr - ctx.oppOvr) * 0.012, 0.75, 1.35);
  p.form = clamp(p.form + (clamp((r - expected) * 14, -5, 5) - p.form) * 0.22, -5, 5);
  p.energy = clamp(p.energy - 4.5 - line.rounds / 24 - rng.range(0, 1), 0, 100);
  const edge = clamp((ctx.oppOvr - ctx.teamOvr) * 0.12, -1.5, 1.5);
  p.morale = clamp(p.morale + (ctx.won ? 1.8 + edge : -1.8 + edge) + (r - expected) * 2, 0, 100);
  const quality = clamp(0.5 + (r - 0.8) * 1.7, 0.2, 2) * clamp(1 + (ctx.oppOvr - p.ovr) * 0.03, 0.5, 1.6);
  const gap = Math.max(0, p.pot - p.ovr);
  if (gap) grow(p, 0.002 * gap * curve(GROW, ageNow(p, ctx.day)) * quality * rng.range(0.7, 1.3), { open: 1 + Math.min(0.5, line.ok * 0.06), clutch: 1 + Math.min(0.5, line.clutch * 0.25) });
}
/** Quanto um treino marcado rende na idade dele: jovem aprende, veterano só mantém. */
export const xpRate = (p: Player, day: number): number => { const a = ageOn(p, day); return a < 22 ? 0.6 : a < 26 ? 0.4 : a < 29 ? 0.25 : 0.12; };
export function dailyTick(p: Player, ctx: { training: number; played: boolean; rest: boolean; day?: number; /** % a mais no treino e energia por dia, da árvore do técnico */ boost?: number; energy?: number }, rng: Rng): { up?: Attr; down?: Attr } | null {
  p.energy = clamp(p.energy + (100 - p.energy) * (ctx.rest ? 0.3 : ctx.played ? 0.03 : 0.13) + (ctx.energy ?? 0), 0, 100);
  p.morale += (62 - p.morale) * 0.012 + (ctx.rest ? 0.15 : 0);
  p.form *= 0.985;
  const age = ageNow(p, ctx.day), lv = clamp(ctx.training, 1, 5), g = curve(GROW, age), gap = Math.max(0, p.pot - p.ovr);
  if (!ctx.rest && !ctx.played) {
    const day = (rng.range(0.5, 1.5) / 300) * (1 + (ctx.boost ?? 0) / 100), focus: Partial<Attrs> = {};
    if (p.focus) for (const k of ATTRS) focus[k] = k === p.focus ? 2.5 : 0.85;
    if (gap && g) grow(p, 0.24 * gap * g * (0.7 + 0.1 * lv) * day, focus);
  }
  const fall = curve(FALL, fallAge(p, age));
  if (fall) {
    const w = OVR_WEIGHTS[p.role], norm = ATTRS.reduce((s, k) => s + w[k] * FALL_BY[k], 0), loss = (fall * (1.12 - 0.04 * lv) * rng.range(0.5, 1.5)) / 365;
    for (const k of ATTRS) if (FALL_BY[k]) addXp(p, k, (-loss * FALL_BY[k]) / norm);
  }
  const out: { up?: Attr; down?: Attr } = {};
  const by = [...ATTRS].sort((a, b) => (p.xp[b] ?? 0) - (p.xp[a] ?? 0));
  for (const k of by) {
    if ((p.xp[k] ?? 0) < 1) break;
    if (p.attrs[k] >= 99) { p.xp[k] = 0; continue; }
    const next = { ...p.attrs, [k]: p.attrs[k] + 1 };
    if (computeOvr(p.role, next) > Math.max(p.pot, p.ovr)) continue;
    p.attrs = next; p.xp[k]! -= 1; out.up = k; break;
  }
  const low = by.at(-1)!;
  if ((p.xp[low] ?? 0) <= -1) { if (p.attrs[low] > 1) { p.attrs = { ...p.attrs, [low]: p.attrs[low] - 1 }; out.down = low; } p.xp[low]! += 1; }
  if (!out.up && !out.down) return null;
  p.ovr = computeOvr(p.role, p.attrs);
  // Depois do auge não há mais o que crescer: o teto acompanha a queda.
  if (fall && !g) p.pot = p.ovr;
  return out;
}
export function halfSeason(p: Player, year: number, half: 1 | 2, teamName: string): void {
  const s = p.season;
  p.history.push({ year, half, ovr: p.ovr, rating: s.rounds ? Math.round((s.rsum / s.rounds) * 100) / 100 : 0, maps: s.maps, team: teamName });
  p.season = emptyLine();
}
