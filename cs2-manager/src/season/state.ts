import type { GameEvent, MapId } from '../core/types';

export interface Stage { label: string; kind: 'swiss' | 'groups'; /** times por ordem de seed */ seeds: number[] }
/** O que mora em GameEvent.st. O resto sai das séries já jogadas. */
export interface EventState {
  pool: MapId[]; /** dia de cada rodada, da primeira à final */ days: number[]; /** índice da rodada em jogo */ step: number;
  stages: Stage[]; /** classificados ao mata-mata, por ordem de seed */ ko: number[];
}
export const stateOf = (ev: GameEvent): Partial<EventState> => ev.st as Partial<EventState>;
