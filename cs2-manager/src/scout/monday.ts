import { usd } from '../core/money';
import type { Rng } from '../core/rng';
import type { Player, ScoutAct, Target, World } from '../core/types';
import { academyOf, addNews, clamp, enlist, fillCpu, MAX_ACADEMY, MAX_MAIN, pay, place, rosterOf } from '../club/base';
import { ageOn, makeFreeAgent, makeProspect } from '../players';
import { ACT_COST, actBlock, clampInterest, removeTarget, hoursOf, logTo, REGION_LABEL, SEARCH_HOURS, sync, VISIT_GAP } from './board';
import { anyLock, askOf, capOf, isKid, NEED, NOISE, rivalGoal, standing, suitors } from './interest';
import { isUnknown, knowOf, potView, publicView } from './view';

const GAIN: Record<ScoutAct, number> = { demo: 1, trial: 4, talk: 6, visit: 13 };
const say = (w: World, text: string, player?: number, good?: boolean): void => { w.scout.report.push({ day: w.day, text, ...(player === undefined ? {} : { player }), ...(good === undefined ? {} : { good }) }); };
const teamName = (w: World, id: number): string => w.teams[id]?.name ?? 'Outro time';
const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** Chamar toda segunda, depois de club.cpuMoves. */
export function scoutMonday(w: World, rng: Rng): void {
  w.scout.report = [];
  for (const t of [...w.scout.targets]) gone(w, t);
  let left = hoursOf(w) - (w.scout.search ? SEARCH_HOURS : 0);
  for (const t of w.scout.targets) left = work(w, t, left);
  for (const t of [...w.scout.targets]) { race(w, t, rng); decide(w, t, rng); }
  search(w, rng);
  checkPromises(w);
  for (const t of w.scout.targets) t.plan = t.plan.filter((a) => !actBlock(w, t, a));
  for (const id in w.scout.know) if (!w.players[id]) delete w.scout.know[id];
  for (const k in w.flags) if (k.startsWith('sc:at') && !w.scout.targets.some((t) => k === `sc:at${t.id}`)) delete w.flags[k];
  for (const k in w.flags) if (k.startsWith('sc:was') && w.day - Number(String(w.flags[k]).split(':')[0]) >= 28) delete w.flags[k];
  for (const k in w.flags) if (k.startsWith('sc:visit') && w.day - Number(w.flags[k]) > VISIT_GAP) delete w.flags[k];
  sync(w);
}

/** Alvo que foi para outro lugar sai da lista. */
function gone(w: World, t: Target): void {
  const p = w.players[t.id], key = `sc:at${t.id}`, was = Number(w.flags[key] ?? 0);
  if (!p) { removeTarget(w, t.id); say(w, 'Um jogador da sua lista largou o jogo.', undefined, false); return; }
  if (p.teamId === w.userTeam) { removeTarget(w, t.id); return; }
  if ((p.teamId ?? 0) === was) return;
  if (p.teamId !== null) { if (!t.hidden) say(w, `${teamName(w, p.teamId)} levou ${p.nick}.`, p.id, false); removeTarget(w, t.id); return; }
  w.flags[key] = 0; t.interest = clampInterest(t.interest + 8); if (t.offer) t.offer.fee = 0;
  logTo(w, t, 'Ficou livre: não há mais multa.'); say(w, `${p.nick} ficou livre. Não há mais multa.`, p.id, true);
}

