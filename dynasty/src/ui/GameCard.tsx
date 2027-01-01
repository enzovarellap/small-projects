import type { Game, World } from '../core/types';
import { kindName } from './fmt';
import { Logo } from './kit';
import { team } from '../data/teams';
import { openSheet } from './nav';
export function GameCard({ w, g, wide }: { w: World; g: Game; wide?: boolean }) {
  const row = (id: number, pts: number, other: number, home: boolean) => {
    const t = w.teams[id]!; const win = g.played && pts > other;
    return <div className={`flex items-center gap-2 ${g.played && !win ? 'text-dim' : ''}`}><Logo id={id} size={wide ? 34 : 24} /><span className="min-w-0 flex-1 truncate"><span className="num mr-1 text-xs text-dim">{g.seeds ? g.seeds[home ? 0 : 1] : g.ranks ? g.ranks[home ? 0 : 1] : t.rank}</span><span className={win ? 'font-semibold' : ''}>{team(id).name}</span>{home && !g.neutral ? <span className="ml-1 text-xs text-faint">home</span> : null}</span>{g.played ? <span className={`head num ${wide ? 'text-3xl' : 'text-xl'}`}>{pts}</span> : <span className="num text-xs text-dim">{t.w}-{t.l}</span>}</div>;
  };
  const k = kindName(g);
  return <button onClick={() => openSheet('game', g.id)} className="block w-full rounded-lg border border-line bg-panel p-3 text-left hover:border-faint"><div className="mb-1.5 flex justify-between gap-2 text-xs text-faint"><span className="truncate">{k}</span><span className="shrink-0">{g.played ? `Final${g.ot ? (g.ot > 1 ? ` ${g.ot}OT` : ' OT') : ''}` : g.neutral ? 'Neutral site' : ''}</span></div><div className="grid gap-1.5">{row(g.away, g.as, g.hs, false)}{row(g.home, g.hs, g.as, true)}</div></button>;
}
