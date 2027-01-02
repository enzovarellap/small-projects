import { usd } from '../core/money';
import { Rng } from '../core/rng';
import type { Attr, Player, Role, World } from '../core/types';
import { ageOn, makeProspect, valueOf, wageOf } from '../players';
import { publicView } from '../scout/view';
import { academyOf, addNews, clamp, enlist, fillCpu, isLocked, LOCKED, MAX_ACADEMY, MAX_MAIN, no, OK, pay, place, type Res, rosterOf, round2, strength } from './base';

const mainWage = (p: Player): number => wageOf(p.squad === 'academy' ? { ...p, squad: 'main' } : p);
const mine = (w: World, id: number): Player | undefined => { const p = w.players[id]; return p && p.teamId === w.userTeam ? p : undefined; };
const NOT_MINE = 'Esse jogador não está no seu time';

/** Preço pedido: valor, tempo de contrato e peso no time. Livre custa zero. */
export function askingPrice(w: World, p: Player): number {
  const t = p.teamId === null ? undefined : w.teams[p.teamId];
  if (!t) return 0;
  const years = (p.contractEnd - w.day) / 365, main = p.squad === 'main' ? rosterOf(w, t.id) : [], pos = main.indexOf(p), me = w.teams[w.userTeam];
  const weight = p.squad === 'academy' ? 1.1 : pos === 0 ? 1.5 : pos === 1 ? 1.3 : pos < 5 ? 1.15 : 1.05;
  const rival = me && me.id !== t.id && p.ovr >= 85 && Math.abs(me.rank - t.rank) <= 15 ? 1.25 : 1;
  return round2(valueOf(p, w.day) * clamp(0.75 + years * 0.25, 0.8, 1.4) * weight * rival);
}
export function marketList(w: World, filter: { role?: Role; maxPrice?: number; free?: boolean; q?: string } = {}): Player[] {
  const q = filter.q?.trim().toLowerCase();
  return Object.values(w.players).filter((p) => p.teamId !== w.userTeam && (!filter.role || p.role === filter.role) && (!filter.free || p.squad === 'free')
    && (!q || p.nick.toLowerCase().includes(q) || (p.teamId !== null && !!w.teams[p.teamId]?.name.toLowerCase().includes(q)))
    && (filter.maxPrice === undefined || askingPrice(w, p) <= filter.maxPrice)).sort((a, b) => b.ovr - a.ovr || a.id - b.id);
}
/** Quanto o jogador está acima do nível do time do usuário. */
const above = (w: World, p: Player): number => p.ovr - strength(w, w.userTeam);
/** Salário que o jogador pede para vir: quem desce de nível pede mais. */
export const offerWage = (w: World, p: Player): number => round2(mainWage(p) * (above(w, p) > 8 ? 1.5 : 1));
export function wantsToJoin(w: World, p: Player): { ok: boolean; why: string } {
  const gap = above(w, p) - (p.squad === 'free' ? 4 : 0), me = w.teams[w.userTeam]!;
  if (p.ovr < 75 || gap <= 8) return { ok: true, why: 'Topa conversar' };
  if (gap <= 16 && p.squad !== 'free' && p.morale < 35) return { ok: true, why: 'Quer sair do time atual' };
  if (gap <= 14 && me.money >= askingPrice(w, p) + offerWage(w, p) * 12) return { ok: true, why: `Topa pelo salário de ${usd(offerWage(w, p))} por mês` };
  return { ok: false, why: 'Quer um time mais forte' };
}
export function buyPlayer(w: World, playerId: number, years: 1 | 2 | 3): Res {
  const p = w.players[playerId], me = w.teams[w.userTeam]!;
  if (!p) return no('Jogador não encontrado');
  if (p.teamId === me.id) return no('Já está no seu time');
  if (isLocked(w, me.id) || (p.teamId !== null && isLocked(w, p.teamId))) return no(LOCKED);
  if (rosterOf(w, me.id).length >= MAX_MAIN) return no(`Elenco cheio: o máximo é ${MAX_MAIN}`);
  const price = askingPrice(w, p), will = wantsToJoin(w, p), from = p.teamId === null ? undefined : w.teams[p.teamId], wage = offerWage(w, p);
  if (!will.ok) return no(will.why);
  if (price > me.money) return no(`Falta caixa: custa ${usd(price)} e você tem ${usd(me.money)}`);
  if (!price && me.money < wage) return no('Falta caixa para o primeiro salário');
  pay(w, me.id, -price, `Compra: ${p.nick}`);
  if (from) pay(w, from.id, price, `Venda: ${p.nick}`);
  place(w, p, me.id, 'main', years * 365, wage); p.morale = Math.max(p.morale, 70); w.flags[`in${p.id}`] = w.day + (from ? 0 : 305); // quem chega de graça só pode ser vendido depois de um ano
  addNews(w, 'transfer', from ? `${me.name} compra ${p.nick} de ${from.name} por ${usd(price)}.` : `${me.name} fecha com ${p.nick}, que estava livre.`, me.id);
  if (from) fillCpu(w, from, new Rng(w.rng));
  return OK;
}
/** Melhor proposta de outro time, ou null. Serve para mostrar antes de vender. */
export function bestOffer(w: World, p: Player): { team: number; price: number } | null {
  let best: { team: number; price: number } | null = null;
  // o preço sai do que o mercado vê: a proposta não entrega o teto
  const base = valueOf(publicView(w, p), w.day) * clamp(0.7 + (p.contractEnd - w.day) / 900, 0.7, 1);
  // recém-comprado não vira lucro rápido com contrato esticado
  const [when = -999, paid = 0] = String(w.flags[`fee${p.id}`] ?? '').split(':').map(Number), cap = w.flags[`fee${p.id}`] && p.teamId === w.userTeam && w.day - when < 180 ? paid * 1.1 : Infinity;
  for (const t of Object.values(w.teams)) {
    if (t.id === w.userTeam || t.id === p.teamId || t.money * 0.8 < base * 0.8 || isLocked(w, t.id)) continue;
    const main = rosterOf(w, t.id), worst = main[Math.min(4, main.length - 1)]?.ovr ?? 50;
    if (p.ovr <= worst || p.ovr > worst + 22) continue;
    const price = round2(Math.min(cap, t.money * 0.8, base * clamp(0.8 + (p.ovr - worst) * 0.025, 0.8, 1.1)));
    if (!best || price > best.price) best = { team: t.id, price };
  }
  return best;
}
const canLeave = (w: World): Res => {
  if (isLocked(w, w.userTeam)) return no(LOCKED);
  return rosterOf(w, w.userTeam).length + academyOf(w, w.userTeam).length <= 5 ? no('O time ficaria com menos de cinco') : OK;
};
export function canSell(w: World, p: Player): Res {
  if (p.teamId !== w.userTeam) return no(NOT_MINE);
  const c = canLeave(w); if (!c.ok) return c;
  const left = 60 - (w.day - Number(w.flags[`in${p.id}`] ?? -999));
  return left > 0 ? no(`Chegou há pouco: venda só daqui a ${left} ${left === 1 ? 'dia' : 'dias'}`) : OK;
}
/** Fecha a venda com um time e um preço já acertados. */
export function sellTo(w: World, p: Player, team: number, price: number): Res {
  const c = canSell(w, p), t = w.teams[team], me = w.teams[w.userTeam]!; if (!c.ok) return c;
  if (!t || t.money < price || isLocked(w, team)) return no('O outro time desistiu da compra');
  pay(w, me.id, price, `Venda: ${p.nick}`); pay(w, team, -price, `Compra: ${p.nick}`);
  const main = rosterOf(w, team), out = main.length >= 6 ? main.at(-1) : undefined;
  if (out) place(w, out, null, 'free');
  place(w, p, team, 'main', 730); delete w.flags[`in${p.id}`]; delete w.flags[`fee${p.id}`];
  addNews(w, 'transfer', `${t.name} compra ${p.nick} de ${me.name} por ${usd(price)}.`, me.id);
  return OK;
}
export function sellPlayer(w: World, playerId: number): Res {
  const p = mine(w, playerId); if (!p) return no(NOT_MINE);
  const c = canSell(w, p); if (!c.ok) return c;
  const o = bestOffer(w, p);
  return o ? sellTo(w, p, o.team, o.price) : no(`Nenhuma proposta por ${p.nick} agora`);
}
/** Multa da dispensa: até três salários. */
export const releaseFee = (w: World, p: Player): number => Math.round(p.salary * clamp((p.contractEnd - w.day) / 30, 0, 3));
export function releasePlayer(w: World, playerId: number): Res {
  const p = mine(w, playerId); if (!p) return no(NOT_MINE);
  const c = canLeave(w); if (!c.ok) return c;
  pay(w, w.userTeam, -releaseFee(w, p), `Multa: ${p.nick}`); place(w, p, null, 'free'); delete w.flags[`in${p.id}`]; delete w.flags[`fee${p.id}`];
  addNews(w, 'transfer', `${p.nick} sai de ${w.teams[w.userTeam]!.name} e fica livre.`, w.userTeam);
  return OK;
}
/** Contrato curto pede um pouco mais por mês. */
export const renewWage = (w: World, p: Player, years: number): number => {
  const kid = p.squad === 'academy' && p.ovr < 70, ask = round2(kid ? wageOf(p) : mainWage(p) * (years === 1 ? 1.08 : years === 2 ? 1 : 0.95) * (p.teamId === w.userTeam ? 1 - (w.coach?.mods?.wageCut ?? 0) / 100 : 1));
  // com contrato longe do fim ninguém aceita baixar o salário
  return p.contractEnd - w.day > 120 ? Math.max(p.salary, ask) : ask;
};
export function canRenew(w: World, p: Player): Res {
  if (p.teamId !== w.userTeam) return no(NOT_MINE);
  if (p.contractEnd - w.day > 730) return no('Ainda tem mais de dois anos de contrato');
  const l = w.off?.leavers.find((x) => x.id === p.id);
  if (w.off?.step === 'saidas' && w.off.wait && l && !l.stays) return no(l.tried ? 'Já conversaram e ele ainda quer sair' : 'Está de saída: converse com ele na tela de saídas');
  if (p.morale < 30) return no('Moral baixa: não quer renovar agora');
  return p.ovr >= 80 && above(w, p) > 12 ? no('Quer um time mais forte') : OK;
}
/** Anos que ainda cabem: nenhum contrato passa de três anos. */
export const maxRenew = (w: World, p: Player): number => Math.max(0, Math.floor((1095 - Math.max(0, p.contractEnd - w.day)) / 365));
export function renew(w: World, playerId: number, years: 1 | 2 | 3): Res {
  const p = mine(w, playerId); if (!p) return no(NOT_MINE);
  const c = canRenew(w, p); if (!c.ok) return c;
  if (years > maxRenew(w, p)) return no('O contrato não pode passar de três anos');
  p.salary = renewWage(w, p, years); p.contractEnd = Math.max(w.day, p.contractEnd) + years * 365; p.morale = clamp(p.morale + 5, 0, 100);
  addNews(w, 'transfer', `${p.nick} renova por mais ${years} ${years === 1 ? 'ano' : 'anos'}.`, w.userTeam);
  return OK;
}
export function promote(w: World, playerId: number): Res {
  const p = mine(w, playerId); if (!p) return no(NOT_MINE);
  if (p.squad !== 'academy') return no('Já está no time principal');
  if (isLocked(w, w.userTeam)) return no(LOCKED);
  if (rosterOf(w, w.userTeam).length >= MAX_MAIN) return no(`Elenco cheio: o máximo é ${MAX_MAIN}`);
  p.squad = 'main'; p.salary = Math.max(p.salary, wageOf(p)); p.morale = clamp(p.morale + 10, 0, 100);
  addNews(w, 'club', `${p.nick} sobe da academy para o time principal.`, w.userTeam);
  return OK;
}
export function demote(w: World, playerId: number): Res {
  const p = mine(w, playerId); if (!p) return no(NOT_MINE);
  if (p.squad !== 'main') return no('Já está na academy');
  if (isLocked(w, w.userTeam)) return no(LOCKED);
  if (ageOn(p, w.day) > 20) return no('A academy só aceita até 20 anos');
  if (p.ovr >= 75) return no('Já é jogador de time principal: use o banco');
  if (academyOf(w, w.userTeam).length >= MAX_ACADEMY) return no(`Academy cheia: o máximo é ${MAX_ACADEMY}`);
  p.squad = 'academy'; delete p.bench; p.morale = clamp(p.morale - 12, 0, 100);
  return OK;
}
/** Banco: fora dos cinco titulares. Só com reserva para entrar no lugar. */
export function setBench(w: World, playerId: number, on: boolean): Res {
  const p = mine(w, playerId); if (!p) return no(NOT_MINE);
  if (w.live) return no('Espere a partida acabar');
  if (p.squad !== 'main') return no('Só vale para o time principal');
  if (!on) { delete p.bench; return OK; }
  if (rosterOf(w, w.userTeam).filter((x) => !x.bench && x.id !== p.id).length < 5) return no('Falta reserva no principal. Contrate ou suba alguém da academy');
  p.bench = true; p.morale = clamp(p.morale - 3, 0, 100);
  return OK;
}
export function setFocus(w: World, playerId: number, attr: Attr | null): Res {
  const p = mine(w, playerId); if (!p) return no(NOT_MINE);
  if (attr) p.focus = attr; else delete p.focus;
  return OK;
}
export const scoutCost = (w: World): number => 8000 + 4000 * w.teams[w.userTeam]!.facilities.academy;
export function scoutProspect(w: World): Res {
  const t = w.teams[w.userTeam]!, cost = scoutCost(w), rng = new Rng(w.rng);
  if (academyOf(w, t.id).length >= MAX_ACADEMY) return no(`Academy cheia: o máximo é ${MAX_ACADEMY}`);
  if (t.money < cost) return no(`Falta caixa: custa ${usd(cost)}`);
  pay(w, t.id, -cost, 'Busca de talentos');
  const p = enlist(w, () => makeProspect(rng, w.nextId, w.day, t.facilities.academy, t.region)); w.nextId++;
  place(w, p, t.id, 'academy', 730);
  addNews(w, 'club', `${p.nick}, ${ageOn(p, w.day)} anos, entra na academy.`, t.id);
  return OK;
}
const UP_COST = [0, 40e3, 120e3, 300e3, 700e3], UP_NAME = { training: 'Centro de treino', academy: 'Academy', staff: 'Comissão técnica' } as const;
/** Custo para sair do nível dado, ou 0 no máximo. */
export const upgradeCost = (level: number): number => UP_COST[level] ?? 0;
export function upgrade(w: World, what: 'training' | 'academy' | 'staff'): Res {
  const t = w.teams[w.userTeam]!, cost = upgradeCost(t.facilities[what]);
  if (!cost) return no('Já está no nível máximo');
  if (t.money < cost) return no(`Falta caixa: custa ${usd(cost)} e você tem ${usd(t.money)}`);
  pay(w, t.id, -cost, `Obra: ${UP_NAME[what]}`); t.facilities[what]++;
  addNews(w, 'club', `${UP_NAME[what]} chega ao nível ${t.facilities[what]}.`, t.id);
  return OK;
}
/** Fecha um nível: corta o custo do mês, sem devolver a obra. */
export function downgrade(w: World, what: 'training' | 'academy' | 'staff'): Res {
  const t = w.teams[w.userTeam]!; if (t.facilities[what] <= 1) return no('Já está no nível mínimo');
  t.facilities[what]--; addNews(w, 'club', `${UP_NAME[what]} desce para o nível ${t.facilities[what]}.`, t.id); return OK;
}
