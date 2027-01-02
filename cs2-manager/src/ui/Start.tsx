import { useMemo, useState } from 'react';
import { COLORS, KNOWN, TEAMS } from '../data';
import type { NewGame } from '../world';
import { Back, Logo, Tabs } from './bits';
const PICK = ['#ff8a5c', '#ffc14a', '#6db8ff', '#7ed39a', '#e07aa8', '#dbe8ec'];
const REG: [NonNullable<NewGame['create']>['region'], string][] = [['americas', 'Américas'], ['europe', 'Europa'], ['asia', 'Ásia e Oceania']];
const strip = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function Start({ onStart, back, bad }: { onStart: (o: NewGame) => void; back?: () => void; /** há um save que esta versão não abre */ bad?: boolean }) {
  const [tab, setTab] = useState<'org' | 'nova'>('org'), [q, setQ] = useState(''), [mgr, setMgr] = useState(''), [name, setName] = useState(''), [tag, setTag] = useState(''), [color, setColor] = useState(PICK[0]!), [region, setRegion] = useState<'europe' | 'americas' | 'asia'>('americas'), [pick, setPick] = useState(''), [sure, setSure] = useState(false), erase = !!back || !!bad;
  const list = useMemo(() => TEAMS.filter((t) => !q || strip([t.name, ...t.players].join(' ')).includes(strip(q))), [q]);
  /** quem já tem jogo confirma com um segundo toque */
  const go = (o: Partial<NewGame>) => erase && !sure ? setSure(true) : onStart({ seed: crypto.getRandomValues(new Uint32Array(1))[0]!, manager: mgr.trim() || 'Técnico', ...o });
  const clash = TEAMS.some((t) => strip(t.name) === strip(name.trim())), T = TEAMS.find((t) => t.name === pick);
  return <main className="pad col">
    {back && <Back on={back}>Voltar ao jogo</Back>}
    <h1>CS2 Manager</h1><p className="sub">Os 100 melhores times do mundo, nos mapas de verdade. Escolha um ou comece do zero.</p>
    {erase && <p className="card"><b>{bad ? 'O jogo salvo é de outra versão e não abre mais.' : 'Você tem um jogo em andamento.'}</b><br />Começar outro apaga esse de vez.</p>}
    <Tabs label="Como começar" on={tab} set={setTab} items={[['org', 'Assumir um time'], ['nova', 'Criar minha org']]} />
    {tab === 'org' ? <>
      <input aria-label="Buscar time ou jogador" placeholder="Buscar time ou jogador" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="col" role="list" aria-label="Times" style={{ gap: 6, paddingBottom: T ? 150 : 0 }}>{list.map((t) => <div role="listitem" key={t.name}><button className={`opt ${pick === t.name ? 'white' : ''}`} style={pick === t.name ? { background: '#fff', color: 'var(--ink)' } : undefined} aria-pressed={pick === t.name} onClick={() => setPick(t.name)}><span className="num" style={{ fontSize: 26, width: 34, textAlign: 'left' }}>{t.rank}</span><Logo t={{ name: t.name, tag: t.tag, color: COLORS[t.name] ?? '#8fb3c1' }} s={40} /><span className="grow"><b>{t.name}</b><br /><span className="sm">{t.players.join(', ')}</span></span></button></div>)}{!list.length && <p>Nenhum time ou jogador com esse nome.</p>}</div>
      {T && <div style={{ position: 'fixed', inset: 'auto 0 0', background: 'var(--p)', padding: '12px 16px calc(12px + env(safe-area-inset-bottom))' }}><div className="col" style={{ maxWidth: 590, margin: '0 auto' }}><input aria-label="Seu nome de técnico" placeholder="Seu nome de técnico" maxLength={20} value={mgr} onChange={(e) => setMgr(e.target.value)} /><button className="btn hot wide big" onClick={() => go({ team: T.name })}>{sure ? 'Apagar o jogo atual e assumir' : `Assumir ${T.name}`}</button></div></div>}
      <p className="sub sm">Elencos do ranking da Valve de 7/12/2026, top 10 na ordem da HLTV de 21/12/2026. {Object.keys(KNOWN).length} jogadores têm nota estimada à mão. Os outros, pelo ranking do time, e aparecem com *. Jogo de fã, sem vínculo com a Valve, a HLTV, os times ou os torneios.</p>
    </> : <form className="col" onSubmit={(e) => { e.preventDefault(); go({ create: { name: name.trim(), tag: (tag.trim() || name.trim().slice(0, 4)).toUpperCase(), color, region } }); }}>
      <label>Nome da org<input required maxLength={18} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label>Sigla, até 4 letras<input maxLength={4} value={tag} placeholder={name.trim().slice(0, 4).toUpperCase()} onChange={(e) => setTag(e.target.value)} /></label>
      <label>Seu nome de técnico<input maxLength={20} value={mgr} onChange={(e) => setMgr(e.target.value)} /></label>
      <div role="group" aria-label="Região" className="seg">{REG.map(([k, t]) => <button type="button" key={k} aria-pressed={region === k} onClick={() => setRegion(k)}>{t}</button>)}</div>
      <div role="group" aria-label="Cor" className="row">{PICK.map((c, i) => <button type="button" key={c} aria-label={`Cor ${i + 1}`} aria-pressed={c === color} onClick={() => setColor(c)} style={{ width: 46, height: 46, borderRadius: 14, background: c, boxShadow: c === color ? '0 0 0 4px #fff' : 'none' }} />)}</div>
      <div className="card"><b>Você começa com</b><p className="sub">$150 mil, cinco jogadores sem clube, dois na academy e fora do ranking. O acesso é pelos torneios menores.</p></div>
      {clash && <p className="hotc">Já existe um time com esse nome.</p>}
      <button className="btn hot wide big" disabled={!name.trim() || clash}>{sure ? 'Apagar o jogo atual e criar' : 'Criar org'}</button>
    </form>}
  </main>;
}
