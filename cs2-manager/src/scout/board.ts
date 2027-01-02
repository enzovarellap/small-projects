import { usd } from '../core/money';
import type { Player, Promise3, Role, ScoutAct, Target, Team, World } from '../core/types';
import { academyOf, clamp, MAX_ACADEMY, MAX_MAIN, no, OK, pay, type Res, rosterOf } from '../club/base';
import { wantsToJoin } from '../club/market';
import { ageOn } from '../players';
import { askOf, regionOf, rivalGoal, suitors, userLure } from './interest';
import { knowOf, mid, ovrView, publicView, roll } from './view';

export const ACTS: readonly ScoutAct[] = ['demo', 'trial', 'talk', 'visit'];
export const ACT_COST: Record<ScoutAct, number> = { demo: 3, trial: 5, talk: 2, visit: 4 };
export const ACT_LABEL: Record<ScoutAct, string> = { demo: 'Ver demos', trial: 'Teste', talk: 'Conversa', visit: 'Visita' };
export const ACT_INFO: Record<ScoutAct, string> = {
  demo: 'Sobe o relatório um nível por semana, até o 3.', trial: 'Treina com o time. Sobe o relatório até dois níveis, até o 4, e agrada um pouco.',
  talk: 'Aumenta o interesse dele a cada semana.', visit: 'Aumenta bastante o interesse. Uma visita a cada quatro semanas.',
};
export const MAX_TARGETS = 8, SEARCH_HOURS = 4, SEARCH_WEEKS = 3, SEARCH_COST = 4000, VISIT_GAP = 28;
export const REGION_LABEL: Record<Team['region'], string> = { europe: 'Europa', americas: 'Américas', asia: 'Ásia e Oceania' };
export const PROMISE_LABEL: Record<Promise3, string> = { titular: 'Titular', reserva: 'Reserva', academy: 'Academy' };

export const hoursOf = (w: World): number => Math.round(10 + (w.teams[w.userTeam]?.facilities.staff ?? 0) + (w.coach?.mods?.scoutHours ?? 0));
/** Horas já marcadas para esta semana. */
export const plannedHours = (w: World): number => w.scout.targets.reduce((s, t) => s + t.plan.reduce((a, x) => a + ACT_COST[x], 0), w.scout.search ? SEARCH_HOURS : 0);
export const hoursLeft = (w: World): number => Math.max(0, hoursOf(w) - plannedHours(w));
/** `used` espelha o que está marcado, para qualquer tela ler. */
export const sync = (w: World): void => { w.scout.used = plannedHours(w); };
export const targetOf = (w: World, id: number): Target | undefined => w.scout.targets.find((t) => t.id === id);
export const logTo = (w: World, t: Target, text: string): void => { t.log.unshift({ day: w.day, text }); if (t.log.length > 10) t.log.length = 10; };
const hours = (n: number): string => `${n} ${n === 1 ? 'hora' : 'horas'}`;

export function addTarget(w: World, id: number): Res {
  const p = w.players[id]; if (!p) return no('Jogador não encontrado');
  if (p.teamId === w.userTeam) return no('Já está no seu time');
  if (targetOf(w, id)) return no('Já está na sua lista');
  if (w.scout.targets.length >= MAX_TARGETS) return no(`Lista cheia: o máximo é ${MAX_TARGETS}. Tire alguém antes`);
  const c = publicView(w, p), t: Target = { id, since: w.day, interest: Math.round(userLure(w, c) * 0.6), rivals: [], plan: [], log: [] };
  // quem já estava de olho: sorteio fixo, para não mudar ao tirar e pôr de novo
  for (const x of suitors(w, p, c)) { const goal = rivalGoal(w, x.id, c), r = roll(w.seed, id, x.id, 21); if (t.rivals.length < 2 && goal >= 45 && r < 0.12) t.rivals.push({ team: x.id, interest: clampInterest(goal * (0.6 + r * 2)) }); }
  t.rivals.sort((a, b) => b.interest - a.interest || a.team - b.team);
  w.scout.targets.push(t);
  w.flags[`sc:at${id}`] = p.teamId ?? 0;
  return OK;
}
export function dropTarget(w: World, id: number): Res {
  const i = w.scout.targets.findIndex((t) => t.id === id); if (i < 0) return no('Não está na sua lista');
  w.scout.targets.splice(i, 1); delete w.flags[`sc:at${id}`]; sync(w);
  return OK;
}
/** Por que a ação não cabe agora, sem contar as horas. */
export function actBlock(w: World, t: Target, act: ScoutAct): string | null {
  const p = w.players[t.id]; if (!p) return 'Jogador não encontrado';
  const k = knowOf(w, p);
  if (act === 'demo' && k >= 3) return 'As demos já mostraram tudo. Só um teste revela mais';
  if (act === 'trial' && k >= 4) return 'O relatório já está completo';
  if (act === 'trial' && p.squad === 'main' && t.interest < 35) return 'Ele tem contrato e só aceita teste com interesse de 35 ou mais';
  const again = Number(w.flags[`sc:visit${t.id}`] ?? -999) + VISIT_GAP;
  if (act === 'visit' && again > w.day + 7) return 'Já visitou a sede há pouco. Espere quatro semanas';
  return null;
}
export function togglePlan(w: World, id: number, act: ScoutAct): Res {
  const t = targetOf(w, id); if (!t) return no('Não está na sua lista');
  if (t.plan.includes(act)) { t.plan = t.plan.filter((a) => a !== act); sync(w); return OK; }
  const b = actBlock(w, t, act); if (b) return no(b);
  if (ACT_COST[act] > hoursLeft(w)) return no(`Faltam horas: custa ${hours(ACT_COST[act])} e sobram ${hoursLeft(w)}`);
  t.plan = ACTS.filter((a) => a === act || t.plan.includes(a)); sync(w);
  return OK;
}

