/** Fim de temporada em quatro etapas: prêmios, saídas, mercado e treino. */
import { academyOf, addNews, clamp, ensureFive, no, OK, place, type Res, rosterOf, strength } from '../club/base';
import { bestOffer, renewWage } from '../club/market';
import { fmtDay, toDay } from '../core/date';
import { usd } from '../core/money';
import type { Attr, OffState, OffStep, Player, Rng, World, YearBook } from '../core/types';
import { ageOn, computeOvr } from '../players';
import { newHalf } from './goals';
import { bestRookie, topPlayers } from './top';
import { halfFor, seasonDone, stint } from './when';

export const OFF_STEPS: readonly { key: OffStep; name: string }[] = [{ key: 'premios', name: 'Prêmios' }, { key: 'saidas', name: 'Saídas' }, { key: 'mercado', name: 'Mercado' }, { key: 'treino', name: 'Treino' }];
/** Último dia da pré-temporada. O primeiro torneio nunca começa antes de 8 de janeiro. */
export const offDeadline = (o: OffState): number => toDay(`${o.year + 1}-01-05`);
const squadOf = (w: World): Player[] => [...rosterOf(w, w.userTeam), ...academyOf(w, w.userTeam)];

// ---------- prêmios ----------
function award(w: World): YearBook {
  const t = w.teams[w.userTeam]!, cur = stint(w, w.year); cur.to = t.rank;
  const mine = w.coach.history.filter((h) => h.year === w.year);
  const rk = bestRookie(w), top20 = topPlayers(w, 20).map(({ id, nick, team, rating, maps, titles }) => ({ id, nick, team, rating, maps, titles }));
  const b: YearBook = {
    year: w.year, top20, ...(rk ? { rookie: { id: rk.id, nick: rk.nick, team: rk.team } } : {}),
    majors: w.events.filter((e) => e.year === w.year && e.cal.tier === 'Major' && e.champion).map((e) => { const m = e.mvp ? w.players[e.mvp]?.nick : undefined; return { event: e.cal.name, team: w.teams[e.champion!]?.name ?? '', ...(m ? { mvp: m } : {}) }; }),
    user: { team: t.name, from: mine[0]!.from, to: t.rank, w: mine.reduce((s, h) => s + h.w, 0), l: mine.reduce((s, h) => s + h.l, 0), titles: String(w.flags['ca:titles'] ?? '').split('|').filter(Boolean) },
  };
  if (top20[0]) addNews(w, 'player', `${top20[0].nick}, de ${top20[0].team}, é o melhor jogador de ${w.year}.`);
  if (rk) addNews(w, 'player', `${rk.nick}, de ${rk.team}, é a revelação de ${w.year}.`);
  return b;
}

