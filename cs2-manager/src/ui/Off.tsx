import { useState } from 'react';
import type { World } from '../core/types';
import { fmtDay } from '../core/date';
import { Rng } from '../core/rng';
import { rosterOf } from '../club';
import { usd } from '../core/money';
import * as career from '../career';
import { decide } from '../world';
import { Offers } from './Coach';
import { Face, Ovr, dec, pct } from './bits';
type P = { w: World; go: (where: 'mercado' | number) => void; commit: () => void; say: (t: string) => void; next: () => void };
const Nick = ({ w, id, nick, sub, go }: { w: World; id: number; nick: string; sub: string; go: P['go'] }) => { const p = w.players[id]; return <button className="row grow" style={{ minHeight: 48 }} disabled={!p} onClick={() => go(id)}>{p && <Face w={w} p={p} s={36} />}<span className="grow"><b>{nick}</b><br /><span className="sub sm">{sub}</span></span></button>; };
const line = (i: number) => ({ padding: '5px 0', borderTop: i ? '1px solid var(--p2)' : 0 });

function Awards({ w, go }: P) {
  const b = w.books.find((x) => x.year === w.off!.year), [all, setAll] = useState(false); if (!b) return null;
  const u = b.user;
  return <><div className="card"><b>Seu ano com {u.team}</b><p>Do {u.from}º ao {u.to}º lugar, com {u.w} {u.w === 1 ? 'vitória' : 'vitórias'} e {u.l} {u.l === 1 ? 'derrota' : 'derrotas'}.</p><p className="sub">{u.titles.length ? `Títulos: ${u.titles.join(', ')}.` : 'Nenhum título neste ano.'}</p></div>
    {b.majors.map((m, i) => <div className="card" key={i}><b>{m.event}</b><p className="sub">Campeão: {m.team}.{m.mvp ? ` MVP: ${m.mvp}.` : ''}</p></div>)}
    {b.rookie && <div className="card row"><Nick w={w} id={b.rookie.id} nick={b.rookie.nick} sub={`Revelação do ano, ${b.rookie.team}`} go={go} /></div>}
    <section className="card"><h2>Os {b.top20.length} melhores de {b.year}</h2>{b.top20.slice(0, all ? 20 : 5).map((x, i) => <div key={x.id} className="row" style={line(i)}><b className="num" style={{ width: 26, fontSize: 22 }}>{i + 1}</b><Nick w={w} id={x.id} nick={x.nick} sub={`${x.team}, ${x.maps} mapas${x.titles ? `, ${x.titles} ${x.titles === 1 ? 'título' : 'títulos'}` : ''}`} go={go} /><b className="num" style={{ fontSize: 22 }}>{dec(x.rating)}</b></div>)}
      {!all && b.top20.length > 5 && <button className="btn wide" style={{ background: 'var(--p2)', marginTop: 8 }} onClick={() => setAll(true)}>Ver os {b.top20.length}</button>}</section></>;
}
function Leavers({ w, go, commit, say }: P) {
  const o = w.off!, L = o.leavers.filter((l) => w.players[l.id]?.teamId === w.userTeam);
  if (!L.length) return <p className="card">Ninguém quer sair. O elenco segue inteiro.</p>;
  return <><p className="sub">Conversas que restam: <b style={{ color: '#fff' }}>{o.talks}</b></p>
    {L.map((l) => { const p = w.players[l.id]!; return <div className="card col" key={l.id}><div className="row"><Nick w={w} id={l.id} nick={p.nick} sub={l.why} go={go} /><Ovr v={p.ovr} s={40} /></div>
      {l.stays || (l.why.startsWith('Contrato') && p.contractEnd - w.day > 90) ? <b className="tc">Decidiu ficar</b> : <div className="row sp"><span className={l.risk >= 0.5 ? 'hotc' : 'sub'}>Risco de sair: {pct(l.risk)}</span>{l.tried ? <span className="sub">Já conversou</span> : <button className="btn white" style={{ minHeight: 44 }} disabled={!o.talks || l.keep === false} onClick={() => { const r = career.persuade(w, l.id, new Rng(w.rng)); say(r.ok ? r.text : r.why); if (r.ok) commit(); }}>Conversar, {pct(career.persuadeChance(w, l.id))}</button>}</div>}
      {!l.stays && l.why.startsWith('Contrato') && p.contractEnd - w.day <= 90 && <div className="seg" role="group" aria-label={`Renovar com ${p.nick}`}>{([[true, 'Quero manter'], [false, 'Deixar sair']] as const).map(([v, t]) => <button key={t} style={{ background: (l.keep !== false) === v ? '#fff' : 'var(--p2)', color: (l.keep !== false) === v ? 'var(--ink)' : '#fff' }} aria-pressed={(l.keep !== false) === v} onClick={() => { const r = career.keepLeaver(w, l.id, v); if (r.ok) commit(); else say(r.why); }}>{t}</button>)}</div>}</div>; })}</>;
}
function Market({ w, go }: P) {
  const o = w.off!, T = w.teams[w.userTeam]!, n = rosterOf(w, T.id).length, out = o.leavers.filter((l) => l.stays === false && w.players[l.id]?.teamId === T.id).map((l) => w.players[l.id]!);
  return <><div className="card"><div className="row sp"><span>Até <b>{fmtDay(o.wait ? Math.min(w.day + 14, career.offDeadline(o)) : o.next)}</b></span><span>Elenco <b>{n}</b></span><b>{usd(T.money)}</b></div></div>
    {out.length > 0 && <div className="card"><b>Pediram para ser vendidos</b>{out.map((p, i) => <div className="row" key={p.id} style={line(i)}><Nick w={w} id={p.id} nick={p.nick} sub="Abrir a ficha" go={go} /><Ovr v={p.ovr} /></div>)}</div>}
    <button className="btn white wide" onClick={() => go('mercado')}>Abrir o mercado</button></>;
}
function Camp({ w, go, commit, say }: P) {
  const o = w.off!, on = career.campOf(w), kind = career.CAMPS.find((c) => c.key === on);
  if (career.campDone(w)) return <><p>{on === 'mapas' ? `O time ganhou ${career.campMaps(w)} pontos em cada mapa ativo.` : on === 'descanso' ? 'O time volta com energia cheia e moral mais alta.' : `Treino de ${kind?.name.toLowerCase()} feito.`}</p>
    <section className="card"><div className="row sp"><b>Jogador</b><span className="sub sm">OVR no fim do ano e hoje</span></div>{[...o.gains].filter((g) => w.players[g.id]).sort((a, b) => b.after - b.before - a.after + a.before || b.after - a.after).map((g, i) => { const d = g.after - g.before; return <div className="row" key={g.id} style={line(i)}><Nick w={w} id={g.id} nick={w.players[g.id]!.nick} sub={d > 0 ? `+${d}` : d < 0 ? `${d}` : 'Igual'} go={go} /><Ovr v={g.before} s={30} /><span className="sub">para</span><Ovr v={g.after} s={38} /></div>; })}</section></>;
  return <><div className="grid2" role="group" aria-label="Foco da pré-temporada">{career.CAMPS.map((c) => <button key={c.key} className="tac" aria-pressed={on === c.key} onClick={() => { const r = career.setCamp(w, c.key); if (r.ok) commit(); else say(r.why); }}><b>{c.name}</b><span className="sm">{c.key === 'mapas' ? `+${career.campMaps(w)} de preparo em cada mapa ativo.` : c.text}</span></button>)}</div></>;
}
const TITLE = { premios: 'Prêmios do ano', saidas: 'Quem pode sair', mercado: 'Mercado aberto', treino: 'Pré-temporada' } as const;
export function OffPanel(a: P) {
  const { w, commit, say, next } = a, o = w.off; if (!o) return null;
  const at = career.OFF_STEPS.findIndex((s) => s.key === o.step), camped = career.campDone(w), pick = o.step === 'treino' && !camped && !career.campOf(w), days = o.next - w.day;
  const Step = { premios: Awards, saidas: Leavers, mercado: Market, treino: Camp }[o.step];
  const label = !o.wait ? 'Avançar' : o.step === 'premios' ? 'Ver quem pode sair' : o.step === 'saidas' ? 'Encerrar conversas' : o.step === 'mercado' ? 'Seguir com o mercado aberto' : camped ? `Começar ${o.year + 1}` : 'Treinar';
  const main = () => { if (!o.wait) return next(); const r = career.offDone(w, new Rng(w.rng)); if (!r.ok) return say(r.why); commit(); if (o.step !== 'treino' || camped) next(); };
  // entre as etapas ainda aparece decisão do dia a dia, e o dia não anda sem ela
  const d = o.wait ? undefined : w.decisions[0];
  return <section className="col deal" data-off={o.step} aria-labelledby="off" style={{ paddingBottom: 24 }}><ol className="grid2" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, listStyle: 'none', margin: 0, padding: 0 }} aria-label="Etapas do fim de temporada">{career.OFF_STEPS.map((s, i) => <li key={s.key} aria-current={i === at ? 'step' : undefined} className={i > at ? 'sub sm' : 'sm'} style={{ borderTop: `5px solid ${i < at ? 'var(--ct)' : i === at ? 'var(--t)' : 'var(--p2)'}`, paddingTop: 6, fontWeight: i === at ? 700 : 400 }}>{s.name}</li>)}</ol>
    <h1 id="off">{TITLE[o.step]}</h1>
    {o.wait || o.step === 'mercado' ? <Step {...a} /> : <p className="card">Etapa encerrada. {days > 0 ? `A próxima começa em ${fmtDay(o.next)}.` : 'A próxima começa hoje.'}</p>}
    {d && <section className="card col" aria-labelledby="dec"><span className="sub">Sua decisão</span><h2 id="dec">{d.title}</h2>{d.choices.map((c) => <button key={c.id} className="opt" style={{ background: 'var(--p2)' }} onClick={() => { say(decide(w, d.id, c.id)); commit(); }}><span><b>{c.label}</b><br /><span className="sm sub">{c.detail}</span><br /><b className="tc sm">{c.effect}</b></span></button>)}</section>}
    {w.offers.length > 0 && <><h2>Propostas de trabalho</h2><Offers w={w} commit={commit} say={say} moved={() => {}} /></>}
    <div style={{ position: 'sticky', bottom: 'calc(64px + env(safe-area-inset-bottom))', zIndex: 3, padding: '8px 0', background: 'var(--bg)' }}><button className="btn hot big wide" disabled={(o.wait && pick) || !!d} onClick={main}>{pick && o.wait ? 'Escolha um foco' : d ? 'Decida para avançar' : label}</button></div></section>;
}
