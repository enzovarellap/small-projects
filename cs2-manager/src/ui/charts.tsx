// Gráficos do jogo, na ordem e no jeito que a HLTV ensinou a ler: histórico de rounds, forma, chave, duelo de mapas.
import { useId, useMemo, type ReactNode } from 'react';
import type { Frame, GameEvent, MapId, MapState, Player, RoundResult, Series, StatLine, World } from '../core/types';
import type { HistRound } from '../engine';
import { fmtDay } from '../core/date';
import { usd } from '../core/money';
import { monthlyBudget } from '../club';
import { MAP_NAME } from '../data';
import { Logo, dec } from './bits';

export const roundsOf = (st: MapState): HistRound[] => st.rounds.map((r) => ({ n: r.n, winner: r.winner, side: r.winnerSide, how: r.how }));
const WHY = { elim: 'eliminação', bomb: 'bomba', defuse: 'desarme', time: 'tempo' } as const;
/** Linha do tempo do mapa: em cima os rounds de um time, embaixo os do outro. Cor = lado, desenho = como acabou. */
export function Strip({ L, top, names }: { L: HistRound[]; /** time da linha de cima */ top: 0 | 1; names: [string, string] }) {
  const N = Math.max(24, L.length), X = (i: number) => 8 + i * 15 + (i >= 12 ? 8 : 0) + (i >= 24 ? 8 * (1 + Math.floor((i - 24) / 6)) : 0), W = X(N - 1) + 8, won = [0, 1].map((t) => L.filter((r) => r.winner === t).length);
  return <svg viewBox={`0 0 ${W} 40`} width="100%" role="img" aria-label={`${names[top]} ${won[top]}, ${names[1 - top]} ${won[1 - top]}. ${L.map((r) => `${r.n}: ${names[r.winner]} por ${WHY[r.how]}`).join(', ')}`} fill="none" strokeLinecap="round" strokeLinejoin="round" className="strip">
    <path d={`M${X(12) - 11.5} 2V38`} stroke="var(--line)" strokeWidth="1.5" />
    {Array.from({ length: N }, (_, i) => { const r = L[i], x = X(i), c = r?.side === 'T' ? 'var(--t)' : 'var(--ct)', y = r?.winner === top ? 10 : 30; if (!r) return <circle key={i} cx={x} cy="20" r="1.6" fill="var(--line)" />;
      return <g key={i} className={i === L.length - 1 ? 'fade0' : undefined} transform={`translate(${x} ${y})`} stroke={c} strokeWidth="2.3"><title>{`Round ${r.n}: ${names[r.winner]}, ${WHY[r.how]}`}</title>{r.how === 'elim' ? <path d="M-4-4L4 4M4-4L-4 4" /> : r.how === 'bomb' ? <><circle r="3.8" cy="1" fill={c} /><path d="M2-3L5-6" /></> : r.how === 'defuse' ? <path d="M-5 0L-1.5 4L5-4" /> : <><circle r="4.8" /><path d="M0-2.4V0L2 1.5" /></>}</g>; })}
  </svg>;
}

/** Chance de ganhar o round, desenhada junto com o replay. Cada ponto é uma morte. */
export function WinLine({ F, t, of, r, mine }: { F: Frame[]; t: number; /** chance do seu time no quadro */ of: (f: Frame) => number; r: RoundResult; mine: number[] }) {
  const id = useId(), end = F.at(-1)!.t || 1, X = (s: number) => 4 + s / end * 312, Y = (p: number) => 62 - p * 56;
  const d = useMemo(() => F.map((f) => `${X(f.t).toFixed(1)} ${Y(of(f)).toFixed(1)}`).join('L'), [F]); // eslint-disable-line
  const at = (s: number) => F[Math.max(0, F.findLastIndex((f) => f.t <= s))]!, w = X(Math.min(t, end));
  return <svg viewBox="0 0 320 66" width="100%" role="img" aria-label="Chance do round ao longo do tempo"><defs><clipPath id={id}><rect width={w} height="66" /></clipPath></defs>
    <path d="M4 34H316" stroke="var(--line)" strokeWidth="1.5" strokeDasharray="3 5" /><g clipPath={`url(#${id})`}><path d={`M4 62L${d}L316 62Z`} fill="var(--hot)" opacity=".45" /><path d={`M${d}`} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" /></g>
    {r.events.map((e, i) => (e.type === 'kill' && e.t <= t ? <circle key={i} className="fade0" cx={X(e.t)} cy={Y(of(at(e.t + .5)))} r="4" fill={mine.includes(e.killer) ? 'var(--hot)' : '#dbe8ec'} stroke="var(--p)" strokeWidth="1.5" /> : null))}</svg>;
}

