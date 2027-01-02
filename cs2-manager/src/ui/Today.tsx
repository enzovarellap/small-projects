import { useEffect, useState, type ReactNode } from 'react';
import type { GameEvent, Series, World } from '../core/types';
import { fmtDay, fmtFull } from '../core/date';
import { usd } from '../core/money';
import { academyOf, lineup, rosterOf } from '../club';
import { teamOvr } from '../players';
import { bracket, nextEventFor, nextSeriesOf, standings } from '../season';
import { Hq, type Room4 } from './Hq';
import { firedWhy } from '../career';
import { Offers } from './Coach';
import { OffPanel } from './Off';
import { odds, winsOf } from '../world';
import { MAP_NAME } from '../data';
import { Beam, Count } from './fx';
import { Logo, Sure, dec, pct } from './bits';
/** evento em que o time continua vivo, à espera da próxima rodada */
function waiting(w: World, id: number): GameEvent | undefined {
  return w.events.find((e) => { if (e.status !== 'live' || !e.teams.includes(id)) return false; const last = e.series.filter((s) => s.a === id || s.b === id).at(-1); if (!last) return true;
    if (bracket(e).some((b) => b.series.includes(last))) return last.winner === id;
    const row = standings(e).map((g) => g.rows.find((r) => r.team === id)).filter((r) => !!r).at(-1); return row ? row.status !== 'out' : last.winner === id; });
}
export const inDays = (n: number) => (n <= 0 ? 'Hoje' : n === 1 ? 'Amanhã' : `Em ${n} dias`);
/** última série do time, se foi nesta semana */
const lastGame = (w: World): { ev: GameEvent; s: Series } | undefined => w.events.flatMap((ev) => ev.series.filter((s) => s.winner && s.maps.length && (s.a === w.userTeam || s.b === w.userTeam) && s.day >= w.day - 7).map((s) => ({ ev, s }))).sort((a, b) => a.s.day - b.s.day || a.s.id - b.s.id).at(-1);
interface P { w: World; run: boolean; advance: (how: 'week' | 'game' | 'day') => void; stop: () => void; play: () => void; room: (r: Room4) => void; go: (id: number) => void; decide: (d: string, c: string) => void; fresh: () => void; commit: () => void; say: (t: string) => void }
/** A semana em cartões: uma coisa por vez. Cada cartão visto fica marcado em w.flags para não voltar. */
function cards(w: World): string[] {
  const out: string[] = [], seen = (k: string, v: number | string) => w.flags[`card.${k}`] === v, g = lastGame(w);
  if (w.off) return ['off'];
  if (g && !seen('result', g.s.eventId + g.s.id)) out.push('result');
  if (w.offers.length && !seen('offer', w.offers.map((o) => o.team).join())) out.push('offer');
  if (w.scout.report.some((r) => r.day > w.day - 7) && !seen('scout', w.scout.report[0]!.day)) out.push('scout');
  if (w.coach.points > 0 && !seen('points', w.coach.level)) out.push('points');
  const end = rosterOf(w, w.userTeam).find((p) => p.contractEnd - w.day < 45 && !seen(`c${p.id}`, p.contractEnd)); if (end) out.push(`contract${end.id}`);
  if (w.decisions[0]) out.push('dec');
  return [...out, 'go'];
}
export function Today({ w, run, advance, stop, play, room, go, decide, fresh, commit, say }: P) {
  const T = w.teams[w.userTeam]!, up = nextSeriesOf(w, T.id), still = up ? undefined : waiting(w, T.id), ev = up || still ? null : nextEventFor(w, T.id), today = !!w.live || (!!up && up.s.day <= w.day), d = w.decisions[0], op = up && w.teams[up.s.a === T.id ? up.s.b : up.s.a];
  const L = cards(w), k = L[0]!, [total, setTotal] = useState(L.length); useEffect(() => setTotal(cards(w).length), [w.day, run]); // eslint-disable-line
  if (w.fired) return <div className="col"><h1>O clube trocou de comando</h1><p>{firedWhy(w) === 'metas' ? 'As metas não foram cumpridas e a diretoria encerrou seu contrato.' : 'A dívida passou de $250 mil por dois meses e a diretoria encerrou seu contrato.'} Você saiu em {fmtFull(w.day)}, com {T.trophies.length} {T.trophies.length === 1 ? 'título' : 'títulos'}.</p>{w.offers.length > 0 && <><h2>Quem quer você agora</h2><Offers w={w} commit={commit} say={say} moved={() => {}} /></>}<button className="btn big" onClick={fresh}>Começar de novo</button></div>;
  const seen = (key: string, v: number | string) => { w.flags[`card.${key}`] = v; commit(); }, n = Math.max(total, L.length);
  const Card = ({ kicker, title, children, white }: { kicker: string; title: ReactNode; children: ReactNode; white?: boolean }) => <section className={`deck deal ${white ? 'go' : ''}`} aria-labelledby={k === 'dec' ? 'dec' : 'card'}>{n > 1 && <div className="steps" aria-label={`Passo ${n - L.length + 1} de ${n}`} role="img">{Array.from({ length: n }, (_, i) => <i key={i} className={i <= n - L.length ? 'on' : ''} />)}</div>}<span className="sub">{kicker}</span><h1 id={k === 'dec' ? 'dec' : 'card'} style={{ fontSize: 27 }}>{title}</h1>{children}</section>;
  const card = (): ReactNode => {
    if (k === 'result') { const { ev: e, s } = lastGame(w)!, me = s.a === T.id ? 0 : 1, sc = winsOf(s.maps), o = w.teams[me ? s.a : s.b]!, won = s.winner === T.id, mvp = s.mvp ? w.players[s.mvp] : undefined;
      return Card({ kicker: `${e.cal.name}, ${s.stage}`, title: won ? `Vitória sobre ${o.name}` : `Derrota para ${o.name}`, children: <><div className="vs"><span><Logo t={T} s={60} /></span><b className="num" style={{ fontSize: 50 }}>{sc[me]} a {sc[1 - me]}</b><span><Logo t={o} s={60} /></span></div><p className="sub">{s.maps.map((m) => `${MAP_NAME[m.map]} ${m.score[me]}-${m.score[1 - me]}`).join(', ')}.{mvp ? ` Melhor em campo: ${mvp.nick}.` : ''}</p><button className="btn hot big" onClick={() => seen('result', s.eventId + s.id)}>Seguir</button></> }); }
    if (k === 'offer') return Card({ kicker: 'Proposta de trabalho', title: w.offers.length === 1 ? `${w.teams[w.offers[0]!.team]!.name} quer você` : `${w.offers.length} times querem você`, children: <><div className="row">{w.offers.slice(0, 4).map((o) => <Logo key={o.team} t={w.teams[o.team]!} s={54} />)}</div><p className="sub">{w.offers[0]!.why}</p><button className="btn hot big" onClick={() => room('tecnico')}>Ver a proposta</button><button className="btn" onClick={() => seen('offer', w.offers.map((o) => o.team).join())}>Fico onde estou</button></> });
    if (k === 'scout') { const r = w.scout.report.filter((x) => x.day > w.day - 7); return Card({ kicker: 'Olheiro', title: 'O que mudou na semana', children: <>{r.slice(0, 4).map((x, i) => <p key={i} className={x.good === false ? 'hotc' : ''}>{x.text}</p>)}<button className="btn hot big" onClick={() => { seen('scout', r[0]!.day); room('mercado'); }}>Abrir o olheiro</button><button className="btn" onClick={() => seen('scout', r[0]!.day)}>Seguir</button></> }); }
    if (k === 'points') return Card({ kicker: `Técnico, nível ${w.coach.level}`, title: w.coach.points === 1 ? 'Um ponto para gastar' : `${w.coach.points} pontos para gastar`, children: <><p className="sub">Escolha em que você melhora. Vale para o time todo.</p><button className="btn hot big" onClick={() => { seen('points', w.coach.level); room('tecnico'); }}>Abrir a árvore</button><button className="btn" onClick={() => seen('points', w.coach.level)}>Depois</button></> });
    if (k.startsWith('contract')) { const p = w.players[+k.slice(8)]!; return Card({ kicker: 'Contrato', title: `O contrato de ${p.nick} acaba em ${Math.max(0, p.contractEnd - w.day)} dias`, children: <><p className="sub">Sem renovar, ele sai de graça.</p><button className="btn hot big" onClick={() => { seen(`c${p.id}`, p.contractEnd); go(p.id); }}>Renovar</button><button className="btn" onClick={() => seen(`c${p.id}`, p.contractEnd)}>Deixar correr</button></> }); }
    if (k === 'dec' && d) return Card({ kicker: 'Sua decisão', title: d.title, children: d.choices.map((c) => <button key={c.id} className="opt" style={{ background: 'var(--p2)' }} onClick={() => decide(d.id, c.id)}><span><b>{c.label}</b><br /><span className="sm sub">{c.detail}</span><br /><b className="tc sm">{c.effect}</b></span></button>) });
    if (w.live || (up && op)) return Card({ white: true, kicker: w.live ? 'Partida em andamento' : `${up!.ev.cal.name}, ${up!.s.stage}`, title: today ? (w.live ? 'Continua de onde parou' : 'Hoje tem jogo') : `${inDays(up!.s.day - w.day)}: ${op!.name}`, children: <>{op && <><div className="vs"><span><Logo t={T} s={64} /><b className="cut">{T.name}</b></span><b className="num" style={{ fontSize: 30 }}>x</b><span><Logo t={op} s={64} /><b className="cut">{op.name}</b></span></div><p className="sub">{op.rank}º do mundo. Sua chance por mapa: {pct(odds(w, T.id, op.id))}.</p></>}{today ? <button className="btn hot big" onClick={play}>{w.live ? 'Voltar à partida' : 'Jogar a partida'}</button> : <Go />}</> });
    return Card({ white: true, kicker: still ? 'Torneio em andamento' : 'Próximo torneio provável', title: still?.cal.name ?? ev?.cal.name ?? 'Sem torneio marcado', children: <><p className="sub">{still ? 'Você segue no torneio. Falta sair a próxima rodada.' : ev ? `${ev.cal.city === 'Online' ? 'Online' : ev.cal.city}, começa em ${fmtDay(ev.start)}.` : 'O calendário novo sai em 1º de janeiro.'}</p><Go /></> });
  };
  const Go = () => <><button className="btn hot big" onClick={() => advance('week')}>Avançar a semana</button><div className="row"><button className="btn grow" onClick={() => advance('game')}>Até o próximo jogo</button><button className="btn" onClick={() => advance('day')}>Só um dia</button></div></>;
  return <div className="two"><div className="col">
    <header className="row sp"><div className="row grow"><Logo t={T} s={46} /><div className="grow"><b className="cut" style={{ fontSize: 20, display: 'block' }}>{T.name}</b><span className="sub">{T.rank}º do mundo, força {dec(teamOvr(lineup(w, T.id)), 1)}</span></div></div><div className="r"><b style={{ fontSize: 20 }} className={T.money < 0 ? 'hotc' : ''}><Count v={T.money} show={usd} /></b><br /><span className="sub nowrap">{fmtFull(w.day)}</span></div></header>
    {run ? <section className="deck"><span className="sub">Os dias passam</span><h1 className="pulse" role="status">{fmtFull(w.day)}</h1><button className="btn big" style={{ background: 'var(--p2)' }} onClick={stop}>Parar</button></section>
      : k === 'off' ? <OffPanel w={w} go={(x) => (x === 'mercado' ? room(x) : go(x))} commit={commit} say={say} next={() => advance('week')} /> : <Beam key={`${w.day}${k}`} on={k === 'go' && today}>{card()}</Beam>}</div>
    <div className="col"><Hq off={run} go={room} n={{ team: rosterOf(w, T.id).length, kids: academyOf(w, T.id).length }} />
      <section className="card"><h2>Notícias</h2>{w.news.slice(0, 6).map((x, i) => <p key={i} style={{ padding: '8px 0', borderTop: i ? '1px solid var(--p2)' : 0 }}><span className="sub sm">{fmtDay(x.day)}</span><br />{x.text}</p>)}</section>
      {!run && <Sure className="sub sm" ask="Escolher outro time" onYes={fresh}>Novo jogo</Sure>}
    </div></div>;
}
