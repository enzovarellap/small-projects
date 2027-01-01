import type { GameEvent, World } from '../core/types';
import { fmtDay, fmtFull } from '../core/date';
import { usd } from '../core/money';
import { academyOf, lineup, rosterOf } from '../club';
import { teamOvr } from '../players';
import { bracket, nextEventFor, nextSeriesOf, standings } from '../season';
import { Hq, type Room4 } from './Hq';
import { Sure, dec } from './bits';
/** evento em que o time continua vivo, à espera da próxima rodada */
function waiting(w: World, id: number): GameEvent | undefined {
  return w.events.find((e) => { if (e.status !== 'live' || !e.teams.includes(id)) return false; const last = e.series.filter((s) => s.a === id || s.b === id).at(-1); if (!last) return true;
    if (bracket(e).some((b) => b.series.includes(last))) return last.winner === id;
    const row = standings(e).map((g) => g.rows.find((r) => r.team === id)).filter((r) => !!r).at(-1); return row ? row.status !== 'out' : last.winner === id; });
}
export const inDays = (n: number) => (n <= 0 ? 'Hoje' : n === 1 ? 'Amanhã' : `Em ${n} dias`);
export function Today({ w, run, advance, stop, play, room, decide, fresh }: { w: World; run: boolean; advance: (one: boolean) => void; stop: () => void; play: () => void; room: (r: Room4) => void; decide: (d: string, c: string) => void; fresh: () => void }) {
  const T = w.teams[w.userTeam]!, up = nextSeriesOf(w, T.id), still = up ? undefined : waiting(w, T.id), ev = up || still ? null : nextEventFor(w, T.id), today = !!w.live || (!!up && up.s.day <= w.day), d = w.decisions[0], op = up && w.teams[up.s.a === T.id ? up.s.b : up.s.a];
  if (w.fired) return <div className="col"><h1>O clube trocou de comando</h1><p>A dívida passou de $250 mil por dois meses e a diretoria encerrou seu contrato. Você saiu em {fmtFull(w.day)}, com {T.trophies.length} {T.trophies.length === 1 ? 'título' : 'títulos'}.</p><button className="btn hot big" onClick={fresh}>Começar de novo</button></div>;
  return <div className="two"><div className="col">
    <header className="row sp" style={{ alignItems: 'flex-start' }}><div><b style={{ fontSize: 20 }}>{T.name}</b><br /><span className="sub">{T.rank}º do mundo, força {dec(teamOvr(lineup(w, T.id)), 1)}</span></div><div className="r"><b style={{ fontSize: 20 }} className={T.money < 0 ? 'hotc' : ''}>{usd(T.money)}</b><br /><span className="sub">{fmtFull(w.day)}</span></div></header>
    <Hq off={run} go={room} n={{ team: rosterOf(w, T.id).length, kids: academyOf(w, T.id).length }} /></div>
    <div className="col">
      <div className="card white row sp" style={{ position: 'relative' }}><span className="grow">{w.live ? <><b style={{ fontSize: 17 }}>Partida em andamento</b><br /><span className="sub sm">Continua de onde parou</span></> : up ? <><b style={{ fontSize: 17 }}>{T.name} x {op!.name}</b><br /><span className="sub sm">{up.ev.cal.name}, {up.s.stage}</span></> 
        : still ? <><b style={{ fontSize: 17 }}>{still.cal.name}</b><br /><span className="sub sm">Você segue no torneio. Falta sair a próxima rodada</span></> : ev ? <><b style={{ fontSize: 17 }}>{ev.cal.name}</b><br /><span className="sub sm">Próximo torneio provável{ev.cal.city === 'Online' ? ', online' : `, em ${ev.cal.city}`}</span></> : <b>Sem torneio marcado</b>}</span><b className="nowrap">{w.live ? 'Agora' : up ? inDays(up.s.day - w.day) : ev ? fmtDay(ev.start) : ''}</b></div>
      {run ? <div className="col"><h1 className="pulse" role="status">{fmtFull(w.day)}</h1><button className="btn big" onClick={stop}>Parar</button></div>
        : today ? <button className="btn hot big wide" onClick={play}>{w.live ? 'Voltar à partida' : 'Jogar a partida'}</button>
        : d ? <section className="col" aria-labelledby="dec"><span className="sm" style={{ color: '#ffdf9c', fontWeight: 600 }}>Sua decisão</span><h1 id="dec" style={{ fontSize: 26 }}>{d.title}</h1>{d.choices.map((c) => <button key={c.id} className="opt" onClick={() => decide(d.id, c.id)}><span><b>{c.label}</b><br /><span className="sm sub">{c.detail}</span><br /><b className="tc sm">{c.effect}</b></span></button>)}</section>
        : <div className="col"><button className="btn hot big wide" onClick={() => advance(false)}>Avançar</button><button className="btn wide" onClick={() => advance(true)}>Só um dia</button><p className="sub sm">Avançar para quando tem jogo ou decisão sua.</p></div>}
      <section className="card"><h2>Notícias</h2>{w.news.slice(0, 6).map((n, i) => <p key={i} style={{ padding: '8px 0', borderTop: i ? '1px solid var(--p2)' : 0 }}><span className="sub sm">{fmtDay(n.day)}</span><br />{n.text}</p>)}</section>
      {!run && <Sure className="sub sm" ask="Escolher outro time" onYes={fresh}>Novo jogo</Sure>}
    </div></div>;
}
