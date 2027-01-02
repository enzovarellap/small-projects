/** Árvore do técnico: 4 ramos, 3 fileiras, 24 habilidades, 32 pontos no total. */
import { no, OK, type Res } from '../club/base';
import type { Coach, Mods, World } from '../core/types';

export const zeroMods = (): Mods => ({ trainXp: 0, scoutHours: 0, scoutSight: 0, persuade: 0, wageCut: 0, mapPrep: 0, gameday: 0, energy: 0, morale: 0, sponsor: 0, coachXp: 0 });
export const TRUST0 = 60;
/** Começa com um ponto, para a árvore já ter uma escolha no primeiro dia. */
export const emptyCoach = (): Coach => ({ xp: 0, level: 1, points: 1, nodes: [], mods: zeroMods(), trust: TRUST0, w: 0, l: 0, titles: 0, history: [] });

export const BRANCHES = ['Olheiro', 'Treino', 'Partida', 'Gestão'] as const;
export type Branch = (typeof BRANCHES)[number];
export interface TreeNode { key: string; branch: Branch; tier: 1 | 2 | 3; name: string; text: string; cost: number; needs: string[]; effect: Partial<Mods> }
const n = (key: string, branch: Branch, tier: 1 | 2 | 3, name: string, text: string, effect: Partial<Mods>, needs: string[] = []): TreeNode => ({ key, branch, tier, name, text, cost: tier === 3 ? 2 : 1, needs, effect });
export const NODES: readonly TreeNode[] = [
  n('ol1', 'Olheiro', 1, 'Agenda cheia', '+2 horas de olheiro por semana', { scoutHours: 2 }),
  n('ol2', 'Olheiro', 1, 'Olho treinado', 'Faixa do teto 15% mais curta', { scoutSight: 0.15 }),
  n('ol3', 'Olheiro', 2, 'Rede de contatos', '+2 horas de olheiro por semana', { scoutHours: 2 }, ['ol1']),
  n('ol4', 'Olheiro', 2, 'Boa conversa', '+10% no interesse ganho', { persuade: 10 }, ['ol2']),
  n('ol6', 'Olheiro', 3, 'Sempre na estrada', '+2 horas por semana e +10% no interesse ganho', { scoutHours: 2, persuade: 10 }, ['ol3']),
  n('ol5', 'Olheiro', 3, 'Leitura de talento', 'Faixa do teto 35% mais curta', { scoutSight: 0.35 }, ['ol4']),
  n('tr1', 'Treino', 1, 'Rotina de treino', '+5% de evolução no treino', { trainXp: 5 }),
  n('tr2', 'Treino', 1, 'Sono em dia', '+0,5 de energia por dia', { energy: 0.5 }),
  n('tr3', 'Treino', 2, 'Treino por função', '+8% de evolução no treino', { trainXp: 8 }, ['tr1']),
  n('tr4', 'Treino', 2, 'Preparador físico', '+1 de energia por dia', { energy: 1 }, ['tr2']),
  n('tr5', 'Treino', 3, 'Método próprio', '+12% de evolução no treino', { trainXp: 12 }, ['tr3']),
  n('tr6', 'Treino', 3, 'Grupo unido', '+3 de moral por mês', { morale: 3 }, ['tr4']),
  n('pa1', 'Partida', 1, 'Estudo de mapa', '+1 ponto de preparo de mapa por mês', { mapPrep: 1 }),
  n('pa2', 'Partida', 1, 'Conversa antes do jogo', '+0,3% de desempenho em partida', { gameday: 0.003 }),
  n('pa3', 'Partida', 2, 'Livro de táticas', '+1 ponto de preparo de mapa por mês', { mapPrep: 1 }, ['pa1']),
  n('pa4', 'Partida', 2, 'Cabeça fria', '+0,4% de desempenho em partida', { gameday: 0.004 }, ['pa2']),
  n('pa6', 'Partida', 3, 'Arquivo de demos', '+1 ponto de preparo por mês e +10% de xp do técnico', { mapPrep: 1, coachXp: 10 }, ['pa3']),
  n('pa5', 'Partida', 3, 'Comando de jogo', '+0,8% de desempenho em partida', { gameday: 0.008 }, ['pa4']),
  n('ge1', 'Gestão', 1, 'Contatos comerciais', '+5% de patrocínio', { sponsor: 5 }),
  n('ge2', 'Gestão', 1, 'Negociador', 'Salários pedidos 4% menores', { wageCut: 4 }),
  n('ge3', 'Gestão', 2, 'Marca forte', '+10% de patrocínio', { sponsor: 10 }, ['ge1']),
  n('ge4', 'Gestão', 2, 'Palavra firme', '+10% no interesse ganho', { persuade: 10 }, ['ge2']),
  n('ge6', 'Gestão', 3, 'Nome no cenário', '+3 de moral por mês e +10% de xp do técnico', { morale: 3, coachXp: 10 }, ['ge3']),
  n('ge5', 'Gestão', 3, 'Folha enxuta', 'Salários pedidos 8% menores', { wageCut: 8 }, ['ge4']),
];
export const NODE: Record<string, TreeNode> = Object.fromEntries(NODES.map((x) => [x.key, x]));

export function sumMods(keys: readonly string[]): Mods {
  const m = zeroMods();
  for (const k of new Set(keys)) for (const [f, v] of Object.entries(NODE[k]?.effect ?? {})) m[f as keyof Mods] = +(m[f as keyof Mods] + v).toFixed(4);
  return m;
}
export function canBuy(w: World, key: string): Res {
  const x = NODE[key], c = w.coach;
  if (!x) return no('Habilidade não encontrada');
  if (c.nodes.includes(key)) return no('Você já tem essa');
  const miss = x.needs.find((k) => !c.nodes.includes(k));
  if (miss) return no(`Precisa de ${NODE[miss]!.name}`);
  return c.points < x.cost ? no(c.points ? `Custa ${x.cost} pontos e você tem ${c.points}` : 'Suba de nível para ganhar pontos') : OK;
}
export function buyNode(w: World, key: string): Res {
  const r = canBuy(w, key); if (!r.ok) return r;
  w.coach.points -= NODE[key]!.cost; w.coach.nodes.push(key); w.coach.mods = sumMods(w.coach.nodes);
  return OK;
}

/** Xp para sair do nível dado. */
export const needFor = (level: number): number => 300 + 40 * (level - 1);
/** coach.xp é o total da carreira; o nível sai dele. */
export function levelInfo(c: Coach): { level: number; into: number; need: number } {
  let level = 1, into = c.xp;
  while (into >= needFor(level)) into -= needFor(level++);
  return { level, into: Math.round(into), need: needFor(level) };
}
/** Soma xp com o bônus da árvore e dá um ponto por nível. Devolve quantos níveis subiu. */
export function addXp(w: World, v: number): number {
  const c = w.coach; c.xp += Math.round(v * (1 + c.mods.coachXp / 100));
  const up = levelInfo(c).level - c.level;
  if (up > 0) { c.level += up; c.points += up; }
  return Math.max(0, up);
}
