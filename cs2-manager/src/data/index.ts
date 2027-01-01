import type { CalendarEvent, MapData, MapId, Role } from '../core/types';
import calendar from './calendar.json';
import teams from './teams.json';
import known from './known.csv?raw';
import mirage from './maps/de_mirage.json'; import inferno from './maps/de_inferno.json'; import nuke from './maps/de_nuke.json'; import dust2 from './maps/de_dust2.json';
import ancient from './maps/de_ancient.json'; import anubis from './maps/de_anubis.json'; import cache from './maps/de_cache.json'; import overpass from './maps/de_overpass.json';
export const MAPS = { de_mirage: mirage, de_inferno: inferno, de_nuke: nuke, de_dust2: dust2, de_ancient: ancient, de_anubis: anubis, de_cache: cache, de_overpass: overpass } as unknown as Record<MapId, MapData>;
export const MAP_NAME: Record<MapId, string> = { de_mirage: 'Mirage', de_inferno: 'Inferno', de_nuke: 'Nuke', de_dust2: 'Dust II', de_ancient: 'Ancient', de_anubis: 'Anubis', de_cache: 'Cache', de_overpass: 'Overpass' };
export const CALENDAR = calendar as CalendarEvent[];
export interface TeamSeed { name: string; tag: string; region: 'europe' | 'americas' | 'asia'; vrs: number; hltv: number; rank: number; players: string[] }
export const TEAMS = teams as TeamSeed[];
export interface KnownPlayer { country: string; born: number; role: Role; ovr: number; pot: number }
/** nick exato → dados à mão; os outros são estimados */
export const KNOWN: Record<string, KnownPlayer> = Object.fromEntries(known.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => { const [n, c, b, r, o, p] = l.split(','); return [n!, { country: c!, born: +b!, role: r as Role, ovr: +o!, pot: +p! }]; }));