/** Roda o que estava marcado e devolve as horas que sobram. */
function work(w: World, t: Target, left: number): number {
  const p = w.players[t.id]!, done: ScoutAct[] = [], before = knowOf(w, p);
  for (const a of t.plan) { if (ACT_COST[a] > left || actBlock(w, t, a)) continue; left -= ACT_COST[a]; done.push(a); }
  t.plan = t.plan.filter((a) => done.includes(a));
  let know: number = before;
  if (done.includes('demo')) know = Math.max(know, Math.min(3, know + 1));
  if (done.includes('trial')) know = Math.min(4, know + (before < 2 ? 2 : 1));
  if (know > before) {
    w.scout.know[p.id] = know; const v = potView(w, p), text = `Relatório nível ${know}: teto ${v.lo} a ${v.hi}. ${v.label}.`;
    logTo(w, t, text); say(w, `${p.nick}: ${low(text)}`, p.id);
  }
  const cap = capOf(w, publicView(w, p)), boost = 1 + clamp(w.coach?.mods?.persuade ?? 0, 0, 100) / 100, was = t.interest;
  const gain = done.reduce((s, a) => s + GAIN[a], 0) * boost;
  t.interest = gain ? clampInterest(was < cap ? Math.min(cap, was + gain * clamp((cap - was) / 22, 0.15, 1)) : was) : clampInterest(was - (t.offer ? 0.5 : 1.5));
  if (done.includes('talk') || done.includes('visit')) t.open = true;
  if (done.includes('visit')) { w.flags[`sc:visit${p.id}`] = w.day; logTo(w, t, `Visitou a sede. Interesse subiu ${Math.round(t.interest - was)}.`); }
  return left;
}

/** Rivais entram, avançam ou desistem. */
function race(w: World, t: Target, rng: Rng): void {
  const p = w.players[t.id]!, c = publicView(w, p), able = suitors(w, p, c), ok = new Set(able.map((x) => x.id));
  for (const r of t.rivals.filter((x) => !ok.has(x.team))) logTo(w, t, `${teamName(w, r.team)} desistiu.`);
  t.rivals = t.rivals.filter((r) => ok.has(r.team));
  for (const r of t.rivals) { const goal = rivalGoal(w, r.team, c); r.interest = clampInterest(r.interest + (goal - r.interest) * 0.35 + rng.normal(0, 3)); }
  const fresh = able.filter((x) => !t.rivals.some((r) => r.team === x.id) && rivalGoal(w, x.id, c) >= 40);
  if (t.rivals.length < 3 && fresh.length && rng.chance((t.offer ? 0.7 : 0.35) * (c.teamId === null && isKid(w, c) ? 0.5 : 1))) {
    const n = rng.weighted(fresh, (x) => 1 / Math.sqrt(x.rank));
    t.rivals.push({ team: n.id, interest: clampInterest(rivalGoal(w, n.id, c) * rng.range(0.7, 0.95)) });
    logTo(w, t, `${n.name} entrou na disputa.`); say(w, `${n.name} entrou na disputa por ${p.nick}.`, p.id, false);
  }
  t.rivals.sort((a, b) => b.interest - a.interest || a.team - b.team);
  const top = t.rivals[0];
  if (t.due === undefined && top && top.interest >= 62 && w.day - t.since >= 21) {
    t.due = w.day + 14; logTo(w, t, `${teamName(w, top.team)} fez proposta. Ele decide em duas semanas.`); say(w, `${teamName(w, top.team)} fez proposta por ${p.nick}. Ele decide em duas semanas.`, p.id, false);
  }
}

