import { useEffect, useMemo, useState } from 'react';
import type { World } from '../core/types';
import { team } from '../data/teams';
import { answer, liveGame } from '../world';
import { clock, kindName, weekName } from './fmt';
import { BigLogo, duo, Logo, type Tone } from './kit';
import { calm, Stage } from './Sim';
import { act } from './store';
const when = (q: number, c: number) => (q > 4 ? 'OT' : `Q${q} ${clock(c)}`);
/** Where the ball is, in words a fan would use. */
const spot = (ytg: number, own: string, opp: string) => (Math.round(ytg) === 50 ? 'midfield' : ytg > 50 ? `${own} ${100 - Math.round(ytg)}` : `${opp} ${Math.round(ytg)}`);
function FieldBar({ ytg, dist, off, def }: { ytg: number; dist: number; off: { id: number; t: Tone }; def: { id: number; t: Tone } }) {
  const x = 100 - ytg, first = Math.min(100, x + dist);
  return <div aria-hidden className="relative h-16 overflow-hidden rounded-md bg-[#21703f]"><i className="absolute inset-y-0 left-0 grid w-[8%] place-items-center" style={{ background: off.t.bg }} /><i className="absolute inset-y-0 right-0 grid w-[8%] place-items-center" style={{ background: def.t.bg }}><Logo id={def.id} size={20} /></i>
    <div className="absolute inset-y-0 left-[8%] right-[8%]">{[10, 20, 30, 40, 50, 60, 70, 80, 90].map((n) => <i key={n} className="absolute inset-y-0 w-px bg-white/35" style={{ left: `${n}%` }} />)}<i className="absolute inset-y-0 w-1 -translate-x-1/2 bg-[#ffd446]" style={{ left: `${first}%` }} /><i className="absolute inset-y-0 w-1 -translate-x-1/2 bg-[#4aa3ff]" style={{ left: `${x}%` }} /><span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%` }}><Logo id={off.id} size={30} /></span></div></div>;
}
/** Your game, live. It stops when there is a call to make; the rest plays out as scores. */
export function GameDay({ w, finish }: { w: World; finish: () => void }) {
  const n = w.live?.answers.length ?? 0, live = useMemo(() => liveGame(w), [w.live, n]); const fast = calm();
  // a reload lands on the open question, without the plays before it
  const [at, setAt] = useState(() => (fast || n ? live?.beats.length ?? 0 : 0)), total = live?.beats.length ?? 0, caught = at >= total;
  const quit = w.live?.answers.includes(-1);
  useEffect(() => { if (caught) return; if (fast) { setAt(total); return; } const next = live!.beats[at]!, id = setTimeout(() => setAt(at + 1), at === 0 ? 700 : next.did ? 300 : quit ? 260 : 900); return () => clearTimeout(id); }, [at, total, caught]);
  if (!live) return null;
  const { game: g, ask } = live, mineHome = g.home === w.userTeam, d = duo(g.away, g.home), b = live.beats[at - 1], over = caught && !ask, sc = caught ? [live.away, live.home] : [b?.away ?? 0, b?.home ?? 0], q = caught && ask ? when(ask.q, ask.clock) : over ? (live.ot ? 'Final, OT' : 'Final') : b ? when(b.q, b.clock) : 'Kickoff';
  const say = (v: number) => act((W) => answer(W, v)), won = (live.home > live.away) === mineHome, of = (side: 0 | 1) => (side === 0 ? g.home : g.away), tn = (id: number) => (id === g.away ? d[0] : d[1]);
  const off = ask ? of(ask.poss) : 0, def = off === g.home ? g.away : g.home, field = ask && (ask.kind === 'fourth' || ask.kind === 'stop');
  return <Stage label="Game day"><div className="flex h-full flex-col bg-bg"><header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-stretch">{([g.away, g.home] as const).map((t, k) => <div key={t} className={`flex min-w-0 items-center gap-3 px-3 py-4 md:px-8 ${k ? 'order-3 flex-row-reverse' : ''}`} style={{ background: d[k]!.bg, color: d[k]!.ink }}><BigLogo id={t} size={52} on={d[k]!.bg} /><div className={`min-w-0 flex-1 ${k ? 'text-left' : 'text-right'}`}><span className="head block text-xl">{team(t).abbr}</span><span key={sc[k]} className="pop head num block text-7xl leading-[.85]">{sc[k]}</span></div></div>)}<div className="order-2 grid w-20 place-items-center bg-white px-1 text-center text-[#101114]"><span className="head num text-2xl">{q}</span></div></header>
    <p className="shrink-0 bg-panel px-4 py-2 text-sm text-dim">{[weekName(g.week), kindName(g)].filter(Boolean).join(', ')}{live.weather.kind === 'dome' ? '. Indoors' : `. ${live.weather.kind[0]!.toUpperCase()}${live.weather.kind.slice(1)}, ${live.weather.temp}°${live.weather.wind >= 15 ? `, ${live.weather.wind} mph wind` : ''}`}</p>
    <ol aria-live="polite" className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col-reverse justify-end overflow-y-auto px-4">{[...live.beats.slice(0, at)].map((x, i) => <li key={i} className={`flex gap-3 border-b border-line py-3 ${i === at - 1 ? 'deal' : ''}`}><Logo id={of(x.side)} size={28} /><div className="min-w-0 flex-1">{x.did ? <p className="text-sm font-semibold text-warn">{x.did}</p> : null}<p className={i === at - 1 ? 'text-lg font-medium leading-snug' : 'text-dim'}>{x.text}</p></div><span className="num shrink-0 text-right text-sm text-dim">{when(x.q, x.clock)}<b className="block text-ink">{x.away}-{x.home}</b></span></li>)}{at === 0 ? <li className="py-6 text-dim">{g.neutral ? g.venue ?? 'Neutral field' : team(g.home).stadium}</li> : null}</ol>
    <div className="shrink-0 border-t-2 border-[var(--team)] bg-panel pb-[max(.75rem,env(safe-area-inset-bottom))]"><div className="mx-auto max-w-2xl px-4 pt-3">{caught && ask ? <div key={n} className="rise"><h1 className="head text-4xl">{ask.title}</h1><p className="mt-1 text-dim">{ask.text}{field ? ` Ball on the ${spot(ask.ytg, team(off).abbr, team(def).abbr)}.` : ''}</p>{field ? <div className="mt-3"><FieldBar ytg={ask.ytg} dist={ask.dist} off={{ id: off, t: tn(off) }} def={{ id: def, t: tn(def) }} /></div> : null}
        <ul className={`mt-3 grid gap-2 ${ask.options.length > 3 ? 'grid-cols-2' : ''}`}>{ask.options.map((o, i) => <li key={o.label} className={ask.options.length === 5 && i === 0 ? 'col-span-2' : ''}><button onClick={() => say(i)} className="h-full min-h-14 w-full rounded-lg bg-raised px-4 py-2 text-left hover:bg-line active:scale-[.98]"><span className="flex flex-wrap items-baseline justify-between gap-x-2"><span className="text-lg font-semibold">{o.label}</span>{i === ask.staff ? <span className="text-xs text-[var(--team)]">Staff pick</span> : null}</span>{o.note ? <span className="num block text-sm text-dim">{o.note}</span> : null}</button></li>)}</ul>
        <button onClick={() => say(-1)} className="mt-1 min-h-11 text-dim underline underline-offset-4">Let my staff finish the game</button></div>
      : over ? <div className="rise"><h1 className="head text-4xl">{won ? 'You win' : 'You lose'} {Math.max(live.home, live.away)}-{Math.min(live.home, live.away)}</h1><button onClick={finish} className="mt-3 min-h-14 w-full rounded-lg bg-[var(--team)] text-lg font-semibold text-[var(--team-ink)]">Finish the week</button></div>
      : <div className="flex items-center justify-between gap-3"><span className="text-dim">Playing</span><button onClick={() => setAt(total)} className="min-h-11 font-semibold underline underline-offset-4">Skip to the next call</button></div>}</div></div></div></Stage>;
}
