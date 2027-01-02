import { useEffect, useState, type ReactNode } from 'react';
import type { GameEvent, Series, World } from '../core/types';
import { fmtDay, fmtFull } from '../core/date';
import { usd } from '../core/money';
import { academyOf, lineup, rosterOf } from '../club';
import { teamOvr } from '../players';
import { bracket, nextEventFor, nextSeriesOf, standings, tierLabel } from '../season';
import { Hq, type Room4 } from './Hq';
import { firedWhy } from '../career';
import { Offers } from './Coach';
import { OffPanel } from './Off';
import { odds, winsOf } from '../world';
import { MAP_NAME } from '../data';
import { rating } from '../engine';
import { addAll } from './Report';
import { Duel, Move, WL, gamesOf } from './charts';
import { Beam, Count } from './fx';
import { Week } from './Week';
import { RankRow, type At } from './WorldTab';
import { Face, Logo, Sure, dec } from './bits';
/** evento em que o time continua vivo, à espera da próxima rodada */
function waiting(w: World, id: number): GameEvent | undefined {
  return w.events.find((e) => { if (e.status !== 'live' || !e.teams.includes(id)) return false; const last = e.series.filter((s) => s.a === id || s.b === id).at(-1); if (!last) return true;
    if (bracket(e).some((b) => b.series.includes(last))) return last.winner === id;
    const row = standings(e).map((g) => g.rows.find((r) => r.team === id)).filter((r) => !!r).at(-1); return row ? row.status !== 'out' : last.winner === id; });
}
export const inDays = (n: number) => (n <= 0 ? 'Hoje' : n === 1 ? 'Amanhã' : `Em ${n} dias`);
/** última série do time, se foi nesta semana */
const lastGame = (w: World): { ev: GameEvent; s: Series } | undefined => w.events.flatMap((ev) => ev.series.filter((s) => s.winner && s.maps.length && (s.a === w.userTeam || s.b === w.userTeam) && s.day >= w.day - 7).map((s) => ({ ev, s }))).sort((a, b) => a.s.day - b.s.day || a.s.id - b.s.id).at(-1);
const best = (s: Series, id: number): number => { const l = addAll(s.maps)[id]; return l ? rating(l) : 1; };
interface P { w: World; run: boolean; advance: (how: 'week' | 'game' | 'day') => void; stop: () => void; play: () => void; room: (r: Room4) => void; open: (x: Partial<At>) => void; go: (id: number) => void; decide: (d: string, c: string) => void; fresh: () => void; commit: () => void; say: (t: string) => void }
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
export function Today({ w, run, advance, stop, play, room, open, go, decide, fresh, commit, say }: P) {
  const T = w.teams[w.userTeam]!, up = nextSeriesOf(w, T.id), still = up ? undefined : waiting(w, T.id), ev = up || still ? null : nextEventFor(w, T.id), today = !!w.live || (!!up && up.s.day <= w.day), d = w.decisions[0], op = up && w.teams[up.s.a === T.id ? up.s.b : up.s.a];
  const L = cards(w), k = L[0]!, [total, setTotal] = useState(L.length); useEffect(() => setTotal(cards(w).length), [w.day, run]); // eslint-disable-line
  if (w.fired) return <div className="col"><h1>O clube trocou de comando</h1><p>{firedWhy(w) === 'metas' ? 'As metas não foram cumpridas e a diretoria encerrou seu contrato.' : 'A dívida passou de $250 mil por dois meses e a diretoria encerrou seu contrato.'} {fmtFull(w.day)}, com {T.trophies.length} {T.trophies.length === 1 ? 'título' : 'títulos'}.</p>{w.offers.length > 0 && <><h2>Quem quer você agora</h2><Offers w={w} commit={commit} say={say} moved={() => {}} /></>}<button className="btn big" onClick={fresh}>Começar de novo</button></div>;
  const seen = (key: string, v: number | string) => { w.flags[`card.${key}`] = v; commit(); }, n = Math.max(total, L.length);
  const Card = ({ kicker, title, children, white }: { kicker: string; title: ReactNode; children: ReactNode; white?: boolean }) => <section className={`deck deal ${white ? 'go' : ''}`} aria-labelledby={k === 'dec' ? 'dec' : 'card'}>{n > 1 && <div className="steps" aria-label={`Passo ${n - L.length + 1} de ${n}`} role="img">{Array.from({ length: n }, (_, i) => <i key={i} className={i <= n - L.length ? 'on' : ''} />)}</div>}<span className="sub">{kicker}</span><h1 id={k === 'dec' ? 'dec' : 'card'} style={{ fontSize: 27 }}>{title}</h1>{children}</section>;
  const card = (): ReactNode => {
    if (k === 'result') { const { ev: e, s } = lastGame(w)!, me = s.a === T.id ? 0 : 1, sc = winsOf(s.maps), o = w.teams[me ? s.a : s.b]!, won = s.winner === T.id, mvp = s.mvp ? w.players[s.mvp] : undefined;
      return Card({ kicker: `${e.cal.name}, ${s.stage}`, title: won ? `Vitória sobre ${o.name}` : `Derrota para ${o.name}`, children: <><div className="vs"><span><Logo t={T} s={60} /></span><b className="num" style={{ fontSize: 50 }}>{s.bo === 1 ? s.maps[0]!.score[me] : sc[me]}-{s.bo === 1 ? s.maps[0]!.score[1 - me] : sc[1 - me]}</b><span><Logo t={o} s={60} /></span></div><div className="tiles">{s.maps.map((m, i) => <span className="tile" style={{ background: 'var(--p2)' }} key={i}><span className="sm cut">{MAP_NAME[m.map]}</span><b className={`num ${m.winner === me ? 'tc' : ''}`}>{m.score[me]}-{m.score[1 - me]}</b></span>)}</div>{mvp && <div className="row"><Face w={w} p={mvp} s={42} /><span className="grow"><span className="sub sm">Melhor da partida</span><br /><b>{mvp.nick}</b></span><b className="num hotc" style={{ fontSize: 30 }}>{dec(best(s, mvp.id))}</b></div>}<button className="btn hot big" onClick={() => seen('result', s.eventId + s.id)}>Seguir</button><button className="btn" style={{ background: 'var(--p2)' }} onClick={() => open({ ev: e.id, s: s.id })}>Estatísticas</button></> }); }
    if (k === 'offer') return Card({ kicker: 'Proposta de trabalho', title: w.offers.length === 1 ? `${w.teams[w.offers[0]!.team]!.name} quer você` : `${w.offers.length} times querem você`, children: <><div className="row">{w.offers.slice(0, 4).map((o) => <Logo key={o.team} t={w.teams[o.team]!} s={54} />)}</div><p className="sub">{w.offers[0]!.why}</p><button className="btn hot big" onClick={() => room('tecnico')}>Ver a proposta</button><button className="btn" onClick={() => seen('offer', w.offers.map((o) => o.team).join())}>Fico onde estou</button></> });
    if (k === 'scout') { const r = w.scout.report.filter((x) => x.day > w.day - 7); return Card({ kicker: 'Olheiro', title: 'O que mudou na semana', children: <>{r.slice(0, 4).map((x, i) => <p key={i} className={x.good === false ? 'hotc' : ''}>{x.text}</p>)}<button className="btn hot big" onClick={() => { seen('scout', r[0]!.day); room('mercado'); }}>Abrir o olheiro</button><button className="btn" onClick={() => seen('scout', r[0]!.day)}>Seguir</button></> }); }
    if (k === 'points') return Card({ kicker: `Técnico, nível ${w.coach.level}`, title: w.coach.points === 1 ? 'Um ponto para gastar' : `${w.coach.points} pontos para gastar`, children: <><button className="btn hot big" onClick={() => { seen('points', w.coach.level); room('tecnico'); }}>Abrir a árvore</button><button className="btn" onClick={() => seen('points', w.coach.level)}>Depois</button></> });
    if (k.startsWith('contract')) { const p = w.players[+k.slice(8)]!; return Card({ kicker: 'Contrato', title: `O contrato de ${p.nick} acaba em ${Math.max(0, p.contractEnd - w.day)} dias`, children: <><button className="btn hot big" onClick={() => { seen(`c${p.id}`, p.contractEnd); go(p.id); }}>Renovar</button><button className="btn" onClick={() => seen(`c${p.id}`, p.contractEnd)}>Deixar correr</button></> }); }
    if (k === 'dec' && d) return Card({ kicker: 'Sua decisão', title: d.title, children: d.choices.map((c) => <button key={c.id} className="opt" style={{ background: 'var(--p2)' }} onClick={() => decide(d.id, c.id)}><span><b>{c.label}</b><br /><span className="sm sub">{c.detail}</span><br /><b className="tc sm">{c.effect}</b></span></button>) });
    if (w.live || (up && op)) return Card({ white: true, kicker: w.live ? 'Partida em andamento' : `${up!.ev.cal.name}, ${up!.s.stage}`, title: today ? (w.live ? 'Continua de onde parou' : 'Hoje tem jogo') : `${inDays(up!.s.day - w.day)}: ${op!.name}`, children: <>{op && <><div className="vs"><span><Logo t={T} s={64} /><b className="cut">{T.name}</b><WL w={w} id={T.id} /></span><span className="col" style={{ gap: 2 }}><b className="num" style={{ fontSize: 24 }}>MD{up?.s.bo ?? ''}</b></span><span><Logo t={op} s={64} /><b className="cut">{op.name}</b><WL w={w} id={op.id} /></span></div><Duel v={odds(w, T.id, op.id)} label="por mapa" /></>}{today ? <button className="btn hot big" onClick={play}>{w.live ? 'Voltar à partida' : 'Jogar a partida'}</button> : <Go />}</> });
    return Card({ white: true, kicker: still ? 'Torneio em andamento' : ev ? (ev.teams.includes(T.id) ? 'Convite confirmado' : 'Convite provável') : 'Calendário', title: still?.cal.name ?? ev?.cal.name ?? w.events.some((e) => e.status === 'next') ? 'Aguardando convite' : 'Fim de temporada', children: <><p className="sub">{still ? 'Você segue vivo. A próxima rodada ainda vai sair.' : ev ? `${ev.cal.city}, ${fmtDay(ev.start)}.` : w.events.some((e) => e.status === 'next') ? 'Suba no ranking para entrar nos torneios.' : 'O calendário novo sai em 1º de janeiro.'}</p><Go /></> });
  };
  const Go = () => <><button className="btn hot big" onClick={() => advance('week')}>Avançar a semana</button><div className="row"><button className="btn grow" onClick={() => advance('game')}>Até o próximo jogo</button><button className="btn" onClick={() => advance('day')}>Só um dia</button></div></>;
  return <div className="two"><div className="col">
    <header className="row sp"><div className="row grow"><Logo t={T} s={46} /><div className="grow"><b className="cut" style={{ fontSize: 20, display: 'block' }}>{T.name}</b><span className="row" style={{ gap: 6 }}><b className="num" style={{ fontSize: 20 }}>{T.rank}º</b><Move rank={T.rank} was={T.prevRank} /><span className="vh"> do mundo, força {dec(teamOvr(lineup(w, T.id)), 1)}</span><WL w={w} id={T.id} n={3} /></span></div></div><div className="r"><b style={{ fontSize: 20 }} className={T.money < 0 ? 'hotc' : ''}><Count v={T.money} show={usd} /></b><br /><span className="sub sm nowrap">{fmtFull(w.day)}</span></div></header>
    {run ? <section className="deck"><span className="sub">Os dias passam</span><h1 className="pulse" role="status">{fmtFull(w.day)}</h1><button className="btn big" style={{ background: 'var(--p2)' }} onClick={stop}>Parar</button></section>
      : k === 'off' ? <OffPanel w={w} go={(x) => (x === 'mercado' ? room(x) : go(x))} commit={commit} say={say} next={() => advance('week')} /> : <Beam key={`${w.day}${k}`} on={k === 'go' && today}>{card()}</Beam>}<Week w={w} commit={commit} off={run} /><Games w={w} open={open} /></div>
    <div className="col"><section className="card sec"><h2>Ranking</h2>{Object.values(w.teams).filter((t) => t.rank <= 5 || t.id === T.id).sort((a, b) => a.rank - b.rank).map((t) => <RankRow key={t.id} w={w} id={t.id} open={(team) => open({ tab: 'rank', team })} />)}<button className="more" onClick={() => open({ tab: 'rank' })}>Ranking completo</button></section><Hq off={run} go={room} n={{ team: rosterOf(w, T.id).length, kids: academyOf(w, T.id).length }} />
      <section className="card"><h2>Notícias</h2>{w.news.slice(0, 3).map((x, i) => <p key={i} style={{ padding: '8px 0', borderTop: i ? '1px solid var(--p2)' : 0 }}><span className="sub sm">{fmtDay(x.day)}</span><br />{x.text}</p>)}<button className="more" style={{ width: '100%' }} onClick={() => open({ tab: 'news' })}>Todas</button></section>
      {!run && <Sure className="sub sm" ask="Escolher outro time" onYes={fresh}>Novo jogo</Sure>}
    </div></div>;
}
/** Próximos torneios com convite e últimos resultados */
function Games({ w, open }: { w: World; open: P['open'] }) {
  const next = w.events.filter((e) => e.status === 'next' && e.teams.includes(w.userTeam)).sort((a, b) => a.start - b.start).slice(0, 3), G = gamesOf(w, w.userTeam, 4);
  if (!next.length && !G.length) return null;
  return <section className="card sec"><h2>Jogos</h2>
    {next.map((e) => <button key={e.id} className="line" onClick={() => open({ ev: e.id })}><b className="num" style={{ width: 58, fontSize: 19 }}>{fmtDay(e.start)}</b><span className="grow cut"><b>{e.cal.name}</b></span><span className="sub sm">{tierLabel(e.cal.tier)}</span></button>)}
    {G.map(({ ev, s, won }) => { const me = s.a === w.userTeam ? 0 : 1, o = w.teams[me ? s.a : s.b]!, one = s.bo === 1 && s.maps.length === 1, sc = one ? s.maps[0]!.score : winsOf(s.maps); return <button key={ev.id + s.id} className="line" onClick={() => open({ ev: ev.id, s: s.id })}><b className="num" style={{ width: 58, fontSize: 19 }}>{fmtDay(s.day)}</b><Logo t={o} s={26} /><span className="grow cut">{o.name}</span><b className={`num ${won ? 'tc' : ''}`} style={{ fontSize: 22 }}>{sc[me]}-{sc[1 - me]}</b></button>; })}</section>;
}
