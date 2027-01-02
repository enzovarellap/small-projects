import { useEffect, useState, type ReactNode } from 'react';
import { ovrTier, roleLabel, ageOn } from '../players';
import type { MapData, MapView, Player, World } from '../core/types';
import { LOGOS, PHOTOS } from '../data';
export const Ovr = ({ v, s = 34 }: { v: number; s?: number }) => <span className={`ovr ${ovrTier(v)}`} style={{ ['--s' as string]: `${s}px` }}>{Math.round(v)}</span>;
export const Tabs = <T extends string>({ on, set, items, label }: { on: T; set: (t: T) => void; items: [T, string][]; label: string }) => <div className="tabs" role="tablist" aria-label={label}>{items.map(([k, t]) => <button key={k} role="tab" aria-selected={k === on} tabIndex={k === on ? 0 : -1} onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const i = (items.findIndex(([x]) => x === on) + d + items.length) % items.length; set(items[i]![0]); (e.currentTarget.parentElement?.children[i] as HTMLElement | undefined)?.focus(); }} onClick={() => set(k)}>{t}</button>)}</div>;
export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const dec = (v: number, n = 2) => v.toFixed(n).replace('.', ',');
export const sign = (v: number) => (v > 0 ? `+${v}` : `${v}`);
export const rat = (p: Player) => (p.season.rounds ? p.season.rsum / p.season.rounds : 0);
export const Bar = ({ v, c, thin }: { v: number; c?: string; thin?: boolean }) => <span className={thin ? 'bar thin' : 'bar'} style={{ display: 'block' }}><i style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: c }} /></span>;
export const Who = ({ w, p, go, extra }: { w: World; p: Player; go: (id: number) => void; extra?: ReactNode }) => <button className="link" onClick={() => go(p.id)}>{p.nick}<span className="sub sm cut">{roleLabel[p.role]}, {ageOn(p, w.day)}{p.est ? '*' : ''}{extra}</span></button>;
/** volta ao topo quando a tela de dentro troca */
export const useTop = (key: unknown) => useEffect(() => { scrollTo(0, 0); }, [key]);
export const Back = ({ on, children }: { on: () => void; children: ReactNode }) => <button className="sub" style={{ minHeight: 44, fontWeight: 600 }} onClick={on}>← {children}</button>;
/** o ponto está no andar de baixo? Só a Nuke tem dois */
export const isLow = (v: MapView, n: readonly number[]): boolean => !!v.low && n[2]! < v.low.z;
/** ponto do mundo → pixel da imagem */
export const px = (m: MapData, flat: boolean, n: number[]): [number, number] => { const V = flat ? m.img2 : m.img3, v = isLow(V, n) ? V.low!.m : V.m; return [v[0][0]! * n[0]! + v[0][1]! * n[1]! + v[0][2]! * n[2]! + v[0][3]!, v[1][0]! * n[0]! + v[1][1]! * n[1]! + v[1][2]! * n[2]! + v[1][3]!]; };
export const mapSrc = (id: string, flat = false) => `./maps/${id}${flat ? '_2d' : ''}.webp`;
export type Floor = 'up' | 'low';
export const FLOORS: [Floor, string][] = [['up', 'Cima'], ['low', 'Baixo']];
/** Imagem do mapa com as rotas pedidas desenhadas por cima */
export function MapPic({ m, flat = false, routes = [], label, floor, cap }: { /** baixo no celular */ cap?: boolean; m: MapData; flat?: boolean; routes?: string[]; label: string; /** mostra um andar só */ floor?: Floor }) {
  const v = flat ? m.img2 : m.img3, box = (floor && v.low && { up: v.low.up, low: v.low.box }[floor]) || [0, 0, v.w, v.h], on = (n: number[]) => !floor || !v.low || (floor === 'low') === isLow(v, n);
  return <div className={cap ? 'mapbox cap' : 'mapbox'} role="img" aria-label={label} style={{ aspectRatio: `${box[2]} / ${box[3]}` }}><svg viewBox={box.join(' ')} fill="none" aria-hidden="true"><image href={mapSrc(m.id, flat)} width={v.w} height={v.h} />
    {!floor && v.low && FLOORS.map(([k, t]) => { const b = k === 'up' ? v.low!.up : v.low!.box; return <text key={k} x={b[0]! + (k === 'up' ? 20 : b[2]! - 20)} y={b[1]! + (k === 'up' ? 60 : b[3]! - 20)} textAnchor={k === 'up' ? 'start' : 'end'} fontSize="52" fontWeight="700" fill="#fff">{t}</text>; })}
    {(['A', 'B'] as const).filter((s) => on(m.nodes[m.site[s]]!)).map((s) => { const [x, y] = px(m, flat, m.nodes[m.site[s]]!); return <g key={s}><circle cx={x} cy={y} r="30" fill="#0f2f3d" /><text x={x} y={y + 14} fontSize="40" fontWeight="700" textAnchor="middle" fill="#fff">{s}</text></g>; })}
    {m.routes.filter((r) => routes.includes(r.id)).map((r) => { const P = r.path.map((i) => m.nodes[i]!), p = P.map((n) => px(m, flat, n)), pt = (q: number[]) => q.map((c) => c.toFixed(0)).join(' '), cut = P.findIndex((n, i) => i > 0 && isLow(v, n) !== isLow(v, P[i - 1]!)), d = p.map((q, i) => `${i && (i !== cut) ? 'L' : 'M'}${pt(q)}`).join(''), e = p.at(-1)!, z = p.at(-2)!, a = Math.atan2(e[1] - z[1], e[0] - z[0]), k = (t: number) => `${e[0] - 42 * Math.cos(a + t)} ${e[1] - 42 * Math.sin(a + t)}`, h = `M${k(.5)}L${e.join(' ')}L${k(-.5)}`; return <g key={r.id} strokeLinecap="round" strokeLinejoin="round"><path d={d + h} stroke="#0f2f3d" strokeWidth="28" /><path d={d + h} stroke="#ff8a5c" strokeWidth="15" />{cut > 0 && !floor && <path d={`M${pt(p[cut - 1]!)}L${pt(p[cut]!)}`} stroke="#ff8a5c" strokeWidth="7" strokeDasharray="4 20" />}{cut > 0 && [cut - 1, cut].map((i) => <circle key={i} cx={p[i]![0]} cy={p[i]![1]} r="17" fill="#fff" stroke="#0f2f3d" strokeWidth="8" />)}<circle cx={p[0]![0]} cy={p[0]![1]} r="22" fill="#ffc14a" stroke="#0f2f3d" strokeWidth="9" /></g>; })}
  </svg></div>;
}
/** Pede um segundo toque antes de algo sem volta. confirm() não funciona dentro de moldura. */
export function Sure({ className, children, ask, onYes }: { className: string; children: ReactNode; ask: string; onYes: () => void }) {
  const [on, set] = useState(false); useEffect(() => { if (!on) return; const t = setTimeout(() => set(false), 5000); return () => clearTimeout(t); }, [on]);
  return <button className={on ? 'btn hot' : className} style={{ minHeight: 44 }} onClick={() => { if (on) { set(false); onYes(); } else set(true); }}>{on ? ask : children}</button>;
}

