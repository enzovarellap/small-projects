import { KNOWN, TEAMS } from '../data';
import type { Rng } from '../core/rng';

const REAL = new Set([...TEAMS.flatMap((t) => t.players), ...Object.keys(KNOWN)].map((n) => n.toLowerCase()));
/** true se o nick é de alguém do cenário real, sem diferenciar maiúsculas */
export const isRealNick = (n: string): boolean => REAL.has(n.toLowerCase());

const A = ['b','br','c','d','dr','f','fr','g','gr','h','j','k','kr','l','m','n','p','pr','r','s','sk','st','t','tr','v','vr','x','z','sh','zv'];
const V = ['a','e','i','o','u','a','o','y','ei','ao'];
const M = ['b','d','g','k','l','m','n','r','s','t','v','x','z','nd','rk','lt','nt','rv','ss','zk'];
const Z = ['k','n','r','s','x','z','m','l','t','rd','sk','nx','ck','ra','vo','zin','to','li','ven','dor','rix','lek','mo'];
const WORDS = ['tijolo','garoa','cuscuz','farofa','trovao','bigorna','sabugo','panela','faisca','gaveta','cometa','pipoca','jabuti','tucano','marola','zumbido','granizo','foguete','lasca','chinelo','pinhao','serrote','brasa','calango','jacare','tornado','quilate','pixote','parafuso','neblina','lampiao','cascalho',
  'lantern','gravel','mosaic','pepper','copper','harbor','tundra','marble','signal','walnut','static','orbit','ember','falcate','drizzle','paprika','kettle','origami','mirth','quartz','biscuit','hollow','velvet','rascal','thimble','cinder','bramble','pocket','zipper','noodle','comet','glacier','tango','mango','pretzel','waffle','sparrow','lotus','cactus','maple'];
const LEET: Record<string, string> = { a: '4', e: '3', i: '1', o: '0', s: '5' };

/** Nick inventado. Nunca igual ao de um jogador real dos dados. */
export function inventNick(rng: Rng): string {
  for (;;) {
    let n = rng.chance(0.3) ? rng.pick(WORDS) : rng.pick(A) + rng.pick(V) + (rng.chance(0.55) ? rng.pick(M) + rng.pick(V) : '') + rng.pick(Z);
    const style = rng.next();
    if (style < 0.16) { const i = [...n].findIndex((c) => LEET[c]); if (i >= 0) n = n.slice(0, i) + LEET[n[i]!]! + n.slice(i + 1); }
    else if (style < 0.42) n = n[0]!.toUpperCase() + n.slice(1);
    else if (style < 0.5) n = n.toUpperCase();
    else if (style < 0.58) n = n.slice(0, -1) + n.at(-1)!.toUpperCase();
    else if (style < 0.66) n += rng.pick(['-', 'zz', 'y', 'o', 'ie', '1', '7']);
    if (n.length >= 3 && n.length <= 11 && !isRealNick(n)) return n;
  }
}
