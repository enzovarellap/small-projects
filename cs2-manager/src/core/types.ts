/** Contrato entre os nós do grafo. Tudo em World é JSON puro: é salvo como está. */
import type { Rng } from './rng';
export type { Rng };

// ---------- mapas ----------
export const MAP_IDS = ['de_mirage','de_inferno','de_nuke','de_dust2','de_ancient','de_anubis','de_cache','de_overpass','de_train','de_cbble'] as const;
export type MapId = (typeof MAP_IDS)[number];
export type Site = 'A' | 'B';
export type Side = 'T' | 'CT';
export interface MapView { w: number; h: number; /** px = m[0]·(x,y,z,1); py = m[1]·(x,y,z,1) */ m: [number[], number[]]; /** andar de baixo, desenhado à parte: vale para z < low.z. up e box: x, y, largura e altura de cada andar na imagem */ low?: { z: number; m: [number[], number[]]; up: number[]; box: number[] } }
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
  /** rating dos últimos mapas, mais novo no fim; até 10 */ last10?: number[]; /** 0 a 100: desgaste. Acima de 70 a forma cai */ load?: number; /** fora do time até o dia */ out?: { until: number; why: string }; /** prêmios individuais */ medals?: { mvp: number; evp: number };
}

// ---------- times ----------
export interface Team {
  id: number; name: string; tag: string; region: 'europe' | 'americas' | 'asia'; real: boolean; color: string;
  /** pontos do ranking, 0 a 1000 */ points: number; rank: number; /** posição na segunda anterior */ prevRank?: number; /** entrosamento: os últimos cinco e a nota de 0 a 100 */ bond?: { five: number[]; v: number }; /** resultados que valem ponto */ results: { day: number; pts: number }[];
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
export interface MatchTeam { id: number; name: string; tag: string; players: MatchPlayer[]; /** 0 a 100 no mapa */ mapSkill: number; /** entrosamento, 0 a 100; 60 é neutro */ bond?: number }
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
export interface MapResult { map: MapId; score: [number, number]; winner: 0 | 1; stats: Record<number, StatLine>; /** quem escolheu o mapa; null = decisivo */ pick: 0 | 1 | null; /** 'T' ou 'C' = lado do time 0 no começo; depois um código por round, ver engine/match */ hist?: string; /** quem jogou, na ordem da série */ five?: [number[], number[]] }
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
  series: Series[]; /** preenchido ao fim: colocação → ids */ placing: { place: string; teams: number[]; prize: number }[]; champion?: number; mvp?: number; /** melhores do torneio depois do MVP */ evp?: number[]; /** quem jogava em cada time no dia do convite */ core?: Record<number, number[]>; /** estado interno do formato, JSON puro */ st: Record<string, unknown>;
}

/** teams segue a ordem [a, b] da série; user = índice do usuário. state some entre um mapa e outro. */
export interface LiveSeries { eventId: string; seriesId: number; user: 0 | 1; veto: VetoStep[]; maps: { map: MapId; pick: 0 | 1 | null }[]; results: MapResult[]; state?: MapState; fast: number; /** mapas do veto; o veto vai sendo preenchido */ pool: MapId[] }

