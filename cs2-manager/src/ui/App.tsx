import { useCallback, useEffect, useRef, useState } from 'react';
import type { World } from '../core/types';
import { decide, newWorld, step, type NewGame } from '../world';
import { load, save } from '../world/save';
import { Club, type ClubTab } from './Club';
import { Maps } from './Maps';
import { Match } from './Match';
import { PlayerPage } from './PlayerPage';
import { Start } from './Start';
import { Today } from './Today';
import { WorldTab } from './WorldTab';
type Tab = 'hoje' | 'clube' | 'mapas' | 'mundo';
const NAV: [Tab, string][] = [['hoje', 'Hoje'], ['clube', 'Clube'], ['mapas', 'Mapas'], ['mundo', 'Mundo']];
export function App() {
  const world = useRef<World | null>(null), [, bump] = useState(0), [ready, setReady] = useState(false), [tab, setTab] = useState<Tab>('hoje'), [club, setClub] = useState<ClubTab>('elenco');
  const [playing, setPlaying] = useState(false), [player, setPlayer] = useState<number | null>(null), [fresh, setFresh] = useState(false), [toast, setToast] = useState(''), [run, setRun] = useState(false), stop = useRef(false);
  const say = useCallback((t: string) => setToast(t), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3000); return () => clearTimeout(t); }, [toast]);
  const commit = useCallback(() => { bump((x) => x + 1); if (world.current) save(world.current).catch(() => say('Não deu para salvar neste navegador. Deixe a aba aberta.')); }, [say]);
  useEffect(() => { load().then((w) => { world.current = w; setReady(true); }, () => { setReady(true); say('Este navegador não deixa salvar. O jogo some ao fechar a aba.'); }); }, [say]);
  useEffect(() => { scrollTo(0, 0); }, [tab, playing, player, fresh]);
  if (!ready) return <main className="pad"><p>Abrindo o jogo…</p></main>;
  const start = (o: NewGame) => { world.current = newWorld(o); setFresh(false); setTab('hoje'); setPlaying(false); setPlayer(null); commit(); };
  const w = world.current;
  const msg = toast && <div className="toast" role="status">{toast}</div>;
  if (!w || fresh) return <><Start onStart={start} back={w ? () => setFresh(false) : undefined} />{msg}</>;
  if (playing) return <main><Match w={w} commit={commit} exit={() => { setPlaying(false); setTab('hoje'); bump((x) => x + 1); }} />{msg}</main>;
  /** roda até algo precisar de você */
  const advance = async (oneDay: boolean) => {
    setRun(true); stop.current = false; let t = performance.now();
    try { for (;;) {
      const s = step(w); if (s.kind === 'match') break; if (s.kind === 'decision' || s.kind === 'fired') break;
      if (s.kind === 'day' && (oneDay || stop.current)) break;
      if (performance.now() - t > 40) { bump((x) => x + 1); await new Promise((r) => setTimeout(r)); t = performance.now(); }
    } } finally { setRun(false); commit(); }
  };
  const openClub = (c: ClubTab) => { setClub(c); setTab('clube'); setPlayer(null); };
  return <div className="app"><main className={tab === 'hoje' && player === null ? 'wide' : ''}>
    {player !== null && w.players[player] ? <PlayerPage w={w} id={player} back={() => setPlayer(null)} commit={commit} say={say} />
      : tab === 'hoje' ? <Today w={w} run={run} advance={advance} stop={() => { stop.current = true; }} play={() => setPlaying(true)} room={openClub} decide={(d, c) => { say(decide(w, d, c)); commit(); }} fresh={() => setFresh(true)} />
      : tab === 'clube' ? <Club w={w} tab={club} setTab={setClub} go={setPlayer} commit={commit} say={say} />
      : tab === 'mapas' ? <Maps w={w} /> : <WorldTab w={w} go={setPlayer} />}
  </main><nav className="nav" aria-label="Principal"><div>{NAV.map(([k, t]) => <button key={k} disabled={run} aria-current={k === tab ? 'page' : undefined} onClick={() => { setTab(k); setPlayer(null); }}>{t}</button>)}</div></nav>{msg}</div>;
}
