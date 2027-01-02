import type { MapState, RoundResult } from '../core/types';
export interface Moment { key: 'pistol' | 'mp' | 'danger' | 'ot' | 'slump'; title: string; text: string }
/** placar que fecha o mapa agora: 13, e na prorrogação 16, 19... */
export const goalOf = (s: MapState): number => { const n = s.score[0] + s.score[1]; return n < 24 ? 13 : 16 + 3 * Math.floor((n - 24) / 6); };
/** O próximo round merece parar? Poucas paradas: pistol, ponto do mapa, prorrogação e sequência ruim. */
export function momentOf(s: MapState, user: 0 | 1): Moment | null {
  if (s.winner !== null) return null;
  const n = s.score[0] + s.score[1], me = s.score[user], he = s.score[1 - user]!, g = goalOf(s), close = Math.abs(me - he) <= 2, last = s.rounds.at(-1);
  if (n === 0) return { key: 'pistol', title: 'Pistol', text: 'Quem ganha este costuma levar o round 2 também.' };
  const mp = me === g - 1 || he === g - 1;
  if (n === 12 && !mp) return { key: 'pistol', title: 'Pistol do segundo tempo', text: 'Os lados trocaram. O dinheiro zerou.' };
  if (n >= 24 && (n - 24) % 6 === 0) return { key: 'ot', title: 'Prorrogação', text: 'Melhor de seis rounds, três de cada lado.' };
  const fresh = (i: 0 | 1): boolean => !!last && last.winner === i;
  if (me === g - 1 && (close || n === 12 || (fresh(user) && he < me))) return { key: 'mp', title: 'Ponto do mapa', text: `Falta um round. ${me} a ${he} para nós.` };
  if (he === g - 1 && (close || n === 12 || fresh((1 - user) as 0 | 1))) return { key: 'danger', title: 'Ponto do mapa deles', text: `Se perder este, acabou. ${me} a ${he}.` };
  let lost = 0; for (let i = s.rounds.length - 1; i >= 0 && s.rounds[i]!.winner !== user; i--) lost++;
  if (lost > 0 && lost % 4 === 0) return { key: 'slump', title: `${lost} rounds perdidos seguidos`, text: 'Hora de mudar algo ou pedir pausa.' };
  return null;
}
/** Clutch: alguém ficou sozinho contra dois ou mais, tenha ganho ou não. from = segundo em que ele ficou só. */
export function clutchOf(r: RoundResult, teams: MapState['teams'], only?: 0 | 1): { id: number; vs: number; from: number; team: 0 | 1; won: boolean } | null {
  const alive = teams.map((t) => new Set(t.players.map((p) => p.id))) as [Set<number>, Set<number>];
  for (const e of r.events) if (e.type === 'kill') {
    alive[0].delete(e.victim); alive[1].delete(e.victim);
    for (const t of [0, 1] as const) if ((only === undefined || only === t) && alive[t].size === 1 && alive[1 - t]!.size >= 2) return { id: [...alive[t]][0]!, vs: alive[1 - t]!.size, from: e.t, team: t, won: r.winner === t };
  }
  return null;
}
/** Vale parar para ver? Metade dos 1 contra 2 e um em cada quatro 1 contra 3. Não depende do resultado, para a tela não entregar o fim. */
export const worthSeeing = (c: { id: number; vs: number }, n: number): boolean => c.vs === 2 ? (n + c.id) % 2 === 0 : c.vs === 3 && (n * 7 + c.id) % 4 === 0;
