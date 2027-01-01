import { ATTRS, POSITIONS, type Attr, type Attrs, type Depth, type GameInput, type Player, type Pos, type Strategy, type TeamSide, type Weather } from '../../core/types';
import { Rng } from '../../core/rng';
import { defaultStrategy } from '../index';

/** Typical builds: value at a 78 overall; attributes in KEY move one for one with overall, the rest at a third. */
const KEY: Record<Pos, Attr[]> = {
  QB: ['awr', 'thp', 'sac', 'mac', 'dac', 'tup'], HB: ['bcv', 'btk', 'elu', 'car', 'agi'], FB: ['rbk', 'pbk', 'btk', 'car'], WR: ['cth', 'rte', 'rls', 'elu'], TE: ['cth', 'rte', 'rbk', 'pbk'],
  LT: ['pbk', 'rbk', 'str', 'awr'], LG: ['pbk', 'rbk', 'str', 'awr'], C: ['pbk', 'rbk', 'str', 'awr'], RG: ['pbk', 'rbk', 'str', 'awr'], RT: ['pbk', 'rbk', 'str', 'awr'],
  LE: ['pmv', 'bsh', 'str', 'tak', 'prc'], RE: ['pmv', 'bsh', 'str', 'tak', 'prc'], DT: ['pmv', 'bsh', 'str', 'tak', 'prc'], LOLB: ['tak', 'prc', 'bsh', 'zcv', 'mcv', 'pmv'], MLB: ['tak', 'prc', 'bsh', 'zcv', 'mcv', 'awr'], ROLB: ['tak', 'prc', 'bsh', 'zcv', 'mcv', 'pmv'],
  CB: ['mcv', 'zcv', 'prs', 'prc', 'awr'], FS: ['mcv', 'zcv', 'prc', 'tak', 'awr'], SS: ['mcv', 'zcv', 'prc', 'tak', 'awr'], K: ['kpw', 'kac'], P: ['kpw', 'kac'],
};
const BODY: Record<Pos, Partial<Attrs>> = {
  QB: { spd: 78, acc: 80, agi: 78, elu: 64, str: 60, car: 62 }, HB: { spd: 88, acc: 89, str: 68, cth: 62, rte: 56, rls: 50, pbk: 50 }, FB: { spd: 76, str: 74, bcv: 64, cth: 60, rte: 50 }, WR: { spd: 90, acc: 90, agi: 87, btk: 62, car: 68, bcv: 66 }, TE: { spd: 80, acc: 80, elu: 62, btk: 68, str: 72, car: 66, rls: 62, bcv: 60 },
  LT: { spd: 60, acc: 66 }, LG: { spd: 58, acc: 64 }, C: { spd: 58, acc: 64 }, RG: { spd: 58, acc: 64 }, RT: { spd: 60, acc: 66 },
  LE: { spd: 76, acc: 82 }, RE: { spd: 77, acc: 83 }, DT: { spd: 66, acc: 72 }, LOLB: { spd: 82, acc: 84, str: 72, zcv: 70, mcv: 66, pmv: 70, bsh: 72 }, MLB: { spd: 80, acc: 82, str: 74, zcv: 70, mcv: 64, pmv: 60 }, ROLB: { spd: 82, acc: 84, str: 72, zcv: 70, mcv: 66, pmv: 70, bsh: 72 },
  CB: { spd: 90, acc: 91, agi: 88, tak: 60, elu: 70, cth: 64, car: 55 }, FS: { spd: 88, acc: 89, tak: 70, prs: 58, cth: 60 }, SS: { spd: 86, acc: 87, prs: 60, cth: 58 }, K: {}, P: {},
};
const COUNT: Record<Pos, number> = { QB: 3, HB: 4, FB: 1, WR: 9, TE: 4, LT: 3, LG: 3, C: 3, RG: 3, RT: 3, LE: 4, RE: 4, DT: 6, LOLB: 3, MLB: 4, ROLB: 3, CB: 8, FS: 3, SS: 3, K: 1, P: 1 };
const STAMINA = new Set<Pos>(['HB', 'WR', 'CB', 'FS', 'SS', 'LOLB', 'MLB', 'ROLB']);
export function makePlayer(id: number, pos: Pos, ovr: number, rng: Rng): Player {
  const a = Object.fromEntries(ATTRS.map((k) => [k, rng.int(18, 34)])) as Attrs, d = ovr - 78;
  const put = (k: Attr, v: number) => { a[k] = Math.max(10, Math.min(99, Math.round(v))); };
  put('sta', STAMINA.has(pos) ? 86 : 76); put('tgh', 80); put('awr', 74 + d); put('agi', 70); put('spd', 65); put('acc', 68); put('str', 60);
  for (const k of Object.keys(BODY[pos]) as Attr[]) put(k, BODY[pos][k]! + d / 3 + rng.normal(0, 1.5));
  for (const k of KEY[pos]) put(k, (BODY[pos][k] ?? 78) + d + rng.normal(0, 2));
  return {
    id, first: 'Test', last: `${pos}${id}`, pos, num: 1, year: 1, redshirt: false, ht: 74, wt: 210, city: 'X', state: 'TX', lat: 30, lon: -97, stars: 3, dev: 0, archetype: '', attrs: a, ovr, levels: [], caps: [], xp: 0, sp: 0, teamId: 0,
    health: 100, injury: null, form: 0, practice: 'limited', motivations: ['playingTime', 'playingStyle', 'proPotential'], dealbreaker: null, nil: 0, nilExpected: 0, stats: {}, career: [], awards: [],
  };
}
let next = 1;
export type Over = Partial<Record<Pos, number>>;
export function makeSide(ovr: number, rng: Rng, o: { pos?: Over; strategy?: Partial<Strategy>; scheme?: Strategy['offense']; abbr?: string; teamId?: number; counts?: Over } = {}): TeamSide {
  const players: Player[] = [], depth = {} as Depth;
  for (const pos of POSITIONS) {
    depth[pos] = []; const start = pos === 'WR' ? 3 : pos === 'CB' || pos === 'DT' ? 2 : 1;
    for (let i = 0; i < (o.counts?.[pos] ?? COUNT[pos]); i++) {
      const p = makePlayer(next++, pos, (o.pos?.[pos] ?? ovr) + rng.normal(0, 2) - (i < start ? i : i + 2 - start + 2) * 1.4, rng);
      p.ovr = Math.round(p.ovr); players.push(p); depth[pos].push(p.id);
    }
  }
  return { teamId: o.teamId ?? 0, abbr: o.abbr ?? 'AAA', players, depth, strategy: { ...defaultStrategy(o.scheme ?? 'spread', '4-3'), ...o.strategy }, coachOff: 0, coachDef: 0 };
}
export const CLEAR: Weather = { kind: 'clear', temp: 65, wind: 5 };
export const input = (home: TeamSide, away: TeamSide, x: Partial<GameInput> = {}): GameInput => ({ home, away, neutral: true, homeEdge: 0, weather: CLEAR, log: false, ...x });
