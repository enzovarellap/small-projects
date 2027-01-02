import { usd } from '../core/money';
import type { Player, Target, Team, World } from '../core/types';
import { academyOf, clamp, curve, isLocked, rosterOf, round2, strength } from '../club/base';
import { askingPrice, offerWage } from '../club/market';
import { ageOn } from '../players';
import { publicView, roll } from './view';

const REGION: Record<Team['region'], string> = { europe: 'DK SE FR DE PL RU UA FI NO PT ES RS CZ TR RO GB NL LT BE BA ME MK HR SK HU EE LV BG CH AT IT IL XK BY SI IE IS GR AL MD', americas: 'BR AR US CA CL UY PE CO MX GT EC VE PY BO', asia: 'CN MN AU KZ IN ID NZ UZ JP KR TH MY SG PH VN HK TW KG' };
/** Região de onde joga; quem está livre, a do país. */
export function regionOf(w: World, p: Player): Team['region'] | null {
  const t = p.teamId === null ? undefined : w.teams[p.teamId]; if (t) return t.region;
  return (Object.keys(REGION) as Team['region'][]).find((r) => !!p.country && REGION[r].split(' ').includes(p.country)) ?? null;
}
export interface Ask { wage: number; fee: number; why: string }
/** O que jogador e clube pedem. Vem da visão pública: dois jogadores que parecem iguais pedem igual. */
export function askOf(w: World, p: Player, c = publicView(w, p)): Ask {
  const t = p.teamId === null ? undefined : w.teams[p.teamId], wage = Math.max(1000, round2(offerWage(w, c) * (1 - clamp(w.coach?.mods?.wageCut ?? 0, 0, 50) / 100)));
  if (!t) return { wage, fee: 0, why: 'Livre, sem multa' };
  const fee = askingPrice({ ...w, players: { ...w.players, [p.id]: c } }, c), years = (p.contractEnd - w.day) / 365;
  return { wage, fee, why: `${t.name} pede ${usd(fee)}${years > 1.5 ? ', contrato longo' : years < 0.5 ? ', contrato no fim' : ''}` };
}

/** Jovem que cabe numa academy. */
export const isKid = (w: World, c: Player): boolean => ageOn(c, w.day) <= 20 && c.ovr < 72;
/** O quanto um time atrai o jogador, antes de conversa e proposta. */
export function lure(w: World, teamId: number, c: Player): number {
  // jovem liga menos para o ranking: quer espaço para jogar
  const t = w.teams[teamId]!, kid = isKid(w, c);
  return clamp(45 + clamp((strength(w, teamId) - c.ovr) * 2.2, -45, kid ? 10 : 22) + curve([[1, 10], [10, 7], [30, 3], [60, 0], [120, -5]], t.rank) * (kid ? 0.5 : 1)
    + (c.teamId === null ? 6 : Math.max(0, (50 - c.morale) * 0.4)) + (regionOf(w, c) === t.region ? 4 : 0), 0, 100);
}
/** Seria um dos cinco aqui? */
export const wouldStart = (w: World, c: Player): boolean => { const m = [...rosterOf(w, w.userTeam), ...academyOf(w, w.userTeam)].filter((x) => x.id !== c.id).map((x) => x.ovr).sort((a, b) => b - a); return c.ovr > (m[4] ?? 0); };
/** A função dele é mais fraca no time de hoje? */
export function roleFit(w: World, c: Player): boolean { const same = rosterOf(w, w.userTeam).filter((x) => x.role === c.role && x.id !== c.id); return !same.length || same[0]!.ovr < c.ovr; }
/** Atração do time do usuário. */
export const userLure = (w: World, c: Player): number => clamp(lure(w, w.userTeam, c) + (roleFit(w, c) ? 5 : -3), 0, 100);
/** Conversa e visita só levam até aqui. */
export const capOf = (w: World, c: Player): number => clamp(userLure(w, c) + 24, 10, 100);

