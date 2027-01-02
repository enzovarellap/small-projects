import { useEffect, useState, type ReactNode } from 'react';
import { ROLES, type Player, type Promise3, type Role, type Target, type Team, type World } from '../core/types';
import { fmtDay } from '../core/date';
import { usd } from '../core/money';
import { ageOn, roleLabel } from '../players';
import * as sc from '../scout';
import { Bar, Face, Logo, Ovr, Sure, Tabs, Who } from './bits';
type Act = { w: World; commit: () => void; say: (t: string) => void };
const range = (r: { lo: number; hi: number }) => (r.lo === r.hi ? `${r.lo}` : `${r.lo} a ${r.hi}`);
const REGIONS = Object.keys(sc.REGION_LABEL) as Team['region'][];
const on = (v: boolean) => ({ background: v ? '#fff' : 'var(--p2)', color: v ? 'var(--ink)' : '#fff' });
const useDo = ({ commit, say }: Act) => (r: { ok: true } | { ok: false; why: string }, t = '') => { if (!r.ok) say(r.why); else { if (t) say(t); commit(); } return r.ok; };

export function Scout({ w, go, commit, say }: Act & { go: (id: number) => void }) {
  const all = sc.hoursOf(w), left = sc.hoursLeft(w), T = sc.targetsOf(w), R = w.scout.report;
  return <div className="col">
    <section className="card col"><div className="row sp"><h2>Horas da semana</h2><span>Sobram <b className="num" style={{ fontSize: 24 }}>{left}</b> de {all}</span></div><Bar v={(all - left) / all * 100} /></section>
    {R.length > 0 && <section className="card"><h2>Relatório de {fmtDay(R[0]!.day)}</h2>{R.map((r, i) => <Line key={`${r.day}-${i}`} first={!i}><span className={`grow ${r.good === false ? 'hotc' : r.good ? 'tc' : ''}`}>{r.text}</span>{r.player !== undefined && w.players[r.player] && <button className="btn white" style={{ minHeight: 44, padding: '0 12px' }} aria-label={`Abrir ficha de ${w.players[r.player]!.nick}`} onClick={() => go(r.player!)}>Ficha</button>}</Line>)}</section>}
    <div className="row sp"><h2>Sua lista</h2><span className="sub">{T.length} de {sc.MAX_TARGETS}</span></div>
    {T.length ? T.map((t) => <TargetCard key={t.id} w={w} id={t.id} go={go} commit={commit} say={say} />) : <p className="card">Ninguém ainda. Procure abaixo.</p>}
    <Search w={w} commit={commit} say={say} /><List w={w} go={go} commit={commit} say={say} />
  </div>;
}
const Line = ({ first, children }: { first: boolean; children: ReactNode }) => <div className="row sp" style={{ padding: '7px 0', borderTop: first ? 0 : '1px solid var(--p2)' }}>{children}</div>;

