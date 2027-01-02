import { useState } from 'react';
import type { GameEvent, Series, World } from '../core/types';
import { fmtDay } from '../core/date';
import { usd } from '../core/money';
import { lineup } from '../club';
import { bracket, formatLabel, standings, tierLabel } from '../season';
import { MAP_NAME } from '../data';
import { winsOf } from '../world';
import { byPublic, ovrView, potView } from '../scout';
import { Credits } from './Credits';
import { span } from './Club';
import { Back, Face, Logo, Tabs, Who } from './bits';
type T = 'cal' | 'rank' | 'news' | 'cred';
export function WorldTab({ w, go }: { w: World; go: (id: number) => void }) {
  const [tab, setTab] = useState<T>('cal'), [ev, setEv] = useState<string | null>(null), [team, setTeam] = useState<number | null>(null), E = w.events.find((e) => e.id === ev);
  if (team) return <TeamView w={w} id={team} go={go} back={() => setTeam(null)} />;
  if (E) return <EventView w={w} ev={E} back={() => setEv(null)} open={setTeam} />;
  return <><h1>Mundo</h1><Tabs label="Partes do mundo" on={tab} set={setTab} items={[['cal', 'Calendário'], ['rank', 'Ranking'], ['news', 'Notícias'], ['cred', 'Créditos']]} />
    {tab === 'cal' ? <div className="col" style={{ gap: 6 }}>{[...w.events].filter((e) => e.year === w.year).sort((a, b) => a.start - b.start).map((e) => <button key={e.id} className="opt" style={e.status === 'live' ? { background: '#fff', color: 'var(--ink)' } : undefined} onClick={() => setEv(e.id)}><span className="num" style={{ width: 62, textAlign: 'left', fontSize: 22, maxWidth: 'none' }}>{fmtDay(e.start)}</span><span className="grow"><b>{e.cal.name}</b><br /><span className="sm">{e.status === 'done' ? `Campeão: ${e.champion ? w.teams[e.champion]?.name : ''}` : `${tierLabel(e.cal.tier)}, ${e.cal.city}, até ${fmtDay(e.end)}${e.cal.dates === 'suposta' ? '. Data suposta' : ''}`}</span></span>{e.status === 'live' && <b>Agora</b>}</button>)}</div>
      : tab === 'rank' ? <section className="card" style={{ padding: '6px 12px' }}><table><thead><tr><th scope="col">Time</th><th scope="col">Pontos</th><th scope="col">Títulos</th></tr></thead><tbody>{Object.values(w.teams).sort((a, b) => a.rank - b.rank).map((t) => <tr key={t.id} className={t.id === w.userTeam ? 'me' : ''}><th scope="row"><button className="row" style={{ minHeight: 44, width: '100%', fontWeight: 600 }} onClick={() => setTeam(t.id)}><span className="num" style={{ width: 32, fontSize: 21 }}>{t.rank}</span><Logo t={t} s={28} />{t.name}</button></th><td>{Math.round(t.points)}</td><td>{t.trophies.length}</td></tr>)}</tbody></table></section>
      : tab === 'cred' ? <Credits /> : <section className="card">{w.news.map((n, i) => <p key={i} style={{ padding: '8px 0', borderTop: i ? '1px solid var(--p2)' : 0 }}><span className="sub sm">{fmtDay(n.day)}</span><br />{n.text}</p>)}</section>}</>;
}
const Line = ({ w, s }: { w: World; s: Series }) => { const [a, b] = winsOf(s.maps), one = s.maps.length === 1 && s.bo === 1, A = one ? s.maps[0]!.score[0] : a, B = one ? s.maps[0]!.score[1] : b; return <div style={{ padding: '7px 0', borderTop: '1px solid var(--p2)' }}><div className="row sp"><span className="grow row" style={{ gap: 6, fontWeight: s.winner === s.a ? 700 : 400 }}>{w.teams[s.a] && <Logo t={w.teams[s.a]!} s={22} />}<span className="cut">{w.teams[s.a]?.name}</span></span><b className="num nowrap" style={{ fontSize: 21 }}>{s.winner ? `${A} x ${B}` : fmtDay(s.day)}</b><span className="grow row" style={{ gap: 6, justifyContent: 'flex-end', fontWeight: s.winner === s.b ? 700 : 400 }}><span className="cut">{w.teams[s.b]?.name}</span>{w.teams[s.b] && <Logo t={w.teams[s.b]!} s={22} />}</span></div>{!one && s.maps.length > 0 && <p className="sub sm" style={{ textAlign: 'center' }}>{s.maps.map((m) => `${MAP_NAME[m.map]} ${m.score.join('-')}`).join(', ')}</p>}</div>; };
function EventView({ w, ev, back, open }: { w: World; ev: GameEvent; back: () => void; open: (id: number) => void }) {
  const st = ev.status === 'next' ? [] : standings(ev), br = ev.status === 'next' ? [] : bracket(ev), rest = ev.series.filter((s) => !br.some((b) => b.series.includes(s)));
  return <div className="col"><Back on={back}>Calendário</Back><h1>{ev.cal.name}</h1><p className="sub">{tierLabel(ev.cal.tier)}, {ev.cal.city}. {fmtDay(ev.start)} a {fmtDay(ev.end)}{ev.cal.dates === 'suposta' ? ' (data suposta)' : ''}. {formatLabel(ev.cal.format)}. {usd(ev.cal.prize)} em prêmios.</p>
    {ev.status === 'next' && <p className="card">Os convites saem no dia do começo, pelo ranking.</p>}
    {ev.placing.length > 0 && <section className="card"><h2>Colocação</h2>{ev.placing.slice(0, 5).map((p) => <div key={p.place} className="row sp" style={{ padding: '6px 0' }}><span>{p.place}</span><b className="r">{p.teams.map((t) => w.teams[t]?.name).join(', ')}</b></div>)}{ev.mvp && w.players[ev.mvp] && <p className="sub">MVP: {w.players[ev.mvp]!.nick}</p>}</section>}
    {br.map((b) => <section className="card" key={b.round}><h2>{b.round}</h2>{b.series.map((s) => <Line key={s.id} w={w} s={s} />)}</section>)}
    {[...st].reverse().map((g) => <section className="card" key={g.stage}><h2>{g.stage}</h2><table><thead><tr><th scope="col">Time</th><th scope="col">V-D</th><th scope="col">Situação</th></tr></thead><tbody>{g.rows.map((r) => <tr key={r.team} className={`${r.team === w.userTeam ? 'me' : ''} ${r.status === 'out' ? 'out' : ''}`}><th scope="row"><button style={{ minHeight: 44, fontWeight: 600 }} onClick={() => open(r.team)}>{w.teams[r.team]?.name}</button></th><td>{r.w}-{r.l}</td><td>{r.status === 'through' ? 'Passou' : r.status === 'out' ? 'Caiu' : 'Vivo'}</td></tr>)}</tbody></table></section>)}
    {rest.length > 0 && <details className="card"><summary style={{ minHeight: 44, lineHeight: '44px', fontWeight: 600 }}>Todos os jogos ({rest.length})</summary>{[...rest].reverse().map((s) => <Line key={s.id} w={w} s={s} />)}</details>}</div>;
}
function TeamView({ w, id, go, back }: { w: World; id: number; go: (id: number) => void; back: () => void }) {
  const t = w.teams[id]!;
  return <div className="col"><Back on={back}>Voltar</Back><header className="row" style={{ gap: 14 }}><Logo t={t} s={72} /><div><h1>{t.name}</h1><p className="sub">{t.rank}º do mundo, {Math.round(t.points)} pontos</p></div></header><section className="card" style={{ padding: '6px 12px' }}><table><thead><tr><th scope="col">Jogador</th><th scope="col">OVR</th><th scope="col">Teto</th></tr></thead><tbody>{[...lineup(w, id)].sort(byPublic(w)).map((p) => <tr key={p.id}><th scope="row"><span className="row" style={{ gap: 8 }}><Face w={w} p={p} s={38} /><Who w={w} p={p} go={go} /></span></th><td className="nowrap">{span(ovrView(w, p))}</td><td className="nowrap">{span(potView(w, p))}</td></tr>)}</tbody></table></section>
    {t.trophies.length > 0 && <section className="card"><h2>Títulos</h2>{t.trophies.map((x, i) => <p key={i}>{fmtDay(x.day)}: {x.event}</p>)}</section>}</div>;
}