function decide(w: World, t: Target, rng: Rng): void {
  if (t.due === undefined || w.day < t.due) return;
  const p = w.players[t.id]!, mine = t.offer ? standing(w, t) + rng.normal(0, NOISE) : -1, runs = t.rivals.map((r) => ({ team: r.team, v: r.interest + rng.normal(0, NOISE) })).sort((a, b) => b.v - a.v), best = runs[0];
  const user = !!t.offer && mine >= NEED && (!best || mine >= best.v), wait = (why: string): void => { t.due = w.day + 7; logTo(w, t, why); say(w, `${p.nick}: ${low(why)}`, p.id); };
  if (!user && (!best || best.v < NEED)) {
    delete t.due; if (!t.offer) return;
    delete t.offer; t.interest = clampInterest(t.interest - 6); logTo(w, t, 'Recusou a proposta e segue pensando.'); say(w, `${p.nick} recusou sua proposta. O interesse ainda é baixo.`, p.id, false); return;
  }
  // por pouco: o rival cobre a proposta e ele dá uma semana para responder
  if (!user && t.offer && !t.counter && best && best.v - mine < 14 && mine >= NEED - 8 && !anyLock(w, p, best.team)) {
    const wage = Math.round((t.offer.wage * rng.range(1.08, 1.25)) / 100) * 100; t.counter = { team: best.team, wage }; t.due = w.day + 7;
    const text = `${teamName(w, best.team)} cobriu: ${usd(wage)} por mês. Ele decide na segunda.`; logTo(w, t, text); say(w, `${p.nick}: ${text}`, p.id, false); return;
  }
  if (!user) {
    const r = w.teams[best!.team]!; if (anyLock(w, p, r.id)) { t.due = w.day + 7; return; }
    steal(w, p, r.id, rng); if (!t.hidden) say(w, `${p.nick} escolheu ${r.name}${t.offer ? ' e recusou você' : ''}.`, p.id, false); removeTarget(w, p.id); return;
  }
  const o = t.offer!, me = w.teams[w.userTeam]!, kid = o.promise === 'academy', late = w.day - o.day > 42, poor = me.money < o.fee + o.wage + (o.bonus ?? 0);
  if (anyLock(w, p, me.id)) return wait('Quer vir, mas os elencos estão travados pelo evento. Assina depois.');
  const full = kid ? academyOf(w, me.id).length >= MAX_ACADEMY : rosterOf(w, me.id).length >= MAX_MAIN, old = kid && ageOn(p, w.day) > 20;
  if (full && !late && !old) return wait('Quer vir, mas não há vaga no elenco. Espera mais uma semana.');
  if (!full && !old && !poor) return sign(w, p, t, rng);
  delete t.offer; delete t.due; if (!old) t.interest = clampInterest(t.interest - 15);
  const why = old ? 'Passou da idade da academy. Faça outra proposta.' : full ? 'Cansou de esperar a vaga.' : 'Faltou caixa no dia de assinar.';
  logTo(w, t, why); say(w, `${p.nick}: ${low(why)}`, p.id, false);
}

function sign(w: World, p: Player, t: Target, rng: Rng): void {
  const o = t.offer!, me = w.teams[w.userTeam]!, from = p.teamId === null ? undefined : w.teams[p.teamId], hold = !from || isUnknown(w, p), wasMain = p.squad === 'main';
  pay(w, me.id, -o.fee, `Compra: ${p.nick}`); if (from) pay(w, from.id, o.fee, `Venda: ${p.nick}`);
  if (o.bonus) pay(w, me.id, -o.bonus, `Luvas: ${p.nick}`);
  w.scout.know[p.id] = Math.max(knowOf(w, p), 2);
  place(w, p, me.id, o.promise === 'academy' ? 'academy' : 'main', o.years * 365, o.wage); p.morale = Math.max(p.morale, 70);
  // de graça ou desconhecido: só pode ser vendido depois de um ano
  w.flags[`in${p.id}`] = w.day + (hold ? 305 : 0); if (o.fee) w.flags[`fee${p.id}`] = `${w.day}:${o.fee}`;
  if (o.promise === 'titular') w.flags[`sc:tit${p.id}`] = `${w.day}:0:0`;
  addNews(w, 'transfer', from ? `${me.name} compra ${p.nick} de ${from.name} por ${usd(o.fee)}.` : `${me.name} fecha com ${p.nick}, que estava livre.`, me.id);
  say(w, `${p.nick} assinou com você: ${usd(o.wage)} por mês.`, p.id, true); removeTarget(w, p.id);
  if (from && wasMain) fillCpu(w, from, rng);
}
/** O rival paga o mesmo preço público e respeita o tamanho do elenco. */
function steal(w: World, p: Player, team: number, rng: Rng): void {
  const c = publicView(w, p), fee = askOf(w, p, c).fee, t = w.teams[team]!, from = p.teamId === null ? undefined : w.teams[p.teamId], main = rosterOf(w, team), worst = main[Math.min(4, main.length - 1)];
  const kid = isKid(w, c) && (!worst || c.ovr <= worst.ovr), wasMain = p.squad === 'main';
  if (from) { pay(w, team, -fee, ''); pay(w, from.id, fee, ''); }
  if (!kid && main.length >= 6) place(w, main.at(-1)!, null, 'free');
  place(w, p, team, kid ? 'academy' : 'main', rng.int(1, 3) * 365); p.morale = Math.max(p.morale, 70);
  addNews(w, 'transfer', from ? `${t.name} compra ${p.nick} de ${from.name} por ${usd(fee)}.` : `${t.name} fecha com ${p.nick}.`, team);
  if (from && wasMain) fillCpu(w, from, rng);
}

