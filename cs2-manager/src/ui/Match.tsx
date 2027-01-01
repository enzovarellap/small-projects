import { useEffect, useMemo, useRef, useState } from 'react';
import type { Buy, MapResult, MapState, Orders, PlayerRound, RoundResult, StatLine, Tactic, World } from '../core/types';
import { fmtDay } from '../core/date';
import { MAPS, MAP_NAME } from '../data';
import * as eng from '../engine';
import { lineup, rosterOf } from '../club';
import { nextSeriesOf } from '../season';
import { beginMap, beginSeries, closeMap, closeUserSeries, liveOf, odds, playUserRound, seriesOver, simRestOfMap, winsOf } from '../world';
import { LiveMap } from './LiveMap';
import { Bar, MapPic, Ovr, dec, pct } from './bits';

interface Ctx { w: World; commit: () => void; exit: () => void }
const HOW = { elim: 'Time eliminado', bomb: 'Bomba explodiu', defuse: 'Bomba desarmada', time: 'Tempo esgotado' } as const;
const wname = (id: string) => eng.WEAPONS[id]?.name ?? id;

export function Match({ w, commit, exit }: Ctx) {
  const L = liveOf(w), up = L ? null : nextSeriesOf(w, w.userTeam);
  const [round, setRound] = useState<RoundResult | null>(null), [pre, setPre] = useState(.5);
  if (!L) {
    if (!up || up.s.day > w.day) return <main className="pad col"><h1>Nenhum jogo hoje</h1><button className="btn hot" onClick={exit}>Voltar</button></main>;
    const { ev, s } = up, me = s.a === w.userTeam ? s.a : s.b, op = s.a === me ? s.b : s.a, o = odds(w, me, op);
    return <div className="match" style={{ maxWidth: 620 }}><div className="row sp"><button className="sub" style={{ minHeight: 44, fontWeight: 600 }} onClick={exit}>← Voltar</button><span className="sub">{ev.cal.name}</span></div>
      <h1>{w.teams[me]!.name} x {w.teams[op]!.name}</h1><p className="sub">{s.stage}, {fmtDay(s.day)}. {s.bo === 1 ? 'Mapa único' : `Melhor de ${s.bo}`}. Chance por mapa: {pct(o)}</p>
      <div className="grid2">{[me, op].map((t) => <div className="card col" key={t} style={{ gap: 6 }}><b className="cut">{w.teams[t]!.name}</b><span className="sub sm">{w.teams[t]!.rank}º do mundo</span>{lineup(w, t).map((p) => <span key={p.id} className="row" style={{ gap: 8 }}><Ovr v={p.ovr} s={28} /><span className="cut">{p.nick}</span></span>)}</div>)}</div>
      {rosterOf(w, me).length > 5 && <p className="sub sm">Jogam os cinco de maior OVR do elenco principal. Para mudar, ponha alguém no banco pela ficha do jogador.</p>}
      <div className="card"><h2>Seus mapas</h2>{w.pool.active.map((m) => <div key={m} className="row" style={{ marginTop: 8 }}><span style={{ width: 74 }}>{MAP_NAME[m]}</span><span className="grow"><Bar v={w.teams[me]!.maps[m]} /></span><span className="num" style={{ fontSize: 20, width: 26 }}>{Math.round(w.teams[me]!.maps[m])}</span><span className="sub sm" style={{ width: 56, textAlign: 'right' }}>eles {Math.round(w.teams[op]!.maps[m])}</span></div>)}</div>
      <button className="btn hot big wide" onClick={() => { beginSeries(w, ev, s); commit(); }}>Fazer o veto</button></div>;
  }
  const { l } = L, st = l.state;
  if (round && st) return <Live w={w} st={st} user={l.user} r={round} pre={pre} done={() => setRound(null)} />;
  if (!st) return seriesOver(w) ? <SeriesEnd w={w} commit={commit} exit={exit} /> : <Intro w={w} commit={commit} exit={exit} />;
  if (st.winner !== null) return <MapEnd w={w} st={st} user={l.user} next={() => { closeMap(w); commit(); }} />;
  return <Between key={st.rounds.length} w={w} st={st} user={l.user} exit={exit} commit={commit} play={(o, odd) => { setPre(odd); const r = playUserRound(w, o, true); commit(); setRound(r); }} sim={() => { simRestOfMap(w); commit(); }} />;
}