/** Preparo de cada mapa, um contra o outro. */
export const MapDuel = ({ maps, a, b, drop }: { maps: MapId[]; a: Record<MapId, number>; b: Record<MapId, number>; /** já banidos */ drop?: MapId[] }) => <div className="duel">{maps.map((m) => { const x = Math.round(a[m]), y = Math.round(b[m]); return <div key={m} style={{ opacity: drop?.includes(m) ? .45 : 1 }}><b className="num">{x}</b><span className="bar rev"><i style={{ width: `${x}%`, background: 'var(--hot)' }} /></span><span className="cut">{MAP_NAME[m]}</span><span className="bar"><i style={{ width: `${y}%`, background: '#dbe8ec' }} /></span><b className="num">{y}</b></div>; })}</div>;
/** Duas pontas que somam 100%. */
export const Duel = ({ v, label }: { v: number; label: string }) => { const p = Math.round(v * 100); return <div role="img" aria-label={`${label}: ${p}%`}><div className="row sp"><b className="num" style={{ fontSize: 26 }}>{p}%</b><span className="sm" style={{ opacity: .75 }}>{label}</span><b className="num" style={{ fontSize: 26 }}>{100 - p}%</b></div><span className="bar" style={{ display: 'flex', background: '#8fb3c1' }}><i style={{ width: `${p}%`, background: 'var(--hot)', borderRadius: 0 }} /></span></div>; };

/** séries fechadas do time, mais nova primeiro */
export const gamesOf = (w: World, id: number, n = 5): { ev: GameEvent; s: Series; won: boolean }[] => w.events.flatMap((ev) => ev.series.filter((s) => s.winner && (s.a === id || s.b === id)).map((s) => ({ ev, s, won: s.winner === id }))).sort((x, y) => y.s.day - x.s.day || y.s.id - x.s.id).slice(0, n);
export function WL({ w, id, n = 5 }: { w: World; id: number; n?: number }) { const G = gamesOf(w, id, n).reverse(); return G.length ? <span className="wl" role="img" aria-label={`Últimos jogos: ${G.map((g) => (g.won ? 'vitória' : 'derrota')).join(', ')}`}>{G.map((g, i) => <i key={i} className={g.won ? 'v' : ''}>{g.won ? 'V' : 'D'}</i>)}</span> : null; }
/** posições ganhas ou perdidas desde a segunda passada */
export const Move = ({ rank, was }: { rank: number; was?: number }) => { const d = (was ?? rank) - rank; return <span className={`num move ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`} aria-label={d > 0 ? `subiu ${d}` : d < 0 ? `caiu ${-d}` : 'igual'}>{d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '–'}</span>; };

/** Rating dos últimos mapas. A linha é 1,00, a média do cenário. */
export function Form({ v }: { v: number[] }) {
  const Y = (r: number) => 62 - (Math.max(.3, Math.min(1.9, r)) - .3) / 1.6 * 56;
  return <svg viewBox="0 0 320 82" width="100%" role="img" aria-label={`Rating por mapa: ${v.map((x) => dec(x)).join(', ')}`}>{v.map((r, i) => { const x = 6 + i * 31.5, y = Y(r); return <g key={i}><rect className="up" style={{ animationDelay: `${i * .04}s` }} x={x} y={y} width="24" height={Math.max(2, 64 - y)} rx="4" fill={r >= 1.1 ? 'var(--hot)' : r < .9 ? '#8fb3c1' : 'var(--t)'} /><text x={x + 12} y="78" textAnchor="middle" fontSize="12" fill="#c4dbe4">{dec(r)}</text></g>; })}<path d={`M2 ${Y(1)}H318`} stroke="#fff" strokeWidth="1.5" strokeDasharray="3 4" /></svg>;
}

