import { useState } from 'react';
import type { World } from '../core/types';
import { REDSHIRT_GAMES, redshirtOf, type Redshirt } from '../players';
import { redshirtPicks, setRedshirt } from '../world';
import { Button, cls, DevMark, Ovr, Panel, PlayerLink } from './kit';
import { act } from './store';
import { roster } from './Team';
export const RS: Record<Redshirt, { l: string; c: string; why: string }> = {
  plan: { l: 'Redshirting', c: 'text-good', why: 'He stops playing after four games and keeps the year.' },
  auto: { l: 'On track', c: 'text-info', why: 'A freshman who plays four games or fewer keeps the year by himself.' },
  open: { l: 'Can redshirt', c: 'text-dim', why: 'He still has his redshirt. Turn it on and he sits after four games.' },
  burned: { l: 'Too many games', c: 'text-warn', why: 'He played five or more, so this season counts.' },
  used: { l: 'Used', c: 'text-faint', why: 'One redshirt per career, and he had his.' },
};
/** Four boxes, one per game he may play. The fifth game ends it. */
export const Games = ({ n }: { n: number }) => <span role="img" aria-label={`${n} games played of ${REDSHIRT_GAMES} allowed`} className="inline-flex items-center gap-0.5">{Array.from({ length: REDSHIRT_GAMES }, (_, i) => <i key={i} className={`h-3 w-3 rounded-[2px] ${n > REDSHIRT_GAMES ? 'bg-warn' : i < n ? 'bg-ink' : 'bg-line'}`} />)}{n > REDSHIRT_GAMES ? <span className="num ml-1 text-xs text-warn">{n}</span> : null}</span>;
export function Redshirts({ w }: { w: World }) {
  const ps = roster(w, w.userTeam), picks = redshirtPicks(w), [all, setAll] = useState(false); const by = (k: Redshirt) => ps.filter((p) => redshirtOf(p) === k).sort((a, b) => b.ovr - a.ovr), t = w.teams[w.userTeam]!, deep = (id: number, pos: string) => { const i = t.depth[pos as 'QB'].indexOf(id); return i < 0 ? 'not on the chart' : `No. ${i + 1} at ${pos}`; };
  const Group = ({ k, list, note }: { k: Redshirt; list: typeof ps; note?: string }) => list.length ? <Panel title={`${RS[k].l} (${list.length})`} flush><p className="px-3 pb-2 text-sm text-dim">{note ?? RS[k].why}</p><ul>{list.map((p) => <li key={p.id} className="flex items-center gap-3 border-t border-line px-3 py-2"><Ovr v={p.ovr} size="text-xl" /><span className="min-w-0 flex-1"><PlayerLink p={p} /><span className="num flex flex-wrap items-center gap-x-2 text-xs text-dim">{p.pos}, {cls(p)}, {deep(p.id, p.pos)} <DevMark d={p.dev} short /></span></span><Games n={p.stats.gp ?? 0} />{k === 'burned' ? null : <Button small pressed={k === 'plan'} label={`${k === 'plan' ? 'Stop redshirting' : 'Redshirt'} ${p.first} ${p.last}`} onClick={() => act((W) => setRedshirt(W, p.id, k !== 'plan'), k === 'plan' ? `${p.last} can play again` : `${p.last} will redshirt`)}>{k === 'plan' ? 'Undo' : 'Redshirt'}</Button>}</li>)}</ul></Panel> : null;
  const open = by('open');
  return <div className="grid gap-3"><Panel title="How a redshirt works"><p className="max-w-prose text-dim">A player who appears in {REDSHIRT_GAMES} games or fewer keeps the season. He trains, grows, and comes back in the same class year, so you get him for one more. Each player can do it once.</p><div className="mt-3 flex flex-wrap items-center gap-3"><Button kind="main" disabled={!picks.length} onClick={() => act((W) => { for (const p of redshirtPicks(W)) setRedshirt(W, p.id, true); }, `${picks.length} players will redshirt`)}>{picks.length ? `Redshirt ${picks.length} staff picks` : 'No staff picks left'}</Button><span className="text-sm text-dim">Freshmen outside your top two, and players hurt for the year.</span></div></Panel>
    <Group k="plan" list={by('plan')} /><Group k="auto" list={[...picks.filter((p) => p.year === 0), ...by('auto').filter((p) => !picks.includes(p))]} note="Nothing stops them from playing a fifth game. Lock the ones you want to keep." /><Group k="burned" list={by('burned').filter((p) => p.year === 0)} note="Freshmen who played five or more. This season counts." />
    {all ? <Group k="open" list={open} note="Older players who never redshirted. Useful after an injury, or behind a senior." /> : open.length ? <Button onClick={() => setAll(true)}>Show {open.length} older players who can redshirt</Button> : null}</div>;
}