// ---------- logos e rostos ----------
/** endereços que falharam nesta visita: não pede de novo */
const dead = new Set<string>();
/** logos pretos somem no fundo escuro; estes ganham placa clara */
const ON_LIGHT = new Set(['FURIA', 'Envy', '100 Thieves', 'LAG', 'Omega']);
type Id = { name: string; tag: string; color: string };
const Shield = ({ t, s }: { t: Id; s: number }) => <svg width={s} height={s} viewBox="0 0 64 64" aria-hidden="true" style={{ flex: 'none' }}><path d="M32 3 57 11v20c0 15-10 25-25 30C17 56 7 46 7 31V11z" fill={t.color} /><path d="M32 3 57 11v20c0 15-10 25-25 30z" fill="#0f2f3d" opacity=".22" /><text x="32" y={t.tag.length > 3 ? 39 : 41} textAnchor="middle" fontFamily="var(--num)" fontWeight="800" fontSize={t.tag.length > 3 ? 21 : 27} fill={inkOn(t.color)}>{t.tag}</text></svg>;
/** tinta legível sobre a cor do time */
export const inkOn = (c: string): string => { const n = parseInt(c.slice(1), 16), l = (k: number) => { const v = ((n >> k) & 255) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * l(16) + .7152 * l(8) + .0722 * l(0) > .23 ? '#0f2f3d' : '#ffffff'; };
/** Logo de verdade, vindo de fora do repo. Sem logo, ou sem rede, um escudo na cor do time. */
export function Logo({ t, s = 32 }: { t: Id; s?: number }) {
  const u = LOGOS[t.name], [bad, setBad] = useState(!u || dead.has(u)); useEffect(() => setBad(!u || dead.has(u)), [u]);
  if (bad || !u) return <Shield t={t} s={s} />;
  return <span className={ON_LIGHT.has(t.name) ? 'logo light' : 'logo'} style={{ width: s, height: s }}><img src={u} alt="" width={s} height={s} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => { dead.add(u); setBad(true); }} /></span>;
}
/** Foto de licença aberta quando existe; senão, a silhueta com a camisa do time. */
export function Face({ w, p, s = 40 }: { w: World; p: Player; s?: number }) {
  const f = p.real ? PHOTOS[p.nick] : undefined, u = f?.url, [bad, setBad] = useState(!u || dead.has(u)), c = (p.teamId && w.teams[p.teamId]?.color) || '#8fb3c1'; useEffect(() => setBad(!u || dead.has(u)), [u]);
  if (f && u && !bad) { const W = s / f.box[2]; return <span className="face" style={{ width: s, height: s }}><img src={u} alt={`Foto de ${p.nick}`} style={{ width: W, left: s / 2 - f.box[0] * W, top: s / 2 - f.box[1] * W }} decoding="async" referrerPolicy="no-referrer" onError={() => { dead.add(u); setBad(true); }} /></span>; }
  return <svg className="face" width={s} height={s} viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="#26657c" /><path d="M8 64c0-14 10-21 24-21s24 7 24 21z" fill={c} /><path d="M27 36h10v9c0 3-10 3-10 0z" fill="#0f2f3d" /><ellipse cx="32" cy="26" rx="11" ry="13" fill="#0f2f3d" /><path d="M19 27c0-18 26-18 26 0" fill="none" stroke="#0f2f3d" strokeWidth="4" /><rect x="16" y="24" width="6" height="11" rx="3" fill={c} /><rect x="42" y="24" width="6" height="11" rx="3" fill={c} /></svg>;
}
