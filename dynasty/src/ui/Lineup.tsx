import { useState } from 'react';
import type { Pos, World } from '../core/types';
import { autoDepth, ovrAt, teamRatings } from '../players';
import { Button, cls, Legend, Ovr, Panel, PlayerLink, Select, tier } from './kit';
import { canPlay, groups, packs, POS_NAME, spots, swapSpot, type Spot, type Unit } from './field';
import { openSheet } from './nav';
import { act } from './store';
import { Dot, roster } from './Team';
/** Real turf where it is not green: Boise State, Coastal Carolina, Eastern Michigan. */
const TURF: Record<number, string> = { 13: '#1148b8', 22: '#0b7f86', 28: '#5b6067' };
function Field({ id, list, sel, unit, pick }: { id: number; list: Spot[]; sel: string; unit: Unit; pick: (s: Spot) => void }) {
  const line = unit === 'def' ? 96 : 3;
  return <div className="relative -mx-3 h-[25.5rem] overflow-hidden [container-type:inline-size] md:mx-0 md:h-[32rem] md:rounded-lg" style={{ background: `repeating-linear-gradient(180deg, transparent 0 12.5%, rgb(0 0 0 / .1) 12.5% 25%), ${TURF[id] ?? '#21703f'}` }}>
    <svg aria-hidden className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d={`M0 ${i * 12.5 + 3}H100`} stroke="#fff" strokeOpacity=".3" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}<path d={`M0 ${line}H100`} stroke="#4aa3ff" strokeWidth="3" vectorEffect="non-scaling-stroke" /></svg>
    {list.map((s) => { const key = s.pos + s.n; return <button key={key} aria-pressed={sel === key} aria-label={`${POS_NAME[s.pos]}: ${s.p ? `${s.p.first} ${s.p.last}, ${s.v} overall` : 'nobody'}`} onClick={() => pick(s)} className="absolute grid -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[4px] text-center shadow-[0_3px_0_rgb(0_0_0/.35)] outline-white transition-[left,top] duration-200 aria-pressed:z-10 aria-pressed:outline-3 motion-reduce:transition-none" style={{ left: `${s.x}%`, top: `${s.y}%`, width: 'clamp(2.85rem, 12.3cqw, 6rem)' }}>
      <span className="head num flex items-center justify-center gap-[.15em] pb-[.06em] pt-[.14em] text-[clamp(1.45rem,7cqw,2.5rem)] text-[#101114]" style={{ background: s.p ? tier(s.v)[1] : '#8f95a3' }}>{s.p ? s.v : '–'}</span>
      <span className="bg-[#101114] px-0.5 pb-0.5 pt-px leading-tight text-white"><span className="block text-[11px] font-semibold text-[#c9cdd6] md:text-xs">{s.pos}</span><span className="block truncate text-[11px] font-medium md:text-sm">{s.p?.last ?? 'Empty'}</span></span></button>; })}</div>;
}
export function Lineup({ w, id }: { w: World; id: number }) {
  const mine = id === w.userTeam, t = w.teams[id]!; const [unit, setUnit] = useState<Unit>('off'), [pk, setPk] = useState(''), [sel, setSel] = useState('QB0');
  const ps = packs(w, id, unit), pack = ps.find((x) => x.key === pk) ?? ps[0]!, list = spots(w, id, pack.places); const spot = list.find((s) => s.pos + s.n === sel) ?? list[0]!;
  const g = groups(w, id), G = (unit === 'off' ? [['Quarterback', g.QB], ['Backs', g.Backs], ['Receivers', g.Receivers], ['O line', g.Blocking]] : unit === 'def' ? [['D line', g.Rush], ['Linebackers', g.Linebackers], ['Secondary', g.Secondary]] : []) as [string, number][];
  const low = list.filter((s) => s.p).sort((a, b) => a.v - b.v)[0];
  return <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr]"><div className="min-w-0"><div className="mb-3 flex flex-wrap items-center gap-2"><div className="grid flex-1 basis-full grid-cols-3 overflow-hidden sm:basis-72 rounded-md bg-raised" role="group" aria-label="Unit">{([['off', 'Offense', t.off], ['def', 'Defense', t.def], ['st', 'Kicking', null]] as const).map(([k, l, v]) => <button key={k} aria-pressed={unit === k} onClick={() => { setUnit(k); setPk(''); setSel(k === 'off' ? 'QB0' : k === 'def' ? 'MLB0' : 'K0'); }} className={`flex min-h-11 items-center justify-center gap-1.5 px-1 ${unit === k ? 'bg-ink font-semibold text-bg' : 'text-dim'}`}>{l}{v ? <Ovr v={v} size="text-lg" /> : null}</button>)}</div>
      {ps.length > 1 ? <Select label="Personnel" value={pack.key} onChange={setPk}>{ps.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</Select> : null}</div>
    <Field id={id} list={list} sel={spot.pos + spot.n} unit={unit} pick={(s) => { setSel(s.pos + s.n); if (!mine && s.p) openSheet('player', s.p.id); }} />
    <div className="mt-3 grid gap-2">{G.length ? <ul className="flex flex-wrap gap-x-4 gap-y-2">{G.map(([l, v]) => <li key={l} className="flex items-center gap-1.5 text-sm"><Ovr v={v} size="text-lg" />{l}</li>)}</ul> : null}<Legend /></div></div>
    {mine ? <Spotlight key={spot.pos} w={w} spot={spot} low={low && low !== spot && unit !== 'st' ? low : null} goLow={() => low && setSel(low.pos + low.n)} /> : <p className="text-sm text-dim">Tap a player to see his card.</p>}</div>;
}
/** The chart behind one spot: who is next, and a tap to start him. */
function Spotlight({ w, spot, low, goLow }: { w: World; spot: Spot; low: Spot | null; goLow: () => void }) {
  const t = w.teams[w.userTeam]!, pos: Pos = spot.pos, ids = t.depth[pos].filter((i) => w.players[i]?.teamId === t.id), rest = roster(w, t.id).filter((p) => !ids.includes(p.id)).sort((a, b) => ovrAt(b, pos) - ovrAt(a, pos)); const [all, setAll] = useState(false);
  const where = new Map([...packs(w, t.id, 'off')[0]!.places.length ? [...spots(w, t.id, packs(w, t.id, 'off')[0]!.places), ...spots(w, t.id, packs(w, t.id, 'def')[0]!.places)] : []].filter((s) => s.p).map((s) => [s.p!.id, s.pos] as const));
  const rate = (W: World) => { const x = W.teams[W.userTeam]!; Object.assign(x, teamRatings(roster(W, x.id), x.depth)); };
  const start = (id: number) => act((W) => { swapSpot(W, W.userTeam, pos, spot.p?.id ?? 0, id, where.get(id)); W.teams[W.userTeam]!.autoDepth = false; rate(W); }, `${w.players[id]!.last} starts at ${pos}`);
  const order = [...ids].sort((a, b) => Number(b === spot.p?.id) - Number(a === spot.p?.id)), show = all ? order : order.slice(0, 7);
  return <Panel title={POS_NAME[pos]} right={<Button small pressed={t.autoDepth} onClick={() => act((W) => { const x = W.teams[W.userTeam]!; x.autoDepth = !x.autoDepth; if (x.autoDepth) { x.depth = autoDepth(roster(W, x.id).filter((p) => !p.injury)); rate(W); } }, t.autoDepth ? 'You set the lineup now' : 'Best lineup set')}>Auto lineup</Button>} flush>
    {low ? <button onClick={goLow} className="flex w-full items-center gap-2 border-t border-line px-3 py-2 text-left text-sm text-dim hover:text-ink">Weakest spot: {low.pos} <Ovr v={low.v} /> {low.p!.last}</button> : null}
    <ol>{show.map((id) => { const p = w.players[id]!, on = id === spot.p?.id, at = where.get(id); return <li key={id} className={`flex items-center gap-2.5 border-t border-line px-3 py-2 ${on ? 'bg-raised' : ''}`}><Ovr v={ovrAt(p, pos)} size="text-2xl" /><span className="min-w-0 flex-1"><PlayerLink p={p} /><span className="num block text-xs text-faint">{p.pos}, {cls(p)}{at && !on ? `, starts at ${at}` : ''}{p.health < 60 ? `, ${Math.round(p.health)}% health` : ''} <Dot p={p} /></span></span>{on ? <span className="text-sm font-semibold">Starter</span> : <Button small disabled={!canPlay(p)} label={`Start ${p.first} ${p.last} at ${pos}`} onClick={() => start(id)}>Start</Button>}</li>; })}</ol>
    <div className="grid gap-2 border-t border-line p-3">{order.length > 7 ? <Button small kind="ghost" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${order.length}`}</Button> : null}<Select label="Start someone from another position" value="" onChange={(v) => start(+v)}><option value="">Start someone from another position</option>{rest.filter(canPlay).slice(0, 40).map((p) => <option key={p.id} value={p.id}>{Math.round(ovrAt(p, pos))} here: {p.pos} {p.first} {p.last}</option>)}</Select></div></Panel>;
}
