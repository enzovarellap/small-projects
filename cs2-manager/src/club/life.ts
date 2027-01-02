/** Rotina da semana, carga, doença, entrosamento e gerações. Tudo puro sobre o World. */
import type { Rng } from '../core/rng';
import type { Attr, MapId, Player, World } from '../core/types';
import { weekday, yearOf } from '../core/date';
import { ageOn, makeProspect, xpRate } from '../players';
import { academyOf, addNews, clamp, enlist, isOut, lineup, pay, place, rosterOf } from './base';

export type Work = 'T' | 'M' | 'I' | 'C' | 'D';
/** Cada efeito aqui é o que `dayOf` aplica. */
export const WORKS: readonly { key: Work; name: string; gain: string; cost: string }[] = [
  { key: 'T', name: 'Tático', gain: 'mapas e entrosamento', cost: 'cansa' }, { key: 'M', name: 'Mapa fraco', gain: 'seu pior mapa', cost: 'cansa' },
  { key: 'I', name: 'Individual', gain: 'atributo em foco', cost: 'cansa' }, { key: 'C', name: 'Conteúdo', gain: 'torcida e dinheiro', cost: 'cansa um pouco' }, { key: 'D', name: 'Folga', gain: 'energia e cabeça', cost: 'sem treino' },
];
const BASE = 'TMITMDD';
/** Sete letras, de segunda a domingo. */
export const planOf = (w: World): string => { const s = String(w.flags.plan ?? ''); return /^[TMICD]{7}$/.test(s) ? s : BASE; };
/** 0 = segunda. */
export const dayIx = (day: number): number => (weekday(day) + 6) % 7;
export function setPlan(w: World, ix: number, k: Work): void { const s = [...planOf(w)]; if (ix < 0 || ix > 6 || !WORKS.some((x) => x.key === k)) return; s[ix] = k; w.flags.plan = s.join(''); }
const squad = (w: World): Player[] => [...rosterOf(w, w.userTeam), ...academyOf(w, w.userTeam)];
const weakest = (p: Player): Attr => (Object.keys(p.attrs) as Attr[]).filter((k) => k !== 'awp' || p.role === 'AWP').sort((a, b) => p.attrs[a] - p.attrs[b])[0]!;

/** O dia de hoje do time do usuário. Em dia de jogo só a carga anda. Devolve true quando é folga. */
export function dayOf(w: World, played: boolean, rng: Rng): boolean {
  const t = w.teams[w.userTeam]!, k = played ? null : (planOf(w)[dayIx(w.day)] as Work), L = squad(w).filter((p) => !isOut(w, p)), five = rosterOf(w, t.id);
  const tire = (e: number, load: number): void => { for (const p of L) { p.energy = clamp(p.energy - e, 0, 100); p.load = clamp((p.load ?? 0) + load, 0, 100); } };
  const up = (m: MapId, n: number): void => { t.maps[m] = clamp(+(t.maps[m] + n * (1 - t.maps[m] / 115)).toFixed(2), 0, 99); };
  const act = w.pool.active, staff = 0.7 + t.facilities.staff * 0.1;
  if (k === 'T') { const m = act[w.day % Math.max(1, act.length)]; if (m) up(m, 1.1 * staff); if (t.bond) t.bond.v = clamp(t.bond.v + 0.5, 0, 100); tire(3, 3); }
  else if (k === 'M') { const m = [...act].sort((a, b) => t.maps[a] - t.maps[b])[0]; if (m) up(m, 1.6 * staff); tire(2.5, 3); }
  else if (k === 'I') { for (const p of L) { const a = p.focus ?? weakest(p); p.xp[a] = clamp((p.xp[a] ?? 0) + 0.12 * xpRate(p, w.day), -3, 3); } tire(2.5, 3); }
  else if (k === 'C') { pay(w, t.id, t.sponsor * 0.02, 'Conteúdo'); t.fans = clamp(+(t.fans + 0.15).toFixed(2), 0, 100); tire(1.5, 1.5); }
  for (const p of squad(w)) {
    p.load = clamp((p.load ?? 0) - (k === 'D' || isOut(w, p) ? 9 : 1), 0, 100);
    if (isOut(w, p)) { p.form *= 0.97; continue; }
    if (p.out) { delete p.out; addNews(w, 'player', `${p.nick} está de volta.`, t.id); }
    if (p.load > 70) p.form = clamp(p.form - 0.06, -5, 5);
    if (w.live || five.length < 5) continue;
    if (p.load > 85 && rng.chance(0.012)) away(w, p, rng.int(12, 24), 'esgotamento');
    else if (rng.chance(0.0006)) away(w, p, rng.int(3, 9), 'doença');
  }
  return k === 'D';
}
function away(w: World, p: Player, days: number, why: 'esgotamento' | 'doença'): void {
  p.out = { until: w.day + days, why }; if (why === 'esgotamento') p.load = 50;
  addNews(w, 'player', `${p.nick} fica fora por ${days} dias: ${why}.`, w.userTeam);
}

