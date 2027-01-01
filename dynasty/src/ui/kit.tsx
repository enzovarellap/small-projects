import { useEffect, useState, type ReactNode } from 'react';
import { TEAMS, logoUrl, team } from '../data/teams';
import { letter } from '../core/util';
import type { Player, World } from '../core/types';
import { openSheet } from './nav';

const lum = (hex: string) => { const f = (i: number) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5); };
const mix = (hex: string, to: number, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('');
/** Team color made readable on the dark background (contrast at least 4.5). */
export function accent(id: number): { color: string; ink: string } {
  const t = team(id); let c = lum(t.color) > lum(t.alt) || t.alt === '#ffffff' || t.alt === '#000000' ? t.color : lum(t.color) < 0.06 && t.alt !== '#ffffff' ? t.alt : t.color;
  for (let i = 0; i < 12 && (lum(c) + 0.05) / (lum('#161d1a') + 0.05) < 4.5; i++) c = mix(c, 255, 0.14);
  return { color: c, ink: (lum(c) + 0.05) / 0.056 > 4.5 ? '#0e1311' : '#ffffff' };
}
export function Logo({ id, size = 28 }: { id: number; size?: number }) {
  const t = TEAMS[id]!; const [fail, setFail] = useState(0);
  useEffect(() => setFail(0), [id]);
  if (fail > 1) return <span aria-hidden className="head inline-grid shrink-0 place-items-center rounded" style={{ width: size, height: size, background: t.color, color: lum(t.color) > 0.35 ? '#0e1311' : '#fff', fontSize: size * 0.36 }}>{t.abbr.slice(0, 4)}</span>;
  return <img src={logoUrl(t, fail === 0)} onError={() => setFail((f) => f + 1)} alt="" width={size} height={size} loading="lazy" className="shrink-0 object-contain" style={{ width: size, height: size }} />;
}
export function TeamName({ w, id, rank = true, abbr = false, logo = 22, link = true }: { w: World; id: number; rank?: boolean; abbr?: boolean; logo?: number; link?: boolean }) {
  const r = w.teams[id]?.rank; const t = team(id);
  const body = <><Logo id={id} size={logo} />{rank && r ? <span className="num text-xs text-dim">{r}</span> : null}<span className="truncate font-medium">{abbr ? t.abbr : t.name}</span></>;
  return link ? <button onClick={() => openSheet('team', id)} className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-left hover:underline">{body}</button> : <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">{body}</span>;
}
export const fullName = (p: Player) => `${p.first} ${p.last}`;
export const shortName = (p: Player) => `${p.first[0]}. ${p.last}`;
export const cls = (p: Player) => `${p.redshirt ? 'RS ' : ''}${['FR', 'SO', 'JR', 'SR'][p.year]}`;
export const height = (i: number) => `${Math.floor(i / 12)}'${i % 12}"`;
export const PlayerLink = ({ p, short }: { p: Player; short?: boolean }) => <button className="text-left font-medium hover:underline" onClick={() => openSheet('player', p.id)}>{short ? shortName(p) : fullName(p)}</button>;
export const Stars = ({ n }: { n: number }) => <span className="whitespace-nowrap text-[.8em] tracking-tight text-warn" role="img" aria-label={`${n} stars`}>{'★'.repeat(Math.floor(n))}{n % 1 ? '½' : ''}<span className="text-line">{'★'.repeat(Math.max(0, 5 - Math.ceil(n)))}</span></span>;
export const ovrTone = (o: number) => (o >= 88 ? 'text-good' : o >= 78 ? 'text-ink' : o >= 68 ? 'text-dim' : 'text-faint');
export const Ovr = ({ v, size = 'text-base' }: { v: number | string; size?: string }) => <span className={`head num ${size} ${typeof v === 'number' ? ovrTone(v) : 'text-ink'}`}>{typeof v === 'number' ? Math.round(v) : v}</span>;
export const Grade = ({ v }: { v: number }) => { const l = letter(v); return <span className={`head num ${l[0] === 'A' ? 'text-good' : l[0] === 'B' ? 'text-ink' : l[0] === 'C' ? 'text-warn' : 'text-bad'}`}>{l}</span>; };
export function Panel({ title, right, children, flush }: { title?: ReactNode; right?: ReactNode; children: ReactNode; flush?: boolean }) {
  return <section className="min-w-0 overflow-hidden rounded-lg border border-line bg-panel">{title ? <header className="flex items-center justify-between gap-3 px-3 pb-2 pt-3"><h2 className="head text-lg">{title}</h2>{right ? <div className="shrink-0 text-sm text-dim">{right}</div> : null}</header> : null}<div className={flush ? '' : 'px-3 pb-3 ' + (title ? '' : 'pt-3')}>{children}</div></section>;
}
type Btn = { children: ReactNode; onClick?: () => void; kind?: 'main' | 'plain' | 'ghost' | 'bad'; disabled?: boolean; small?: boolean; title?: string; pressed?: boolean; label?: string };
export function Button({ children, onClick, kind = 'plain', disabled, small, title, pressed, label }: Btn) {
  const k = { main: 'bg-[var(--team)] text-[var(--team-ink)] font-semibold', plain: 'bg-raised border border-line', ghost: 'text-dim hover:text-ink', bad: 'border border-bad/50 text-bad' }[kind];
  return <button type="button" title={title} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick} className={`inline-flex items-center justify-center gap-1.5 rounded-md transition active:scale-[.98] disabled:opacity-40 ${small ? 'min-h-9 px-2.5 text-sm' : 'min-h-11 px-4'} ${k} ${pressed ? '!border-[var(--team)] !bg-[color-mix(in_srgb,var(--team)_22%,var(--color-raised))]' : ''}`}>{children}</button>;
}
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly (readonly [T, string])[]; value: T; onChange: (t: T) => void }) {
  return <div role="tablist" className="scroll-x -mx-3 mb-3 flex gap-1 px-3 [scrollbar-width:none]">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={k === value} onClick={() => onChange(k)} className={`min-h-10 shrink-0 border-b-2 px-2.5 text-[.95rem] ${k === value ? 'border-[var(--team)] font-semibold text-ink' : 'border-transparent text-dim hover:text-ink'}`}>{l}</button>)}</div>;
}
export const Select = ({ value, onChange, children, label }: { value: string | number; onChange: (v: string) => void; children: ReactNode; label: string }) => <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="min-h-10 min-w-0 max-w-full rounded-md border border-line bg-raised px-2 text-sm">{children}</select>;
export const Meter = ({ v, max = 100, tone = 'var(--team)', label }: { v: number; max?: number; tone?: string; label?: string }) => <div role="meter" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={max} className="h-1.5 w-full overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%`, background: tone }} /></div>;
export const Empty = ({ children }: { children: ReactNode }) => <p className="py-4 text-sm text-dim">{children}</p>;
export const Fact = ({ k, children }: { k: string; children: ReactNode }) => <div className="min-w-0"><dt className="text-xs text-faint">{k}</dt><dd className="num mt-0.5 font-medium">{children}</dd></div>;
export const ord = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
