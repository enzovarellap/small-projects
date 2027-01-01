import type { Game, World } from '../core/types';
import { kindName } from './fmt';
import { BigLogo, duo, type Tone } from './kit';
import { team } from '../data/teams';
import { openSheet } from './nav';
/** Broadcast score strip: each school on its own color, score on black. */
export function GameCard({ w, g, wide }: { w: World; g: Game; wide?: boolean }) {
  const d = duo(g.away, g.home), k = kindName(g);
  const row = (id: number, pts: number, other: number, home: boolean, c: Tone) => {
    const t = w.teams[id]!, win = g.played && pts > other, rk = g.seeds ? g.seeds[home ? 0 : 1] : g.ranks ? g.ranks[home ? 0 : 1] : t.rank;
    return <div className={`flex items-stretch ${wide ? 'min-h-14' : 'min-h-11'}`} style={{ background: c.bg, color: c.ink }}><span className="flex min-w-0 flex-1 items-center gap-2 px-2.5"><BigLogo id={id} size={wide ? 38 : 28} on={c.bg} />{rk ? <span className="num text-sm">{rk}</span> : null}<span className={`truncate ${win || !g.played ? 'font-semibold' : ''}`}>{team(id).name}</span>{home && !g.neutral ? <span className="text-xs">home</span> : null}</span>{g.played ? <span className={`head num grid w-14 place-items-center ${wide ? 'text-4xl' : 'text-3xl'} ${win ? 'bg-white text-[#101114]' : 'bg-[#101114] text-white'}`}>{pts}</span> : <span className="num grid w-14 place-items-center text-sm">{t.w}-{t.l}</span>}</div>;
  };
  return <button onClick={() => openSheet('game', g.id)} className="block w-full overflow-hidden rounded-lg bg-panel text-left transition active:scale-[.99]"><div className="flex min-h-7 items-center justify-between gap-2 px-2.5 text-xs text-dim"><span className="truncate">{k}</span><span className="shrink-0">{g.played ? `Final${g.ot ? (g.ot > 1 ? ` ${g.ot}OT` : ' OT') : ''}` : g.neutral ? 'Neutral site' : ''}</span></div>{row(g.away, g.as, g.hs, false, d[0])}{row(g.home, g.hs, g.as, true, d[1])}</button>;
}