function Intro({ w, commit, exit }: Ctx) {
  const { s, l } = liveOf(w)!, m = l.maps[l.results.length]!, t = [w.teams[s.a]!, w.teams[s.b]!], [x, y] = winsOf(l.results);
  return <div className="match" style={{ maxWidth: 620 }}><button className="sub" style={{ minHeight: 44, fontWeight: 600 }} onClick={exit}>← Voltar</button>
    <h1>{s.bo === 1 ? '' : `Mapa ${l.results.length + 1}: `}{MAP_NAME[m.map]}</h1><p className="sub">{t[0]!.name} {x} x {y} {t[1]!.name}. {m.pick === null ? 'Mapa decisivo.' : `Escolha de ${t[m.pick]!.name}.`}</p>
    <MapPic m={MAPS[m.map]} label={`Mapa ${MAP_NAME[m.map]}`} />
    <div className="card"><h2 style={{ marginBottom: 6 }}>Veto</h2>{l.veto.map((v, i) => <div key={i} className="row sp" style={{ padding: '4px 0' }}><span className={v.act === 'ban' ? 'sub' : ''}>{v.act === 'decider' ? 'Sobrou' : `${t[v.team!]!.name} ${v.act === 'ban' ? 'baniu' : 'escolheu'}`}</span><b style={v.act === 'ban' ? { textDecoration: 'line-through', fontWeight: 400 } : undefined}>{MAP_NAME[v.map]}</b></div>)}</div>
    <button className="btn hot big wide" onClick={() => { beginMap(w); commit(); }}>Começar {MAP_NAME[m.map]}</button></div>;
}

const Halves = ({ st, user }: { st: MapState; user: 0 | 1 }) => <div className="half" role="img" aria-label={`Rounds: ${st.rounds.map((r) => (r.winner === user ? 'ganho' : 'perdido')).join(', ') || 'nenhum ainda'}`}>{Array.from({ length: Math.max(24, st.rounds.length) }, (_, i) => { const r = st.rounds[i]; return <i key={i} style={{ background: r ? (r.winner === user ? 'var(--hot)' : '#dbe8ec') : undefined, marginLeft: i === 12 || (i >= 24 && (i - 24) % 6 === 0) ? 6 : 0 }} />; })}</div>;
function Bug({ w, st, user, mid, sub, score = st.score, round }: { w: World; st: MapState; user: 0 | 1; mid: string; sub: string; score?: [number, number]; round?: number }) {
  const me = eng.sideOf(st, user, round), c = (s: string) => `var(--${s === 'T' ? 't' : 'ct'})`, o = (1 - user) as 0 | 1;
  const nm = (i: 0 | 1) => { const T = w.teams[st.teams[i].id]!; return T.name.length > 9 ? T.tag : T.name; };
  return <header className="bug"><div style={{ ['--c' as string]: c(me) }}><span className="num cut" style={{ fontSize: 27 }}>{nm(user)}</span><span className="num" style={{ fontSize: 42 }}>{score[user]}</span></div><div className="mid"><span className="num" style={{ fontSize: 30 }}>{mid}</span><span>{sub}</span></div><div style={{ ['--c' as string]: c(me === 'T' ? 'CT' : 'T') }}><span className="num" style={{ fontSize: 42 }}>{score[o]}</span><span className="num cut" style={{ fontSize: 27 }}>{nm(o)}</span></div></header>;
}

