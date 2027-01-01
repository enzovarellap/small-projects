// Confere os relays reais de .env.site: guardam, devolvem e recusam assinatura falsa? Uso: node scripts/relays.mjs [--minimo=2]
// Basta a maioria funcionar: o app publica em todos e lê de qualquer um.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, randomBytes, utf8ToBytes } from '@noble/hashes/utils';

/** Recado igual ao do app, de uma chave descartável e com validade curta. */
export function recado(agora = Math.floor(Date.now() / 1000)) {
  const chave = randomBytes(32);
  const nome = `entrelinhas-teste-${bytesToHex(randomBytes(8))}`;
  const e = { pubkey: bytesToHex(schnorr.getPublicKey(chave)), created_at: agora, kind: 30078, tags: [['d', nome], ['t', nome], ['expiration', String(agora + 600)]], content: '{"teste":true}' };
  const id = sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])));
  return { id: bytesToHex(id), ...e, sig: bytesToHex(schnorr.sign(id, chave)) };
}

/** Publica, recusa o adulterado e lê de volta por outra conexão. Devolve o defeito, ou null. */
export async function conferirRelay(url, prazo = 15_000) {
  const abertos = [];
  const conectar = () => new Promise((ok, erro) => {
    const ws = new WebSocket(url);
    abertos.push(ws);
    ws.onopen = () => ok(ws);
    ws.onerror = () => erro(new Error('não conecta'));
  });
  const perguntar = (ws, msg, resposta) => new Promise((ok, erro) => {
    ws.onmessage = (m) => {
      let r;
      try {
        r = JSON.parse(String(m.data));
      } catch {
        return; // fora do padrão: o app também ignora
      }
      if (Array.isArray(r) && resposta(r)) ok(r);
    };
    ws.onclose = () => erro(new Error('caiu no meio'));
    ws.send(JSON.stringify(msg));
  });
  let relogio;
  const limite = new Promise((_, erro) => (relogio = setTimeout(() => erro(new Error(`sem resposta em ${prazo / 1000} s`)), prazo)));
  const conferir = async () => {
    const e = recado();
    const a = await conectar();
    const falso = { ...e, content: '{"teste":false}' };
    const okFalso = await perguntar(a, ['EVENT', falso], ([t]) => t === 'OK' || t === 'NOTICE');
    if (okFalso[0] === 'OK' && okFalso[2] === true) return 'aceitou recado adulterado';
    const [, , aceito, motivo] = await perguntar(a, ['EVENT', e], ([t, id]) => t === 'OK' && id === e.id);
    if (!aceito) return `recusou: ${motivo}`;
    const b = await conectar();
    const filtro = { kinds: [e.kind], '#t': [e.tags[1][1]], limit: 50 };
    const [tipo, , volta] = await perguntar(b, ['REQ', 'teste', filtro], ([t]) => t === 'EVENT' || t === 'EOSE' || t === 'CLOSED');
    if (tipo !== 'EVENT') return 'não devolveu o que guardou';
    return volta?.sig === e.sig && volta.content === e.content ? null : 'devolveu outro recado';
  };
  try {
    return await Promise.race([conferir(), limite]);
  } catch (e) {
    return e.message;
  } finally {
    clearTimeout(relogio);
    abertos.forEach((ws) => ws.close());
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const minimo = Number(process.argv.find((a) => a.startsWith('--minimo='))?.slice(9) ?? 2);
  const urls = /^VITE_RELAYS=(.*)$/m.exec(readFileSync(new URL('../.env.site', import.meta.url), 'utf8'))[1].split(',').map((u) => u.trim());
  const defeitos = await Promise.all(urls.map((u) => conferirRelay(u)));
  defeitos.forEach((d, i) => console.log(`${d ? 'FALHA' : 'ok   '}  ${urls[i]}${d ? `: ${d}` : ''}`));
  const bons = defeitos.filter((d) => !d).length;
  console.log(`${bons} de ${urls.length} relays funcionam (mínimo ${minimo}).`);
  process.exit(bons >= minimo ? 0 : 1);
}
