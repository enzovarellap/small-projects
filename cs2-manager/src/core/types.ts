/** Contrato entre os nós do grafo. Tudo em World é JSON puro: é salvo como está. */
import type { Rng } from './rng';
export type { Rng };

// ---------- mapas ----------
export const MAP_IDS = ['de_mirage','de_inferno','de_nuke','de_dust2','de_ancient','de_anubis','de_cache','de_overpass'] as const;
export type MapId = (typeof MAP_IDS)[number];
export type Site = 'A' | 'B';
export type Side = 'T' | 'CT';
export interface MapView { w: number; h: number; /** px = m[0]·(x,y,z,1); py = m[1]·(x,y,z,1) */ m: [number[], number[]] }
export interface MapRoute { id: string; name: string; site: Site; /** índices de nó, da base T ao bomb */ path: number[]; len: number }
/** src/data/maps/<id>.json, gerado por tools/maps.py */
export interface MapData {
  id: MapId; flat: boolean; zones: string[];
  /** [x, y, z, índice da zona], unidades do jogo */ nodes: number[][];
  /** pares dirigidos i,j em sequência */ edges: number[];
  /** base64 de bits n*n, linha a linha, bit mais alto primeiro (numpy.packbits) */ los: string;
  site: Record<Site, number>; siteNodes: Record<Site, number[]>; spawn: Record<Side, number[]>;
  routes: MapRoute[]; /** posições de defesa, melhor primeiro */ hold: Record<Site, number[]>; img3: MapView; img2: MapView;
}

// ---------- jogadores ----------
export const ROLES = ['AWP','IGL','Entry','Rifle','Support','Lurk'] as const;
export type Role = (typeof ROLES)[number];
/** poder de fogo, sniper, abertura, clutch, trade, utilitária, entrada: as 7 categorias da HLTV, de 0 a 99 */
export const ATTRS = ['fire','awp','open','clutch','trade','util','entry'] as const;
export type Attr = (typeof ATTRS)[number];
export type Attrs = Record<Attr, number>;
/** soma de uma janela de mapas */
export interface StatLine { maps: number; rounds: number; k: number; d: number; a: number; dmg: number; kast: number; /** soma do Round Swing, em fração de round */ swing: number; ok: number; od: number; clutch: number; /** soma de rating por round jogado: rating médio = rsum/rounds */ rsum: number }
export interface Player {
  id: number; nick: string; /** false = criado pelo jogo */ real: boolean; /** true = função, idade e nota estimadas */ est: boolean;
  country: string; born: number; role: Role; attrs: Attrs; /** 0 a 99, sempre = computeOvr(role, attrs) */ ovr: number; /** teto */ pot: number;
  /** -5 a 5, desempenho recente */ form: number; /** 0 a 100 */ morale: number; energy: number;
  teamId: number | null; squad: 'main' | 'academy' | 'free'; /** dólares por mês */ salary: number; /** dia do fim do contrato */ contractEnd: number;
  season: StatLine; /** pontos parciais de evolução por atributo */ xp: Partial<Attrs>; /** do usuário */ focus?: Attr; /** do usuário: fica no banco mesmo com OVR maior */ bench?: boolean;
  history: { year: number; half: 1 | 2; ovr: number; rating: number; maps: number; team: string }[];
}

// ---------- times ----------
export interface Team {
  id: number; name: string; tag: string; region: 'europe' | 'americas' | 'asia'; real: boolean; color: string;
  /** pontos do ranking, 0 a 1000 */ points: number; rank: number; /** resultados que valem ponto */ results: { day: number; pts: number }[];
  /** 0 a 100 por mapa */ maps: Record<MapId, number>; money: number; /** patrocínio por mês */ sponsor: number; /** 0 a 100 */ fans: number;
  facilities: { training: number; academy: number; staff: number }; /** níveis 1 a 5 */
  trophies: { day: number; event: string; tier: EventTier }[];
}

// ---------- motor ----------
export type WeaponId = string;
export interface Weapon { id: WeaponId; name: string; price: number; award: number; cat: 'pistol'|'smg'|'rifle'|'sniper'|'heavy'|'knife'; side?: Side }
export type Buy = 'full' | 'force' | 'eco';
export type Nade = 'smoke' | 'flash' | 'he' | 'fire';
export type Tactic = { /** T */ kind: 'rush' | 'exec' | 'default'; /** id de MapRoute; ausente = o motor escolhe */ route?: string } | { /** CT */ kind: 'hold' | 'stackA' | 'stackB' | 'aggro' };
export interface Orders { buy?: Buy; tactic?: Tactic }
export interface MatchPlayer { id: number; nick: string; role: Role; attrs: Attrs; ovr: number; /** multiplicador de dia: forma, moral, energia. ~0.9 a 1.1 */ cond: number }
export interface MatchTeam { id: number; name: string; tag: string; players: MatchPlayer[]; /** 0 a 100 no mapa */ mapSkill: number }
export interface PlayerRound { money: number; weapon: WeaponId; pistol: WeaponId; armor: 0 | 1 | 2; kit: boolean; nades: Nade[] }
export type RoundEvent =
  | { t: number; type: 'kill'; killer: number; victim: number; assist?: number; weapon: WeaponId; hs: boolean; pos: [number, number, number]; /** chance do T antes e depois */ wp: [number, number]; trade: boolean }
  | { t: number; type: 'nade'; nade: Nade; by: number; pos: [number, number, number]; /** segundos ativos */ dur: number }
  | { t: number; type: 'plant'; by: number; site: Site; pos: [number, number, number] }
  | { t: number; type: 'defuse'; by: number } | { t: number; type: 'explode' } | { t: number; type: 'end'; winner: Side; how: EndHow };
