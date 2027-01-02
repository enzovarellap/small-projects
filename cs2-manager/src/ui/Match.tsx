import { useEffect, useMemo, useRef, useState } from 'react';
import type { Buy, Frame, MapId, MapResult, MapState, Orders, PlayerRound, RoundResult, Side, Tactic, World } from '../core/types';
import { fmtDay } from '../core/date';
import { MAPS, MAP_NAME } from '../data';
import * as eng from '../engine';
import { lineup } from '../club';
import { nextSeriesOf } from '../season';
import { beginMap, beginSeries, closeMap, closeUserSeries, liveOf, odds, playUserRound, runToMoment, seriesOver, sideChoice, simRestOfMap, vetoAuto, vetoNow, vetoUser, winsOf } from '../world';
import { byPublic, ovrView } from '../scout';
import { span } from './Club';
import { Confetti, Count, Worm, useOnce } from './fx';
import { Duel, MapDuel, Strip, WL, WinLine, gamesOf, roundsOf } from './charts';
import { LiveMap } from './LiveMap';
import { Report, addAll } from './Report';
import { Bar, Face, Logo, MapPic, Ovr, dec, pct } from './bits';

interface Ctx { w: World; commit: () => void; exit: () => void }
const HOW = { elim: 'Time eliminado', bomb: 'Bomba explodiu', defuse: 'Bomba desarmada', time: 'Tempo esgotado' } as const;
const wname = (id: string) => eng.WEAPONS[id]?.name ?? id;

/** OVR que você conhece: número para os famosos, faixa para o resto */
const Seen = ({ r }: { r: { lo: number; hi: number } }) => (r.lo === r.hi ? <Ovr v={r.lo} s={26} /> : <span className="num nowrap" style={{ fontSize: 17 }}>{span(r)}</span>);

