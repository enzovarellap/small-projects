// Efeitos da interface, em CSS e canvas, sem dependência. As ideias vêm de Magic UI (número que corre, borda viva, confete),
// Aceternity (carta 3D, holofote), React Bits (título em partes) e Evil Charts (radar e área animados). Nenhum código deles foi copiado.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { ATTRS, type Attrs, type MapState, type Player, type World } from '../core/types';
import { ageOn, attrLabel, roleLabel } from '../players';
import { Face, Logo, inkOn } from './bits';
export const still = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Número que corre do valor antigo ao novo. O leitor de tela lê só o final. */
export function Count({ v, show = (n) => String(Math.round(n)), from }: { v: number; show?: (n: number) => string; /** de onde parte na primeira vez */ from?: number }) {
  const el = useRef<HTMLSpanElement>(null), last = useRef(from ?? v), fmt = useRef(show); fmt.current = show;
  useEffect(() => {
    const a = last.current, set = (n: number) => { if (el.current) el.current.textContent = fmt.current(n); }; last.current = v;
    if (a === v || still()) { set(v); return; }
    let id = 0; const t0 = performance.now(), run = (t: number) => { const k = Math.min(1, (t - t0) / 750); set(a + (v - a) * (1 - (1 - k) ** 4)); if (k < 1) id = requestAnimationFrame(run); };
    id = requestAnimationFrame(run); return () => { cancelAnimationFrame(id); set(v); };
  }, [v]);
  return <><span ref={el} aria-hidden="true">{show(last.current)}</span><span className="vh">{show(v)}</span></>;
}
/** Título que entra palavra por palavra */
export const Rise = ({ text }: { text: string }) => <><span className="vh">{text}</span><span aria-hidden="true">{text.split(' ').map((t, i) => <span key={i} className="rise" style={{ animationDelay: `${.08 + i * .07}s` }}>{t}{' '}</span>)}</span></>;

/** Chuva curta de confete. Para sozinha e não recebe toque. */
export function Confetti({ colors }: { colors: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null), key = colors.join();
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d'); if (!g || still()) return;
    const W = c.width = innerWidth, H = c.height = innerHeight, L = key.split(','), P = Array.from({ length: 130 }, (_, i) => ({ x: i % 2 ? -10 : W + 10, y: H * .55, vx: (i % 2 ? 1 : -1) * (.25 + Math.random()) * W * .9, vy: -(.55 + Math.random() * .75) * H, r: Math.random() * 6, w: 7 + Math.random() * 7, c: L[i % L.length]! }));
    let id = 0, last = performance.now(); const t0 = last;
    const run = (t: number) => { const d = Math.min(.04, (t - last) / 1000); last = t; g.clearRect(0, 0, W, H); g.globalAlpha = Math.max(0, Math.min(1, (3400 - (t - t0)) / 700));
      for (const p of P) { p.vy += H * 1.15 * d; p.vx *= 1 - 1.3 * d; p.x += p.vx * d; p.y += p.vy * d; p.r += 5 * d; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.r * 1.7)); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); g.restore(); }
      if (t - t0 < 3400) id = requestAnimationFrame(run); else g.clearRect(0, 0, W, H); };
    id = requestAnimationFrame(run); return () => cancelAnimationFrame(id);
  }, [key]);
  return <canvas ref={ref} className="confetti" aria-hidden="true" />;
}

/** Carta do jogador: inclina com o dedo ou o mouse e o brilho acompanha. */
export function PlayerCard({ w, p, ovr, pot, flip }: { w: World; p: Player; ovr: string; pot: string; /** entra virando, para revelação */ flip?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), t = p.teamId ? w.teams[p.teamId] : undefined, c = t?.color ?? '#8fb3c1', top = +ovr >= 90 ? 'elite' : +ovr >= 80 ? 'ouro' : '';
  const move = (e: PointerEvent) => { const el = ref.current; if (!el || still()) return; const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; el.style.setProperty('--rx', `${(.5 - y) * 16}deg`); el.style.setProperty('--ry', `${(x - .5) * 20}deg`); el.style.setProperty('--px', `${x * 100}%`); el.style.setProperty('--py', `${y * 100}%`); };
  const rest = () => { for (const k of ['--rx', '--ry', '--px', '--py']) ref.current?.style.removeProperty(k); };
  return <div className={`pcard-box ${flip ? 'flip' : ''}`}><div ref={ref} className={`pcard ${top}`} style={{ '--c': c, '--i': inkOn(c) } as CSSProperties} onPointerMove={move} onPointerLeave={rest} onPointerUp={rest} onPointerCancel={rest}>
    <div className="row sp" style={{ alignItems: 'flex-start' }}><span><b className="num" style={{ fontSize: ovr.length > 2 ? 34 : 62, display: 'block' }}>{ovr}</b><span className="sm">{roleLabel[p.role]}</span></span>{t && <Logo t={t} s={46} />}</div>
    <div style={{ display: 'grid', placeItems: 'center', flex: 1 }}><Face w={w} p={p} s={138} /></div>
    <div className="pcard-foot"><b className="cut" style={{ fontSize: 27, lineHeight: 1.1 }}>{p.nick}</b><span className="sm">{ageOn(p, w.day)} anos{p.country ? `, ${p.country}` : ''}. Teto {pot}</span></div><i className="foil" aria-hidden="true" />
  </div></div>;
}

