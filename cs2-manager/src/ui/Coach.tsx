import { useState } from 'react';
import type { World } from '../core/types';
import { fmtDay } from '../core/date';
import { Rng } from '../core/rng';
import { teamOvr } from '../players';
import { lineup } from '../club';
import { usd } from '../core/money';
import * as career from '../career';
import { Bar, Logo, Sure, Tabs, dec } from './bits';
type Act = { w: World; commit: () => void; say: (t: string) => void; moved: () => void };
const pts = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;
const HEAD: Record<string, string> = { Olheiro: 'Horas de busca e relatórios', Treino: 'Evolução, energia e moral', Partida: 'Preparo de mapa e dia de jogo', Gestão: 'Patrocínio, salários e conversa' };
/** Propostas abertas. Serve também para quem foi demitido. */
export function Offers({ w, commit, say, moved }: Act) {
  return <>{w.offers.map((o) => { const t = w.teams[o.team]!; return <div className="card col" key={o.team}><div className="row"><Logo t={t} s={48} /><div className="grow"><b style={{ fontSize: 18 }}>{t.name}</b><br /><span className="sub sm">{t.rank}º do mundo, força {dec(teamOvr(lineup(w, t.id)), 1)}, {usd(t.money)} em caixa</span></div></div><p>{o.why}.{w.fired ? '' : ` Espera resposta até ${fmtDay(o.until)}.`}</p>
    <Sure className="btn white" ask={`Confirmar: ir para ${t.name}`} onYes={() => { const r = career.takeJob(w, o.team, new Rng(w.rng)); say(r.ok ? `Você agora comanda ${t.name}.` : r.why); if (r.ok) { commit(); moved(); } }}>Aceitar</Sure></div>; })}</>;
}
function Tree({ w, commit, say }: Omit<Act, 'moved'>) {
  const c = w.coach, [b, setB] = useState<career.Branch>('Olheiro'), L = career.NODES.filter((n) => n.branch === b), have = (k: string) => c.nodes.includes(k);
  return <section><div className="row sp"><h2>Árvore</h2><b className={c.points ? 'tc' : 'sub'}>{c.points ? `${pts(c.points)} para gastar` : 'Sem pontos agora'}</b></div>
    <Tabs label="Ramos da árvore" on={b} set={setB} items={career.BRANCHES.map((x) => [x, x])} />
    <p className="sub sm">{HEAD[b]}. Você tem {L.filter((n) => have(n.key)).length} de {L.length}.</p>
    {([1, 2, 3] as const).map((tier) => <div key={tier}><div aria-hidden="true" className="grid2" style={{ height: tier === 1 ? 8 : 14 }}>{tier > 1 && L.filter((n) => n.tier === tier).map((n) => <span key={n.key} style={{ justifySelf: 'center', width: 4, height: '100%', background: have(n.key) ? 'var(--t)' : 'var(--p2)' }} />)}</div>
      <div className="grid2">{L.filter((n) => n.tier === tier).map((n) => { const on = have(n.key), r = career.canBuy(w, n.key); return <div key={n.key} className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 6, outline: on ? '2px solid var(--t)' : undefined }}><b style={{ lineHeight: 1.15 }}>{n.name}</b><span className="sub sm grow">{n.text}</span>
        {on ? <b className="tc sm" style={{ minHeight: 44, display: 'grid', alignItems: 'center' }}>Você tem</b> : r.ok ? <button className="btn hot" style={{ minHeight: 44, padding: '4px 8px' }} onClick={() => { const x = career.buyNode(w, n.key); say(x.ok ? `${n.name}: ${n.text}.` : x.why); if (x.ok) commit(); }}>{pts(n.cost)}</button> : <span className="sm" style={{ minHeight: 44, display: 'grid', alignItems: 'center' }}>{r.why}</span>}</div>; })}</div></div>)}</section>;
}
export function CoachPage({ w, commit, say, moved }: Act) {
  const c = w.coach, l = career.levelInfo(c), mood = c.trust >= 70 ? 'A diretoria está satisfeita' : c.trust >= 45 ? 'A diretoria acompanha seu trabalho' : c.trust >= 32 ? 'A diretoria espera mais' : 'Seu cargo está em risco', total = c.w + c.l;
  return <div className="col" style={{ gap: 18 }}>
    <section className="card col"><div className="row sp"><div className="grow"><h2>{w.manager}</h2><span className="sub">Nível {l.level}</span></div><div className="r"><b className="num" style={{ fontSize: 30 }}>{c.w}-{c.l}</b><br /><span className="sub sm">{total ? `${Math.round((100 * c.w) / total)}% de vitórias, ` : ''}{c.titles} {c.titles === 1 ? 'título' : 'títulos'}</span></div></div>
      <div><div className="row sp sm"><span>Próximo nível</span><span>{l.into} de {l.need} xp</span></div><Bar v={(100 * l.into) / l.need} /></div>
      <div><div className="row sp sm"><span>Confiança</span><span>{c.trust} de 100</span></div><span className="bar mark" style={{ display: 'block' }}><i style={{ width: `${c.trust}%`, background: c.trust < 32 ? 'var(--hot)' : 'var(--ct)' }} /><em style={{ left: '15%' }} /></span><p className="sub sm" style={{ marginTop: 5 }}>{mood}. Abaixo de 15, você cai.</p></div></section>
    {w.offers.length > 0 && <section className="col"><h2>Propostas de trabalho</h2><Offers w={w} commit={commit} say={say} moved={moved} /></section>}
    <section className="col"><h2>Metas da diretoria</h2>{w.goals.length ? w.goals.map((g) => { const v = career.goalView(g), done = g.status === 'done', bad = g.status === 'failed'; return <div className="card" key={g.key}><b>{g.text}</b><div className="row sp sm" style={{ margin: '5px 0' }}><span className={done ? 'tc' : bad ? 'hotc' : 'sub'}>{done ? 'Cumprida' : bad ? 'Não cumprida' : v.now}</span><span className="sub">{g.firm ? 'Principal, ' : ''}até {fmtDay(g.by)}, {g.xp} xp</span></div><Bar v={v.pct} c={bad ? 'var(--hot)' : undefined} thin /></div>; }) : <p className="card">As metas novas saem quando a pré-temporada acabar.</p>}</section>
    <Tree w={w} commit={commit} say={say} />
    <section className="card"><h2>Carreira</h2><table><thead><tr><th scope="col">Ano</th><th scope="col">Ranking</th><th scope="col">V-D</th><th scope="col">Títulos</th></tr></thead><tbody>{[...c.history].reverse().map((h, i) => <tr key={i}><th scope="row">{h.year}<br /><span className="sub sm" style={{ fontWeight: 400 }}>{h.team}</span></th><td>{h.from}º para {i === 0 ? w.teams[w.userTeam]!.rank : h.to}º</td><td>{h.w}-{h.l}</td><td>{h.titles}</td></tr>)}</tbody></table></section>
  </div>;
}
