import { useState } from 'react';
import type { World } from '../core/types';
import * as club from '../club';
import { nextSeriesOf } from '../season';
import { Bar } from './bits';
const DAY = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const ART: Record<club.Work | 'X', string> = { T: 'M4 18L10 8M10 8l5 7M15 15l5-9M17 6h3v3', M: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', I: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 12h.01', C: 'M3 7h13v10H3zM16 11l5-3v8l-5-3', D: 'M19 14A8 8 0 1 1 10 5a6.500 6.500 0 0 0 9 9z', X: 'M5 5l14 14M19 5L5 19' };
const Icon = ({ k }: { k: club.Work | 'X' }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ART[k]} /></svg>;
/** Semana de treino: um toque escolhe o dia, outro troca o trabalho. */
export function Week({ w, commit, off }: { w: World; commit: () => void; off?: boolean }) {
  const [at, setAt] = useState<number | null>(null), plan = club.planOf(w), now = club.dayIx(w.day), up = nextSeriesOf(w, w.userTeam), game = (i: number) => !!up && up.s.day === w.day - now + i, L = club.rosterOf(w, w.userTeam), avg = (k: 'energy' | 'load') => L.reduce((s, p) => s + (p[k] ?? 0), 0) / Math.max(1, L.length), load = avg('load'), name = (k: string) => club.WORKS.find((x) => x.key === k)!;
  const sel = at === null ? null : name(plan[at]!);
  return <section className="card col" aria-labelledby="week"><h2 id="week">Semana</h2>
    <div className="week" role="group" aria-label="Dias">{DAY.map((d, i) => { const k = plan[i] as club.Work; return <button key={d} disabled={off} className={i === now ? 'now' : ''} aria-pressed={at === i} aria-label={`${d}: ${game(i) ? 'jogo' : name(k).name}${i === now ? ', hoje' : ''}`} onClick={() => setAt(at === i ? null : i)}><span>{d}</span>{game(i) ? <b className="tc" style={{ fontSize: 13 }}>Jogo</b> : <Icon k={k} />}</button>; })}</div>
    {sel && <div className="col deal"><div className="pick5" role="group" aria-label={`Trabalho de ${DAY[at!]}`}>{club.WORKS.map((x) => <button key={x.key} aria-pressed={sel.key === x.key} onClick={() => { club.setPlan(w, at!, x.key); commit(); }}><Icon k={x.key} />{x.name}</button>)}</div><p className="sm"><b className="tc">+ {sel.gain}</b> <span className="sub">{sel.cost}</span></p></div>}
    <div className="grid2" style={{ gap: 14 }}><div><div className="row sp sm"><span className="sub">Energia</span><b>{Math.round(avg('energy'))}</b></div><Bar v={avg('energy')} /></div><div><div className="row sp sm"><span className="sub">Desgaste</span><b className={load > 70 ? 'hotc' : ''}>{Math.round(load)}</b></div><span className="bar mark" style={{ display: 'block' }}><i style={{ width: `${load}%`, background: load > 70 ? 'var(--hot)' : '#8fb3c1' }} /><em style={{ left: '70%' }} title="Acima daqui a forma cai" /></span></div></div>
  </section>;
}
