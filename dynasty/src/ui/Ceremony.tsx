import { useEffect, useState, type ReactNode } from 'react';
import type { World } from '../core/types';
import { CONFS, team } from '../data/teams';
import type { ConfId } from '../core/types';
import { schoolIn } from '../world';
import { BigLogo, DevMark, ord, Ovr, tone, type Tone } from './kit';
import { Stage } from './Sim';
import { Trophy } from './Trophies';
export interface Slide { t: Tone; kicker: string; title: ReactNode; body?: ReactNode; art?: ReactNode; /** what the button says, to hold back a reveal */ next?: string }
const GOLD: Tone = { bg: '#e0b13c', ink: '#101114' }, DARK: Tone = { bg: '#17191e', ink: '#f6f7f9' };
/** The moments worth stopping for. Empty when this step has none. */
export function slides(w: World): Slide[] {
  const u = w.userTeam, out: Slide[] = [], a = w.archive.at(-1); const big = (id: number, on?: string) => <BigLogo id={id} size={innerHeight < 720 ? 110 : 150} on={on} />;
  if (w.phase === 'recap' && a) {
    const me = schoolIn(w, a.year), mine = tone(me), champ = a.champion === me;
    out.push(champ ? { t: GOLD, kicker: `${a.year} national championship`, title: `${team(me).name} is on top`, art: <div className="flex items-center gap-6"><Trophy kind="natty" size={150} />{big(me, GOLD.bg)}</div>, body: <p>{a.score} over {team(a.runnerUp).name}.</p> } : { t: tone(a.champion), kicker: `${a.year} national championship`, title: `${team(a.champion).name} wins it all`, art: big(a.champion, tone(a.champion).bg), body: <p>{a.score} over {team(a.runnerUp).name}.</p> });
    for (const c in a.confChamps) if (a.confChamps[c] === me) out.push({ t: mine, kicker: 'Conference title', title: `Champions of the ${CONFS[c as ConfId].short}`, art: <Trophy kind="conf" size={150} /> });
    const h = a.awards.find((x) => x.name.startsWith('Heisman'));
    if (h) {
      const f = [...(h.finalists ?? [])]; if (f.length > 1) out.push({ t: DARK, kicker: 'Heisman Trophy', title: 'The finalists', next: 'Open the envelope', body: <ul className="grid gap-3">{f.sort((x, y) => x.label.localeCompare(y.label)).map((x) => <li key={x.playerId} className="flex items-center gap-3"><BigLogo id={x.teamId} size={48} /><span className="min-w-0"><b className="block text-xl font-semibold">{x.label}</b><span className="num block text-sm">{x.line}</span></span></li>)}</ul> });
      out.push({ t: tone(h.teamId), kicker: 'Heisman Trophy', title: h.label, art: <div className="flex items-center gap-6"><Trophy kind="heisman" size={150} />{big(h.teamId, tone(h.teamId).bg)}</div>, body: <p className="num">{team(h.teamId).name}{h.teamId === me ? ', your player' : ''}. {h.line}</p> });
    }
    const wins = a.awards.filter((x) => x.teamId === me && !x.name.startsWith('Heisman')), aa = a.allAmerican.filter((x) => x.teamId === me), ac = Object.values(a.allConf).flat().filter((x) => x.teamId === me);
    if (wins.length || aa.length || ac.length) out.push({ t: mine, kicker: 'Your honors', title: wins.length ? `${wins.length} national ${wins.length === 1 ? 'award' : 'awards'}` : aa.length ? `${aa.length} All-${aa.length === 1 ? 'American' : 'Americans'}` : `${ac.length} all-conference`, body: <ul className="grid gap-2">{wins.map((x) => <li key={x.name}><b className="font-semibold">{x.name}</b><span className="block">{x.label}</span></li>)}{aa.slice(0, 6).map((x) => <li key={`${x.playerId}${x.team}`}>{x.label}, {x.team === 1 ? 'First' : 'Second'} Team All-American</li>)}{ac.length && (wins.length || aa.length) ? <li>{ac.length} all-conference {ac.length === 1 ? 'pick' : 'picks'}</li> : !wins.length && !aa.length ? ac.slice(0, 8).map((x) => <li key={x.playerId}>{x.label}</li>) : null}</ul> });
  }
  if (w.phase === 'portal' && w.step === 0 && a) {
    const ds = (a.draft ?? []).filter((x) => x.teamId === u).sort((x, y) => x.pick - y.pick), hall = (w.hall ?? []).filter((x) => x.year === w.year && x.teamId === u);
    if (ds.length) out.push({ t: tone(u), kicker: 'NFL Draft', title: ds.length === 1 ? 'One of yours was drafted' : `${ds.length} of yours were drafted`, body: <ol className="grid gap-2">{ds.slice(0, 9).map((x) => <li key={x.pick} className="num flex items-center gap-3"><Ovr v={x.ovr} size="text-xl" /><span className="min-w-0 flex-1"><b className="font-semibold">{x.name}</b>, {x.pos}</span><span>{ord(x.round)} round, No. {x.pick}</span></li>)}</ol> });
    for (const h of hall) out.push({ t: GOLD, kicker: `${team(u).name} Hall of Fame`, title: h.name, art: <Trophy kind="hall" size={140} />, body: <><p className="num">{h.pos}, {h.from} to {h.year}. {h.stars}-star recruit who finished at {h.ovr}.</p><ul className="mt-3 grid gap-1">{h.honors.slice(0, 5).map((x) => <li key={x}>{x}</li>)}</ul></> });
  }
  if (w.phase === 'signing') {
    const c = w.lastClass.find((x) => x.teamId === u), ps = (c?.signees ?? []).map((i) => w.players[i]).filter((p) => !!p).sort((x, y) => y!.stars - x!.stars || y!.ovr - x!.ovr).slice(0, 5).reverse();
    ps.forEach((p, i) => out.push({ t: tone(u), kicker: i === ps.length - 1 ? 'Your top signee' : `National signing day, No. ${ps.length - i} in your class`, title: <>{p!.first} <span className="block">{p!.last}</span></>, next: i === ps.length - 1 ? 'See the class' : 'Next signee', art: <div className="flex items-center gap-4"><Ovr v={p!.ovr} size="text-7xl" /><div><p className="head text-5xl">{p!.pos}</p><p className="text-xl" aria-label={`${p!.stars} stars`}>{'★'.repeat(p!.stars)}</p></div></div>, body: <p className="flex flex-wrap items-center gap-x-3 gap-y-1">{p!.city}, {p!.state} <DevMark d={p!.dev} /></p> }));
    if (c) out.push({ t: c.rank <= 10 ? GOLD : tone(u), kicker: 'Your class', title: `No. ${c.rank} in the country`, art: big(u, c.rank <= 10 ? GOLD.bg : tone(u).bg), body: <p className="num">{c.signees.length} signed, {c.stars[4]} five-star and {c.stars[3]} four-star.</p> });
  }
  return out;
}
export function Ceremony({ list, close }: { list: Slide[]; close: () => void }) {
  const [i, setI] = useState(0), s = list[i]!, last = i === list.length - 1; const go = () => (last ? close() : setI(i + 1));
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(); if (e.key === 'ArrowLeft' && i) setI(i - 1); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });
  return <Stage label="Ceremony"><div className="flex h-full flex-col transition-colors duration-500" style={{ background: s.t.bg, color: s.t.ink }}><div className="mx-auto flex w-full max-w-3xl gap-1.5 px-4 pt-4">{list.map((_, k) => <i key={k} className="h-1.5 flex-1 rounded-full bg-current" style={{ opacity: k <= i ? 1 : 0.3 }} />)}</div>
    <div key={i} className="deal mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-y-auto px-4 pb-4 pt-6"><p className="font-medium">{s.kicker}</p>{s.art ? <div className="pop mt-5">{s.art}</div> : null}<h1 className="big mt-5">{s.title}</h1>{s.body ? <div className="mt-5 text-lg">{s.body}</div> : null}</div>
    <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{last ? null : <button onClick={close} className="min-h-14 px-3 underline underline-offset-4">Skip</button>}<button autoFocus onClick={go} className="min-h-14 flex-1 rounded-lg text-lg font-semibold active:scale-[.98]" style={{ background: s.t.ink, color: s.t.ink === '#101114' ? '#ffffff' : '#101114' }}>{last ? 'Done' : s.next ?? 'Next'}</button></div></div></Stage>;
}