// ---------- saídas ----------
const SOON = 90;
/** Chance e motivo de o jogador querer sair. */
function wish(w: World, p: Player): { why: string; risk: number } | null {
  const left = p.contractEnd - w.day, gap = p.ovr - strength(w, w.userTeam), big = p.ovr >= 75 ? Math.max(0, gap - 3) : 0;
  const risk = (left <= SOON ? 0.35 : 0) + big * 0.05 + Math.max(0, 55 - p.morale) * 0.014;
  const why = left <= SOON ? (left <= 0 ? 'Contrato no fim' : `Contrato acaba em ${left} ${left === 1 ? 'dia' : 'dias'}`) : p.morale < 40 ? 'Está insatisfeito' : p.ovr >= 78 && gap > 7 ? 'Quer um time mais forte' : '';
  return why ? { why, risk: +clamp(risk, 0.15, 0.95).toFixed(2) } : null;
}
function leavers(w: World, o: OffState): void {
  o.leavers = squadOf(w).flatMap((p) => { const x = wish(w, p); return x ? [{ id: p.id, ...x, tried: false }] : []; }).sort((a, b) => b.risk - a.risk || a.id - b.id);
  o.talks = 2 + Math.floor(w.coach.mods.persuade / 15);
}
/** Chance de a conversa dar certo, para mostrar antes do toque. */
export const persuadeChance = (w: World, id: number): number => { const l = w.off?.leavers.find((x) => x.id === id); return l ? clamp(0.85 - l.risk * 0.6 + w.coach.mods.persuade / 200, 0.1, 0.95) : 0; };
export type Talk = { ok: true; stays: boolean; text: string } | { ok: false; why: string };
export function persuade(w: World, id: number, rng: Rng): Talk {
  const o = w.off, l = o?.leavers.find((x) => x.id === id), p = w.players[id], stop = (why: string): Talk => ({ ok: false, why });
  if (!o || o.step !== 'saidas' || !o.wait) return stop('As conversas já acabaram');
  if (!l || !p || p.teamId !== w.userTeam) return stop('Esse jogador não está de saída');
  if (l.tried || l.stays) return stop(l.stays ? `${p.nick} já decidiu ficar` : `Você já conversou com ${p.nick}`);
  if (o.talks <= 0) return stop('Você já usou todas as conversas');
  const ok = rng.chance(persuadeChance(w, id)); o.talks--; l.tried = true;
  if (!ok) return { ok: true, stays: false, text: `${p.nick} ouviu, mas ainda quer sair.` };
  l.stays = true; p.morale = clamp(Math.max(p.morale, 50) + 8, 0, 100);
  if (p.contractEnd - w.day > SOON) return { ok: true, stays: true, text: `${p.nick} fica e cumpre o contrato.` };
  p.salary = renewWage(w, p, 1); p.contractEnd = Math.max(w.day, p.contractEnd) + 365;
  return { ok: true, stays: true, text: `${p.nick} renova por um ano, com salário de ${usd(p.salary)} por mês.` };
}
/** Contrato no fim: você decide se quer renovar. */
export function keepLeaver(w: World, id: number, keep: boolean): Res {
  const l = w.off?.leavers.find((x) => x.id === id); if (!l || w.off!.step !== 'saidas' || !w.off!.wait) return no('As conversas já acabaram');
  if (!l.why.startsWith('Contrato')) return no('Ele tem contrato: venda ou dispense pela página dele');
  if (l.stays) return no('Ele já renovou');
  l.keep = keep; return OK;
}
/** No máximo dois saem de graça por ano. Os insatisfeitos com contrato longo pedem para ser vendidos. */
function goodbye(w: World, o: OffState, rng: Rng): void {
  let out = 0; const me = w.teams[w.userTeam]!;
  for (const l of o.leavers) {
    const p = w.players[l.id]; if (!p || p.teamId !== me.id || l.stays) continue;
    const ending = l.why.startsWith('Contrato'), renewed = ending && p.contractEnd - w.day > SOON;
    if (l.keep === false && !renewed) { l.stays = false; delete w.flags[`in${p.id}`]; place(w, p, null, 'free'); addNews(w, 'transfer', `${p.nick} não renova com ${me.name} e fica livre.`, me.id); continue; }
    l.stays = renewed || !rng.chance(l.risk) || (ending && out >= 2);
    if (l.stays) {
      // Ficar com contrato no fim quer dizer renovar: sem isto ele sairia livre no dia 1º.
      if (ending && !renewed) { p.salary = renewWage(w, p, 1); p.contractEnd = Math.max(w.day, p.contractEnd) + 365; addNews(w, 'club', `${p.nick} fica e renova por um ano, com salário de ${usd(p.salary)} por mês.`, me.id); }
      continue;
    }
    if (!ending) { p.morale = Math.min(p.morale, 32); addNews(w, 'transfer', `${p.nick} pede para ser vendido.`, me.id); continue; }
    out++; delete w.flags[`in${p.id}`];
    // Fecha com outro time quando há interesse, para não voltar de graça no dia seguinte.
    const to = bestOffer(w, p)?.team, t = to === undefined ? undefined : w.teams[to];
    if (t) { const main = rosterOf(w, t.id), worst = main.length >= 6 ? main.at(-1) : undefined; if (worst) place(w, worst, null, 'free'); place(w, p, t.id, 'main', 730); }
    else place(w, p, null, 'free');
    addNews(w, 'transfer', `${p.nick} sai de ${me.name} ao fim do contrato${t ? ` e fecha com ${t.name}` : ''}.`, me.id);
  }
  ensureFive(w, me.id, rng);
}