/** Controles de um jogador. Serve na tela do olheiro (com go) e dentro da ficha (sem go). */
export function TargetCard({ w, id, go, commit, say }: Act & { id: number; go?: (id: number) => void }) {
  const run = useDo({ w, commit, say }), [form, setForm] = useState(false), p = w.players[id], t = sc.targetOf(w, id);
  if (!p || p.teamId === w.userTeam) return null;
  const ask = sc.askOf(w, p), pot = sc.potView(w, p);
  if (!t || t.hidden) return <section className="card col"><h2>Contratar</h2><p>{ask.why}. Pede {usd(ask.wage)} por mês.</p><button className="btn hot" onClick={() => run(sc.addTarget(w, id), `${p.nick} entrou na sua lista.`)}>Acompanhar</button></section>;
  const mine = sc.standing(w, t), chance = sc.odds(w, t), team = p.teamId === null ? null : w.teams[p.teamId];
  return <section className="card col" aria-label={p.nick}>
    {go ? <div className="row"><Face w={w} p={p} s={44} /><div className="grow"><Who w={w} p={p} go={go} extra={`, ${team?.name ?? 'livre'}`} /></div><View w={w} p={p} /></div> : <h2>Disputa</h2>}
    <div className="row wrap sm" style={{ gap: 6 }}><span className="chip" style={{ background: 'var(--p2)' }}>{pot.label}, teto {range(pot)}</span><span className="chip row" style={{ background: 'var(--p2)', gap: 6 }}>Relatório <span className="dots tc" role="img" aria-label={`nível ${pot.sure} de 4`}>{[1, 2, 3, 4].map((i) => <i key={i} className={i <= pot.sure ? 'on' : ''} />)}</span></span><span className="chip" style={{ background: 'var(--p2)' }}>Quer: {t.open ? <b className="tc">{sc.WISH_LABEL[sc.wishOf(w, p)]}</b> : 'converse para saber'}</span></div>
    {t.counter && w.teams[t.counter.team] && <p className="hotc"><b>{w.teams[t.counter.team]!.name}</b> cobriu: {usd(t.counter.wage)} por mês.</p>}
    <div className="col" style={{ gap: 6 }}><Race name="Você" v={mine} me logo={w.teams[w.userTeam]} />{t.rivals.map((r) => { const x = w.teams[r.team]; return x && <Race key={r.team} name={x.name} v={r.interest} logo={x} />; })}</div>
    <div><div className="grid2" role="group" aria-label={`Ações para ${p.nick}`}>{sc.ACTS.map((a) => { const set = t.plan.includes(a), stop = !set && sc.actBlock(w, t, a); return <button key={a} className="btn" style={{ minHeight: 48, padding: '4px 10px', ...on(set), opacity: stop ? .5 : 1 }} aria-pressed={set} title={sc.ACT_INFO[a]} onClick={() => run(sc.togglePlan(w, id, a), set ? '' : sc.ACT_INFO[a])}>{sc.ACT_LABEL[a]}, {sc.ACT_COST[a]} h</button>; })}</div></div>
    {t.offer && <p><b>Proposta feita:</b> {usd(t.offer.wage)} por mês, {t.offer.years} {t.offer.years === 1 ? 'ano' : 'anos'}, {sc.PROMISE_LABEL[t.offer.promise].toLowerCase()}{t.offer.bonus ? `, luvas de ${usd(t.offer.bonus)}` : ''}{t.offer.fee ? `, multa de ${usd(t.offer.fee)}` : ''}. Chance: <b>{chance.word.toLowerCase()}</b>, perto de {chance.pct}%.</p>}
    {!t.offer && team && <div className="row sp"><span>Multa <b className="num" style={{ fontSize: 22 }}>{usd(sc.feeOf(w, t, ask))}</b>{t.deal !== undefined && <span className={`sm ${t.deal < 1 ? 'tc' : 'hotc'}`}> {t.deal < 1 ? 'com desconto' : 'subiu'}</span>}</span>{t.deal === undefined && <Sure className="btn white" ask="Arriscar" onYes={() => { const r = sc.bargain(w, id); if (!r.ok) say(r.why); else { say(r.won ? 'O clube baixou a multa.' : 'O clube se irritou e subiu a multa.'); commit(); } }}>Pechinchar</Sure>}</div>}
    {t.due !== undefined && <p className="tc">Ele decide em {fmtDay(t.due)}.</p>}
    {form ? <Offer w={w} p={p} t={t} close={() => setForm(false)} commit={commit} say={say} /> : <button className="btn hot" onClick={() => setForm(true)}>{t.offer ? 'Mudar proposta' : 'Fazer proposta'}</button>}
    <div className="grid2">{t.offer ? <Sure className="btn white" ask="Retirar mesmo" onYes={() => run(sc.withdraw(w, id), 'Proposta retirada.')}>Retirar proposta</Sure> : <span />}<Sure className="btn" ask="Tirar mesmo" onYes={() => run(sc.dropTarget(w, id), `${p.nick} saiu da lista.`)}>Tirar da lista</Sure></div>
    {t.log.length > 0 && <details><summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer' }} className="sub">Histórico</summary>{t.log.map((l, i) => <p key={i} className="sm" style={{ padding: '4px 0' }}><span className="sub">{fmtDay(l.day)}</span> {l.text}</p>)}</details>}
  </section>;
}
const Race = ({ name, v, me, logo }: { name: string; v: number; me?: boolean; logo?: Team }) => <div style={{ display: 'grid', gridTemplateColumns: '24px minmax(0,96px) minmax(0,1fr) 28px', gap: 8, alignItems: 'center' }}>{logo ? <Logo t={logo} s={24} /> : <span />}<span className="cut" style={{ fontWeight: me ? 700 : 400 }}>{name}</span><Bar v={v} c={me ? undefined : '#8fb3c1'} /><b className="num r" style={{ fontSize: 20 }}>{Math.round(v)}</b></div>;
function View({ w, p }: { w: World; p: Player }) { const o = sc.ovrView(w, p); return o.lo === o.hi ? <Ovr v={o.lo} /> : <span className="r nowrap"><b className="num" style={{ fontSize: 22 }}>{range(o)}</b><br /><span className="sub sm">OVR</span></span>; }

function Offer({ w, p, t, close, commit, say }: Act & { p: Player; t: Target; close: () => void }) {
  const run = useDo({ w, commit, say }), ask = sc.askOf(w, p), kid = ageOn(p, w.day) <= 20;
  const [x, setX] = useState(t.offer ? Math.max(.7, Math.min(2, Math.round(t.offer.wage / ask.wage * 10) / 10)) : 1), [years, setYears] = useState<1 | 2 | 3>(t.offer?.years ?? 2), [luvas, setLuvas] = useState(Math.round((t.offer?.bonus ?? 0) / ask.wage)), [promise, setPromise] = useState<Promise3>(t.offer?.promise ?? (kid && sc.ovrView(w, p).lo < 70 ? 'academy' : 'titular'));
  const terms = { wage: Math.round(ask.wage * x), years, promise, ...(luvas ? { bonus: ask.wage * luvas } : {}) }, c = sc.odds(w, t, terms), fee = sc.feeOf(w, t, ask), step = (d: number) => setX(Math.max(.7, Math.min(2, Math.round((x + d) * 10) / 10)));
  return <div className="col" style={{ borderTop: '1px solid var(--p2)', paddingTop: 10 }}>
    <div className="row sp"><span><h3>Salário por mês</h3><span className="sub sm">Ele pede {usd(ask.wage)}</span></span><span className="row"><button className="btn white" style={{ width: 48, padding: 0 }} aria-label="Diminuir salário" disabled={x <= .7} onClick={() => step(-.1)}>−</button><b className="num" style={{ fontSize: 24, minWidth: 74, textAlign: 'center' }} aria-live="polite">{usd(terms.wage)}</b><button className="btn white" style={{ width: 48, padding: 0 }} aria-label="Aumentar salário" disabled={x >= 2} onClick={() => step(.1)}>+</button></span></div>
    <div className="seg" role="group" aria-label="Duração">{([1, 2, 3] as const).map((y) => <button key={y} style={on(y === years)} aria-pressed={y === years} onClick={() => setYears(y)}>{y} {y === 1 ? 'ano' : 'anos'}</button>)}</div>
    <div className="seg" role="group" aria-label="Promessa">{(Object.keys(sc.PROMISE_LABEL) as Promise3[]).filter((k) => k !== 'academy' || kid).map((k) => <button key={k} style={on(k === promise)} aria-pressed={k === promise} onClick={() => setPromise(k)}>{sc.PROMISE_LABEL[k]}</button>)}</div>
    {promise === 'titular' && <p className="sub sm">Cobrado em 60 dias: metade dos mapas.</p>}
    <div className="seg" role="group" aria-label="Luvas">{[0, 1, 3, 6].map((n) => <button key={n} style={on(n === luvas)} aria-pressed={n === luvas} onClick={() => setLuvas(n)}>{n ? `Luvas ${n}x` : 'Sem luvas'}</button>)}</div>
    <div className="row sp"><span><span className="sub sm">Custa ao assinar</span><br /><b className="num" style={{ fontSize: 24 }}>{usd(fee + (terms.bonus ?? 0))}</b><br /><span className="sub sm">Exige {usd(fee + (terms.bonus ?? 0) + terms.wage)} em caixa</span></span><span className="r"><span className="sub sm">Chance</span><br /><b className="num tc" style={{ fontSize: 30 }}>{c.pct}%</b></span></div><Bar v={c.pct} />
    <div className="grid2"><button className="btn" style={{ background: 'var(--p2)' }} onClick={close}>Voltar</button><button className="btn hot" onClick={() => { if (run(sc.offer(w, p.id, terms), 'Proposta enviada.')) close(); }}>Enviar</button></div>
  </div>;
}

function Search({ w, commit, say }: Act) {
  const run = useDo({ w, commit, say }), [region, setRegion] = useState<Team['region']>(w.teams[w.userTeam]!.region), [role, setRole] = useState<Role | ''>(''), s = w.scout.search;
  return <section className="card col"><h2>Buscar desconhecidos</h2>{s ? <><p>O olheiro está em viagem: {sc.REGION_LABEL[s.region]}{s.role ? `, atrás de ${roleLabel[s.role]}` : ''}. Volta em {s.left} {s.left === 1 ? 'semana' : 'semanas'}.</p><Sure className="btn white" ask="Parar e perder a viagem" onYes={() => run(sc.stopSearch(w), 'Busca cancelada.')}>Cancelar busca</Sure></>
    : <><p className="sub">3 semanas, {sc.SEARCH_HOURS} h por semana, de 1 a 3 nomes.</p><div className="grid2"><label>Região<select value={region} onChange={(e) => setRegion(e.target.value as Team['region'])}>{REGIONS.map((r) => <option key={r} value={r}>{sc.REGION_LABEL[r]}</option>)}</select></label><RolePick v={role} set={setRole} /></div><button className="btn hot" onClick={() => run(sc.startSearch(w, region, role || undefined), 'O olheiro viajou.')}>Enviar olheiro por {usd(sc.SEARCH_COST)}</button></>}</section>;
}
const RolePick = ({ v, set }: { v: Role | ''; set: (r: Role | '') => void }) => <label>Função<select value={v} onChange={(e) => set(e.target.value as Role | '')}><option value="">Todas</option>{ROLES.map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}</select></label>;

// a busca fica de pé quando você abre um jogador e volta
let kept: { kind: sc.ListKind; q: string; role: Role | ''; region: Team['region'] | ''; n: number } = { kind: 'caixa', q: '', role: '', region: '', n: 20 };
function List({ w, go, commit, say }: Act & { go: (id: number) => void }) {
  const run = useDo({ w, commit, say }), [kind, setKind] = useState(kept.kind), [q, setQ] = useState(kept.q), [role, setRole] = useState(kept.role), [region, setRegion] = useState(kept.region), [n, setN] = useState(kept.n);
  useEffect(() => { kept = { kind, q, role, region, n }; }, [kind, q, role, region, n]);
  const L = sc.listTargets(w, { kind, q, role: role || undefined, region: region || undefined });
  return <section className="col"><h2>Encontrar jogadores</h2>
    <Tabs label="Tipo de jogador" on={kind} set={(k) => { setKind(k); setN(20); }} items={[['caixa', 'Cabe no caixa'], ['livres', 'Livres'], ['jovens', 'Até 20 anos'], ['todos', 'Todos']]} />
    <input aria-label="Buscar por jogador ou time" placeholder="Jogador ou time" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="grid2"><RolePick v={role} set={setRole} /><label>Região<select value={region} onChange={(e) => setRegion(e.target.value as Team['region'] | '')}><option value="">Todas</option>{REGIONS.map((r) => <option key={r} value={r}>{sc.REGION_LABEL[r]}</option>)}</select></label></div>
    {L.length ? <div className="card" style={{ padding: '4px 12px' }}>{L.slice(0, n).map((p, i) => { const a = sc.askOf(w, p), v = sc.potView(w, p), tt = sc.targetOf(w, p.id), has = !!tt && !tt.hidden; return <div key={p.id} style={{ padding: '8px 0', borderTop: i ? '1px solid var(--p2)' : 0 }}>
      <div className="row"><Face w={w} p={p} s={40} /><div className="grow"><Who w={w} p={p} go={go} extra={`, ${p.teamId === null ? 'livre' : w.teams[p.teamId]!.name}`} /></div><View w={w} p={p} /></div>
      <div className="row sp"><span className="sm grow">Teto {range(v)}. {v.label}.<br /><span className="sub">{a.fee ? `${usd(a.fee)} e ` : ''}{usd(a.wage)}/mês</span></span><button className="btn" style={{ minHeight: 44, padding: '0 12px', ...on(!has) }} disabled={has} aria-label={has ? `${p.nick} já está na lista` : `Acompanhar ${p.nick}`} onClick={() => run(sc.addTarget(w, p.id), `${p.nick} entrou na sua lista.`)}>{has ? 'Na lista' : 'Acompanhar'}</button></div></div>; })}</div> : <p className="card">Ninguém com esse filtro.</p>}
    {L.length > n && <button className="btn wide" onClick={() => setN(n + 20)}>Mostrar mais</button>}
  </section>;
}
