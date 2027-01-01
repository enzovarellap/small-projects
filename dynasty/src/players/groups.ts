import { ATTRS, POSITIONS, type Attr, type Attrs, type Pos } from '../core/types';
/** base = value of a 70 overall player, slope = points gained per overall point, w = weight in the overall. */
export interface Key { attr: Attr; base: number; slope: number; w: number; max: number }
export interface Group { name: string; attrs: Attr[]; physical: boolean }

/** group: attr base slope weight, ... ("*" marks physical groups, which cost more to train) */
const OL = (pb: number, rb: number) => `Pass Protection: pbk 72 1 ${pb}|Run Blocking: rbk 72 1 ${rb}|*Strength: str 78 .7 4|*Movement: spd 56 .35 1, acc 62 .45 1, agi 56 .5 2|IQ: awr 66 1.1 4|*Durability: sta 78 .4 1, tgh 78 .4 1`;
const EDGE = 'Pass Rush: pmv 70 1.05 6|Run Defense: bsh 69 1.05 5|Tackling: tak 71 .9 4|*Burst: spd 77 .4 3, acc 80 .45 3, agi 68 .5 1|IQ: awr 64 1.1 2, prc 65 1.1 3|*Power: str 74 .7 3, sta 78 .4 1, tgh 78 .4 1';
const OLB = 'Pass Rush: pmv 62 .9 3, bsh 65 1 4|Coverage: zcv 62 1 3, mcv 57 .9 2|Tackling: tak 74 .9 5|*Speed: spd 80 .4 3, acc 82 .4 2, agi 74 .5 1|IQ: awr 65 1.1 2, prc 67 1.1 4|*Power: str 67 .6 2, sta 82 .4 1, tgh 79 .4 1';
const SAF = (z: number, t: number) => `Zone Coverage: zcv 69 1.05 ${z}|Man Coverage: mcv 64 1 3, prs 58 .8 1|Tackling: tak 65 .9 ${t}, bsh 48 .7 1|*Speed: spd 86 .35 4, acc 87 .35 2, agi 82 .4 1|IQ: awr 65 1.1 2, prc 68 1.1 5|Ball Skills: cth 60 .7 1, sta 84 .35 1, tgh 77 .4 1, str 56 .5 1`;
const SRC: Record<Pos, string> = {
  QB: 'Arm Power: thp 84 .55 4, dac 68 1.1 4|Short Accuracy: sac 73 1 6|Intermediate: mac 69 1.1 6|Pocket Presence: tup 67 1.1 4|IQ: awr 65 1.2 6|*Mobility: spd 76 .3 1, acc 79 .3 1, agi 75 .3 1, elu 62 .4 1, bcv 58 .5 1, btk 52 .3 1, car 62 .5 1, str 58 .2 1, sta 84 .3 1, tgh 82 .3 1',
  HB: 'Vision: bcv 73 1 5, awr 64 1.1 2|Power: btk 71 1 5, str 66 .5 2|Elusiveness: elu 74 .9 5, agi 82 .5 2|*Speed: spd 86 .4 4, acc 87 .4 3|Ball Security: car 74 .8 3, sta 81 .4 1, tgh 80 .4 1|Third Down: cth 60 .8 2, rte 50 .8 1, rls 40 .5 1, pbk 46 .7 1, rbk 42 .5 1',
  FB: 'Lead Block: rbk 65 1 6|Pass Block: pbk 62 1 4|Power: btk 66 .7 2, str 74 .5 3|*Speed: spd 74 .4 1, acc 77 .4 1, agi 68 .4 1, elu 50 .5 1|IQ: awr 66 1 3, bcv 58 .7 1|Hands: cth 58 .7 2, rte 46 .7 1, rls 40 .5 1, car 72 .6 1, sta 78 .4 1, tgh 82 .4 1',
  WR: 'Hands: cth 75 .9 6|Route Running: rte 70 1.1 6|Release: rls 69 1.1 4, str 56 .5 1|*Speed: spd 88 .35 5, acc 89 .35 3|After Catch: agi 84 .45 2, elu 72 .8 2, btk 54 .7 1, bcv 62 .7 1, car 64 .6 1|IQ: awr 65 1.1 3, rbk 48 .6 1, pbk 30 .3 1, sta 83 .4 1, tgh 77 .4 1',
  TE: 'Hands: cth 70 1 5|Route Running: rte 62 1.1 5, rls 56 1 2|Run Blocking: rbk 62 .9 4|Pass Blocking: pbk 59 .8 2, str 70 .6 2|*Athleticism: spd 78 .4 3, acc 80 .4 2, agi 72 .5 1, elu 54 .6 1, btk 60 .7 1, bcv 56 .6 1|IQ: awr 65 1.1 4, car 64 .5 1, sta 79 .4 1, tgh 79 .4 1',
  LT: OL(8, 6), LG: OL(6, 7), C: OL(6, 7), RG: OL(6, 7), RT: OL(7, 7),
  LE: EDGE, RE: EDGE,
  DT: 'Pass Rush: pmv 66 1.05 5|Run Defense: bsh 72 1 7|Tackling: tak 71 .9 4|*Burst: spd 63 .4 1, acc 71 .45 2, agi 58 .5 1|IQ: awr 64 1.1 2, prc 64 1.1 3|*Power: str 82 .65 5, sta 74 .4 1, tgh 79 .4 1',
  LOLB: OLB, ROLB: OLB,
  MLB: 'Run Defense: bsh 67 1 4, pmv 52 .7 1|Coverage: zcv 62 1 4, mcv 54 .9 1|Tackling: tak 76 .9 6|*Speed: spd 78 .4 3, acc 81 .4 2, agi 72 .5 1|IQ: awr 66 1.1 3, prc 69 1.1 5|*Power: str 70 .6 2, sta 83 .4 1, tgh 80 .4 1',
  CB: 'Man Coverage: mcv 71 1.05 6|Zone Coverage: zcv 69 1.05 5|Press: prs 66 1.05 3, str 52 .5 1|*Speed: spd 89 .35 5, acc 90 .35 3, agi 86 .4 2|IQ: awr 64 1.1 3, prc 65 1.1 3|Ball Skills: cth 62 .7 1, tak 54 .8 2, bsh 42 .6 1, sta 85 .35 1, tgh 76 .4 1',
  FS: SAF(7, 3), SS: SAF(6, 5),
  K: 'Leg: kpw 79 .75 5|Accuracy: kac 75 .9 6|IQ: awr 62 1 1|*Strength: str 50 .2 1|*Athleticism: spd 66 .2 1, acc 68 .2 1|*Durability: sta 74 .3 1, tgh 72 .3 1',
  P: 'Leg: kpw 80 .75 6|Accuracy: kac 73 .9 5|IQ: awr 62 1 1|*Strength: str 52 .2 1|*Athleticism: spd 68 .2 1, acc 70 .2 1|*Durability: sta 74 .3 1, tgh 72 .3 1',
};
/** Hard ceilings so nobody runs like another position. */
const SPEED_MAX: Record<Pos, number> = { QB: 94, HB: 98, FB: 86, WR: 99, TE: 92, LT: 76, LG: 72, C: 72, RG: 72, RT: 75, LE: 90, RE: 90, DT: 80, LOLB: 93, MLB: 91, ROLB: 93, CB: 99, FS: 97, SS: 96, K: 78, P: 80 };

