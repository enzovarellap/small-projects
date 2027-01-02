import { useState } from 'react';
import type { MapId, World } from '../core/types';
import { fmtFull } from '../core/date';
import { MAPS, MAP_NAME } from '../data';
import { Back, FLOORS, MapPic, dec, mapSrc, type Floor } from './bits';
const record = (w: World, id: MapId) => { let a = 0, b = 0; for (const e of w.events) for (const s of e.series) { const me = s.a === w.userTeam ? 0 : s.b === w.userTeam ? 1 : -1; if (me >= 0) for (const m of s.maps) if (m.map === id) { if (m.winner === me) a++; else b++; } } return a + b ? `${a} V, ${b} D` : 'Sem jogo'; };
export function Maps({ w }: { w: World }) {
  const [open, setOpen] = useState<MapId | null>(null), T = w.teams[w.userTeam]!, L = [...w.pool.active].sort((a, b) => T.maps[b] - T.maps[a]);
  if (open) return <MapView w={w} id={open} back={() => setOpen(null)} />;
  const Card = ({ id, out }: { id: MapId; out?: boolean }) => <button className="card" style={{ opacity: out ? .7 : 1, padding: '8px 10px' }} onClick={() => setOpen(id)}><img src={mapSrc(id)} alt="" loading="lazy" width={MAPS[id].img3.w} height={MAPS[id].img3.h} style={{ width: '100%', height: 100, objectFit: 'contain' }} /><span className="row sp"><b style={{ fontSize: 17 }}>{MAP_NAME[id]}</b><b className={`num ${T.maps[id] >= 65 ? 'tc' : T.maps[id] < 45 ? 'hotc' : ''}`} style={{ fontSize: 24 }}>{Math.round(T.maps[id])}</b></span><span className="sub sm">{record(w, id)}</span></button>;
  return <><header className="row sp"><h1>Mapas</h1><span className="sub">Preparo de 0 a 99</span></header><div className="grid2" style={{ margin: '12px 0' }}>{L.map((m) => <Card key={m} id={m} />)}</div>
    <h2>Fora do pool</h2><div className="grid2" style={{ margin: '8px 0 12px' }}>{w.pool.reserve.map((m) => <Card key={m} id={m} out />)}</div>
    <p className="sub">A próxima troca sai a partir de {fmtFull(w.pool.nextChange)}. Um mapa entra, outro sai. A data é suposta.</p>{w.pool.log.map((l) => <p key={l.day} className="sub sm">{fmtFull(l.day)}: {MAP_NAME[l.in]} entrou, {MAP_NAME[l.out]} saiu.</p>)}</>;
}
function MapView({ w, id, back }: { w: World; id: MapId; back: () => void }) {
  const m = MAPS[id], [flat, setFlat] = useState(false), [r, setR] = useState(m.routes[0]!.id), [floor, setFloor] = useState<Floor | undefined>();
  return <div className="col"><Back on={back}>Mapas</Back><div className="row sp"><h1>{MAP_NAME[id]}</h1><span className="sub">Preparo {Math.round(w.teams[w.userTeam]!.maps[id])}, {record(w, id)}</span></div>
    <div className="seg" role="group" aria-label="Visão">{([[false, 'Semi 3D'], [true, 'Tática']] as const).map(([v, t]) => <button key={t} aria-pressed={flat === v} onClick={() => setFlat(v)}>{t}</button>)}</div>
    {m.img3.low && <div className="seg" role="group" aria-label="Andar">{([[undefined, 'Os dois'], ...FLOORS] as [Floor | undefined, string][]).map(([v, t]) => <button key={t} aria-pressed={floor === v} onClick={() => setFloor(v)}>{t}</button>)}</div>}
    <MapPic m={m} flat={flat} floor={floor} routes={[r]} label={`${MAP_NAME[id]}, rota ${m.routes.find((x) => x.id === r)!.name}`} />
    <h2>Rotas do T</h2><div className="grid2" role="group" aria-label="Rotas">{m.routes.map((x) => <button key={x.id} className="tac" style={{ minHeight: 64 }} aria-pressed={x.id === r} onClick={() => setR(x.id)}><b>{x.name}</b><span className="sm">Bomb {x.site}, {dec(x.len / 250, 1)} s com a faca</span></button>)}</div>
    <p className="sub sm">Chão, alturas e tempos vêm da malha de navegação do CS2. Cores e objetos são do jogo.</p></div>;
}