// ---------- olheiro ----------
/** demo = ver partidas; trial = teste com o time; talk = conversa; visit = visita à sede */
export type ScoutAct = 'demo' | 'trial' | 'talk' | 'visit';
export type Promise3 = 'titular' | 'reserva' | 'academy';
export interface Target {
  /** id do jogador */ id: number; since: number; /** 0 a 100, interesse em vir para cá */ interest: number; /** outros times na disputa */ rivals: { team: number; interest: number }[];
  /** saiu da lista, mas a disputa segue */ hidden?: boolean; /** multa combinada: multiplica o pedido do clube */ deal?: number; /** um rival cobriu sua proposta */ counter?: { team: number; wage: number }; /** conversou: já se sabe o que ele quer */ open?: boolean;
  /** ações marcadas para esta semana; rodam na segunda e valem até desmarcar */ plan: ScoutAct[];
  offer?: { wage: number; years: 1 | 2 | 3; promise: Promise3; /** pago ao clube atual */ fee: number; /** luvas, pagas ao assinar */ bonus?: number; day: number };
  /** dia em que ele decide, se alguém ofereceu */ due?: number; /** mais novo primeiro */ log: { day: number; text: string }[];
}
export interface ScoutState {
  /** horas gastas nesta semana */ used: number; targets: Target[]; /** id do jogador → nível do relatório, 0 a 4. Fica mesmo fora da lista */ know: Record<number, number>;
  /** busca por desconhecidos numa região; termina em `left` segundas */ search?: { region: Team['region']; role?: Role; left: number };
  /** o que aconteceu na última segunda, para a tela mostrar */ report: { day: number; text: string; player?: number; good?: boolean }[];
}
// ---------- carreira ----------
/** Soma do que a árvore do técnico dá. Gravado pronto em coach.mods; os outros nós só leem. Tudo começa em 0. */
export interface Mods { /** % */ trainXp: number; /** horas por semana */ scoutHours: number; /** 0 a 1: encurta a faixa do teto */ scoutSight: number; /** % no interesse ganho */ persuade: number; /** % a menos no salário pedido */ wageCut: number; /** pontos por mês de preparo de mapa */ mapPrep: number; /** multiplicador somado ao cond, ex. 0.01 */ gameday: number; /** energia extra por dia */ energy: number; /** moral extra por mês */ morale: number; /** % no patrocínio */ sponsor: number; /** % no xp do técnico */ coachXp: number }
export interface Coach {
  xp: number; level: number; points: number; /** chaves compradas na árvore */ nodes: string[]; mods: Mods; /** 0 a 100: confiança da diretoria */ trust: number;
  w: number; l: number; titles: number; history: { year: number; team: string; from: number; to: number; titles: number; w: number; l: number }[];
}
export interface Goal { key: string; text: string; target: number; now: number; /** dia limite */ by: number; /** cobrada com mais peso */ firm: boolean; xp: number; status: 'active' | 'done' | 'failed' }
export interface JobOffer { team: number; until: number; why: string }
/** Fim de temporada, um passo por vez, entre o último torneio e o primeiro do ano novo */
export type OffStep = 'premios' | 'saidas' | 'mercado' | 'treino';
export interface OffState {
  year: number; step: OffStep; /** dia em que o próximo passo começa */ next: number; /** true = esperando o usuário ver e seguir */ wait: boolean;
  /** contratos do usuário em jogo */ leavers: { id: number; why: string; /** 0 a 1 */ risk: number; tried: boolean; stays?: boolean; /** false = você não quer renovar */ keep?: boolean }[]; talks: number;
  /** treino: OVR antes e depois */ gains: { id: number; before: number; after: number }[];
}
export interface YearBook {
  year: number; top20: { id: number; nick: string; team: string; rating: number; maps: number; /** títulos no ano */ titles: number }[]; rookie?: { id: number; nick: string; team: string }; majors: { event: string; team: string; mvp?: string }[];
  user: { team: string; from: number; to: number; w: number; l: number; titles: string[] };
}

// ---------- mundo ----------
export interface News { day: number; text: string; kind: 'match' | 'event' | 'transfer' | 'map' | 'club' | 'player'; team?: number }
export interface Choice { id: string; label: string; detail: string; /** texto curto do efeito, ex. "+4 no A" */ effect: string }
export interface Decision { id: string; day: number; title: string; choices: Choice[]; /** dados do efeito */ data: Record<string, number | string> }
export interface World {
  v: 2; seed: number; rng: number[]; day: number; year: number; nextId: number; manager: string; userTeam: number;
  teams: Record<number, Team>; players: Record<number, Player>; events: GameEvent[]; /** mapas ativos e fora */ pool: { active: MapId[]; reserve: MapId[]; nextChange: number; log: { day: number; out: MapId; in: MapId }[] };
  decisions: Decision[]; news: News[]; /** caixa do usuário */ ledger: { day: number; what: string; amount: number }[];
  /** série do usuário em andamento */ live?: LiveSeries;
  /** chaves livres de um nó só, ex. flags.trainedOn */ flags: Record<string, number | string>; fired: boolean;
  scout: ScoutState; coach: Coach; goals: Goal[]; offers: JobOffer[]; off?: OffState; books: YearBook[];
}
