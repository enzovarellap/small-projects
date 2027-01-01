import { useState } from 'react';
import type { World } from '../core/types';
import { statLineText } from '../season';
import { schoolIn, trophies, HALL_BAR } from '../world';
import { team } from '../data/teams';
import { Empty, Fact, Logo, Ovr, Panel } from './kit';
export type TrophyKind = 'natty' | 'conf' | 'cfp' | 'bowl' | 'rivalry' | 'heisman' | 'hall';
/** Original drawings, one shape per kind, so a shelf reads without labels. */
const SHAPE: Record<TrophyKind, React.ReactNode> = {
  natty: <><path d="M50 6c14 14 14 48 0 66C36 54 36 20 50 6z" /><path d="M42 72h16l4 12H38z" /><path d="M30 84h40v10H30z" /></>,
  conf: <><path d="M26 10h48v20c0 20-10 32-24 32S26 50 26 30z" /><path d="M26 16H12c0 18 6 26 18 27M74 16h14c0 18-6 26-18 27" fill="none" stroke="currentColor" strokeWidth="6" /><path d="M46 60h8v18h-8zM32 78h36v14H32z" /></>,
  cfp: <><path d="M50 8 62 34l28 3-21 19 6 28-25-14-25 14 6-28-21-19 28-3z" /></>,
  bowl: <><path d="M14 22h72c0 28-14 42-36 42S14 50 14 22z" /><path d="M45 62h10v16H45zM30 78h40v12H30z" /></>,
  rivalry: <><path d="M20 12h60v34c0 22-14 34-30 42-16-8-30-20-30-42z" /></>,
  heisman: <><circle cx="44" cy="16" r="9" /><path d="M36 26h18l26-8 4 8-26 12-2 18 14 22h-12L48 62 34 78H22l14-24-2-14-16 8-4-8z" /><path d="M14 82h72v12H14z" /></>,
  hall: <><path d="M10 34 50 10l40 24z" /><path d="M18 38h10v36H18zM45 38h10v36H45zM72 38h10v36H72zM10 78h80v12H10z" /></>,
};
export const Trophy = ({ kind, size = 48 }: { kind: TrophyKind; size?: number }) => <svg aria-hidden viewBox="0 0 100 100" width={size} height={size} fill="currentColor" className="shrink-0">{SHAPE[kind]}</svg>;
const NAME: Record<string, string> = { natty: 'National titles', conf: 'Conference titles', cfp: 'Playoff wins', bowl: 'Bowl wins', rivalry: 'Rivalry wins' };
const METAL: Record<string, string> = { natty: '#ffd446', conf: '#ffd446', cfp: '#c9cdd6', bowl: '#e39a5b', rivalry: 'var(--team)', heisman: '#e39a5b' };
/** Everything this coach has won, wherever he coached, and the players his school remembers. */
export function Legacy({ w }: { w: World }) {
  const list = trophies(w), [kind, setKind] = useState(''), c = w.coaches[w.userCoach]!, n = (k: string) => list.filter((x) => x.kind === k).length, show = list.filter((x) => !kind || x.kind === kind);
  const won = w.archive.flatMap((a) => a.awards.filter((x) => x.teamId === schoolIn(w, a.year)).map((x) => ({ ...x, year: a.year }))).reverse(), hall = [...(w.hall ?? [])].reverse();
  return <div className="grid gap-3"><Panel title="Trophy room" right={`${c.w}-${c.l} career`}><ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">{Object.entries(NAME).map(([k, l]) => <li key={k}><button aria-pressed={kind === k} disabled={!n(k)} onClick={() => setKind(kind === k ? '' : k)} className="grid w-full justify-items-center gap-1 rounded-md bg-raised px-1 py-3 outline-[var(--team)] aria-pressed:outline-2 disabled:opacity-45"><span style={{ color: n(k) ? METAL[k] : 'var(--color-faint)' }}><Trophy kind={k as TrophyKind} size={46} /></span><span className="head num text-3xl">{n(k)}</span><span className="text-center text-xs text-dim">{l}</span></button></li>)}</ul></Panel>
    {show.length ? <Panel title={kind ? NAME[kind] : 'Every trophy'} flush><ul>{show.map((x, i) => <li key={i} className="flex items-center gap-3 border-t border-line px-3 py-2.5"><span style={{ color: METAL[x.kind] }}><Trophy kind={x.kind} size={34} /></span><span className="min-w-0 flex-1"><span className="font-medium">{x.name}</span><span className="num block text-sm text-dim">{x.line}</span></span><span className="num flex shrink-0 items-center gap-2 text-dim">{x.year}<Logo id={x.teamId} size={22} /></span></li>)}</ul></Panel> : <Empty>The shelf is empty. Rivalry games, bowls and titles all land here when the season ends.</Empty>}
    <Panel title={`${team(w.userTeam).name} Hall of Fame`} flush><p className="px-3 pb-3 text-sm text-dim">Up to three a year, picked after the draft from players whose careers just ended. Awards count most, then All-American and all-conference years, the draft, starts and rating.</p>{hall.length ? <ul>{hall.map((h) => <li key={`${h.playerId}-${h.year}`} className="border-t border-line px-3 py-3"><div className="flex items-start gap-3"><Ovr v={h.ovr} size="text-3xl" /><div className="min-w-0 flex-1"><p className="head text-2xl">{h.name}</p><p className="num text-sm text-dim">#{h.num} {h.pos}, {h.from} to {h.year}{h.draft ? `. Round ${h.draft.round}, pick ${h.draft.pick}` : ''}</p>{h.honors.length ? <p className="mt-1 text-sm">{h.honors.join(', ')}</p> : null}<p className="num mt-1 text-sm text-dim">{statLineText(h.pos, h.stats)}</p></div><span className="grid shrink-0 justify-items-end gap-1"><Logo id={h.teamId} size={26} /><span className="num text-xs text-faint">{h.points} of {HALL_BAR}</span></span></div></li>)}</ul> : <p className="border-t border-line px-3 py-3 text-sm text-dim">Nobody yet.</p>}</Panel>
    {won.length ? <Panel title="National awards" flush><ul>{won.map((x, i) => <li key={i} className="flex items-center gap-3 border-t border-line px-3 py-2"><span style={{ color: '#e39a5b' }}><Trophy kind={x.name.startsWith('Heisman') ? 'heisman' : 'cfp'} size={28} /></span><span className="min-w-0 flex-1"><span className="font-medium">{x.name}</span><span className="block text-sm text-dim">{x.label}</span></span><span className="num text-dim">{x.year}</span></li>)}</ul></Panel> : null}
    <Panel title="Your career"><dl className="num grid grid-cols-3 gap-3 text-sm sm:grid-cols-6"><Fact k="Seasons">{w.archive.length}</Fact><Fact k="Record">{c.w}-{c.l}</Fact><Fact k="Titles">{c.titles}</Fact><Fact k="Conference">{c.confTitles}</Fact><Fact k="Drafted">{w.archive.reduce((s, a) => s + (a.draft ?? []).filter((d) => d.teamId === schoolIn(w, a.year)).length, 0)}</Fact><Fact k="Hall of Fame">{hall.length}</Fact></dl></Panel></div>;
}