export type EndHow = 'elim' | 'bomb' | 'defuse' | 'time';
/** 2 quadros por segundo de jogo; a tela interpola. Jogadores na ordem de Replay.ids */
export interface Frame { t: number; /** x,y,z por jogador */ pos: number[]; hp: number[]; /** chance do T vencer */ wp: number; /** id de quem leva a bomba; 0 = no chão ou plantada */ bomb: number }
export interface Replay { ids: number[]; frames: Frame[] }
export interface RoundResult {
  n: number; winner: 0 | 1; winnerSide: Side; how: EndHow; /** lado do time 0 no round */ side0: Side; duration: number; plant: Site | null;
  buys: [Buy, Buy]; tactic: { T: Tactic; CT: Tactic }; events: RoundEvent[]; /** carga comprada no início, por id */ load: Record<number, PlayerRound>; /** só quando pedido */ replay?: Replay;
}
/** Um mapa em andamento. JSON puro: dá para salvar no meio. */
export interface MapState {
  map: MapId; teams: [MatchTeam, MatchTeam]; rng: number[]; /** lado do time 0 no primeiro round */ start0: Side;
  score: [number, number]; half: [number, number][]; rounds: RoundResult[]; /** contador de derrotas */ loss: [number, number]; econ: Record<number, PlayerRound>;
  stats: Record<number, StatLine>; /** pausas que restam */ pauses: [number, number]; /** efeito da pausa no próximo round */ boost: [number, number]; winner: 0 | 1 | null;
}
export interface MapResult { map: MapId; score: [number, number]; winner: 0 | 1; stats: Record<number, StatLine>; /** quem escolheu o mapa; null = decisivo */ pick: 0 | 1 | null }
export interface VetoStep { team: 0 | 1 | null; act: 'ban' | 'pick' | 'decider'; map: MapId }

// ---------- temporada ----------
export type EventTier = 'Major' | 'S' | 'A' | 'B';
export type EventFormat = 'single8' | 'single32' | 'swiss16' | 'groups16' | 'major32';
export interface CalendarEvent { id: string; name: string; city: string; /** AAAA-MM-DD */ start: string; end: string; tier: EventTier; format: EventFormat; prize: number; dates: 'anunciada' | 'suposta' }
export interface Series {
  id: number; eventId: string; /** dia (ver core/date.ts) */ day: number; stage: string; /** rodada dentro do estágio, 1.. */ round: number; bo: 1 | 3 | 5; a: number; b: number;
  veto?: VetoStep[]; maps: MapResult[]; winner?: number; /** id do jogador */ mvp?: number;
}
export interface GameEvent {
  id: string; year: number; cal: CalendarEvent; start: number; end: number; status: 'next' | 'live' | 'done'; /** convidados por ordem de seed */ teams: number[];
  series: Series[]; /** preenchido ao fim: colocação → ids */ placing: { place: string; teams: number[]; prize: number }[]; champion?: number; mvp?: number; /** estado interno do formato, JSON puro */ st: Record<string, unknown>;
}

/** teams segue a ordem [a, b] da série; user = índice do usuário. state some entre um mapa e outro. */
export interface LiveSeries { eventId: string; seriesId: number; user: 0 | 1; veto: VetoStep[]; maps: { map: MapId; pick: 0 | 1 | null }[]; results: MapResult[]; state?: MapState; fast: number }

// ---------- mundo ----------
export interface News { day: number; text: string; kind: 'match' | 'event' | 'transfer' | 'map' | 'club' | 'player'; team?: number }
export interface Choice { id: string; label: string; detail: string; /** texto curto do efeito, ex. "+4 no A" */ effect: string }
export interface Decision { id: string; day: number; title: string; choices: Choice[]; /** dados do efeito */ data: Record<string, number | string> }
export interface World {
  v: 1; seed: number; rng: number[]; day: number; year: number; nextId: number; manager: string; userTeam: number;
  teams: Record<number, Team>; players: Record<number, Player>; events: GameEvent[]; /** mapas ativos e fora */ pool: { active: MapId[]; reserve: MapId[]; nextChange: number; log: { day: number; out: MapId; in: MapId }[] };
  decisions: Decision[]; news: News[]; /** caixa do usuário */ ledger: { day: number; what: string; amount: number }[];
  /** série do usuário em andamento */ live?: LiveSeries;
  /** chaves livres de um nó só, ex. flags.trainedOn */ flags: Record<string, number | string>; fired: boolean;
}
