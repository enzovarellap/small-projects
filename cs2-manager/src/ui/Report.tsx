import { useMemo, useState } from 'react';
import type { MapResult, StatLine, VetoStep, World } from '../core/types';
import { MAP_NAME } from '../data';
import * as eng from '../engine';
import { winsOf } from '../world';
import { Strip } from './charts';
import { Face, Logo, dec } from './bits';

const sw = (v: number) => { const x = +v.toFixed(1); return `${x > 0 ? '+' : ''}${dec(x === 0 ? 0 : x, 1)}%`; };
export function Board({ w, stats, ids, title }: { w: World; stats: Record<number, StatLine>; ids: number[]; title: string }) {
  return <section className="card"><h2>{title}</h2><table><thead><tr><th scope="col">Jogador</th><th scope="col">K-D</th><th scope="col">ADR</th><th scope="col">KAST</th><th scope="col">Swing</th><th scope="col">Rating</th></tr></thead><tbody>{ids.filter((i) => stats[i]).sort((a, b) => eng.rating(stats[b]!) - eng.rating(stats[a]!)).map((i) => { const s = stats[i]!, n = Math.max(1, s.rounds), r = eng.rating(s); return <tr key={i}><th scope="row">{w.players[i]?.nick ?? '?'}</th><td className="nowrap">{s.k}-{s.d}</td><td>{Math.round(s.dmg / n)}</td><td>{Math.round(s.kast / n * 100)}%</td><td>{sw(s.swing / n * 100)}</td><td><b className={r >= 1.1 ? 'hotc' : ''}>{dec(r)}</b></td></tr>; })}</tbody></table></section>;
}
/** 8-4, 5-6: placar de cada metade, do ponto de vista de me */
const halves = (m: MapResult, me: 0 | 1) => { if (!m.hist) return ''; const L = eng.readHist(m.hist), f = (a: number, b: number) => { const x = L.slice(a, b), n = x.filter((r) => r.winner === me).length; return `${n}-${x.length - n}`; }; return [f(0, 12), L.length > 12 && f(12, 24), L.length > 24 && f(24, L.length)].filter(Boolean).join(', '); };
export const addAll = (L: MapResult[]) => { const o: Record<number, StatLine> = {}; for (const m of L) for (const k in m.stats) eng.addLine(o[+k] ??= eng.emptyLine(), m.stats[k]!); return o; };

/** Página da partida, na ordem da HLTV: placar, mapas, rounds, tabela e melhor em campo. */
export function Report({ w, a, b, results, veto, top = 0, mvp, go, map, setMap }: { w: World; a: number; b: number; results: MapResult[]; veto?: VetoStep[]; /** time mostrado primeiro */ top?: 0 | 1; mvp?: number; /** mapa escolhido, quando quem abriu guarda o lugar */ map?: number; setMap?: (m: number) => void; go?: (id: number) => void }) {
  const T = [w.teams[a]!, w.teams[b]!], o = (1 - top) as 0 | 1, sc = winsOf(results), one = results.length === 1, [own, setOwn] = useState(one ? 0 : -1), at = one ? 0 : map ?? own, setAt = setMap ?? setOwn, m = results[at], S = useMemo(() => (m ? m.stats : addAll(results)), [results, at]), any = Object.keys(S).length > 0; // eslint-disable-line
  const ids = (t: 0 | 1): number[] => (m ?? results[0])?.five?.[t] ?? Object.keys(S).map(Number).filter((i) => w.players[i]?.teamId === T[t]!.id), best = mvp !== undefined ? w.players[mvp] : undefined, line = best && addAll(results)[best.id];
  const seen = new Set([...ids(0), ...ids(1)]), rest = Object.keys(S).map(Number).filter((i) => !seen.has(i)); // save antigo não diz por quem jogou
  return <div className="col"><div className="vs"><span><Logo t={T[top]!} s={64} /><b className="cut">{T[top]!.name}</b></span><b className="num nowrap" style={{ fontSize: 50 }}>{one ? `${results[0]!.score[top]}-${results[0]!.score[o]}` : `${sc[top]}-${sc[o]}`}</b><span><Logo t={T[o]!} s={64} /><b className="cut">{T[o]!.name}</b></span></div>
    {veto && veto.length > 0 && <p className="sub sm" style={{ textAlign: 'center' }}>{veto.map((v, i) => <span key={i}>{i > 0 && ', '}{v.act === 'ban' ? <s>{MAP_NAME[v.map]}</s> : <b style={{ color: '#fff' }}>{MAP_NAME[v.map]}</b>}{v.team !== null && <span> ({T[v.team]!.tag})</span>}</span>)}</p>}
    {!one && <div className="tiles" role="group" aria-label="Mapas">{[-1, ...results.map((_, i) => i)].map((i) => { const x = results[i]; return <button key={i} className="tile" aria-pressed={i === at} onClick={() => setAt(i)}><span className="sm cut">{x ? MAP_NAME[x.map] : 'Total'}</span><b className="num nowrap">{x ? `${x.score[top]}-${x.score[o]}` : `${sc[top]}-${sc[o]}`}</b></button>; })}</div>}
    {(m ? [m] : results).map((x, i) => x.hist && <section className="card" key={i}><div className="row sp" style={{ marginBottom: 6 }}><b>{MAP_NAME[x.map]}</b><span className="sub sm">{halves(x, top)}</span></div><Strip L={eng.readHist(x.hist)} top={top} names={[T[0]!.name, T[1]!.name]} /></section>)}
    {best && line && <button className="card row" disabled={!go} style={{ opacity: 1 }} onClick={() => go?.(best.id)}><Face w={w} p={best} s={52} /><span className="grow"><span className="sub sm">Melhor da partida</span><br /><b style={{ fontSize: 20 }}>{best.nick}</b></span><b className="num hotc" style={{ fontSize: 40 }}>{dec(eng.rating(line))}</b></button>}
    {any ? ([top, o] as const).map((t) => <Board key={t} w={w} stats={S} ids={ids(t)} title={T[t]!.name} />) : null}{rest.length > 0 && <Board w={w} stats={S} ids={rest} title="Mudaram de time" />}</div>;
}
