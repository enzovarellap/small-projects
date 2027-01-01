import { useEffect, useState, type ReactNode } from 'react';
import { TEAMS, logoUrl, team } from '../data/teams';
import { letter } from '../core/util';
import { DEV_NAMES, type Dev, type Player, type World } from '../core/types';
import { openSheet } from './nav';

const lum = (hex: string) => { const f = (i: number) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5); };
const mix = (hex: string, to: number, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('');
/** Team color made readable on the dark background (contrast at least 4.5). */
export function accent(id: number): { color: string; ink: string } {
  const t = team(id); let c = lum(t.color) > lum(t.alt) || t.alt === '#ffffff' || t.alt === '#000000' ? t.color : lum(t.color) < 0.06 && t.alt !== '#ffffff' ? t.alt : t.color;
  for (let i = 0; i < 12 && (lum(c) + 0.05) / (lum('#1b1d22') + 0.05) < 4.5; i++) c = mix(c, 255, 0.14);
  return { color: c, ink: inkOn(c) };
}
/** The same color made readable on white paper. */
export function paper(id: number): string { let c = team(id).color; for (let i = 0; i < 14 && 1.05 / (lum(c) + 0.05) < 4.6; i++) c = mix(c, 0, 0.12); return c; }
export const inkOn = (c: string) => ((lum(c) + 0.05) / 0.056 > 1.05 / (lum(c) + 0.05) ? '#101114' : '#ffffff');
const far = (a: string, b: string) => [1, 3, 5].reduce((s, i) => s + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0);
export interface Tone { bg: string; ink: string }
/** Keeps text at 4.5 or better on a full field of team color. */
const field = (c: string): Tone => { let x = c; for (let i = 0; i < 10 && Math.max((lum(x) + 0.05) / 0.056, 1.05 / (lum(x) + 0.05)) < 4.6; i++) x = mix(x, 0, 0.08); return { bg: x, ink: inkOn(x) }; };
export const tone = (id: number): Tone => field(team(id).color);
/** Colors for two teams side by side. When they clash, the second one wears its other color. */
export function duo(a: number, b: number): [Tone, Tone] { const x = team(a), y = team(b); const c = far(x.color, y.color) > 120 ? y.color : far(x.color, y.alt) > 120 && y.alt !== '#ffffff' ? y.alt : mix(y.color, lum(y.color) > 0.2 ? 0 : 255, 0.45); return [field(x.color), field(c)]; }
/** Six overall tiers, cut where FBS starters really split: 90 is the top 2 percent, 78 the median starter. */
export const TIERS = [[90, '#5fd0ff', 'Elite'], [84, '#3fd07a', 'Great'], [78, '#b9df45', 'Good'], [72, '#ffd446', 'Average'], [65, '#ff9f43', 'Thin'], [0, '#ff7466', 'Weak']] as const;
export const tier = (v: number) => TIERS.find(([min]) => v >= min) ?? TIERS[5];
export const Legend = () => <ul className="num flex flex-wrap gap-x-3 gap-y-1 text-xs text-dim" aria-label="Overall colors">{TIERS.map(([min, c, l], i) => <li key={l} className="flex items-center gap-1"><i className="h-3 w-3 rounded-sm" style={{ background: c }} />{i === 5 ? 'Under 65' : i ? `${min} to ${TIERS[i - 1]![0] - 1}` : '90 up'}</li>)}</ul>;
/** These marks vanish on their own team color. */
const PLATE = new Set([6, 47, 108, 123, 130, 137]);
/** `on` is the field behind it: a team wearing its other color gets a dark plate, or the logo could melt into it. */
export const BigLogo = ({ id, size, on }: { id: number; size: number; on?: string }) => { const plate = PLATE.has(id) || (!!on && on !== tone(id).bg); return <span className="inline-grid shrink-0 place-items-center rounded-full" style={plate ? { background: '#101114', padding: size * 0.12 } : undefined}><Logo id={id} size={plate ? size * 0.76 : size} /></span>; };
export function Logo({ id, size = 28 }: { id: number; size?: number }) {
  const t = TEAMS[id]!; const [fail, setFail] = useState(0);
  useEffect(() => setFail(0), [id]);
  if (fail > 1) return <span aria-hidden className="head inline-grid shrink-0 place-items-center rounded" style={{ width: size, height: size, background: t.color, color: lum(t.color) > 0.35 ? '#0e1311' : '#fff', fontSize: size * 0.36 }}>{t.abbr.slice(0, 4)}</span>;
  return <img src={logoUrl(t, fail === 0)} onError={() => setFail((f) => f + 1)} alt="" width={size} height={size} loading="lazy" className="shrink-0 object-contain" style={{ width: size, height: size }} />;
}
export function TeamName({ w, id, rank = true, abbr = false, logo = 22, link = true }: { w: World; id: number; rank?: boolean; abbr?: boolean; logo?: number; link?: boolean }) {
  const r = w.teams[id]?.rank; const t = team(id);
  const body = <><Logo id={id} size={logo} />{rank && r ? <span className="num text-xs text-dim">{r}</span> : null}<span className="truncate font-medium">{abbr ? t.abbr : t.name}</span></>;
  return link ? <button onClick={() => openSheet('team', id)} className="inline-flex min-h-6 min-w-0 max-w-full items-center gap-1.5 text-left hover:underline">{body}</button> : <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">{body}</span>;
}
export const fullName = (p: Player) => `${p.first} ${p.last}`;
export const shortName = (p: Player) => `${p.first[0]}. ${p.last}`;
export const cls = (p: Player) => `${p.redshirt ? 'RS ' : ''}${['FR', 'SO', 'JR', 'SR'][p.year]}`;
export const height = (i: number) => `${Math.floor(i / 12)}'${i % 12}"`;
export const PlayerLink = ({ p, short }: { p: Player; short?: boolean }) => <button className="text-left font-medium hover:underline" onClick={() => openSheet('player', p.id)}>{short ? shortName(p) : fullName(p)}</button>;
export const Stars = ({ n }: { n: number }) => <span className="whitespace-nowrap text-[.8em] tracking-tight text-warn" role="img" aria-label={`${n} stars`}>{'★'.repeat(Math.floor(n))}{n % 1 ? '½' : ''}<span className="text-line">{'★'.repeat(Math.max(0, 5 - Math.ceil(n)))}</span></span>;
/** An overall is always a colored tile. A scouting range takes the color of its middle. */
export const Ovr = ({ v, size = 'text-base' }: { v: number | string; size?: string }) => { const n = typeof v === 'number' ? Math.round(v) : v.split('-').reduce((a, x, _, l) => a + +x / l.length, 0); return <span className={`head num inline-block whitespace-nowrap rounded-[3px] px-[.3em] pb-[.1em] pt-[.16em] text-center ${size}`} style={{ background: tier(n)[1], color: '#101114', minWidth: '1.55em' }}>{typeof v === 'number' ? n : v}</span>; };
const DEV_ICON = [<path key="0" d="M5 12h14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />, <path key="1" d="M13 2 4 14h6l-1 8 10-13h-7z" />, <path key="2" d="m12 2 3 6.6 7 .8-5.2 4.8 1.4 7L12 17.7 5.8 21.2l1.4-7L2 9.4l7-.8z" />, <path key="3" d="M2 7l5 4 5-8 5 8 5-4-2 12H4zM4 20h16v2H4z" />];
const DEV_BG = ['#8f95a3', '#7fb8ff', '#ffd446', '#c79bff'] as const;
/** Development trait: dash, bolt, star, crown. The shape carries it, the color only helps. */
export const DevMark = ({ d, short, size = 20 }: { d: Dev; short?: boolean; size?: number }) => <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title={`${DEV_NAMES[d]} development`}><span role="img" aria-label={`${DEV_NAMES[d]} development`} className="grid shrink-0 place-items-center rounded-full text-[#101114]" style={{ width: size, height: size, background: DEV_BG[d] }}><svg aria-hidden viewBox="0 0 24 24" width={size * 0.66} height={size * 0.66} fill="currentColor">{DEV_ICON[d]}</svg></span>{short ? null : DEV_NAMES[d]}</span>;
export const DevLegend = () => <ul aria-label="Development icons" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-dim">{([0, 1, 2, 3] as const).map((d) => <li key={d}><DevMark d={d} /></li>)}</ul>;
export const Grade = ({ v }: { v: number }) => { const l = letter(v); return <span className={`num font-semibold ${l[0] === 'A' ? 'text-good' : l[0] === 'B' ? 'text-ink' : l[0] === 'C' ? 'text-warn' : 'text-bad'}`}>{l}</span>; };
export function Panel({ title, right, children, flush }: { title?: ReactNode; right?: ReactNode; children: ReactNode; flush?: boolean }) {
  return <section className="min-w-0 overflow-hidden rounded-lg bg-panel [.fo_&]:border [.fo_&]:border-line">{title ? <header className="flex items-center justify-between gap-3 px-3 pb-2 pt-3"><h2 className="head text-2xl">{title}</h2>{right ? <div className="shrink-0 text-sm text-dim">{right}</div> : null}</header> : null}<div className={flush ? '' : 'px-3 pb-3 ' + (title ? '' : 'pt-3')}>{children}</div></section>;
}
type Btn = { children: ReactNode; onClick?: () => void; kind?: 'main' | 'plain' | 'ghost' | 'bad'; disabled?: boolean; small?: boolean; title?: string; pressed?: boolean; label?: string };
export function Button({ children, onClick, kind = 'plain', disabled, small, title, pressed, label }: Btn) {
  const k = { main: 'bg-[var(--team)] text-[var(--team-ink)] font-semibold', plain: 'bg-raised border border-line', ghost: 'text-dim hover:text-ink', bad: 'border border-bad/50 text-bad' }[kind];
  return <button type="button" title={title} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick} className={`inline-flex items-center justify-center gap-1.5 rounded-md transition active:scale-[.98] disabled:opacity-40 ${small ? 'min-h-9 px-2.5 text-sm' : 'min-h-11 px-4'} ${k} ${pressed ? '!border-[var(--team)] !bg-[color-mix(in_srgb,var(--team)_22%,var(--color-raised))]' : ''}`}>{children}</button>;
}
/** Asks once more when `need` is true. The question goes away by itself. */
export function Sure({ need = true, sure, onYes, button, children }: { need?: boolean; sure: string; onYes: () => void; button?: Omit<Btn, 'children' | 'onClick'>; children: ReactNode }) {
  const [ask, setAsk] = useState(false); useEffect(() => { if (!ask) return; const t = setTimeout(() => setAsk(false), 4000); return () => clearTimeout(t); }, [ask]);
  return ask && need ? <Button {...button} kind="bad" pressed={undefined} label={button?.label ? `${button.label}: ${sure}` : undefined} onClick={() => { setAsk(false); onYes(); }}>{sure}</Button> : <Button {...button} onClick={() => (need ? setAsk(true) : onYes())}>{children}</Button>;
}
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly (readonly [T, string])[]; value: T; onChange: (t: T) => void }) {
  return <div role="tablist" className="scroll-x -mx-3 mb-3 flex gap-1 px-3 [scrollbar-width:none]">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={k === value} onClick={() => onChange(k)} className={`min-h-10 shrink-0 border-b-4 px-2.5 ${k === value ? 'border-[var(--team)] font-semibold text-ink' : 'border-transparent text-dim hover:text-ink'}`}>{l}</button>)}</div>;
}
export const Select = ({ value, onChange, children, label }: { value: string | number; onChange: (v: string) => void; children: ReactNode; label: string }) => <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="min-h-10 min-w-0 max-w-full rounded-md border border-line bg-raised px-2 text-sm">{children}</select>;
export const Meter = ({ v, max = 100, tone = 'var(--team)', label }: { v: number; max?: number; tone?: string; label?: string }) => <div role="meter" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={max} className="h-1.5 w-full overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%`, background: tone }} /></div>;
/** Full field of color with one thing to say. */
export function Hero({ t, kicker, title, children, art }: { t: Tone; kicker?: ReactNode; title: ReactNode; children?: ReactNode; art?: ReactNode }) { return <section className="-mx-3 -mt-4 mb-3 px-4 pb-5 pt-5 md:mx-0 md:mt-0 md:rounded-lg md:px-6" style={{ background: t.bg, color: t.ink }}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium">{kicker}</p><h1 className="big mt-2 !text-[clamp(2.8rem,13vw,4.6rem)]">{title}</h1></div>{art}</div>{children ? <div className="mt-3 max-w-prose">{children}</div> : null}</section>; }
/** Wraps stats and scouting pages in the paper theme, edge to edge on phones. */
export const Paper = ({ children }: { children: ReactNode }) => <div className="fo -mx-3 -mt-4 min-h-[70dvh] px-3 pb-6 pt-3 md:mx-0 md:mt-0 md:rounded-lg">{children}</div>;
export const Empty = ({ children }: { children: ReactNode }) => <p className="py-4 text-sm text-dim">{children}</p>;
export const Fact = ({ k, children }: { k: string; children: ReactNode }) => <div className="min-w-0"><dt className="text-xs text-faint">{k}</dt><dd className="num mt-0.5 font-medium">{children}</dd></div>;
export const ord = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
