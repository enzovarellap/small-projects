import { useState } from 'react';
import type { Pos, World } from '../core/types';
import { autoDepth, ovrAt } from '../players';
import { STARTERS } from '../program';
import { canPlay, packs, POS_NAME, rateTeam, spots, swapSpot, type Unit } from './field';
import { Button, cls, DevMark, Ovr } from './kit';
import { openSheet } from './nav';
import { act } from './store';
import { Dot, roster } from './Team';
const UNITS: Record<Unit, readonly Pos[]> = { off: ['QB', 'HB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT'], def: ['LE', 'DT', 'RE', 'LOLB', 'MLB', 'ROLB', 'CB', 'FS', 'SS'], st: ['K', 'P'] };
/** Every position in order. Tap one player, then another at the same spot, and they trade places. */
export function DepthChart({ w, id }: { w: World; id: number }) {
  const mine = id === w.userTeam, t = w.teams[id]!, [unit, setUnit] = useState<Unit>('off'), [sel, setSel] = useState<{ pos: Pos; id: number } | null>(null), [all, setAll] = useState(false);
  // who already starts on the field, so a swap never puts one man in two spots
  const where = new Map([...spots(w, id, packs(w, id, 'off')[0]!.places), ...spots(w, id, packs(w, id, 'def')[0]!.places)].filter((s) => s.p).map((s) => [s.p!.id, s.pos] as const));
  const tap = (pos: Pos, pid: number) => {
    if (!mine) { openSheet('player', pid); return; } if (!sel || sel.pos !== pos) { setSel({ pos, id: pid }); return; } if (sel.id === pid) { setSel(null); return; }
    const d = t.depth[pos], [up, down] = d.indexOf(sel.id) < d.indexOf(pid) ? [sel.id, pid] : [pid, sel.id];
    act((W) => { swapSpot(W, W.userTeam, pos, up, down, where.get(down)); W.teams[W.userTeam]!.autoDepth = false; rateTeam(W); }, `${w.players[down]!.last} moves ahead of ${w.players[up]!.last}`); setSel(null);
  };
  const s = sel ? w.players[sel.id] : null;
  return <div><div className="mb-3 flex flex-wrap items-center gap-2"><div className="grid flex-1 basis-60 grid-cols-3 overflow-hidden rounded-md bg-raised" role="group" aria-label="Unit">{([['off', 'Offense'], ['def', 'Defense'], ['st', 'Kicking']] as const).map(([k, l]) => <button key={k} aria-pressed={unit === k} onClick={() => { setUnit(k); setSel(null); }} className={`min-h-11 px-1 ${unit === k ? 'bg-ink font-semibold text-bg' : 'text-dim'}`}>{l}</button>)}</div>{mine ? <Button pressed={t.autoDepth} onClick={() => act((W) => { const x = W.teams[W.userTeam]!; x.autoDepth = !x.autoDepth; if (x.autoDepth) { x.depth = autoDepth(roster(W, x.id).filter((p) => !p.injury)); rateTeam(W); } }, t.autoDepth ? 'You set the depth chart now' : 'Best order set')}>Auto depth</Button> : null}</div>
    {mine ? <p className="mb-3 min-h-11 content-center text-sm text-dim" aria-live="polite">{s ? <span className="flex flex-wrap items-center gap-x-3"><span><b className="text-ink">{s.last}</b> picked. Tap who he trades places with.</span><button className="min-h-11 underline underline-offset-4" onClick={() => openSheet('player', s.id)}>Open his card</button><button className="min-h-11 underline underline-offset-4" onClick={() => setSel(null)}>Cancel</button></span> : 'Left plays first. Tap two players at a position to trade their places.'}</p> : null}
    <ol className="grid grid-cols-[minmax(0,1fr)] gap-3">{UNITS[unit].map((pos) => { const n = STARTERS[pos], ids = t.depth[pos].filter((i) => w.players[i]?.teamId === id), show = ids.filter((i, k) => k < n || w.players[i]!.pos === pos).concat(ids.filter((i, k) => k >= n && w.players[i]!.pos !== pos)).slice(0, all ? 12 : n + 3);
      return <li key={pos}><h2 className="mb-1 flex items-baseline gap-2"><span className="head text-2xl">{pos}</span><span className="text-sm text-dim">{POS_NAME[pos]}{n > 1 ? `, ${n} start` : ''}</span></h2><ol className="scroll-x -mx-3 flex gap-1.5 px-3 pb-1 md:mx-0 md:px-0">{show.map((pid) => { const p = w.players[pid]!, k = ids.indexOf(pid), on = sel?.pos === pos && sel.id === pid, v = Math.round(ovrAt(p, pos)), at = where.get(pid);
        return <li key={pid} className="shrink-0"><button aria-pressed={on} aria-label={`${pos} number ${k + 1}: ${p.first} ${p.last}, ${v} overall`} onClick={() => tap(pos, pid)} className={`grid h-full w-[8.4rem] content-start gap-1 rounded-md border-t-4 bg-panel p-2 text-left outline-ink hover:bg-raised aria-pressed:outline-3 ${k < n ? 'border-[var(--team)]' : 'border-line'} ${canPlay(p) ? '' : 'opacity-55'}`}><span className="flex items-center justify-between"><span className="num text-xs text-dim">{k < n ? 'Starter' : `No. ${k + 1}`}</span><DevMark d={p.dev} short size={18} /></span><span className="flex items-center gap-2"><Ovr v={v} size="text-2xl" /><span className="min-w-0"><span className="block truncate font-semibold leading-tight">{p.last}</span><span className="block text-xs text-dim">{cls(p)}{p.pos !== pos ? `, ${p.pos}` : ''}</span></span></span><span className="min-h-4 truncate text-xs text-dim">{p.injury ? <Dot p={p} /> : p.wantsRedshirt ? 'Redshirting' : at && at !== pos ? `Starts at ${at}` : p.health < 60 ? `${Math.round(p.health)}% health` : <Dot p={p} />}</span></button></li>; })}</ol></li>; })}</ol>
    <div className="mt-3"><Button onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'Show everyone'}</Button></div></div>;
}
