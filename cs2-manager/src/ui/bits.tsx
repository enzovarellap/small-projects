import { useEffect, useState, type ReactNode } from 'react';
import { ovrTier, roleLabel, ageOn } from '../players';
import type { MapData, Player, World } from '../core/types';
export const Ovr = ({ v, s = 34 }: { v: number; s?: number }) => <span className={`ovr ${ovrTier(v)}`} style={{ ['--s' as string]: `${s}px` }}>{Math.round(v)}</span>;
export const Tabs = <T extends string>({ on, set, items, label }: { on: T; set: (t: T) => void; items: [T, string][]; label: string }) => <div className="tabs" role="tablist" aria-label={label}>{items.map(([k, t]) => <button key={k} role="tab" aria-selected={k === on} onClick={() => set(k)}>{t}</button>)}</div>;
export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const dec = (v: number, n = 2) => v.toFixed(n).replace('.', ',');
export const sign = (v: number) => (v > 0 ? `+${v}` : `${v}`);
export const rat = (p: Player) => (p.season.rounds ? p.season.rsum / p.season.rounds : 0);
export const Bar = ({ v, c, thin }: { v: number; c?: string; thin?: boolean }) => <span className={thin ? 'bar thin' : 'bar'} style={{ display: 'block' }}><i style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: c }} /></span>;
export const Who = ({ w, p, go, extra }: { w: World; p: Player; go: (id: number) => void; extra?: ReactNode }) => <button className="link" onClick={() => go(p.id)}>{p.nick}<span className="sub sm">{roleLabel[p.role]}, {ageOn(p, w.day)} anos{p.est ? '*' : ''}{extra}</span></button>;
export const Back = ({ on, children }: { on: () => void; children: ReactNode }) => <button className="sub" style={{ minHeight: 44, fontWeight: 600 }} onClick={on}>← {children}</button>;
/** ponto do mundo → pixel da imagem */
export const px = (m: MapData, flat: boolean, n: number[]): [number, number] => { const v = (flat ? m.img2 : m.img3).m; return [v[0][0]! * n[0]! + v[0][1]! * n[1]! + v[0][2]! * n[2]! + v[0][3]!, v[1][0]! * n[0]! + v[1][1]! * n[1]! + v[1][2]! * n[2]! + v[1][3]!]; };
export const mapSrc = (id: string, flat = false) => `./maps/${id}${flat ? '_2d' : ''}.webp`;
/** Imagem do mapa com as rotas pedidas desenhadas por cima */
export function MapPic({ m, flat = false, routes = [], label }: { m: MapData; flat?: boolean; routes?: string[]; label: string }) {
  const v = flat ? m.img2 : m.img3;
  return <div className="mapbox" role="img" aria-label={label}><img src={mapSrc(m.id, flat)} width={v.w} height={v.h} alt="" /><svg viewBox={`0 0 ${v.w} ${v.h}`} fill="none" aria-hidden="true">
    {(['A', 'B'] as const).map((s) => { const [x, y] = px(m, flat, m.nodes[m.site[s]]!); return <g key={s}><circle cx={x} cy={y} r="30" fill="#0f2f3d" /><text x={x} y={y + 14} fontSize="40" fontWeight="700" textAnchor="middle" fill="#fff">{s}</text></g>; })}
    {m.routes.filter((r) => routes.includes(r.id)).map((r) => { const p = r.path.map((i) => px(m, flat, m.nodes[i]!)), d = 'M' + p.map((q) => q.map((c) => c.toFixed(0)).join(' ')).join('L'), e = p.at(-1)!, z = p.at(-2)!, a = Math.atan2(e[1] - z[1], e[0] - z[0]), k = (t: number) => `${e[0] - 42 * Math.cos(a + t)} ${e[1] - 42 * Math.sin(a + t)}`, h = `M${k(.5)}L${e.join(' ')}L${k(-.5)}`; return <g key={r.id} strokeLinecap="round" strokeLinejoin="round"><path d={d + h} stroke="#0f2f3d" strokeWidth="28" /><path d={d + h} stroke="#ff8a5c" strokeWidth="15" /><circle cx={p[0]![0]} cy={p[0]![1]} r="22" fill="#ffc14a" stroke="#0f2f3d" strokeWidth="9" /></g>; })}
  </svg></div>;
}
/** Pede um segundo toque antes de algo sem volta. confirm() não funciona dentro de moldura. */
export function Sure({ className, children, ask, onYes }: { className: string; children: ReactNode; ask: string; onYes: () => void }) {
  const [on, set] = useState(false); useEffect(() => { if (!on) return; const t = setTimeout(() => set(false), 5000); return () => clearTimeout(t); }, [on]);
  return <button className={on ? 'btn hot' : className} style={{ minHeight: 44 }} onClick={() => { if (on) { set(false); onYes(); } else set(true); }}>{on ? ask : children}</button>;
}