/** Vaga no elenco, contando as outras propostas abertas. */
export function roomFor(w: World, promise: Promise3, except?: number): Res {
  const kid = promise === 'academy', open = w.scout.targets.filter((t) => t.id !== except && t.offer && (t.offer.promise === 'academy') === kid).length;
  const have = (kid ? academyOf : rosterOf)(w, w.userTeam).length, max = kid ? MAX_ACADEMY : MAX_MAIN;
  return have + open < max ? OK : no(`${kid ? 'Academy cheia' : 'Elenco cheio'}${open ? ', contando as propostas abertas' : ''}: o máximo é ${max}`);
}
export function offer(w: World, id: number, o: { wage: number; years: 1 | 2 | 3; promise: Promise3 }): Res {
  const t = targetOf(w, id), p = w.players[id]; if (!t || !p) return no('Não está na sua lista');
  const c = publicView(w, p), ask = askOf(w, p, c), me = w.teams[w.userTeam]!, wage = Math.round(o.wage);
  if (![1, 2, 3].includes(o.years) || !Number.isFinite(wage)) return no('Proposta inválida');
  const will = wantsToJoin(w, c); if (!will.ok) return no(will.why);
  if (wage < ask.wage * 0.7) return no(`Salário baixo demais: ele pede ${usd(ask.wage)} por mês`);
  if (wage > ask.wage * 3) return no('A diretoria não aprova mais que o triplo do pedido');
  if (o.promise === 'academy' && ageOn(p, w.day) > 20) return no('A academy só aceita até 20 anos');
  if (o.promise === 'academy' && ovrView(w, p).lo >= 75) return no('Já é jogador de time principal');
  const room = roomFor(w, o.promise, id); if (!room.ok) return room;
  const fee = t.offer?.fee ?? ask.fee;
  if (fee + wage > me.money) return no(`Falta caixa: custa ${usd(fee + wage)} e você tem ${usd(me.money)}`);
  const first = !t.offer;
  t.offer = { wage, years: o.years, promise: o.promise, fee, day: t.offer?.day ?? w.day };
  t.due ??= w.day + 7 * (1 + Math.floor(roll(w.seed, id, w.day, 11) * 3));
  logTo(w, t, `${first ? 'Você ofereceu' : 'Você mudou a proposta para'} ${usd(wage)} por mês, ${o.years} ${o.years === 1 ? 'ano' : 'anos'}, ${PROMISE_LABEL[o.promise].toLowerCase()}.`);
  return OK;
}
export function withdraw(w: World, id: number): Res {
  const t = targetOf(w, id); if (!t?.offer) return no('Não há proposta aberta');
  delete t.offer; if (!t.rivals.some((r) => r.interest >= 62)) delete t.due;
  t.interest = Math.max(0, t.interest - 8); logTo(w, t, 'Você retirou a proposta. O interesse caiu.');
  return OK;
}
export function startSearch(w: World, region: Team['region'], role?: Role): Res {
  if (w.scout.search) return no('O olheiro já está viajando');
  if (SEARCH_HOURS > hoursLeft(w)) return no(`Faltam horas: custa ${hours(SEARCH_HOURS)} e sobram ${hoursLeft(w)}`);
  if (w.teams[w.userTeam]!.money < SEARCH_COST) return no(`Falta caixa: a viagem custa ${usd(SEARCH_COST)}`);
  pay(w, w.userTeam, -SEARCH_COST, `Olheiro: ${REGION_LABEL[region]}`);
  w.scout.search = role ? { region, role, left: SEARCH_WEEKS } : { region, left: SEARCH_WEEKS }; sync(w);
  return OK;
}
export function stopSearch(w: World): Res {
  if (!w.scout.search) return no('Não há busca em andamento');
  delete w.scout.search; sync(w); return OK;
}

export type ListKind = 'todos' | 'livres' | 'jovens' | 'caixa';
export interface ListFilter { q?: string; role?: Role; region?: Team['region']; kind?: ListKind }
/** Lista pública, pelo OVR que aparece na tela; empate pelo nick. */
export function listTargets(w: World, f: ListFilter = {}): Player[] {
  const q = f.q?.trim().toLowerCase(), cash = w.teams[w.userTeam]!.money;
  const fits = (p: Player): boolean => { const c = publicView(w, p); if (!wantsToJoin(w, c).ok) return false; const a = askOf(w, p, c); return a.fee + a.wage * 3 <= cash; };
  return Object.values(w.players).filter((p) => p.teamId !== w.userTeam && (!f.role || p.role === f.role) && (!f.region || regionOf(w, p) === f.region)
    && (!q || p.nick.toLowerCase().includes(q) || (p.teamId !== null && !!w.teams[p.teamId]?.name.toLowerCase().includes(q)))
    && (f.kind === 'livres' ? p.squad === 'free' : f.kind === 'jovens' ? ageOn(p, w.day) <= 20 : f.kind === 'caixa' ? fits(p) : true))
    .map((p) => ({ p, v: mid(ovrView(w, p)) })).sort((a, b) => b.v - a.v || (a.p.nick < b.p.nick ? -1 : 1)).map((x) => x.p);
}
export const clampInterest = (v: number): number => Math.round(clamp(v, 0, 100) * 10) / 10;