export function Match({ w, commit, exit }: Ctx) {
  const L = liveOf(w), l0 = w.live, up = L ? null : nextSeriesOf(w, w.userTeam);
  const [round, setRound] = useState<RoundResult | null>(null), [pre, setPre] = useState<number | null>(null), [from, setFrom] = useState(0), [head, setHead] = useState(''), [ran, setRan] = useState<{ n: number; mark: [number, number] } | null>(null);
  const at = `${l0?.results.length}${l0?.state?.rounds.length}${!!round}`; useEffect(() => { scrollTo(0, 0); }, [at]);
  if (!L) {
    if (!up || up.s.day > w.day) return <main className="pad col"><h1>Nenhum jogo hoje</h1><button className="btn hot" onClick={exit}>Voltar</button></main>;
    const { ev, s } = up, me = s.a === w.userTeam ? s.a : s.b, op = s.a === me ? s.b : s.a, o = odds(w, me, op);
    const H = gamesOf(w, me, 99).filter((g) => g.s.a === op || g.s.b === op).slice(0, 3), side = (t: number) => <span><Logo t={w.teams[t]!} s={72} /><b className="cut">{w.teams[t]!.name}</b><span className="row" style={{ gap: 6 }}><b className="num" style={{ fontSize: 20 }}>{w.teams[t]!.rank}º</b><WL w={w} id={t} /></span></span>;
    return <div className="match" style={{ maxWidth: 620 }}><div className="row sp"><button className="sub" style={{ minHeight: 44, fontWeight: 600 }} onClick={exit}>← Voltar</button><span className="sub cut">{ev.cal.name}</span></div>
      <h1 className="vh">{w.teams[me]!.name} x {w.teams[op]!.name}</h1><div className="vs">{side(me)}<span className="col" style={{ gap: 2 }}><b className="num" style={{ fontSize: 30 }}>MD{s.bo}</b><span className="sub sm">{s.stage}</span><span className="sub sm">{fmtDay(s.day)}</span></span>{side(op)}</div>
      <section className="card"><Duel v={o} label="por mapa" /></section>
      <div className="grid2">{[me, op].map((t) => <section className="card sec" key={t} aria-label={w.teams[t]!.name}>{[...lineup(w, t)].sort(byPublic(w)).map((p) => <span key={p.id} className="line" style={{ gap: 8 }}><Face w={w} p={p} s={32} /><span className="grow cut"><b>{p.nick}</b></span><Seen r={ovrView(w, p)} /></span>)}</section>)}</div>
      <section className="card"><MapDuel maps={w.pool.active} a={w.teams[me]!.maps} b={w.teams[op]!.maps} /></section>
      {H.length > 0 && <section className="card sec"><h2>Confronto direto</h2>{H.map(({ ev: e, s: x }) => { const i = x.a === me ? 0 : 1, sc = winsOf(x.maps); return <div className="line" key={e.id + x.id}><span className="grow cut">{e.cal.name}</span><b className={`num ${x.winner === me ? 'tc' : ''}`} style={{ fontSize: 22 }}>{sc[i]}-{sc[1 - i]}</b></div>; })}</section>}
      <div className="cta"><button className="btn hot big wide" onClick={() => { beginSeries(w, ev, s); commit(); }}>Fazer o veto</button></div></div>;
  }
  const { l } = L, st = l.state;
  /** anda até algo que peça você: pistol, ponto do mapa, prorrogação, sequência ruim ou um clutch seu */
  const on = () => { const s0 = [...st!.score] as [number, number], r = runToMoment(w); setRan(r.rounds ? { n: r.rounds, mark: s0 } : null); if (r.clutch) { setPre(null); setFrom(Math.max(0, r.clutch.from - 2)); setHead(`${w.players[r.clutch.id]?.nick ?? 'Clutch'} sozinho contra ${r.clutch.vs}`); setRound(r.clutch.r); } commit(); };
  if (round && st) return <Live key={round.n} w={w} st={st} user={l.user} r={round} pre={pre} from={from} head={head} next={l.fast === 2 ? 'Próximo round' : 'Seguir'} done={() => { setRound(null); setHead(''); setFrom(0); if (st.winner === null && l.fast !== 2) on(); }} />;
  if (!st && !l.maps.length) return <Veto w={w} commit={commit} exit={exit} />;
  if (!st) return seriesOver(w) ? <SeriesEnd w={w} commit={commit} exit={exit} /> : <Intro w={w} commit={commit} exit={exit} />;
  if (st.winner !== null) return <MapEnd w={w} st={st} user={l.user} next={() => { closeMap(w); commit(); }} />;
  return <Between key={st.rounds.length} w={w} st={st} user={l.user} exit={exit} commit={commit} each={l.fast === 2} setEach={(v) => { l.fast = v ? 2 : 0; commit(); }} ran={ran && ran.mark[0] + ran.mark[1] + ran.n === st.rounds.length ? ran : null} skip={on} play={(o, odd) => { setPre(odd); const r = playUserRound(w, o, true); commit(); setRound(r); }} sim={() => { simRestOfMap(w); commit(); }} />;
}

function Intro({ w, commit, exit }: Ctx) {
  const { s, l } = liveOf(w)!, m = l.maps[l.results.length]!, t = [w.teams[s.a]!, w.teams[s.b]!], [x, y] = winsOf(l.results);
  return <div className="match" style={{ maxWidth: 620 }}><button className="sub" style={{ minHeight: 44, fontWeight: 600 }} onClick={exit}>← Voltar</button>
    <h1>{MAP_NAME[m.map]}</h1><p className="sub">{s.bo === 1 ? '' : `Mapa ${l.results.length + 1}, ${t[l.user]!.tag} ${l.user ? y : x}-${l.user ? x : y} ${t[1 - l.user]!.tag}. `}{m.pick === null ? 'Decisivo' : `Escolha de ${t[m.pick]!.name}`}</p>
    <MapPic m={MAPS[m.map]} label={`Mapa ${MAP_NAME[m.map]}`} />
    <div className="card"><h2 style={{ marginBottom: 6 }}>Veto</h2>{l.veto.map((v, i) => <div key={i} className="row sp" style={{ padding: '4px 0' }}><span className={v.act === 'ban' ? 'sub' : ''}>{v.act === 'decider' ? 'Sobrou' : `${t[v.team!]!.name} ${v.act === 'ban' ? 'baniu' : 'escolheu'}`}</span><b style={v.act === 'ban' ? { textDecoration: 'line-through', fontWeight: 400 } : undefined}>{MAP_NAME[v.map]}</b></div>)}</div>
    <div className="cta">{sideChoice(w) ? <><p className="sub sm" style={{ marginBottom: 6 }}>Eles escolheram o mapa, você escolhe o lado.</p><div className="grid2">{(['CT', 'T'] as Side[]).map((x) => <button key={x} className="btn big" style={{ background: `var(--${x === 'T' ? 't' : 'ct'})`, color: 'var(--ink)' }} onClick={() => { beginMap(w, x); commit(); }}>Começar de {x === 'T' ? 'TR' : 'CT'}</button>)}</div></> : <button className="btn hot big wide" onClick={() => { beginMap(w); commit(); }}>Começar {MAP_NAME[m.map]}</button>}</div></div>;
}

