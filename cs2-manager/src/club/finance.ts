import { usd } from '../core/money';
import type { Rng } from '../core/rng';
import { MAP_IDS, type MapId, type Player, type Team, type World } from '../core/types';
import { COLORS, TEAMS } from '../data';
import { ageOn, fillRoles, makeFreeAgent, makeProspect, playerFor, wageOf } from '../players';
import { academyOf, addNews, clamp, curve, enlist, fillCpu, isLocked, lineup, pay, place, rosterOf, strength } from './base';

const CASH = [[1, 2.4e6], [10, 1.5e6], [20, 850e3], [30, 550e3], [50, 250e3], [100, 60e3]] as const;
const SPONSOR = [[1, 350e3], [3, 260e3], [10, 170e3], [20, 105e3], [30, 75e3], [50, 45e3], [100, 15e3], [200, 10e3]] as const;
const FANS = [[1, 95], [10, 75], [20, 58], [50, 33], [100, 10], [150, 4]] as const;
const LEVEL = [0, 1000, 5000, 14e3, 32e3, 62e3];
export const facilityCost = (t: Team): number => LEVEL[t.facilities.training]! + LEVEL[t.facilities.academy]! + LEVEL[t.facilities.staff]!;
export const fanIncome = (t: Team): number => Math.round(t.fans * t.fans * 4);
const salaries = (w: World, id: number): number => [...rosterOf(w, id), ...academyOf(w, id)].reduce((s, p) => s + p.salary, 0);
/** Conta do mês, sem prêmios. Serve para a tela do clube. */
export const monthlyBudget = (w: World, teamId: number): { sponsor: number; fans: number; salaries: number; facilities: number; net: number } => {
  const t = w.teams[teamId]!, s = salaries(w, teamId), f = facilityCost(t), fans = fanIncome(t), sponsor = t.sponsor * (1 + (t.id === w.userTeam ? w.coach?.mods?.sponsor ?? 0 : 0) / 100);
  return { sponsor, fans, salaries: s, facilities: f, net: sponsor + fans - s - f };
};