export const GROUPS = {} as Record<Pos, Group[]>;
export const KEYS = {} as Record<Pos, Key[]>;
export const KEY_OF = {} as Record<Pos, Partial<Record<Attr, Key>>>;
/** overall points gained when a group rises by one point */ export const GROUP_SHARE = {} as Record<Pos, number[]>;
const DEN = {} as Record<Pos, number>;
for (const pos of POSITIONS) {
  const keys: Key[] = [];
  GROUPS[pos] = SRC[pos].split('|').map((g) => {
    const [n, list] = g.split(': ') as [string, string];
    const attrs = list.split(', ').map((a) => {
      const [attr, base, slope, w] = a.split(' ') as [Attr, string, string, string];
      keys.push({ attr, base: +base, slope: +slope, w: +w, max: attr === 'spd' ? SPEED_MAX[pos] : attr === 'acc' ? Math.min(99, SPEED_MAX[pos] + 4) : 99 });
      return attr;
    });
    return { name: n.replace('*', ''), attrs, physical: n.startsWith('*') };
  });
  KEYS[pos] = keys;
  KEY_OF[pos] = Object.fromEntries(keys.map((k) => [k.attr, k]));
  DEN[pos] = keys.reduce((s, k) => s + k.w * k.slope, 0);
  GROUP_SHARE[pos] = GROUPS[pos].map((g) => g.attrs.reduce((s, a) => { const k = KEY_OF[pos][a]!; return s + k.w * k.slope; }, 0) / DEN[pos]);
}
export function rawOvr(pos: Pos, attrs: Attrs): number {
  let s = 0; for (const k of KEYS[pos]) s += k.w * (attrs[k.attr] - k.base);
  return 70 + s / DEN[pos];
}
export const computeOvr = (pos: Pos, attrs: Attrs): number => Math.max(20, Math.min(99, Math.round(rawOvr(pos, attrs))));
export const emptyAttrs = (): Attrs => Object.fromEntries(ATTRS.map((a) => [a, 25])) as Attrs;

