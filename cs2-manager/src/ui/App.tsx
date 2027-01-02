import { useCallback, useEffect, useRef, useState } from 'react';
import type { World } from '../core/types';
import { weekday } from '../core/date';
import { decide, newWorld, step, type NewGame } from '../world';
import { OtherTab, load, save } from '../world/save';
import { Club, type ClubTab } from './Club';
import { Maps } from './Maps';
import { Ceremony, pending, type Slide } from './Ceremony';
import { Match } from './Match';
import { PlayerPage } from './PlayerPage';
import { Start } from './Start';
import { Today } from './Today';
import { WorldTab, type At } from './WorldTab';
type Tab = 'hoje' | 'clube' | 'mapas' | 'mundo';
const NAV: [Tab, string][] = [['hoje', 'Hoje'], ['clube', 'Clube'], ['mapas', 'Mapas'], ['mundo', 'Mundo']];
export function App() {
  const world = useRef<World | null>(null), [, bump] = useState(0), [ready, setReady] = useState(false), [tab, setTab] = useState<Tab>('hoje'), [club, setClub] = useState<ClubTab>('elenco');
  const [playing, setPlaying] = useState(false), [player, setPlayer] = useState<number | null>(null), [fresh, setFresh] = useState(false), [toast, setToast] = useState(''), [run, setRun] = useState(false), [lost, setLost] = useState(''), [bad, setBad] = useState(false), [show, setShow] = useState<Slide[] | null>(null), [at, setAt] = useState<At>({ tab: 'cal' }), stop = useRef(false);
  const say = useCallback((t: string) => setToast(t), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3000); return () => clearTimeout(t); }, [toast]);
  const commit = useCallback(() => { bump((x) => x + 1); if (world.current) save(world.current).then(() => setLost(''), (e) => setLost(e instanceof OtherTab ? 'O jogo avançou em outra aba. Recarregue para continuar de lá.' : 'O jogo não está sendo salvo neste navegador. Deixe a aba aberta.')); }, []);
  useEffect(() => { load().then(({ w, bad: b }) => { world.current = w; setBad(b); setReady(true); }, () => { setReady(true); setLost('Este navegador não deixa salvar. O jogo some ao fechar a aba.'); }); }, []);
  // de onde você veio: "voltar" devolve a tela inteira, com a rolagem
  const past = useRef<{ tab: Tab; player: number | null; at: At; club: ClubTab; y: number }[]>([]), top = useRef(0);
  const mark = () => { past.current.push({ tab, player, at, club, y: scrollY }); };
  const back = () => { const h = past.current.pop(); if (!h) { setPlayer(null); setAt({ tab: at.tab }); return; } top.current = h.y; setTab(h.tab); setPlayer(h.player); setAt(h.at); setClub(h.club); };
  const goPlayer = (id: number) => { mark(); setPlayer(id); };
  useEffect(() => { scrollTo(0, top.current); top.current = 0; }, [tab, playing, player, fresh, at.tab, at.ev, at.s, at.team, club]);
  if (!ready) return <main className="pad"><p>Abrindo o jogo…</p></main>;
  const start = (o: NewGame) => { setBad(false); world.current = newWorld(o); past.current = []; setAt({ tab: 'cal' }); setFresh(false); setTab('hoje'); setPlaying(false); setPlayer(null); commit(); };
  const w = world.current;
  const msg = <>{toast && <div className="toast" role="status">{toast}</div>}{lost && <div className="lost" role="alert"><span className="grow">{lost}</span><button onClick={() => location.reload()}>Recarregar</button></div>}</>;
  if (!w || fresh) return <><Start onStart={start} bad={bad && !w} back={w ? () => setFresh(false) : undefined} />{msg}</>;
  if (playing) return <main><Match w={w} commit={commit} exit={() => { setPlaying(false); setTab('hoje'); bump((x) => x + 1); }} />{msg}</main>;
  /** roda até algo precisar de você */
  const advance = async (how: 'week' | 'game' | 'day') => {
    setRun(true); stop.current = false; let t = performance.now();
    try { for (;;) {
      const s = step(w); if (s.kind === 'match') break; if (s.kind === 'decision' || s.kind === 'off' || s.kind === 'fired') break;
      if (s.kind === 'day' && (how === 'day' || stop.current || (how === 'week' && weekday(w.day) === 1) || pending(w))) break;
      if (performance.now() - t > 40) { bump((x) => x + 1); await new Promise((r) => setTimeout(r)); t = performance.now(); }
    } commit(); } catch (e) {
      // o mundo pode ter parado no meio de um dia: volta ao último ponto gravado em vez de salvar isso
      console.error(e); const last = await load().catch(() => null); if (last?.w) world.current = last.w; say('Algo deu errado ao avançar. Voltamos ao último ponto salvo.');
    } finally { setRun(false); bump((x) => x + 1); }
  };
  const openClub = (c: ClubTab) => { past.current = []; setClub(c); setTab('clube'); setPlayer(null); };
  const openWorld = (x: Partial<At>) => { mark(); setAt({ tab: at.tab, ...x }); setTab('mundo'); setPlayer(null); };
  // uma cerimônia por vez, só na home e com o mundo parado
  const cer = !run && !show && tab === 'hoje' && player === null && !w.fired ? pending(w) : null;
  return <div className="app">{show ? <Ceremony list={show} close={() => setShow(null)} /> : cer && <Ceremony key={cer.key} list={cer.list} close={() => { w.flags[cer.key] = 1; commit(); }} />}<main inert={!!(show || cer)} className={tab === 'hoje' && player === null ? 'wide' : ''}>
    {player !== null && w.players[player] ? <PlayerPage w={w} id={player} back={back} team={(id) => openWorld({ team: id })} commit={commit} say={say} />
      : tab === 'hoje' ? <Today w={w} run={run} advance={advance} stop={() => { stop.current = true; }} play={() => setPlaying(true)} room={openClub} open={openWorld} go={goPlayer} commit={commit} say={say} decide={(d, c) => { say(decide(w, d, c)); commit(); }} fresh={() => setFresh(true)} />
      : tab === 'clube' ? <Club w={w} tab={club} setTab={setClub} go={goPlayer} commit={commit} say={say} reveal={setShow} moved={() => { past.current = []; setTab('hoje'); setPlayer(null); commit(); }} />
      : tab === 'mapas' ? <Maps w={w} /> : <WorldTab w={w} go={goPlayer} at={at} set={setAt} open={openWorld} back={back} commit={commit} say={say} />}
  </main><nav inert={!!(show || cer)} className="nav" aria-label="Principal"><div style={{ ['--n' as string]: NAV.findIndex(([k]) => k === tab) }}>{NAV.map(([k, t]) => <button key={k} disabled={run} aria-current={k === tab ? 'page' : undefined} onClick={() => { past.current = []; if (k === 'mundo') setAt({ tab: at.tab }); setTab(k); setPlayer(null); }}>{t}</button>)}</div></nav>{msg}</div>;
}