/** Veto com a dica do analista. A vez do outro time é jogada na hora. */
function Veto({ w, commit, exit }: Ctx) {
  const { ev, s, l } = liveOf(w)!, t = [w.teams[s.a]!, w.teams[s.b]!], me = t[l.user]!, op = t[1 - l.user]!, now = vetoNow(w); if (!now) return null;
  const best = now.tip[0]!, gap = (m: MapId) => Math.round(me.maps[m] - op.maps[m]), why = gap(best), ban = now.act === 'ban';
  return <div className="match" style={{ maxWidth: 620 }}><div className="row sp"><button className="sub" style={{ minHeight: 44, fontWeight: 600 }} onClick={exit}>← Sair e salvar</button><button className="sub" style={{ minHeight: 44, fontWeight: 600 }} onClick={() => { vetoAuto(w); commit(); }}>Deixar com o analista</button></div>
    <header className="row"><Logo t={me} s={44} /><div className="grow"><h1>{ban ? 'Banir um mapa' : 'Escolher um mapa'}</h1><span className="sub">MD{s.bo} contra {op.name}, {ev.cal.name}</span></div></header>
    <p className="card"><b className="tc">Analista:</b> {ban ? 'bane' : 'escolhe'} {MAP_NAME[best]} ({why > 0 ? '+' : ''}{why} de preparo)</p>
    <div className="grid2" role="group" aria-label="Mapas">{l.pool.map((m) => { const d = l.veto.find((v) => v.map === m), g = gap(m); return <button key={m} className={`ban ${m === best ? 'tip' : ''}`} disabled={!!d} onClick={() => { vetoUser(w, m); commit(); }}><b style={d?.act === 'ban' ? { textDecoration: 'line-through' } : undefined}>{MAP_NAME[m]}</b><span className="num">{g > 0 ? '+' : ''}{g}</span><span className="sub sm" style={{ gridColumn: '1 / -1' }}>{d ? `${t[d.team!]!.name} ${d.act === 'ban' ? 'baniu' : 'escolheu'}` : `nós ${Math.round(me.maps[m])}, eles ${Math.round(op.maps[m])}`}</span></button>; })}</div></div>;
}
function Bug({ w, st, user, mid, sub, score = st.score, round }: { w: World; st: MapState; user: 0 | 1; mid: string; sub: string; score?: [number, number]; round?: number }) {
  const me = eng.sideOf(st, user, round), c = (s: string) => `var(--${s === 'T' ? 't' : 'ct'})`, o = (1 - user) as 0 | 1;
  const nm = (i: 0 | 1) => { const T = w.teams[st.teams[i].id]!; return T.name.length > 6 ? T.tag : T.name; };
  return <header className="bug"><div style={{ ['--c' as string]: c(me) }}><span className="row cut white" style={{ gap: 6 }}><Logo t={w.teams[st.teams[user].id]!} s={26} /><span className="num cut" style={{ fontSize: 25 }}>{nm(user)}</span></span><span className="num" style={{ fontSize: 42 }}><Count v={score[user]} /></span></div><div className="mid"><span className="num" style={{ fontSize: 30 }}>{mid}</span><span>{sub}</span></div><div style={{ ['--c' as string]: c(me === 'T' ? 'CT' : 'T') }}><span className="num" style={{ fontSize: 42 }}><Count v={score[o]} /></span><span className="row cut white" style={{ gap: 6 }}><span className="num cut" style={{ fontSize: 25 }}>{nm(o)}</span><Logo t={w.teams[st.teams[o].id]!} s={26} /></span></div></header>;
}