/** o motor dá a chance entre times iguais; aqui entra a diferença de força, que pesa menos com menos gente viva */
const lg = (p: number) => { const q = Math.min(.99, Math.max(.01, p)); return Math.log(q / (1 - q)); }, tilt = (p: number, pre: number, alive: number) => 1 / (1 + Math.exp(-(lg(p) + lg(pre) * alive)));
const BUYS: [Buy, string][] = [['full', 'Cheia'], ['force', 'Forçar'], ['eco', 'Guardar']];
function Between({ w, st, user, play, sim, exit, commit }: { w: World; st: MapState; user: 0 | 1; play: (o: Orders, odd: number) => void; sim: () => void; exit: () => void; commit: () => void }) {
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
  return <div className="match"><div className="row sp"><button className="sub" style={{ minHeight: 40, fontWeight: 600 }} onClick={exit}>← Sair e salvar</button><button className="sub" style={{ minHeight: 40, fontWeight: 600 }} onClick={sim}>Simular o mapa</button></div>
    <Bug w={w} st={st} user={user} mid={`${n}`} sub="Round" /><Halves st={st} user={user} />
    <div className="split"><div className="col">
      {last && <p className="sub"><b style={{ color: '#fff' }}>{last.winner === user ? 'Round ganho.' : 'Round perdido.'}</b> {HOW[last.how]}{last.plant ? `, plant no ${last.plant}` : ''}.</p>}
      <MapPic m={map} routes={cur.route ? [cur.route] : []} label={cur.route ? `${MAP_NAME[st.map]}, rota ${cur.name}` : MAP_NAME[st.map]} /></div>
    <div className="col"><h1>{side === 'T' ? 'Por onde a gente entra?' : 'Como a gente defende?'}</h1>
      {side === 'T' && <div className="seg" role="group" aria-label="Ritmo">{([[false, 'Execução'], [true, 'Rush']] as const).map(([v, t]) => <button key={t} aria-pressed={rush === v} onClick={() => setRush(v)}>{t}</button>)}</div>}
      <div className={side === 'T' ? 'grid3' : 'grid2'} role="group" aria-label="Tática">{opts.map((o) => <button key={o.id} className="tac" aria-pressed={o.id === cur.id} onClick={() => setPick(o.id)}><b>{o.name}</b><span className="sm">{o.sub}</span><span className="num" aria-label="Chance de ganhar o round">{odd[key + o.id] === undefined ? '…' : pct(odd[key + o.id]!)}</span></button>)}</div>
      <div className="row sp"><h2>Compra</h2><span className="sub sm">Se perder, cada um ganha ${bonus.toLocaleString('pt-BR')}</span></div>
      <div className="seg" role="group" aria-label="Compra">{BUYS.map(([b, t]) => <button key={b} aria-pressed={b === buy} onClick={() => setBuy(b)}>{t}{b === tip ? ' ✓' : ''}</button>)}</div>
      <div className="five">{team.players.map((p) => { const x = prev[buy][p.id]; return <div className="pl" key={p.id}><b className={p.nick.length > 7 ? 'cut lg' : 'cut'}>{p.nick}</b><span className="cut" style={{ display: 'block' }}>{x ? wname(x.weapon) : ''}</span><span className="num tc" style={{ fontSize: 18 }}>${(x?.left ?? 0).toLocaleString('pt-BR')}</span></div>; })}</div>
      <p className="sub sm">✓ é a compra sugerida. O valor é o que sobra para cada um.</p>
      <div className="row cta"><button className="btn hot big grow" onClick={() => play({ buy, tactic: cur.t }, odd[key + cur.id] ?? .5)}>Jogar round {n}</button><button className="btn" disabled={!st.pauses[user] || st.boost[user] > 0} onClick={() => { eng.callPause(st, user); commit(); }}>{st.boost[user] > 0 ? 'Time ajustado' : `Pausa (${st.pauses[user]})`}</button></div>
    </div></div></div>;
}