const per = (s: StatLine) => { const n = Math.max(1, s.rounds); return { kpr: s.k / n, dpr: s.d / n, adr: s.dmg / n, kast: s.kast / n * 100, swing: s.swing / n * 100 }; };
type K = keyof ReturnType<typeof per>;
const ROWS: [K, string, number, number, (v: number) => string][] = [['kpr', 'KPR', .35, 1, (v) => dec(v)], ['dpr', 'DPR', .9, .45, (v) => dec(v)], ['adr', 'ADR', 50, 100, (v) => dec(v, 1)], ['kast', 'KAST', 58, 82, (v) => `${dec(v, 1)}%`], ['swing', 'Swing', -5, 5, (v) => `${v > 0 ? '+' : ''}${dec(Object.is(+v.toFixed(1), -0) ? 0 : v, 1)}%`]];
/** Rating 3.0 aberto em partes. O risco branco é a média do cenário. */
export function RatingBox({ w, p }: { w: World; p: Player }) {
  const avg = useMemo(() => { const o = { kpr: 0, dpr: 0, adr: 0, kast: 0, swing: 0 }; let n = 0; for (const x of Object.values(w.players)) if (x.season.rounds > 100) { const v = per(x.season); for (const k in o) o[k as K] += v[k as K]; n++; } for (const k in o) o[k as K] /= Math.max(1, n); return n ? o : null; }, [w.day]); // eslint-disable-line
  const s = p.season, me = per(s), at = (a: number, b: number, v: number) => Math.max(0, Math.min(100, (v - a) / (b - a) * 100)), r = s.rsum / Math.max(1, s.rounds);
  return <section className="card"><div className="row sp"><h2>Rating 3.0</h2><span className="sub sm">{s.maps} {s.maps === 1 ? 'mapa' : 'mapas'}</span></div><div className="rate"><b className={`num ${r >= 1.1 ? 'hotc' : ''}`} style={{ fontSize: 62 }}>{dec(r)}</b><div className="col" style={{ gap: 7 }}>{ROWS.map(([k, t, a, b, f]) => <div key={k} className="ratrow"><span className="sub sm">{t}</span><span className="bar mark"><i style={{ width: `${at(a, b, me[k])}%` }} />{avg && <em style={{ left: `${at(a, b, avg[k])}%` }} />}</span><b className="num" style={{ fontSize: 18 }}>{f(me[k])}</b></div>)}</div></div></section>;
}

/** Chave em colunas. O caminho do usuário fica em âmbar. */
export function Bracket({ w, L, open }: { w: World; L: { round: string; series: Series[] }[]; open?: (s: Series) => void }) {
  const side = (s: Series, id: number, i: 0 | 1) => { const t = w.teams[id], one = s.maps.length === 1 && s.bo === 1, sc = one ? s.maps[0]!.score[i] : s.maps.filter((m) => m.winner === i).length; return <span className={`row ${id === w.userTeam ? 'tc' : ''}`} style={{ gap: 6, fontWeight: s.winner === id ? 700 : 400, opacity: s.winner && s.winner !== id ? .65 : 1 }}>{t && <Logo t={t} s={20} />}<span className="grow cut">{t?.name}</span><b className="num" style={{ fontSize: 18 }}>{s.winner ? sc : ''}</b></span>; };
  return <div className="brk" tabIndex={0} role="group" aria-label="Chave">{L.map((c) => <div key={c.round}><h3>{c.round}</h3><div className="brkcol">{c.series.map((s) => <button key={s.id} className={`brkm ${s.a === w.userTeam || s.b === w.userTeam ? 'mine' : ''}`} disabled={!open || !s.winner} onClick={() => open?.(s)}>{side(s, s.a, 0)}{side(s, s.b, 1)}{!s.winner && <span className="sub sm">{fmtDay(s.day)}</span>}</button>)}</div></div>)}</div>;
}