/** O quadro já conta dinheiro e gente viva entre times iguais. Entra só o que falta, a diferença de força, que pesa menos com menos gente. */
const lg = (p: number) => { const q = Math.min(.99, Math.max(.01, p)); return Math.log(q / (1 - q)); }, tilt = (p: number, pre: number, wp0: number, alive: number) => 1 / (1 + Math.exp(-(lg(p) + (lg(pre) - lg(wp0)) * alive)));
const BUYS: [Buy, string][] = [['full', 'Cheia'], ['force', 'Forçar'], ['eco', 'Guardar']];
function Between({ w, st, user, play, sim, exit, commit, each, setEach, ran, skip }: { /** para em todo round */ each: boolean; setEach: (v: boolean) => void; ran: { n: number; mark: [number, number] } | null; skip: () => void; w: World; st: MapState; user: 0 | 1; play: (o: Orders, odd: number | null) => void; sim: () => void; exit: () => void; commit: () => void }) {
  const side = eng.sideOf(st, user), map = MAPS[st.map], last = st.rounds.at(-1), team = st.teams[user], n = st.rounds.length + 1, bonus = eng.lossBonus(st, user);
  const prev = useMemo(() => Object.fromEntries(BUYS.map(([b]) => [b, eng.buyPreview(st, user, b)])) as Record<Buy, ReturnType<typeof eng.buyPreview>>, [st, user]);
  const gun = (b: Buy) => Object.values(prev[b]).filter((x) => ['rifle', 'sniper'].includes(eng.WEAPONS[x.weapon]?.cat ?? '')).length;
  const pistol = Object.values(st.econ).length === 0 || (n === 1 || n === 13), tip: Buy = pistol || gun('full') >= 4 ? 'full' : team.players.reduce((a, p) => a + (prev.eco[p.id]?.left ?? 0), 0) / 5 + bonus >= 4300 ? 'eco' : 'force';
  const [buy, setBuy] = useState<Buy>(tip), [rush, setRush] = useState(false);
  const opts: { id: string; name: string; sub: string; t: Tactic; route?: string }[] = side === 'T'
    ? [...map.routes.map((r) => ({ id: r.id, name: r.name, sub: `${r.site}, em ${dec(r.len / 250, 1)} s`, t: { kind: rush ? 'rush' : 'exec', route: r.id } as Tactic, route: r.id })), { id: 'default', name: 'Ler o jogo', sub: 'Espalha e decide', t: { kind: 'default' } as Tactic }]
    : [{ id: 'hold', name: 'Segurar', sub: 'Dois em cada bomb', t: { kind: 'hold' } }, { id: 'stackA', name: 'Reforçar o A', sub: 'Aposta no A', t: { kind: 'stackA' } }, { id: 'stackB', name: 'Reforçar o B', sub: 'Aposta no B', t: { kind: 'stackB' } }, { id: 'aggro', name: 'Avançar', sub: 'Busca a 1ª kill', t: { kind: 'aggro' } }];
  const [pick, setPick] = useState(opts[0]!.id), cur = opts.find((o) => o.id === pick) ?? opts[0]!;
  const [odd, setOdd] = useState<Record<string, number>>({}), key = `${buy}${rush}`;
  // estimativa em pedaços, para o toque continuar leve
  useEffect(() => { let live = true; (async () => { for (const o of opts) { await new Promise((r) => setTimeout(r)); if (!live) return; const v = eng.forecast(st, user, { buy, tactic: o.t }); setOdd((x) => ({ ...x, [key + o.id]: v })); } })(); return () => { live = false; }; }, [key, st.pauses[user]]); // eslint-disable-line
  // três faixas: a estimativa balança uns pontos, então número exato por tática enganaria
  const all = opts.map((o) => odd[key + o.id]), mid = all.some((x) => x === undefined) ? undefined : all.reduce<number>((s, x) => s + x!, 0) / all.length, rd = side === 'T' ? eng.readOf(st, (1 - user) as 0 | 1) : null;
  const mo = eng.momentOf(st, user), d = ran && [st.score[user] - ran.mark[user], st.score[1 - user]! - ran.mark[1 - user]!];
  return <div className="match"><div className="row sp"><button className="sub" style={{ minHeight: 44, fontWeight: 600 }} onClick={exit}>← Sair e salvar</button><button className="sub" style={{ minHeight: 44, fontWeight: 600 }} onClick={sim}>Simular o mapa</button></div>
    <Bug w={w} st={st} user={user} mid={`${n}`} sub="Round" /><Strip L={roundsOf(st)} top={user} names={[st.teams[0].name, st.teams[1].name]} />
    {mo && !each && <div className="moment deal" role="status"><b style={{ fontSize: 19 }}>{mo.title}</b><br />{mo.text}</div>}
    <div className="split"><div className="col">
      {(d || last) && <p className="sub">{d ? <><b style={{ color: '#fff' }}>{d[0]}-{d[1]}</b> {ran.n === 1 ? 'no round simulado' : `nos ${ran.n} rounds simulados`}</> : last && <><b style={{ color: '#fff' }}>{last.winner === user ? 'Ganho' : 'Perdido'}:</b> {HOW[last.how].toLowerCase()}{last.plant ? `, plant no ${last.plant}` : ''}</>}</p>}
      <MapPic cap m={map} routes={cur.route ? [cur.route] : []} label={cur.route ? `${MAP_NAME[st.map]}, rota ${cur.name}` : MAP_NAME[st.map]} /></div>
    <div className="col"><div className="row sp"><h1>{side === 'T' ? 'Ataque' : 'Defesa'}</h1><span className="sub">Chance do round <b className="num tc" style={{ fontSize: 26 }}>{mid === undefined ? '…' : pct(mid)}</b></span></div>
      {side === 'T' && <div className="seg" role="group" aria-label="Ritmo">{([[false, 'Execução'], [true, 'Rush']] as const).map(([v, t]) => <button key={t} aria-pressed={rush === v} onClick={() => setRush(v)}>{t}</button>)}</div>}
      <div className={side === 'T' ? 'grid3' : 'grid2'} role="group" aria-label="Tática">{opts.map((o) => <button key={o.id} className="tac" aria-pressed={o.id === cur.id} onClick={() => setPick(o.id)}><b>{o.name}</b><span className="sm">{o.sub}</span>{rd && rd.level >= 2 && rd.route === o.route ? <b className="read">Leram</b> : null}<Dots v={odd[key + o.id]} mid={mid} /></button>)}</div>
      <div className="row sp"><h2>Compra</h2><span className="sub sm">Se perder: ${bonus.toLocaleString('pt-BR')} cada</span></div>
      <div className="seg" role="group" aria-label="Compra">{BUYS.map(([b, t]) => <button key={b} aria-pressed={b === buy} style={b === tip && b !== buy ? { boxShadow: 'inset 0 0 0 2px var(--t)' } : undefined} onClick={() => setBuy(b)}>{t}{b === tip ? <span className="vh"> (sugerida)</span> : ''}</button>)}</div>
      <div className="five">{team.players.map((p) => { const x = prev[buy][p.id]; return <div className="pl" key={p.id}><b className={p.nick.length > 7 ? 'cut lg' : 'cut'}>{p.nick}</b><span className="cut" style={{ display: 'block' }}>{x ? wname(x.weapon) : ''}</span><span className="num tc" style={{ fontSize: 18 }}>${(x?.left ?? 0).toLocaleString('pt-BR')}</span></div>; })}</div>
      <div className="seg" role="group" aria-label="Quando parar">{([[false, 'Só nos momentos'], [true, 'Todo round']] as const).map(([v, t]) => <button key={t} aria-pressed={each === v} onClick={() => setEach(v)}>{t}</button>)}</div>
      {!each && !mo && <button className="btn wide" onClick={skip}>Simular até o próximo momento</button>}
      <div className="row cta"><button className="btn hot big grow" onClick={() => play({ buy, tactic: cur.t }, odd[key + cur.id] ?? null)}>Jogar round {n}</button><button className="btn" disabled={!st.pauses[user] || st.boost[user] > 0} onClick={() => { eng.callPause(st, user); commit(); }}>{st.boost[user] > 0 ? 'Time ajustado' : `Pausa (${st.pauses[user]})`}</button></div>
    </div></div></div>;
}

