import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GameEvent, Player, World } from '../core/types';
import { usd } from '../core/money';
import { ageOn, roleLabel } from '../players';
import { byPublic, potView } from '../scout';
import { span } from './Club';
import { Confetti, PlayerCard, Rise } from './fx';
import { Face, Logo, dec, inkOn } from './bits';
export interface Slide { bg: string; kicker: string; title: string; /** confete */ party?: string[]; art?: ReactNode; body?: ReactNode; /** texto do botão, para segurar o suspense */ next?: string }
const GOLD = '#ffc14a', DARK = '#0b232e';
const Cup = ({ s = 120, c = DARK }: { s?: number; c?: string }) => <svg width={s} height={s} viewBox="0 0 64 64" aria-hidden="true" fill={c}><path d="M18 8h28v14c0 10-6 17-14 17s-14-7-14-17z" /><path d="M18 12H8c0 11 4 17 12 18M46 12h10c0 11-4 17-12 18" fill="none" stroke={c} strokeWidth="4" /><path d="M29 38h6v8h-6zM20 46h24v4H20zM16 52h32v6H16z" /></svg>;
/** jogador que já pode ter saído do banco de dados: mostra o que ficou gravado */
const Man = ({ w, id, s }: { w: World; id: number; s: number }) => { const p = w.players[id]; return p ? <Face w={w} p={p} s={s} /> : null; };
const teamOf = (w: World, name: string) => Object.values(w.teams).find((t) => t.name === name);