/** Caixa: o que já passou, pelo extrato, e os seis meses seguintes no ritmo atual, sem prêmio. */
export function CashLine({ w }: { w: World }) {
  const T = w.teams[w.userTeam]!, net = monthlyBudget(w, T.id).net; let m = T.money; const past: [number, number][] = [[0, m]];
  for (const l of w.ledger) { const d = l.day - w.day; if (d < -180) break; m -= l.amount; past.unshift([d, m]); }
  const fut: [number, number][] = [[0, T.money], [180, T.money + net * 6]], all = [...past, ...fut].map((p) => p[1]), hi = Math.max(...all, 1e4), lo = Math.min(0, ...all), d0 = Math.min(-30, past[0]![0]), X = (d: number) => 4 + (d - d0) / (180 - d0) * 312, Y = (v: number) => 84 - (v - lo) / (hi - lo) * 72, P = (L: [number, number][]) => 'M' + L.map(([d, v]) => `${X(d).toFixed(1)} ${Y(v).toFixed(1)}`).join('L'), broke = net < 0 ? Math.floor(T.money / -net) : 99;
  return <section className="card"><div className="row sp"><h2>{usd(T.money)}</h2><b className={net < 0 ? 'hotc' : 'tc'}>{net > 0 ? '+' : ''}{usd(net)}/mês</b></div>
    <svg viewBox="0 0 320 104" width="100%" role="img" aria-label={`Caixa hoje ${usd(T.money)}, em seis meses ${usd(T.money + net * 6)}, sem contar prêmios`} fill="none" style={{ marginTop: 6 }}><path d={`M4 ${Y(0)}H316`} stroke="var(--line)" strokeWidth="1.5" /><path d={`${P(past)}L${X(0)} ${Y(lo)}L${X(past[0]![0])} ${Y(lo)}Z`} fill="var(--t)" opacity=".16" className="fade" /><path d={P(past)} pathLength="1" className="draw" stroke="var(--t)" strokeWidth="3" strokeLinejoin="round" /><path d={P(fut)} className="fade" stroke={net < 0 ? 'var(--hot)' : 'var(--t)'} strokeWidth="3" strokeDasharray="5 6" /><circle cx={X(0)} cy={Y(T.money)} r="5" fill="#fff" /><text x={X(0)} y="101" fontSize="12" textAnchor="middle" fill="#c4dbe4">hoje</text><text x="316" y="101" fontSize="12" textAnchor="end" fill="#c4dbe4">6 meses: {usd(T.money + net * 6)}</text></svg>
    {T.money < 0 ? <p className="hotc sm">Caixa negativo.</p> : broke < 6 && <p className="hotc sm">Sem prêmio, o caixa acaba {broke === 0 ? 'neste mês' : `em ${broke} ${broke === 1 ? 'mês' : 'meses'}`}.</p>}</section>;
}
/** Entradas e saídas do mês na mesma régua. */
export function MonthBars({ w }: { w: World }) {
  const b = monthlyBudget(w, w.userTeam), rows: [string, [string, number, string][]][] = [['Entra', [['Patrocínio', b.sponsor, 'var(--t)'], ['Torcida', b.fans, '#ffe0a0']]], ['Sai', [['Salários', b.salaries, 'var(--hot)'], ['Estrutura', b.facilities, '#ffc2a8']]]], top = Math.max(1, ...rows.map((r) => r[1].reduce((s, x) => s + x[1], 0)));
  return <section className="card col">{rows.map(([t, L]) => <div key={t}><div className="row sp"><b>{t}</b><b className="num" style={{ fontSize: 20 }}>{usd(L.reduce((s, x) => s + x[1], 0))}</b></div><span className="bar seg2">{L.map(([k, v, c]) => <i key={k} style={{ width: `${v / top * 100}%`, background: c }} />)}</span><div className="row wrap sm sub" style={{ gap: '2px 14px', marginTop: 4 }}>{L.map(([k, v, c]) => <Key key={k} c={c}>{k} {usd(v)}</Key>)}</div></div>)}</section>;
}
export const Key = ({ c, children }: { c: string; children: ReactNode }) => <span className="row" style={{ gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: c, flex: 'none' }} />{children}</span>;
