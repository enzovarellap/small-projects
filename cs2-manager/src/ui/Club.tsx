import type { World } from '../core/types';
import { fmtDay } from '../core/date';
import { usd } from '../core/money';
import * as club from '../club';
import { teamOvr } from '../players';
import { potView } from '../scout';
import { Bar, Face, Logo, Ovr, Tabs, Who, dec, rat } from './bits';
import { prospect, type Slide } from './Ceremony';
import { CoachPage } from './Coach';
import { Scout } from './Scout';
/** faixa em texto: 82 ou 78 a 84 */
export const span = ({ lo, hi }: { lo: number; hi: number }) => (lo === hi ? `${lo}` : `${lo} a ${hi}`);
export type ClubTab = 'elenco' | 'academy' | 'mercado' | 'caixa' | 'tecnico';
type P = { w: World; go: (id: number) => void; commit: () => void; say: (t: string) => void };
const UP = { training: ['Treino', 'O time evolui mais rápido'], academy: ['Academy', 'Revela jogadores melhores'], staff: ['Comissão', 'Mantém o preparo nos mapas e melhora as decisões de treino'] } as const;
export function Club({ w, tab, setTab, go, commit, say, reveal, moved }: P & { /** toca a revelação */ reveal: (s: Slide[]) => void; /** trocou de time */ moved: () => void; tab: ClubTab; setTab: (t: ClubTab) => void }) {
  const T = w.teams[w.userTeam]!;
  return <><header className="row sp"><h1 className="row"><Logo t={T} s={38} />Clube</h1><span className="row">Força do time <Ovr v={teamOvr(club.lineup(w, T.id))} s={40} /></span></header>
    <Tabs label="Partes do clube" on={tab} set={setTab} items={[['elenco', 'Elenco'], ['academy', 'Academy'], ['mercado', 'Olheiro'], ['tecnico', 'Técnico'], ['caixa', 'Caixa']]} />
    {tab === 'elenco' ? <div className="col"><Squad w={w} go={go} ids="main" /><p className="sub sm">Jogam os cinco de maior OVR que não estão no banco. Toque num jogador para banco, treino, contrato e venda.</p><Legend /></div>
      : tab === 'academy' ? <div className="col"><Squad w={w} go={go} ids="academy" /><button className="btn hot wide" onClick={() => { const r = club.scoutProspect(w); if (!r.ok) { say(r.why); return; } commit(); const p = club.academyOf(w, T.id).sort((a, b) => b.id - a.id)[0]; if (p) reveal(prospect(w, p)); }}>Buscar talento por {usd(club.scoutCost(w))}</button><p className="sub sm">Os jogadores da academy são fictícios. Suba quem estiver pronto pela ficha.</p></div>
      : tab === 'mercado' ? <Scout w={w} go={go} commit={commit} say={say} /> : tab === 'tecnico' ? <CoachPage w={w} commit={commit} say={say} moved={moved} /> : <Cash w={w} commit={commit} say={say} />}</>;
}
const Legend = () => <div className="row wrap sm sub" style={{ gap: 14 }}>{[['elite', '90+ elite'], ['tier1', '80+ tier 1'], ['tier2', '65+ tier 2'], ['base', 'Até 64 base']].map(([c, t]) => <span key={c} className="row" style={{ gap: 6 }}><span className={`ovr ${c}`} style={{ ['--s' as string]: '14px' }} />{t}</span>)}<span>* estimado pelo ranking do time</span></div>;
function Squad({ w, go, ids }: { w: World; go: (id: number) => void; ids: 'main' | 'academy' }) {
  const L = ids === 'main' ? club.rosterOf(w, w.userTeam) : club.academyOf(w, w.userTeam);
  const five = new Set(ids === 'main' ? club.lineup(w, w.userTeam).map((p) => p.id) : []);
  if (!L.length) return <p className="card">{ids === 'main' ? 'O time principal está vazio. Suba alguém da academy ou contrate.' : 'Ninguém na academy. Busque um talento.'}</p>;
  return <section className="card" style={{ padding: '6px 12px' }}><table><thead><tr><th scope="col">Jogador</th><th scope="col">OVR</th><th scope="col">Teto</th><th scope="col">Rating</th><th scope="col">Energia</th></tr></thead><tbody>{L.map((p) => <tr key={p.id}><th scope="row"><span className="row" style={{ gap: 8 }}><Face w={w} p={p} s={36} /><Who w={w} p={p} go={go} extra={ids === 'main' && !five.has(p.id) ? ', reserva' : ''} /></span></th><td><Ovr v={p.ovr} /></td><td className="nowrap">{span(potView(w, p))}</td><td className="nowrap">{p.season.rounds ? dec(rat(p)) : <span className="sub sm">sem jogo</span>}</td><td><span style={{ display: 'inline-block', width: 44 }}><Bar v={p.energy} c={p.energy < 50 ? 'var(--hot)' : undefined} /></span></td></tr>)}</tbody></table></section>;
}
function Cash({ w, commit, say }: Omit<P, 'go'>) {
  const T = w.teams[w.userTeam]!, b = club.monthlyBudget(w, T.id);
  return <div className="col"><div className="grid2"><div className="card"><span className="sub">Em caixa</span><br /><b className="num" style={{ fontSize: 34 }}>{usd(T.money)}</b></div><div className="card"><span className="sub">Por mês</span><br /><b className={`num ${b.net < 0 ? 'hotc' : ''}`} style={{ fontSize: 34 }}>{b.net > 0 ? '+' : ''}{usd(b.net)}</b><br /><span className="sm">Patrocínio {usd(b.sponsor)}<br />Torcida {usd(b.fans)}<br />Salários {usd(-Math.abs(b.salaries))}<br />Estrutura {usd(-Math.abs(b.facilities))}</span></div></div>
    <h2>Estrutura</h2>{(Object.keys(UP) as (keyof typeof UP)[]).map((k) => <div className="card row sp" key={k}><span className="grow"><b>{UP[k][0]}, nível {T.facilities[k]}</b><br /><span className="sub sm">{UP[k][1]}</span></span>{T.facilities[k] < 5 ? <button className="btn white" onClick={() => { const r = club.upgrade(w, k); say(r.ok ? `${UP[k][0]} no nível ${T.facilities[k]}.` : r.why); if (r.ok) commit(); }}>{usd(club.upgradeCost(T.facilities[k]))}</button> : <b>Máximo</b>}</div>)}
    <section className="card"><h2>Extrato</h2>{w.ledger.length ? w.ledger.slice(0, 25).map((l, i) => <div key={i} className="row sp" style={{ padding: '7px 0', borderTop: i ? '1px solid var(--p2)' : 0 }}><span className="grow"><span className="sub sm">{fmtDay(l.day)}</span> {l.what}</span><b className={`nowrap ${l.amount < 0 ? 'hotc' : ''}`}>{l.amount > 0 ? '+' : ''}{usd(l.amount)}</b></div>) : <p className="sub">Nada ainda. As contas fecham todo dia 1º.</p>}</section></div>;
}