// ---------- treino ----------
export type Camp = 'mira' | 'tatica' | 'mapas' | 'descanso';
export const CAMPS: readonly { key: Camp; name: string; text: string }[] = [
  { key: 'mira', name: 'Mira', text: 'Sobe poder de fogo, abertura e entrada. Rende mais para os jovens.' },
  { key: 'tatica', name: 'Tática', text: 'Sobe utilitária, trade e clutch. Rende mais para os jovens.' },
  { key: 'mapas', name: 'Mapas', text: 'Sobe o preparo do time em todos os mapas ativos.' },
  { key: 'descanso', name: 'Descanso', text: 'Energia cheia, +15 de moral e +2 de forma.' },
];
export const campOf = (w: World): Camp | undefined => w.flags['ca:camp'] as Camp | undefined;
/** O treino já foi feito e os ganhos estão em off.gains. */
export const campDone = (w: World): boolean => w.flags['ca:camped'] === 1;
export function setCamp(w: World, kind: Camp): Res {
  if (w.off?.step !== 'treino' || !w.off.wait) return no('Ainda não é hora do treino');
  if (campDone(w)) return no('O treino já foi feito');
  if (!CAMPS.some((c) => c.key === kind)) return no('Treino não encontrado');
  w.flags['ca:camp'] = kind; return OK;
}
const FOCUS: Record<'mira' | 'tatica', Attr[]> = { mira: ['fire', 'open', 'entry'], tatica: ['util', 'trade', 'clutch'] };
/** Pontos por mapa no treino de mapas. */
export const campMaps = (w: World): number => Math.round((3 + w.teams[w.userTeam]!.facilities.training * 0.6) * (1 + w.coach.mods.trainXp / 100));
function train(w: World, o: OffState): void {
  const kind = campOf(w) ?? 'mira', t = w.teams[w.userTeam]!, power = (0.8 + t.facilities.training * 0.1) * (1 + w.coach.mods.trainXp / 100);
  w.flags['ca:camp'] = kind;
  if (kind === 'mapas') for (const m of w.pool.active) t.maps[m] = +clamp(t.maps[m] + campMaps(w), 0, 99).toFixed(2);
  for (const p of squadOf(w)) {
    if (kind === 'descanso') { p.energy = 100; p.morale = clamp(p.morale + 15, 0, 100); p.form = clamp(p.form + 2, -5, 5); }
    else if (kind !== 'mapas') {
      const age = ageOn(p, w.day), list: Attr[] = kind === 'mira' && p.role === 'AWP' ? ['awp', ...FOCUS.mira] : FOCUS[kind];
      for (let n = Math.round((age < 20 ? 6 : age < 24 ? 4 : age < 28 ? 2 : 1) * power), i = 0, miss = 0; n > 0 && miss < list.length; i++) {
        const k = list[i % list.length]!, next = { ...p.attrs, [k]: p.attrs[k] + 1 };
        if (p.attrs[k] >= 99 || computeOvr(p.role, next) > Math.max(p.pot, p.ovr)) { miss++; continue; }
        p.attrs = next; miss = 0; n--;
      }
      p.ovr = computeOvr(p.role, p.attrs);
    }
  }
  const was = new Map(o.gains.map((g) => [g.id, g.before]));
  o.gains = squadOf(w).map((p) => ({ id: p.id, before: was.get(p.id) ?? p.ovr, after: p.ovr }));
  w.flags['ca:camped'] = 1;
  addNews(w, 'club', `Pré-temporada concluída. Foco: ${CAMPS.find((c) => c.key === kind)!.name.toLowerCase()}.`, t.id);
}

// ---------- passos ----------
/** Quem já estava guarda o OVR do fim da temporada; quem chegou parte do de hoje. */
const base = (w: World, o: OffState): void => { const was = new Map(o.gains.map((g) => [g.id, g])); o.gains = squadOf(w).map((p) => was.get(p.id) ?? { id: p.id, before: p.ovr, after: p.ovr }); };
const ORDER: OffStep[] = OFF_STEPS.map((s) => s.key);
function enter(w: World, o: OffState): void {
  o.step = ORDER[ORDER.indexOf(o.step) + 1] ?? 'treino'; o.wait = true;
  if (o.step === 'saidas') leavers(w, o);
  if (o.step === 'treino') base(w, o);
}
/** O técnico trocou de time no meio das etapas: refaz o que era do elenco antigo. */
export function refit(w: World): void {
  const o = w.off; if (!o) return;
  o.gains = []; base(w, o); delete w.flags['ca:camped']; delete w.flags['ca:camp'];
  if (o.step === 'saidas' && o.wait) leavers(w, o); else o.leavers = [];
}
function close(w: World, o: OffState, rng: Rng): void {
  const set = (days: number): void => { o.wait = false; o.next = Math.max(w.day + 1, Math.min(w.day + days, offDeadline(o))); };
  if (o.step === 'premios') set(1);
  else if (o.step === 'saidas') { goodbye(w, o, rng); set(1); }
  else if (o.step === 'mercado') set(14);
  else if (!campDone(w)) train(w, o);
  else {
    delete w.off; for (const k of ['ca:camp', 'ca:camped', 'ca:titles']) delete w.flags[k];
    stint(w, o.year + 1);
    if (w.flags['ca:half'] !== halfFor(w).key) newHalf(w, rng);
  }
}
/** Uma vez por dia, depois de careerDay. true = parar e mostrar ao usuário. */
export function offTick(w: World, rng: Rng): boolean {
  const o = w.off;
  if (!o) {
    if (w.flags['ca:off'] === w.year || !seasonDone(w)) return false;
    w.books = [...w.books.filter((b) => b.year !== w.year), award(w)];
    w.off = { year: w.year, step: 'premios', next: w.day, wait: true, leavers: [], talks: 0, gains: [] };
    base(w, w.off); w.flags['ca:off'] = w.year;
    return true;
  }
  if (w.day > offDeadline(o)) {
    // O mundo seguiu sem resposta: fecha o que falta antes do primeiro torneio.
    for (let i = 0; w.off && i < 12; i++) { if (w.off.wait) close(w, w.off, rng); else enter(w, w.off); }
    return false;
  }
  if (o.wait || w.day < o.next) return false;
  enter(w, o); return true;
}
/** Fecha a etapa aberta. No treino são dois toques: o primeiro treina e mostra os ganhos, o segundo começa o ano. */
export function offDone(w: World, rng: Rng): Res {
  const o = w.off; if (!o) return no('Nenhuma etapa aberta');
  if (!o.wait) return no(`A próxima etapa começa em ${fmtDay(o.next)}`);
  close(w, o, rng); return OK;
}
