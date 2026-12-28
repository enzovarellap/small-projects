// Robô que joga uma partida inteira só pelos eventos do grafo.
// lucidez = quantas vezes mais provável a mesa votar num culpado do que num inocente (1 = voto cego)
import { enviar, vivos, eu, pedePalpite, criar } from '../src/motor.js';
import { grafoDe } from '../src/grafo.js';
import { PAPEIS } from '../src/dados.js';

export function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function jogarNoite(n, cfg, semente, lucidez = 1.5, aoPassar = () => {}) {
  const r = mulberry(semente ^ 0x5bd1e995), pick = (a) => a[Math.floor(r() * a.length)];
  let combinado = null, s = criar('noite', Array.from({ length: n }, (_, i) => `J${i}`), { voto: 'aberto', ...cfg }, semente);
  const vai = (ev, d) => { const x = enviar(s, ev, d); if (x.erro) throw new Error(`${s.no}/${ev}: ${x.erro}`); s = x.estado; aoPassar(s); };
  aoPassar(s);
  for (let i = 0; i < 5000 && s.no !== 'fim'; i++) {
    const outros = vivos(s).filter((p) => p.id !== s.vez), p = eu(s);
    if (s.no === 'poder') {
      const alvoBomba = p.papel === 'bombardeiro' && s.bombas.length >= 3;
      const alvos = p.time === 'impostor' ? outros.filter((o) => o.time !== 'impostor') : outros;
      vai('ESCOLHER', { alvo: PAPEIS[p.papel].soProprio || alvoBomba ? p.id : p.papel === 'feiticeiro' && r() < 0.6 ? null : pick(alvos).id });
    } else if (s.no === 'mira') {
      if (pedePalpite(s)) vai('ESCOLHER', { palpite: pick(Object.keys(PAPEIS)) });
      else vai('ESCOLHER', { alvo: pick(p.time === 'impostor' ? outros.filter((o) => o.time !== 'impostor') : outros).id });
    } else if (s.no === 'votacao' || (s.no === 'urna' && p.id === s.jogadores.find((x) => x.vivo || x.fantasma).id)) {
      // a mesa inteira combina um alvo; na urna, cada um repete esse alvo
      const v = vivos(s), peso = (x) => x.time === 'inocente' ? 1 : lucidez;
      let t = r() * v.reduce((a, x) => a + peso(x), 0), alvo = v.at(-1);
      for (const x of v) if ((t -= peso(x)) <= 0) { alvo = x; break; }
      combinado = r() < 0.1 ? null : alvo.id;
      if (s.no === 'urna') vai('ESCOLHER', { alvo: combinado === s.vez ? null : combinado });
      else vai('VOTAR', { votos: combinado === null ? {} : { [combinado]: v.length } });
    } else if (s.no === 'urna') vai('ESCOLHER', { alvo: !p.vivo || combinado === s.vez ? null : combinado });
    else if (['passar', 'bilhete_passar', 'urna_passar'].includes(s.no)) vai('REVELAR');
    else vai('SEGUIR');
  }
  return s;
}
export { grafoDe };