const hex = (h: number, s: number, l: number): string => { const a = s * Math.min(l, 1 - l), f = (n: number): string => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
const skills = (rng: Rng, mean: number, lo: number, hi: number): Record<MapId, number> => Object.fromEntries(MAP_IDS.map((m) => [m, Math.round(clamp(rng.normal(mean, 10), lo, hi))])) as Record<MapId, number>;
function kid(w: World, t: Team, rng: Rng): void { const p = enlist(w, () => makeProspect(rng, w.nextId, w.day, t.facilities.academy, t.region)); w.nextId++; place(w, p, t.id, 'academy', rng.int(365, 1000)); }
const agent = (w: World, rng: Rng, lo: number, hi: number): Player => { const p = enlist(w, () => makeFreeAgent(rng, w.nextId, w.day, rng.int(lo, hi))); w.nextId++; return p; };

export function setupTeams(w: World, rng: Rng, day: number): void {
  w.day = day;
  TEAMS.forEach((d, i) => {
    const id = w.nextId++, r = d.rank, base = r <= 5 ? 5 : r <= 15 ? 4 : r <= 30 ? 3 : r <= 60 ? 2 : 1, near = (): number => Math.max(1, base - (rng.chance(0.3) ? 1 : 0));
    const t: Team = {
      id, name: d.name, tag: d.tag, region: d.region, real: true, color: COLORS[d.name] ?? hex((i * 137.508) % 360, 0.55 + (i % 3) * 0.1, 0.5 + (i % 4) * 0.04), points: d.hltv, rank: r, results: [],
      maps: skills(rng, curve([[1, 72], [20, 64], [50, 57], [100, 47]], r), 35, 85), money: Math.round((curve(CASH, r) * (r === 1 ? 1 : rng.range(0.85, 1.15))) / 1000) * 1000, sponsor: 0,
      fans: Math.round(clamp(curve(FANS, r) + (r === 1 ? 0 : rng.normal(0, 4)), 2, 100)), facilities: { training: base, academy: near(), staff: near() }, trophies: [],
    };
    w.teams[id] = t;
    const five = d.players.map((n) => playerFor(n, r, rng, w.nextId++, day)); fillRoles(five);
    for (const p of five) { w.players[p.id] = p; place(w, p, id, 'main', rng.int(180, 900)); }
    if (r <= 40) for (let n = rng.int(2, 3); n > 0; n--) kid(w, t, rng);
    // Elenco caro em time de ranking baixo só existe com patrocínio que pague a conta.
    t.sponsor = Math.round(Math.max(curve(SPONSOR, r), salaries(w, id) + facilityCost(t) - fanIncome(t)) / 500) * 500;
  });
  for (let i = 0; i < 40; i++) agent(w, rng, 55, 74);
}

export function createOrg(w: World, name: string, tag: string, color: string, region: Team['region'], budget: number, rng: Rng): number {
  const id = w.nextId++, rank = Math.max(100, ...Object.values(w.teams).map((t) => t.rank)) + 1;
  const t: Team = { id, name, tag, region, real: false, color, points: 0, rank, results: [], maps: skills(rng, 42, 30, 55), money: budget, sponsor: 18e3, fans: 5, facilities: { training: 1, academy: 1, staff: 1 }, trophies: [] };
  w.teams[id] = t;
  for (const role of ['AWP', 'IGL', 'Entry', 'Rifle', 'Support'] as const) { const p = enlist(w, () => makeFreeAgent(rng, w.nextId, w.day, rng.int(58, 66), role, region)); w.nextId++; p.morale = 70; place(w, p, id, 'main', rng.int(365, 730)); }
  kid(w, t, rng); kid(w, t, rng);
  return id;
}

/** Torcida que a posição no ranking sustenta. */
export const fanGoal = (rank: number): number => curve(FANS, rank);
/** Uma vez por ano o dono tira metade do que passa de doze meses de custo. */
export function dividend(w: World): void {
  for (const t of Object.values(w.teams)) {
    const b = monthlyBudget(w, t.id), spare = t.money - 12 * (b.salaries + b.facilities) - 300e3; if (spare <= 0) continue;
    const v = Math.round(spare / 2 / 1000) * 1000; pay(w, t.id, -v, 'Retirada dos donos');
    if (t.id === w.userTeam) addNews(w, 'club', `Os donos retiram ${usd(v)} do caixa parado.`, t.id);
  }
}
export function monthly(w: World, rng: Rng): void {
  // Academy que joga no time de cima recebe como profissional.
  const five = new Set(lineup(w, w.userTeam).map((p) => p.id));
  for (const p of academyOf(w, w.userTeam)) if (five.has(p.id) && p.ovr >= 70) { const full = wageOf({ ...p, squad: 'main' }); if (p.salary < full) { p.salary = full; addNews(w, 'club', `${p.nick} joga no time principal e agora recebe salário de profissional.`, w.userTeam); } }
  for (const t of Object.values(w.teams)) {
    const b = monthlyBudget(w, t.id), user = t.id === w.userTeam;
    const mods = user ? w.coach?.mods : undefined;
    pay(w, t.id, b.sponsor, 'Patrocínio'); pay(w, t.id, b.fans, 'Torcida'); pay(w, t.id, -b.salaries, 'Salários'); pay(w, t.id, -b.facilities, 'Estrutura');
    // O investidor cobre o rombo dos outros times; o do usuário não tem rede.
    if (!user) t.money = Math.max(t.money, 30e3);
    const goal = curve(SPONSOR, t.rank);
    t.sponsor = Math.round(t.sponsor + (goal - t.sponsor) * (goal > t.sponsor ? 0.15 : 0.08));
    t.fans = clamp(+(t.fans + (curve(FANS, t.rank) - t.fans) * 0.1).toFixed(2), 0, 100);
    const level = clamp(26 + t.facilities.staff * 6 + (strength(w, t.id) - 60) * 0.9, 30, 85);
    for (const m of MAP_IDS) t.maps[m] = +clamp(t.maps[m] + (level - t.maps[m]) * 0.06 + (mods?.mapPrep ?? 0), 0, 99).toFixed(2);
    if (mods?.morale) for (const p of rosterOf(w, t.id)) p.morale = clamp(p.morale + mods.morale, 0, 100);
  }
  contracts(w, rng);
  const cash = w.teams[w.userTeam]?.money ?? 0;
  const red = (w.teams[w.userTeam]?.money ?? 0) < -250e3 ? Number(w.flags.redMonths ?? 0) + 1 : 0;
  w.flags.redMonths = red;
  if (red === 1) addNews(w, 'club', 'A dívida passou de $250 mil. Mais um mês assim e você perde o cargo.', w.userTeam);
  else if (!red && cash < 0) addNews(w, 'club', 'Caixa negativo. Com mais de $250 mil de dívida por dois meses, você perde o cargo.', w.userTeam);
  if (red >= 2) w.fired = true;
}

function contracts(w: World, rng: Rng): void {
  for (const p of Object.values(w.players)) {
    if (p.teamId === null) continue;
    const t = w.teams[p.teamId]!, left = p.contractEnd - w.day, locked = isLocked(w, t.id);
    if (t.id === w.userTeam) {
      // Em evento, o contrato espera o próximo dia 1º.
      if (left <= 0 && !locked) { place(w, p, null, 'free'); addNews(w, 'transfer', `Acabou o contrato de ${p.nick}, que sai livre.`, t.id); }
      if (p.squad === 'academy' && ageOn(p, w.day) > 20 && p.teamId !== null) {
        // passou da idade: recebe como profissional até subir ou sair
        const full = wageOf({ ...p, squad: 'main' });
        if (p.salary < full) { p.salary = full; addNews(w, 'club', `${p.nick} passou dos 20 anos e agora recebe salário de profissional. Suba ou venda.`, t.id); }
      }
      if (left > 0 && left <= 62) addNews(w, 'club', `O contrato de ${p.nick} acaba em ${left} ${left === 1 ? 'dia' : 'dias'}.`, t.id);
    } else if (left <= 0) {
      if (locked || rng.chance(0.9)) { p.salary = wageOf(p); p.contractEnd = w.day + rng.int(1, 3) * 365; }
      else { place(w, p, null, 'free'); if (t.rank <= 30) addNews(w, 'transfer', `${p.nick} não renova com ${t.name} e fica livre.`, t.id); }
    }
  }
  for (const t of Object.values(w.teams)) if (t.id === w.userTeam) { if (rosterOf(w, t.id).length < 5) lineup(w, t.id); } else fillCpu(w, t, rng);
}
/** Repõe academies e livres, e tira do mundo inventado quem nunca jogou. */
export function restock(w: World, rng: Rng): void {
  for (const t of Object.values(w.teams)) if (t.id !== w.userTeam && t.rank <= 40 && academyOf(w, t.id).length < 2 && rng.chance(0.08)) kid(w, t, rng);
  const free = Object.values(w.players).filter((p) => p.squad === 'free').sort((a, b) => a.ovr - b.ovr || a.id - b.id);
  for (let n = free.length; n < 35; n++) agent(w, rng, 55, 74);
  let extra = free.length - 80;
  const watched = new Set(w.scout?.targets.map((t) => t.id));
  for (const p of free) { if (extra <= 0) break; if (watched.has(p.id) || ageOn(p, w.day) < 21) continue; if (!p.real && !p.season.maps && p.history.every((h) => !h.maps)) { delete w.players[p.id]; extra--; } }
}