/** name, weight, height in inches, weight in pounds, attribute offsets */
export interface Archetype { name: string; w: number; ht: number; wt: number; mod: [Attr, number][] }
const A: Record<string, string> = {
  QB: 'Pocket Passer/4/76/220/spd -10,acc -9,agi -9,elu -12,thp 3,sac 2,mac 3,tup 4|Dual Threat/3/73/208/spd 9,acc 8,agi 9,elu 14,bcv 10,btk 6,mac -3,tup -2|Backfield Creator/2/74/212/spd 4,acc 4,agi 6,elu 9,sac 1,dac -2|Pure Runner/1/72/212/spd 13,acc 11,agi 10,elu 18,btk 16,bcv 16,sac -5,mac -7,dac -5',
  HB: 'Elusive Bruiser/3/70/210/elu 2,btk 3|Contact Seeker/2/71/224/btk 10,str 9,spd -3,elu -9,agi -5|East West Playmaker/3/69/195/elu 8,agi 5,spd 3,btk -9,str -7|Backfield Threat/2/70/200/cth 12,rte 12,rls 8,btk -4',
  FB: 'Blocking/3/72/245/rbk 4,pbk 3,cth -7,rte -6|Utility/1/72/238/cth 10,rte 10,spd 4,rbk -4',
  WR: 'Speedster/3/71/184/spd 4,acc 4,rte -3,btk -5,cth -2|Elusive Route Runner/3/71/188/rte 5,elu 6,agi 4,str -6|Physical Route Runner/2/74/208/rls 6,str 9,btk 7,spd -3,rbk 8|Contested Specialist/2/76/214/cth 6,str 10,spd -4,agi -7,rbk 9',
  TE: 'Vertical Threat/3/77/238/spd 5,acc 4,cth 4,rte 4,rbk -9,pbk -8|Pure Blocker/2/77/258/rbk 12,pbk 11,str 7,spd -7,rte -12,cth -8|Possession/3/77/246/cth 3,rte 2',
  OL: 'Pass Protector/3/77/306/pbk 5,agi 4,rbk -5|Raw Strength/3/76/322/str 7,rbk 4,pbk -4,agi -5|Agile/2/76/302/agi 8,spd 4,acc 4,str -6|Well Rounded/2/77/312/awr 2',
  DL: 'Speed Rusher/3/76/250/pmv 6,spd 4,acc 4,bsh -6,str -6|Power Rusher/3/76/270/str 7,pmv 2,spd -3|Edge Setter/2/76/274/bsh 7,tak 4,pmv -7,spd -2',
  DT: 'Gap Specialist/3/75/318/bsh 6,str 6,pmv -8,spd -4|Speed Rusher/2/75/286/pmv 7,spd 6,acc 5,bsh -5,str -5|Power Rusher/3/75/304/pmv 3,str 4',
  LB: 'Lurker/3/74/226/zcv 8,mcv 6,spd 2,bsh -6,str -4|Signal Caller/2/73/232/prc 5,awr 4,spd -2|Thumper/3/74/242/tak 5,bsh 6,str 7,zcv -9,mcv -8,spd -3',
  CB: 'Boundary/3/73/194/mcv 3,prs 6,str 5|Bump and Run/2/72/190/prs 8,mcv 3,zcv -6|Field/3/71/184/spd 2,zcv 4,prs -6|Zone/2/72/190/zcv 7,mcv -7,prc 3',
  S: 'Hybrid/3/72/200/mcv 5,zcv -1|Box Specialist/2/73/214/tak 8,bsh 9,str 9,spd -3,mcv -5|Coverage Specialist/3/73/196/zcv 4,spd 2,cth 5,tak -7',
  K: 'Accurate/1/72/190/kac 4,kpw -5|Power/1/73/202/kpw 5,kac -4',
};
const key = (p: Pos) => (p === 'LT' || p === 'LG' || p === 'C' || p === 'RG' || p === 'RT' ? 'OL' : p === 'LE' || p === 'RE' ? 'DL' : p.endsWith('LB') ? 'LB' : p === 'FS' || p === 'SS' ? 'S' : p === 'P' ? 'K' : p);
const PARSED: Record<string, Archetype[]> = Object.fromEntries(Object.entries(A).map(([k, v]) => [k, v.split('|').map((l) => {
  const [name, w, ht, wt, m] = l.split('/') as [string, string, string, string, string];
  return { name, w: +w, ht: +ht, wt: +wt, mod: m.split(',').map((x) => { const [a, d] = x.split(' ') as [Attr, string]; return [a, +d] as [Attr, number]; }) };
})]));
export const archetypesFor = (pos: Pos): Archetype[] => PARSED[key(pos)]!;