/** O que pesa mais para ele. Fixo por jogador; aparece depois de uma conversa ou do relatório 2. */
export type Wish = 'dinheiro' | 'titulos' | 'vaga' | 'casa';
export const WISH_LABEL: Record<Wish, string> = { dinheiro: 'Salário', titulos: 'Títulos', vaga: 'Ser titular', casa: 'Jogar na região dele' };
export const wishOf = (w: World, p: Player): Wish => { const r = roll(w.seed, p.id, 31); return r < 0.3 ? 'dinheiro' : r < 0.55 ? 'titulos' : r < 0.8 ? 'vaga' : 'casa'; };
type Terms = Pick<NonNullable<Target['offer']>, 'wage' | 'years' | 'promise' | 'bonus'>;
/** Pontos que a proposta soma na decisão. */
export function offerPull(w: World, p: Player, o: Terms, c = publicView(w, p), ask = askOf(w, p, c).wage): number {
  const age = ageOn(p, w.day), kid = isKid(w, c), lied = w.day - Number(w.flags['sc:broke'] ?? -9999) < 365;
  const money = clamp((o.wage / ask - 1) * 40, -30, 18), years = o.years === 3 ? (age >= 26 ? 4 : -1) : o.years === 1 ? (age >= 26 ? -4 : 0) : 1;
  const role = o.promise === 'titular' ? (wouldStart(w, c) || kid ? 9 : 3) * (lied ? 0.3 : 1) : o.promise === 'academy' ? (kid ? 3 : -15) : wouldStart(w, c) ? -6 : 0;
  const want = wishOf(w, p), me = w.teams[w.userTeam]!, luvas = Math.min(8, ((o.bonus ?? 0) / ask) * 2.5);
  const extra = want === 'dinheiro' ? (money + luvas) * 0.4 : want === 'vaga' ? role * 0.5 : want === 'titulos' ? clamp((40 - me.rank) / 8, -6, 5) : regionOf(w, c) === me.region ? 4 : -4;
  return money + years + role + luvas + extra;
}
/** Interesse já com a proposta: é o que decide. Sem proposta, só o interesse. */
export const standing = (w: World, t: Target): number => { const p = w.players[t.id]; return p && t.offer ? clamp(t.interest + offerPull(w, p, t.offer), 0, 100) : t.interest; };

/** Variação do dia da decisão, e o mínimo para alguém assinar. */
export const NOISE = 7, NEED = 50;
const phi = (x: number): number => 1 / (1 + Math.exp(-1.702 * x));
/** Chance aproximada de ele escolher você. Sem proposta, conta uma igual ao que ele pede. */
export function odds(w: World, t: Target, terms?: Terms): { word: string; pct: number } {
  const p = w.players[t.id]; if (!p) return { word: 'Nenhuma', pct: 0 };
  const c = publicView(w, p), ask = askOf(w, p, c).wage, o = terms ?? t.offer ?? { wage: ask, years: 2, promise: isKid(w, c) ? 'academy' : wouldStart(w, c) ? 'titular' : 'reserva' } as Terms;
  const me = clamp(t.interest + offerPull(w, p, o, c, ask), 0, 100); let v = phi((me - NEED) / NOISE);
  for (const r of t.rivals) v *= phi((me - r.interest) / (NOISE * 1.41));
  const pct = Math.round(clamp(v, 0.01, 0.97) * 100);
  return { pct, word: pct >= 80 ? 'Muito boa' : pct >= 60 ? 'Boa' : pct >= 40 ? 'Meio a meio' : pct >= 15 ? 'Baixa' : 'Quase nenhuma' };
}

/** Times que usariam o jogador e podem pagar por ele. */
export function suitors(w: World, p: Player, c = publicView(w, p)): Team[] {
  const fee = askOf(w, p, c).fee, kid = isKid(w, c), fixed = (r: string): boolean => r === 'AWP' || r === 'IGL', mains = new Map<number, Player[]>(), kids = new Map<number, number>();
  for (const x of Object.values(w.players)) { if (x.teamId === null) continue; if (x.squad === 'main') { const l = mains.get(x.teamId); if (l) l.push(x); else mains.set(x.teamId, [x]); } else kids.set(x.teamId, (kids.get(x.teamId) ?? 0) + 1); }
  return Object.values(w.teams).filter((t) => {
    if (t.id === w.userTeam || t.id === p.teamId || fee > t.money * 0.6) return false;
    if (kid && t.rank <= 60 && (kids.get(t.id) ?? 0) < 4) return true;
    const out = mains.get(t.id)?.sort((a, b) => b.ovr - a.ovr || a.id - b.id)[4];
    return !!out && c.ovr > out.ovr && c.ovr <= out.ovr + 10 && (fixed(out.role) ? p.role === out.role : !fixed(p.role));
  });
}
/** Até onde vai o interesse por um rival, já com a proposta dele. Fixo por time e jogador. */
export const rivalGoal = (w: World, team: number, c: Player): number => clamp(lure(w, team, c) + 9 + roll(w.seed, c.id, team, 7) * 18, 0, 98);
export const anyLock = (w: World, p: Player, team: number): boolean => isLocked(w, team) || (p.teamId !== null && isLocked(w, p.teamId));