/** Entrosamento: cresce com os mesmos cinco, cai a cada troca, mais se for o capitão. Chamar depois de cada série. */
export function bondUp(w: World, team: number): void {
  const t = w.teams[team], five = lineup(w, team); if (!t) return;
  const ids = five.map((p) => p.id), b = (t.bond ??= { five: ids, v: 60 }), fresh = five.filter((p) => !b.five.includes(p.id));
  b.v = clamp(b.v + (fresh.length ? -10 * fresh.length - (fresh.some((p) => p.role === 'IGL') ? 8 : 0) : 1.5), 0, 100); b.five = ids;
}

const RETIRE = [[28, 0], [30, 0.1], [32, 0.24], [34, 0.45], [36, 0.7], [39, 1]] as const;
function retireOdds(p: Player, day: number): number {
  const age = ageOn(p, day) - (p.role === 'IGL' ? 3 : 0); let v = 0;
  for (let i = 1; i < RETIRE.length; i++) { const [a0, r0] = RETIRE[i - 1]!, [a1, r1] = RETIRE[i]!; if (age >= a0) v = age >= a1 ? r1 : r0 + ((r1 - r0) * (age - a0)) / (a1 - a0); }
  return clamp(v * (p.ovr >= 85 ? 0.5 : 1) * (p.teamId === null ? 1.6 : 1), 0, 1);
}
/** Em julho, quem é seu avisa que para no fim do ano. */
export function farewell(w: World, rng: Rng): void {
  for (const p of rosterOf(w, w.userTeam)) if (!w.flags[`bye${p.id}`] && rng.chance(retireOdds(p, w.day + 180))) { w.flags[`bye${p.id}`] = 1; addNews(w, 'player', `${p.nick} avisa: esta é a última temporada da carreira.`, w.userTeam); }
}
/** Todo 1º de janeiro: veteranos param e chega uma turma de 17 e 18 anos. */
export function generation(w: World, rng: Rng): void {
  const gone: string[] = [];
  for (const p of Object.values(w.players)) {
    const mine = p.teamId === w.userTeam; if (mine ? !w.flags[`bye${p.id}`] : !rng.chance(retireOdds(p, w.day))) continue;
    if (mine) addNews(w, 'player', `${p.nick} se aposenta. Obrigado por tudo.`, w.userTeam); else if (p.ovr >= 78) gone.push(p.nick);
    delete w.flags[`bye${p.id}`]; delete w.flags[`in${p.id}`]; delete w.flags[`fee${p.id}`]; delete w.players[p.id];
  }
  w.scout.targets = w.scout.targets.filter((t) => w.players[t.id]); for (const k in w.scout.know) if (!w.players[+k]) delete w.scout.know[+k];
  for (const k in w.flags) if (k.startsWith('bye') && !w.players[+k.slice(3)]) delete w.flags[k];
  if (gone.length) addNews(w, 'player', `Aposentadorias do ano: ${gone.slice(0, 6).join(', ')}${gone.length > 6 ? ` e mais ${gone.length - 6}` : ''}.`);
  const homes = Object.values(w.teams).filter((t) => t.id !== w.userTeam && t.rank <= 60);
  for (let i = 0; i < 60; i++) {
    const t = rng.pick(homes), p = enlist(w, () => makeProspect(rng, w.nextId, w.day, rng.int(1, 5), i % 5 === 0 ? 'asia' : t.region)); w.nextId++;
    p.born = yearOf(w.day) - rng.int(17, 18); if (i < 6) p.pot = Math.max(p.pot, rng.int(84, 96));
    if (rng.chance(0.6) && academyOf(w, t.id).length < 4) place(w, p, t.id, 'academy', rng.int(365, 1000)); else place(w, p, null, 'free');
  }
}
