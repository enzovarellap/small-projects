import type { CalendarEvent, MapData, MapId, Role } from '../core/types';
import calendar from './calendar.json';
import teams from './teams.json';
import logos from './logos.json';
import colors from './colors.json';
import births from './births.json';
import photos from './photos.json';
import known from './known.csv?raw';
import mirage from './maps/de_mirage.json'; import inferno from './maps/de_inferno.json'; import nuke from './maps/de_nuke.json'; import dust2 from './maps/de_dust2.json';
import ancient from './maps/de_ancient.json'; import anubis from './maps/de_anubis.json'; import cache from './maps/de_cache.json'; import overpass from './maps/de_overpass.json';
import train from './maps/de_train.json'; import cbble from './maps/de_cbble.json';
export const MAPS = { de_mirage: mirage, de_inferno: inferno, de_nuke: nuke, de_dust2: dust2, de_ancient: ancient, de_anubis: anubis, de_cache: cache, de_overpass: overpass, de_train: train, de_cbble: cbble } as unknown as Record<MapId, MapData>;
export const MAP_NAME: Record<MapId, string> = { de_mirage: 'Mirage', de_inferno: 'Inferno', de_nuke: 'Nuke', de_dust2: 'Dust II', de_ancient: 'Ancient', de_anubis: 'Anubis', de_cache: 'Cache', de_overpass: 'Overpass', de_train: 'Train', de_cbble: 'Cobblestone' };
export const CALENDAR = calendar as CalendarEvent[];
export interface TeamSeed { name: string; tag: string; region: 'europe' | 'americas' | 'asia'; vrs: number; hltv: number; rank: number; players: string[] }
export const TEAMS = teams as TeamSeed[];
export interface KnownPlayer { country: string; born: number; role: Role; ovr: number; pot: number }
/** nick exato → dados à mão; os outros são estimados */
export const KNOWN: Record<string, KnownPlayer> = Object.fromEntries(known.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => { const [n, c, b, r, o, p] = l.split(','); return [n!, { country: c!, born: +b!, role: r as Role, ovr: +o!, pot: +p! }]; }));
/** nick → [ano de nascimento, país], dos dados do CS2. Vale mais que a tabela à mão. */
export const BORN = births as unknown as Record<string, [number, string]>;
/** time → endereço do logo, fora do repo */
export const LOGOS = logos as Record<string, string>;
/** time → cor principal do logo */
export const COLORS = colors as Record<string, string>;
/** nick → foto de licença aberta, com o crédito que ela exige */
export const PHOTOS = photos as unknown as Record<string, { url: string; page: string; by: string; license: string; /** rosto: centro x, centro y e diâmetro, em larguras da foto */ box: [number, number, number] }>;