/** pior, igual ou melhor que as outras opções deste round */
const Dots = ({ v, mid }: { v?: number; mid?: number }) => { if (v === undefined || mid === undefined) return <span className="num">…</span>; const n = v > mid + .025 ? 3 : v < mid - .025 ? 1 : 2; return <span className="dots" role="img" aria-label={['', 'Pior opção', 'Opção normal', 'Melhor opção'][n]}>{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}</span>; };

function Live({ w, st, user, r, pre, done, from = 0, head, next }: { /** segundo em que o replay começa */ from?: number; head?: string; next: string; /** estimativa antes do round */ pre: number | null; w: World; st: MapState; user: 0 | 1; r: RoundResult; done: () => void }) {
  const [flat, setFlat] = useState(false), [speed, setSpeed] = useState(4), [paused, setPaused] = useState(false), [t, setT] = useState(from), [end, setEnd] = useState(false), time = useRef(from), m = MAPS[st.map];
  const side0 = r.side0, tIdx = side0 === 'T' ? 0 : 1, names = useMemo(() => Object.fromEntries(st.teams.flatMap((x) => x.players.map((p) => [p.id, p.nick]))), [st]);
  const F = r.replay!.frames, f = F[Math.max(0, Math.min(F.length - 1, F.findLastIndex((x) => x.t <= t)))]!, ids = r.replay!.ids, hp = (id: number) => f.hp[ids.indexOf(id)] ?? 0;
  const ev = r.events.filter((e) => e.t <= t + .01), kills = ev.filter((e) => e.type === 'kill'), plant = ev.find((e) => e.type === 'plant'), fin = end || t >= F.at(-1)!.t;
  const score: [number, number] = [st.score[0], st.score[1]]; if (!fin) score[r.winner]--;
  const clock = plant ? Math.max(0, 40 - (t - plant.t)) : Math.max(0, 115 - t), own = (x: Frame) => (user === tIdx ? x.wp : 1 - x.wp), wp0 = own(F[0]!), of = (x: Frame) => tilt(own(x), pre ?? wp0, wp0, x.hp.filter((h) => h > 0).length / x.hp.length), wp = of(f), tids = st.teams[tIdx].players.map((p) => p.id), won = r.winner === user;
  return <div className="match"><Bug w={w} st={st} user={user} round={r.n} score={score} mid={fin ? 'Fim' : `${Math.floor(clock / 60)}:${String(Math.floor(clock % 60)).padStart(2, '0')}`} sub={plant && !fin ? `Bomba no ${plant.site}` : `Round ${r.n}`} />
    {head && <div className="moment deal" role="status"><b style={{ fontSize: 19 }}>Clutch</b><br />{head}</div>}
    <div className="split"><div><div className="stage"><LiveMap m={m} r={r} flat={flat} speed={speed} paused={paused} names={names} tSide={tids} mine={st.teams[user].players.map((p) => p.id)} time={time} onTick={setT} onEnd={() => setEnd(true)} label={`${MAP_NAME[st.map]}, round ${r.n} em andamento`} />
      <div className="hud"><div className="chip"><span style={{ fontWeight: 400 }}>Sua chance</span><br /><span className="num tc" style={{ fontSize: 28 }}>{pct(fin ? +won : wp)}</span></div><div className="feed" aria-live="polite">{kills.slice(-4).map((k) => <span className="chip" key={k.victim}><span className={tids.includes(k.killer) ? 'tc' : 'cc'}>{names[k.killer]}</span> {wname(k.weapon)}{k.hs ? ' HS' : ''} <span className={tids.includes(k.victim) ? 'tc' : 'cc'}>{names[k.victim]}</span></span>)}</div></div></div><WinLine F={F} t={fin ? F.at(-1)!.t : t} of={of} r={r} mine={st.teams[user].players.map((p) => p.id)} /></div>
    <div className="col">
      <div className="row"><div className="seg grow" role="group" aria-label="Visão">{([[false, 'Semi 3D'], [true, 'Tática']] as const).map(([v, x]) => <button key={x} aria-pressed={flat === v} onClick={() => setFlat(v)}>{x}</button>)}</div><div className="seg" role="group" aria-label="Velocidade">{[2, 4, 8].map((v) => <button key={v} style={{ width: 46 }} aria-pressed={speed === v} onClick={() => setSpeed(v)}>{v}x</button>)}</div></div>
      {[user, (1 - user) as 0 | 1].map((i) => <div className="five" key={i}>{st.teams[i].players.map((p) => { const L: PlayerRound | undefined = r.load[p.id], h = hp(p.id), dead = h <= 0; return <div className={`pl ${dead ? 'dead' : ''}`} key={p.id}><b className={p.nick.length > 7 ? 'cut lg' : 'cut'}>{p.nick}</b><span className="cut" style={{ display: 'block' }}>{dead ? 'Morto' : L ? wname(L.weapon || L.pistol) : ''}</span><Bar thin v={h} c={i === tIdx ? 'var(--t)' : 'var(--ct)'} /></div>; })}</div>)}
      {fin ? <><h1>{won ? 'Round nosso.' : 'Round deles.'}</h1><p className="sub">{HOW[r.how]}{r.plant ? `, plant no ${r.plant}` : ''}.</p><button className="btn hot big wide" autoFocus onClick={done}>{st.winner !== null ? 'Ver resultado' : next}</button></>
        : <div className="row"><button className="btn" style={{ width: 110 }} onClick={() => setPaused(!paused)}>{paused ? 'Seguir' : 'Parar'}</button><button className="btn hot grow" onClick={() => { time.current = F.at(-1)!.t; setPaused(false); }}>Ir para o fim do round</button></div>}
    </div></div></div>;
}