function Live({ w, st, user, r, pre, done }: { /** estimativa antes do round */ pre: number; w: World; st: MapState; user: 0 | 1; r: RoundResult; done: () => void }) {
  const [flat, setFlat] = useState(false), [speed, setSpeed] = useState(4), [paused, setPaused] = useState(false), [t, setT] = useState(0), [end, setEnd] = useState(false), time = useRef(0), m = MAPS[st.map];
  const side0 = r.side0, tIdx = side0 === 'T' ? 0 : 1, names = useMemo(() => Object.fromEntries(st.teams.flatMap((x) => x.players.map((p) => [p.id, p.nick]))), [st]);
  const F = r.replay!.frames, f = F[Math.max(0, Math.min(F.length - 1, F.findLastIndex((x) => x.t <= t)))]!, ids = r.replay!.ids, hp = (id: number) => f.hp[ids.indexOf(id)] ?? 0;
  const ev = r.events.filter((e) => e.t <= t + .01), kills = ev.filter((e) => e.type === 'kill'), plant = ev.find((e) => e.type === 'plant'), fin = end || t >= F.at(-1)!.t;
  const score: [number, number] = [st.score[0], st.score[1]]; if (!fin) score[r.winner]--;
  const clock = plant ? Math.max(0, 40 - (t - plant.t)) : Math.max(0, 115 - t), alive = f.hp.filter((h) => h > 0).length / f.hp.length, wp = tilt(user === tIdx ? f.wp : 1 - f.wp, pre, alive), tids = st.teams[tIdx].players.map((p) => p.id), won = r.winner === user;
  return <div className="match"><Bug w={w} st={st} user={user} round={r.n} score={score} mid={fin ? 'Fim' : `${Math.floor(clock / 60)}:${String(Math.floor(clock % 60)).padStart(2, '0')}`} sub={plant && !fin ? `Bomba no ${plant.site}` : `Round ${r.n}`} />
    <div className="split"><div className="stage"><LiveMap m={m} r={r} flat={flat} speed={speed} paused={paused} names={names} tSide={tids} mine={st.teams[user].players.map((p) => p.id)} time={time} onTick={setT} onEnd={() => setEnd(true)} label={`${MAP_NAME[st.map]}, round ${r.n} em andamento`} />
      <div className="hud"><div className="chip"><span style={{ fontWeight: 400 }}>Sua chance</span><br /><span className="num tc" style={{ fontSize: 28 }}>{pct(fin ? +won : wp)}</span></div><div className="feed" aria-live="polite">{kills.slice(-4).map((k) => <span className="chip" key={k.victim}><span className={tids.includes(k.killer) ? 'tc' : 'cc'}>{names[k.killer]}</span> {wname(k.weapon)}{k.hs ? ' HS' : ''} <span className={tids.includes(k.victim) ? 'tc' : 'cc'}>{names[k.victim]}</span></span>)}</div></div></div>
    <div className="col">
      <div className="row"><div className="seg grow" role="group" aria-label="Visão">{([[false, 'Semi 3D'], [true, 'Tática']] as const).map(([v, x]) => <button key={x} aria-pressed={flat === v} onClick={() => setFlat(v)}>{x}</button>)}</div><div className="seg" role="group" aria-label="Velocidade">{[2, 4, 8].map((v) => <button key={v} style={{ width: 46 }} aria-pressed={speed === v} onClick={() => setSpeed(v)}>{v}x</button>)}</div></div>
      {[user, (1 - user) as 0 | 1].map((i) => <div className="five" key={i}>{st.teams[i].players.map((p) => { const L: PlayerRound | undefined = r.load[p.id], h = hp(p.id), dead = h <= 0; return <div className={`pl ${dead ? 'dead' : ''}`} key={p.id}><b className={p.nick.length > 7 ? 'cut lg' : 'cut'}>{p.nick}</b><span className="cut" style={{ display: 'block' }}>{dead ? 'Morto' : L ? wname(L.weapon || L.pistol) : ''}</span><Bar thin v={h} c={i === tIdx ? 'var(--t)' : 'var(--ct)'} /></div>; })}</div>)}
      {fin ? <><h1>{won ? 'Round nosso.' : 'Round deles.'}</h1><p className="sub">{HOW[r.how]}{r.plant ? `, plant no ${r.plant}` : ''}.</p><button className="btn hot big wide" autoFocus onClick={done}>{st.winner !== null ? 'Ver resultado' : 'Próximo round'}</button></>
        : <div className="row"><button className="btn" style={{ width: 110 }} onClick={() => setPaused(!paused)}>{paused ? 'Seguir' : 'Parar'}</button><button className="btn hot grow" onClick={() => { time.current = F.at(-1)!.t; setPaused(false); }}>Ir para o fim do round</button></div>}
    </div></div></div>;
}

