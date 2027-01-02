import type { World } from '../core/types';
import { fmtDay } from '../core/date';
import { usd } from '../core/money';
import * as club from '../club';
import { teamOvr } from '../players';
import { potView } from '../scout';
import { Bar, Face, Logo, Ovr, Sure, Tabs, Who, dec, rat } from './bits';
import { CashLine, MonthBars } from './charts';
import { prospect, type Slide } from './Ceremony';
import { CoachPage } from './Coach';
import { Scout } from './Scout';
/** faixa em texto: 82 ou 78 a 84 */
export const span = ({ lo, hi }: { lo: number; hi: number }) => (lo === hi ? `${lo}` : `${lo} a ${hi}`);
export type ClubTab = 'elenco' | 'academy' | 'mercado' | 'caixa' | 'tecnico';
type P = { w: World; go: (id: number) => void; commit: () => void; say: (t: string) => void };
const UP = { training: ['Treino', 'O time evolui mais rápido'], academy: ['Academy', 'Revela jogadores melhores'], staff: ['Comissão', 'Preparo nos mapas e treino melhores'] } as const;
export function Club({ w, tab, setTab, go, commit, say, reveal, moved }: P & { /** toca a revelação */ reveal: (s: Slide[]) => void; /** trocou de time */ moved: () => void; tab: ClubTab; setTab: (t: ClubTab) => void }) {
  const T = w.teams[w.userTeam]!;
  return <><header className="row sp"><h1 className="row"><Logo t={T} s={38} /><span className="vh">Clube</span></h1><span className="row"><span className="sub">Entrosamento <b className="num" style={{ fontSize: 22, color: '#fff' }}>{Math.round(T.bond?.v ?? 60)}</b></span><Ovr v={teamOvr(club.lineup(w, T.id))} s={40} /></span></header>
    <Tabs label="Partes do clube" on={tab} set={setTab} items={[['elenco', 'Elenco'], ['academy', 'Academy'], ['mercado', 'Olheiro'], ['tecnico', 'Técnico'], ['caixa', 'Caixa']]} />
    {tab === 'elenco' ? <div className="col"><Squad w={w} go={go} ids="main" /><Legend /></div>
      : tab === 'academy' ? <div className="col"><Squad w={w} go={go} ids="academy" /><button className="btn hot wide" onClick={() => { const r = club.scoutProspect(w); if (!r.ok) { say(r.why); return; } commit(); const p = club.academyOf(w, T.id).sort((a, b) => b.id - a.id)[0]; if (p) reveal(prospect(w, p)); }}>Buscar talento por {usd(club.scoutCost(w))}</button></div>
      : tab === 'mercado' ? <Scout w={w} go={go} commit={commit} say={say} /> : tab === 'tecnico' ? <CoachPage w={w} commit={commit} say={say} moved={moved} /> : <Cash w={w} commit={commit} say={say} />}</>;
}
const Legend = () => <div className="row wrap sm sub" style={{ gap: 14 }}>{[['elite', '90+ elite'], ['tier1', '80+ tier 1'], ['tier2', '65+ tier 2'], ['base', 'Até 64 base']].map(([c, t]) => <span key={c} className="row" style={{ gap: 6 }}><span className={`ovr ${c}`} style={{ ['--s' as string]: '14px' }} />{t}</span>)}<span>* estimado</span></div>;
function Squad({ w, go, ids }: { w: World; go: (id: number) => void; ids: 'main' | 'academy' }) {
  const L = ids === 'main' ? club.rosterOf(w, w.userTeam) : club.academyOf(w, w.userTeam);
  const five = new Set(ids === 'main' ? club.lineup(w, w.userTeam).map((p) => p.id) : []);
  if (!L.length) return <p className="card">{ids === 'main' ? 'O time principal está vazio. Suba alguém da academy ou contrate.' : 'Ninguém na academy. Busque um talento.'}</p>;
  return <section className="card" style={{ padding: '6px 12px' }}><table className="squad"><thead><tr><th scope="col">Jogador</th><th scope="col">OVR</th><th scope="col">Teto</th><th scope="col">Rating</th><th scope="col">Fôlego</th></tr></thead><tbody>{L.map((p) => <tr key={p.id}><th scope="row"><span className="row" style={{ gap: 8 }}><Face w={w} p={p} s={36} /><Who w={w} p={p} go={go} extra={club.isOut(w, p) ? `, fora até ${fmtDay(p.out!.until)}` : ids === 'main' && !five.has(p.id) ? ', res.' : ''} /></span></th><td><Ovr v={p.ovr} /></td><td className="nowrap">{span(potView(w, p))}</td><td className="nowrap">{p.season.rounds ? dec(rat(p)) : ''}</td><td><span className="breath"><Bar v={p.energy} c={p.energy < 50 || (p.load ?? 0) > 70 ? 'var(--hot)' : undefined} /></span></td></tr>)}</tbody></table></section>;
}
function Cash({ w, commit, say }: Omit<P, 'go'>) {
  const T = w.teams[w.userTeam]!, net0 = club.monthlyBudget(w, T.id).net, netAt = (k: keyof typeof UP, d: number) => { T.facilities[k] += d; const n = club.monthlyBudget(w, T.id).net; T.facilities[k] -= d; return n; };
  return <div className="col"><CashLine w={w} /><MonthBars w={w} />
    {(Object.keys(UP) as (keyof typeof UP)[]).map((k) => { const n = T.facilities[k]; return <section className="card col" key={k} aria-label={UP[k][0]}><div className="row sp"><span className="grow"><b>{UP[k][0]}</b><br /><span className="sub sm">{UP[k][1]}</span></span><span className="dots tc" role="img" aria-label={`Nível ${n} de 5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}</span></div>
      <div className="grid2">{n > 1 ? <Sure className="btn soft" ask="Reduzir mesmo" onYes={() => { const r = club.downgrade(w, k); say(r.ok ? `${UP[k][0]} no nível ${T.facilities[k]}.` : r.why); if (r.ok) commit(); }}>Reduzir<br /><span className="sm tc">+{usd(netAt(k, -1) - net0)}/mês</span></Sure> : <span />}{n < 5 ? <button className="btn white" onClick={() => { const r = club.upgrade(w, k); say(r.ok ? `${UP[k][0]} no nível ${T.facilities[k]}.` : r.why); if (r.ok) commit(); }}>Subir por {usd(club.upgradeCost(n))}<br /><span className="sm">{usd(netAt(k, 1) - net0)}/mês</span></button> : <b className="tc" style={{ alignSelf: 'center', textAlign: 'center' }}>Máximo</b>}</div></section>; })}
    <section className="card"><h2>Extrato</h2>{w.ledger.length ? w.ledger.slice(0, 25).map((l, i) => <div key={i} className="row sp" style={{ padding: '7px 0', borderTop: i ? '1px solid var(--p2)' : 0 }}><span className="grow"><span className="sub sm">{fmtDay(l.day)}</span> {l.what}</span><b className={`nowrap ${l.amount < 0 ? 'hotc' : ''}`}>{l.amount > 0 ? '+' : ''}{usd(l.amount)}</b></div>) : <p className="sub">As contas fecham todo dia 1º.</p>}</section></div>;
}
