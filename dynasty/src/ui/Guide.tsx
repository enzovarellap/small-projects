import { useState } from 'react';
import type { World } from '../core/types';
import { guide, ROAD, type Task } from '../world';
import { go } from './nav';
const KEY = 'sd-guide'; const saved = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
/** Where "here" is on the home screen, for the jobs that live on it. */
const open = (t: Task) => { if (t.to[0] === 'home') document.getElementById('work')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); else go(t.to[0], t.to[1]); };
const Tick = ({ on }: { on: boolean }) => <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" className={`shrink-0 ${on ? 'text-good' : 'text-dim'}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">{on ? <path d="m4 12 6 6L20 6" /> : <circle cx="12" cy="12" r="8" />}</svg>;
const Road = ({ at }: { at: number }) => <ol aria-label="The year" className="grid grid-cols-9 gap-1">{ROAD.map((r, i) => <li key={r} aria-current={i === at ? 'step' : undefined} className="min-w-0"><i className={`block h-1.5 rounded-full ${i < at ? 'bg-dim' : i === at ? 'bg-[var(--team)]' : 'bg-line'}`} /><span className="sr-only">{r}</span></li>)}</ol>;
/** What to do in this part of the year, in order. During the season it folds to one line above the cards. */
export function GuidePanel({ w, fold = false }: { w: World; fold?: boolean }) {
  const g = guide(w), left = g.tasks.filter((t) => !t.done), first = left[0], [show, setShow] = useState(saved), on = !fold || show;
  const flip = () => { setShow(!show); try { localStorage.setItem(KEY, show ? '0' : '1'); } catch { /* private mode */ } };
  const head = <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{first ? `To do: ${first.title}` : 'All set for this step'}</span><span className="num block truncate text-sm text-dim">{g.tasks.length ? `${g.tasks.length - left.length} of ${g.tasks.length} done. ` : ''}{g.title}, step {g.at + 1} of {ROAD.length}</span></span>;
  return <section aria-label="What to do" className={`bg-panel ${fold ? 'rounded-none max-lg:-mx-3 max-lg:-mt-4 lg:rounded-lg' : 'rounded-lg'}`}>
    {fold ? <button aria-expanded={on} onClick={flip} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left">{head}<svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" className={`shrink-0 text-dim transition-transform ${on ? '-rotate-90' : 'rotate-90'}`}><path d="m9 5 7 7-7 7" /></svg></button> : <div className="px-3 pt-3"><div className="flex items-baseline justify-between gap-3"><h2 className="head text-3xl">What to do now</h2><span className="num shrink-0 text-sm text-dim">{g.title}, step {g.at + 1} of {ROAD.length}</span></div><p className="mt-1 text-dim">{g.line}</p></div>}
    {on ? <div className={fold ? '' : 'mt-3'}><div className="px-3 pb-3"><Road at={g.at} /></div>
      {g.tasks.length ? <ol>{g.tasks.map((t) => <li key={t.key} className="border-t border-line"><button onClick={() => open(t)} className={`flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-raised ${t === first ? 'bg-raised' : ''}`}><Tick on={t.done} /><span className="min-w-0 flex-1"><span className={`font-semibold ${t.done ? 'text-dim' : ''}`}>{t.title}</span><span className="sr-only">{t.done ? ', done' : ', to do'}</span>{t.last && !t.done ? <span className="ml-2 text-sm text-warn">Last chance</span> : null}<span className="num block text-sm text-dim">{t.why}</span></span><svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" className="shrink-0 text-dim"><path d="m9 5 7 7-7 7" /></svg></button></li>)}</ol> : null}
      <p className="border-t border-line px-3 py-2.5 text-sm text-dim">{left.length ? '' : 'You are ready to move on. '}{g.then}</p></div> : null}</section>;
}