/** Radar das sete habilidades, com a média dos titulares por baixo. */
export function Radar({ a, base, label }: { a: Attrs; base?: Attrs; label: string }) {
  const R = 92, pt = (v: number, i: number): string => { const t = -Math.PI / 2 + i * 2 * Math.PI / ATTRS.length, r = R * Math.max(.04, (v - 20) / 79); return `${(r * Math.cos(t)).toFixed(1)} ${(r * Math.sin(t)).toFixed(1)}`; }, poly = (f: (k: keyof Attrs) => number) => 'M' + ATTRS.map((k, i) => pt(f(k), i)).join('L') + 'Z';
  return <svg viewBox="-170 -120 340 240" width="100%" style={{ maxWidth: 420, margin: '0 auto', display: 'block' }} role="img" aria-label={`${label}: ${ATTRS.map((k) => `${attrLabel[k]} ${a[k]}`).join(', ')}`}>
    {[40, 60, 80, 99].map((v) => <path key={v} d={poly(() => v)} fill="none" stroke="var(--p2)" strokeWidth="1.5" />)}{ATTRS.map((k, i) => <path key={k} d={`M0 0L${pt(99, i)}`} stroke="var(--p2)" strokeWidth="1.5" />)}
    {base && <path d={poly((k) => base[k])} fill="#6db8ff" fillOpacity=".14" stroke="#6db8ff" strokeWidth="2" strokeDasharray="5 4" />}
    <g className="grow"><path d={poly((k) => a[k])} fill="var(--t)" fillOpacity=".3" stroke="var(--t)" strokeWidth="3" strokeLinejoin="round" />{ATTRS.map((k, i) => { const [x, y] = pt(a[k], i).split(' '); return <circle key={k} cx={x} cy={y} r="4" fill="var(--t)" />; })}</g>
    {ATTRS.map((k, i) => { const t = -Math.PI / 2 + i * 2 * Math.PI / ATTRS.length, x = (R + 13) * Math.cos(t), y = (R + 13) * Math.sin(t); return <text key={k} x={x} y={y + 4} fontSize="12" fill="#c4dbe4" textAnchor={Math.abs(x) < 12 ? 'middle' : x > 0 ? 'start' : 'end'}>{attrLabel[k]}</text>; })}
  </svg>;
}

/** Vantagem no placar, round a round: acima da linha é nossa. */
export function Worm({ st, user }: { st: MapState; user: 0 | 1 }) {
  let d = 0; const v = [0, ...st.rounds.map((r) => (d += r.winner === user ? 1 : -1))]; if (v.length < 4) return null;
  const hi = Math.max(3, ...v.map(Math.abs)), X = (i: number) => i * 320 / (v.length - 1), Y = (n: number) => 46 - n * 38 / hi, line = v.map((n, i) => `${X(i).toFixed(1)} ${Y(n).toFixed(1)}`).join('L'), best = Math.max(...v), worst = Math.min(...v), half = X(12);
  return <section className="card"><div className="row sp"><h2>Vantagem por round</h2><span className="sub sm">{best > 0 ? `Maior nossa: ${best}` : 'Nunca na frente'}{worst < 0 ? `, deles: ${-worst}` : ''}</span></div>
    <svg viewBox="0 0 320 92" width="100%" role="img" aria-label={`Vantagem no fim: ${v.at(-1)}`} style={{ marginTop: 8 }}><defs><clipPath id="up"><rect width="320" height="46" /></clipPath><clipPath id="dn"><rect y="46" width="320" height="46" /></clipPath></defs>
      {v.length > 13 && <path d={`M${half} 4V88`} stroke="var(--p2)" strokeWidth="2" strokeDasharray="4 4" />}<path d={`M0 46L${line}L320 46Z`} fill="var(--hot)" opacity=".4" clipPath="url(#up)" className="fade" /><path d={`M0 46L${line}L320 46Z`} fill="#dbe8ec" opacity=".28" clipPath="url(#dn)" className="fade" />
      <path d="M0 46H320" stroke="#8fb3c1" strokeWidth="1.5" /><path d={`M${line}`} pathLength="1" className="draw" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" /></svg></section>;
}
/** Borda viva em volta do que pede ação agora */
export const Beam = ({ children, on }: { children: ReactNode; on: boolean }) => (on ? <div className="beam">{children}</div> : <>{children}</>);
/** média das habilidades dos titulares */
export const meanAttrs = (L: Player[]): Attrs => Object.fromEntries(ATTRS.map((k) => [k, Math.round(L.reduce((s, p) => s + p.attrs[k], 0) / Math.max(1, L.length))])) as unknown as Attrs;
/** True só na primeira vez que a chave aparece nesta visita: comemoração não repete */
const done = new Set<string>();
export function useOnce(key: string): boolean { const [v] = useState(() => !done.has(key)); useEffect(() => { done.add(key); }, [key]); return v; }
