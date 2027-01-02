import { LOGOS, PHOTOS, TEAMS } from '../data';
/** Autor, licença e página de cada foto: é o que a licença aberta pede. */
export function Credits() {
  const F = Object.entries(PHOTOS).sort((a, b) => a[0].localeCompare(b[0]));
  return <div className="col"><section className="card col"><h2>Fotos</h2>{F.length ? <><p className="sub">Do Wikimedia Commons, mostradas com recorte redondo. Quem não tem foto livre aparece em silhueta.</p>{F.map(([n, f]) => <p key={n}><b>{n}</b>: {f.by}, {f.license}. <a href={f.page} target="_blank" rel="noreferrer noopener">Ver a original</a></p>)}</> : <p className="sub">Nenhum jogador tem foto livre ainda. Todos aparecem em silhueta.</p>}</section>
    <section className="card col"><h2>Logos</h2><p>{Object.keys(LOGOS).length} dos {TEAMS.length} times usam o logo real, carregado dos repositórios públicos lootmarket/esport-team-logos e ByMykel/counter-strike-image-tracker. Os outros têm um escudo desenhado.</p><p className="sub">Os logos são marcas dos seus donos.</p></section>
    <section className="card col"><h2>Dados</h2><p>Nascimento e país vêm dos autógrafos dos Majors, por ByMykel/CSGO-API. Ranking da Valve e da HLTV. Mapas gerados da geometria do jogo.</p><p className="sub">Jogo de fã, sem fim comercial e sem vínculo com a Valve, a HLTV, os times, os jogadores ou os torneios.</p></section></div>;
}