function MapEnd({ w, st, user, next }: { w: World; st: MapState; user: 0 | 1; next: () => void }) {
  const won = st.winner === user, { s, l } = liveOf(w)!, r = useMemo(() => [eng.toResult(st, l.maps[l.results.length]?.pick ?? null)], [st]); // eslint-disable-line
  return <div className="match" style={{ maxWidth: 620 }}><h1>{won ? 'Mapa nosso' : 'Mapa deles'}: {MAP_NAME[st.map]}</h1><Report w={w} a={s.a} b={s.b} results={r} top={user} /><Worm st={st} user={user} />
    <div className="cta"><button className="btn hot big wide" onClick={next}>Seguir</button></div></div>;
}
function SeriesEnd({ w, commit, exit }: Ctx) {
  const { ev, s, l } = liveOf(w)!, me = l.user, [a, b] = winsOf(l.results), won = (me ? b : a) > (me ? a : b), t = [w.teams[s.a]!, w.teams[s.b]!], first = useOnce(`${ev.id}-${s.id}`);
  const mvp = useMemo(() => { const S = addAll(l.results), ids = l.results[0]?.five?.[won ? me : 1 - me] ?? []; return ids.filter((i) => S[i]).sort((x, y) => eng.rating(S[y]!) - eng.rating(S[x]!))[0]; }, [l]); // eslint-disable-line
  return <div className="match" style={{ maxWidth: 620 }}>{won && first && <Confetti colors={[t[me]!.color, '#ffc14a', '#ffffff']} />}<div><p className="sub">{ev.cal.name}, {s.stage}</p><h1>{won ? 'Vitória' : 'Derrota'}</h1></div>
    <Report w={w} a={s.a} b={s.b} results={l.results as MapResult[]} veto={l.veto} top={me} mvp={mvp} />
    <div className="cta"><button className="btn hot big wide" onClick={() => { closeUserSeries(w); commit(); exit(); }}>Voltar ao clube</button></div></div>;
}