export function Board({ w, stats, ids, title }: { w: World; stats: Record<number, StatLine>; ids: number[]; title: string }) {
  return <section className="card"><h2>{title}</h2><table><thead><tr><th scope="col">Jogador</th><th scope="col">K-D</th><th scope="col">ADR</th><th scope="col">KAST</th><th scope="col">Swing</th><th scope="col">Rating</th></tr></thead><tbody>{ids.filter((i) => stats[i]).sort((a, b) => eng.rating(stats[b]!) - eng.rating(stats[a]!)).map((i) => { const s = stats[i]!, n = Math.max(1, s.rounds), sw = s.swing / n * 100; return <tr key={i}><th scope="row">{w.players[i]?.nick ?? '?'}</th><td>{s.k}-{s.d}</td><td>{Math.round(s.dmg / n)}</td><td>{Math.round(s.kast / n * 100)}%</td><td>{sw > 0 ? '+' : ''}{dec(sw, 1)}%</td><td><b>{dec(eng.rating(s))}</b></td></tr>; })}</tbody></table></section>;
}
function MapEnd({ w, st, user, next }: { w: World; st: MapState; user: 0 | 1; next: () => void }) {
  const won = st.winner === user, o = (1 - user) as 0 | 1;
  return <div className="match" style={{ maxWidth: 620 }}><h1>{won ? 'Mapa nosso' : 'Mapa deles'}: {MAP_NAME[st.map]}</h1><Bug w={w} st={st} user={user} round={st.rounds.length} mid="Fim" sub={`${st.rounds.length} rounds`} /><Halves st={st} user={user} />
    {[user, o].map((i) => <Board key={i} w={w} stats={st.stats} ids={st.teams[i].players.map((p) => p.id)} title={st.teams[i].name} />)}
    <p className="sub sm">Swing: quanto cada kill e morte mudou a chance de ganhar o round. Rating médio do cenário: 1,00.</p>
    <button className="btn hot big wide" onClick={next}>Seguir</button></div>;
}
function SeriesEnd({ w, commit, exit }: Ctx) {
  const { ev, s, l } = liveOf(w)!, me = l.user, [a, b] = winsOf(l.results), mine = me ? b : a, his = me ? a : b, won = mine > his, t = [w.teams[s.a]!, w.teams[s.b]!];
  const all = useMemo(() => { const o: Record<number, StatLine> = {}; for (const m of l.results as MapResult[]) for (const k in m.stats) eng.addLine(o[+k] ??= eng.emptyLine(), m.stats[k]!); return o; }, [l]);
  return <div className="match" style={{ maxWidth: 620 }}><p className="sub">{ev.cal.name}, {s.stage}</p><h1>{won ? 'Vitória' : 'Derrota'}: {mine} a {his} contra {t[1 - me]!.name}</h1>
    <div className="card">{l.results.map((m, i) => <div className="row sp" key={i} style={{ padding: '5px 0' }}><span>{MAP_NAME[m.map]}</span><b className="num" style={{ fontSize: 24 }}>{m.score[me]} x {m.score[1 - me]}</b></div>)}</div>
    {[me, 1 - me].map((i) => <Board key={i} w={w} stats={all} ids={lineup(w, t[i]!.id).map((p) => p.id)} title={t[i]!.name} />)}
    <button className="btn hot big wide" onClick={() => { closeUserSeries(w); commit(); exit(); }}>Voltar ao clube</button></div>;
}