function champion(w: World, ev: GameEvent): Slide[] {
  const c = w.teams[ev.champion!]!, mine = c.id === w.userTeam, mvp = ev.mvp ? w.players[ev.mvp] : undefined, prize = ev.placing[0]?.prize ?? 0, major = ev.cal.tier === 'Major', fin = ev.series.find((s) => s.stage === 'Final') ?? ev.series.at(-1), run = fin && (fin.a === c.id ? fin.b : fin.a), sc = fin ? [fin.maps.filter((m) => m.winner === (fin.a === c.id ? 0 : 1)).length, fin.maps.filter((m) => m.winner !== (fin.a === c.id ? 0 : 1)).length] : [0, 0];
  const five = Object.values(w.players).filter((p) => p.teamId === c.id && p.squad === 'main').sort((a, b) => b.ovr - a.ovr).slice(0, 5).sort(byPublic(w)), out: Slide[] = [];
  out.push({ bg: mine ? GOLD : c.color, kicker: ev.cal.name, party: mine || major ? [c.color, GOLD, '#ffffff', '#6db8ff'] : undefined, title: mine ? 'O título é nosso' : `${c.name} é campeão`, next: mvp ? 'Quem foi o MVP?' : undefined,
    art: <div className="row" style={{ gap: 20 }}><Cup c={inkOn(mine ? GOLD : c.color)} /><Logo t={c} s={104} /></div>,
    body: <>{run && w.teams[run] && <p style={{ fontSize: 20 }}>{sc[0]} a {sc[1]} na final contra {w.teams[run]!.name}.{prize ? ` Prêmio de ${usd(prize)}.` : ''}</p>}{(major || mine) && <div className="row wrap" style={{ gap: 14 }}>{five.map((p) => <span key={p.id} style={{ textAlign: 'center' }}><Face w={w} p={p} s={54} /><b className="sm">{p.nick}</b></span>)}</div>}</> });
  if (mvp) out.push({ bg: DARK, kicker: `MVP, ${ev.cal.name}`, title: mvp.nick, art: <Face w={w} p={mvp} s={150} />, body: <p style={{ fontSize: 20 }}>{roleLabel[mvp.role]}{mvp.teamId && w.teams[mvp.teamId] ? `, ${w.teams[mvp.teamId]!.name}` : ''}{mvp.teamId === w.userTeam ? '. É do seu time.' : ''}</p> });
  return out;
}
function yearTop(w: World): Slide[] {
  const b = w.books.at(-1)!, L = b.top20, out: Slide[] = []; if (!L.length) return out;
  const row = (x: (typeof L)[number], i: number) => <div key={x.id} className="row" style={{ padding: '5px 0' }}><span className="num" style={{ width: 34, fontSize: 24 }}>{i + 1}</span><Man w={w} id={x.id} s={34} /><span className="grow"><b>{x.nick}</b> <span style={{ opacity: .8 }}>{x.team}</span></span><b className="num" style={{ fontSize: 22 }}>{dec(x.rating)}</b></div>;
  if (L.length > 5) out.push({ bg: DARK, kicker: `Melhores de ${b.year}`, title: `Do ${L.length}º ao 6º`, next: 'Abrir o top 5', body: <div>{L.map((x, i) => [x, i] as const).filter(([, i]) => i >= 5).reverse().map(([x, i]) => row(x, i))}</div> });
  for (let i = Math.min(4, L.length - 1); i >= 0; i--) { const x = L[i]!, t = teamOf(w, x.team), bg = i === 0 ? GOLD : t?.color ?? '#26657c';
    out.push({ bg, kicker: i === 0 ? `Melhor jogador de ${b.year}` : `${i + 1}º do mundo em ${b.year}`, title: x.nick, party: i === 0 ? ['#0f2f3d', '#ffffff', t?.color ?? '#ff8a5c'] : undefined, next: i > 1 ? `Quem é o ${i}º?` : i === 1 ? 'Abrir o envelope' : 'Seguir', art: <div className="row" style={{ gap: 18 }}><Man w={w} id={x.id} s={i === 0 ? 150 : 120} />{t && <Logo t={t} s={72} />}</div>, body: <p style={{ fontSize: 20 }}>{x.team}. Rating {dec(x.rating)} em {x.maps} mapas{x.titles ? `, ${x.titles} ${x.titles === 1 ? 'título' : 'títulos'}` : ''}.</p> }); }
  if (b.rookie) out.push({ bg: '#7ed39a', kicker: `Revelação de ${b.year}`, title: b.rookie.nick, art: <Man w={w} id={b.rookie.id} s={130} />, body: <p style={{ fontSize: 20 }}>{b.rookie.team}</p> });
  const u = b.user, T = teamOf(w, u.team); out.push({ bg: T?.color ?? DARK, kicker: 'Seu ano', title: `${u.from}º para ${u.to}º`, art: T && <Logo t={T} s={104} />, body: <p style={{ fontSize: 20 }}>{u.w} {u.w === 1 ? 'vitória' : 'vitórias'} e {u.l} {u.l === 1 ? 'derrota' : 'derrotas'}.{u.titles.length ? ` Títulos: ${u.titles.join(', ')}.` : ' Nenhum título.'}</p> });
  return out;
}
/** revelação da academy */
export function prospect(w: World, p: Player): Slide[] {
  const T = w.teams[w.userTeam]!, c = T.color, v = potView(w, p);
  return [{ bg: DARK, kicker: 'Peneira da academy', title: 'Um nome se destacou', next: 'Ver quem é', art: <Logo t={T} s={110} />, body: <p style={{ fontSize: 20 }}>{ageOn(p, w.day)} anos, joga de {roleLabel[p.role]}.</p> },
    { bg: DARK, kicker: `Novo na academy da ${T.name}`, title: p.nick, party: [c, '#ffffff', GOLD], art: <PlayerCard w={w} p={p} ovr={String(p.ovr)} pot={span(v)} flip />, body: <p style={{ fontSize: 20 }}>Os treinadores apostam num teto entre {v.lo} e {v.hi}.</p> }];
}
/** O que há para comemorar agora. Cada cerimônia toca uma vez; w.flags guarda o que já foi visto. */
export function pending(w: World): { key: string; list: Slide[] } | null {
  for (const e of w.events) if (e.status === 'done' && e.champion && w.teams[e.champion] && (e.cal.tier === 'Major' || e.champion === w.userTeam) && e.end >= w.day - 12 && !w.flags[`cer.${e.id}`]) return { key: `cer.${e.id}`, list: champion(w, e) };
  const b = w.books.at(-1); if (b && !w.flags[`cer.top${b.year}`]) { const list = yearTop(w); if (list.length) return { key: `cer.top${b.year}`, list }; }
  return null;
}
export function Ceremony({ list, close }: { list: Slide[]; close: () => void }) {
  const [i, setI] = useState(0), s = list[i]!, last = i === list.length - 1, go = () => (last ? close() : setI(i + 1)), ink = inkOn(s.bg), btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { const was = document.activeElement as HTMLElement | null; return () => { if (was?.isConnected && was !== document.body) was.focus({ preventScroll: true }); }; }, []);
  useEffect(() => { btn.current?.focus({ preventScroll: true }); }, [i]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') go(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return <div className="cer" role="dialog" aria-modal="true" aria-label={s.kicker} style={{ background: s.bg, color: ink }}><div className="steps" aria-hidden="true">{list.map((_, k) => <i key={k} className={k <= i ? 'on' : ''} />)}</div>{s.party && <Confetti key={i} colors={s.party} />}
    <div key={i} className="body deal"><b style={{ fontSize: 18 }}>{s.kicker}</b>{s.art && <div className="pop">{s.art}</div>}<h1><Rise text={s.title} /></h1>{s.body}</div>
    <div className="foot">{!last && <button style={{ minHeight: 56, padding: '0 14px', textDecoration: 'underline' }} onClick={close}>Pular</button>}<button ref={btn} className="btn big grow" style={{ background: ink, color: ink === '#ffffff' ? '#0f2f3d' : '#ffffff' }} onClick={go}>{last ? 'Seguir' : s.next ?? 'Seguir'}</button></div></div>;
}