/** Fim da viagem: um a três nomes novos, sem dizer qual é bom. */
function search(w: World, rng: Rng): void {
  const s = w.scout.search; if (!s || --s.left > 0) return;
  const level = w.teams[w.userTeam]!.facilities.academy, n = 1 + (rng.chance(0.55) ? 1 : 0) + (rng.chance(0.25) ? 1 : 0), names: string[] = [];
  delete w.scout.search;
  for (let i = 0; i < n; i++) {
    const kid = rng.chance(0.65), lv = rng.chance(0.4) ? level : 1, ovr = Math.round(clamp(rng.normal(61, 4.5), 52, 74));
    const make = (): Player => { for (let k = 0; ; k++) { const p = kid ? makeProspect(rng, w.nextId, w.day, lv, s.region) : makeFreeAgent(rng, w.nextId, w.day, ovr, s.role, s.region); if (!s.role || p.role === s.role || k > 60) return p; } };
    const p = enlist(w, make); w.nextId++;
    if (kid && rng.chance(0.05)) p.pot = Math.max(p.pot, rng.int(84, 92));
    place(w, p, null, 'free'); w.scout.know[p.id] = 1; names.push(p.nick);
    say(w, `Achado: ${p.nick}, ${ageOn(p, w.day)} anos, livre.`, p.id, true);
  }
  addNews(w, 'club', `O olheiro voltou da viagem (${REGION_LABEL[s.region]}) com ${names.length === 1 ? 'um nome' : `${names.length} nomes`}: ${names.join(', ')}.`, w.userTeam);
}

/** Cada série do usuário conta para quem recebeu a promessa. */
export function countPromise(w: World, played: Set<number>, maps: number): void {
  for (const k in w.flags) if (k.startsWith('sc:tit')) { const [from = 0, seen = 0, all = 0] = String(w.flags[k]).split(':').map(Number); w.flags[k] = `${from}:${seen + (played.has(+k.slice(6)) ? maps : 0)}:${all + maps}`; }
}
/** Titular prometido: metade dos mapas em 60 dias. Sem mapa no período, o prazo espera. */
export function checkPromises(w: World): void {
  const keys = Object.keys(w.flags).filter((k) => k.startsWith('sc:tit'));
  if (w.day - Number(w.flags['sc:broke'] ?? w.day) >= 365) delete w.flags['sc:broke'];
  if (!keys.length) return;
  for (const k of keys) {
    const p = w.players[+k.slice(6)]; if (!p || p.teamId !== w.userTeam) { delete w.flags[k]; continue; }
    const [from = 0, seen = 0, all = 0] = String(w.flags[k]).split(':').map(Number);
    if (w.day - from < 60 || !all) continue;
    delete w.flags[k]; if (seen * 2 >= all) continue;
    p.morale = clamp(p.morale - 30, 0, 100); w.flags['sc:broke'] = w.day;
    say(w, `${p.nick} esperava ser titular e perdeu a confiança em você.`, p.id, false); addNews(w, 'player', `${p.nick} reclama: prometeram vaga de titular e ela não veio.`, w.userTeam);
  }
}
