import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';

/**
 * Recados do duelo na versão site, que não tem servidor próprio: cada pessoa assina o seu e o guarda em
 * vários relays Nostr (servidores públicos, sem conta). Quem abre o mesmo duelo lê os recados de todos,
 * mesmo que ninguém esteja com o jogo aberto na hora. São públicos: só apelido, tempos e o que a pessoa já viu.
 */
const TIPO = 30078; // dado de aplicativo; o relay fica só com o mais novo de cada autor
const VALIDADE = 30 * 24 * 3600;
const SEGREDO = 'entrelinhas:segredo';

interface Evento {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

const RELAYS = String(import.meta.env.VITE_RELAYS ?? '').split(',').filter(Boolean);
export const TEM_RECADOS = RELAYS.length > 0;

let naMemoria = '';
function segredo(): string {
  try {
    const s = localStorage.getItem(SEGREDO);
    if (s) return s;
  } catch {
    /* bloqueado */
  }
  naMemoria ||= bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  try {
    localStorage.setItem(SEGREDO, naMemoria);
  } catch {
    /* vale só nesta visita */
  }
  return naMemoria;
}

/** Uma chave por duelo: não dá para ligar os duelos de uma pessoa entre si. */
export function assinar(codigo: string, content: string, created_at: number, semente = segredo()): Evento {
  const chave = sha256(utf8ToBytes(`${semente}:${codigo}`));
  const pubkey = bytesToHex(schnorr.getPublicKey(chave));
  const tags = [['d', `entrelinhas-${codigo}`], ['t', `entrelinhas-${codigo}`], ['expiration', String(created_at + VALIDADE)]];
  const id = sha256(utf8ToBytes(JSON.stringify([0, pubkey, created_at, TIPO, tags, content])));
  return { id: bytesToHex(id), pubkey, created_at, kind: TIPO, tags, content, sig: bytesToHex(schnorr.sign(id, chave)) };
}

export function abrirRecados(codigo: string, aoLer: (recados: Record<string, unknown>[]) => void, aoGravar: () => void) {
  const recebidos = new Map<string, { quando: number; dados: Record<string, unknown> }>();
  const ligados = new Map<string, WebSocket>();
  const esperas = new Map<string, number>();
  const falhas = new Map<string, number>();
  let meu: Evento | null = null;
  let saiu = false;

  const receber = (e: Partial<Evento> | undefined) => {
    if (!e || e.kind !== TIPO || typeof e.pubkey !== 'string' || typeof e.created_at !== 'number' || typeof e.content !== 'string') return;
    if (!e.tags?.some((t) => t[0] === 't' && t[1] === `entrelinhas-${codigo}`)) return;
    if ((recebidos.get(e.pubkey)?.quando ?? -1) >= e.created_at || recebidos.size > 50) return;
    try {
      const dados: unknown = JSON.parse(e.content);
      if (!dados || typeof dados !== 'object') return;
      recebidos.set(e.pubkey, { quando: e.created_at, dados: dados as Record<string, unknown> });
    } catch {
      return;
    }
    aoLer([...recebidos.values()].map((r) => r.dados));
  };

  const ligar = (url: string) => {
    clearTimeout(esperas.get(url));
    if (saiu || (ligados.get(url)?.readyState ?? WebSocket.CLOSED) < WebSocket.CLOSING) return;
    const ws = new WebSocket(url);
    ligados.set(url, ws);
    ws.onopen = () => {
      falhas.set(url, 0);
      ws.send(JSON.stringify(['REQ', 'duelo', { kinds: [TIPO], '#t': [`entrelinhas-${codigo}`], limit: 50 }]));
      if (meu) ws.send(JSON.stringify(['EVENT', meu]));
    };
    ws.onmessage = (m) => {
      if (saiu) return;
      try {
        const [tipo, a, b] = JSON.parse(String(m.data)) as [string, unknown, unknown];
        if (tipo === 'EVENT') receber(b as Partial<Evento>);
        else if (tipo === 'OK' && a === meu?.id && b === true) aoGravar();
      } catch {
        /* resposta fora do padrão */
      }
    };
    ws.onclose = () => {
      if (saiu || ligados.get(url) !== ws) return;
      const n = (falhas.get(url) ?? 0) + 1;
      falhas.set(url, n);
      esperas.set(url, window.setTimeout(() => ligar(url), Math.min(60_000, 2000 * 2 ** n)));
    };
  };
  const ligarTodos = () => RELAYS.forEach(ligar);
  // O celular derruba a conexão com a tela apagada.
  const aoVoltar = () => {
    if (!document.hidden) ligarTodos();
  };
  ligarTodos();
  document.addEventListener('visibilitychange', aoVoltar);
  addEventListener('online', ligarTodos);

  return {
    contar(dados: Record<string, unknown>) {
      const content = JSON.stringify(dados);
      if (content === meu?.content) return;
      // O relay só troca o recado por outro de horário maior.
      meu = assinar(codigo, content, Math.max(Math.floor(Date.now() / 1000), (meu?.created_at ?? 0) + 1));
      for (const ws of ligados.values()) if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(['EVENT', meu]));
    },
    sair() {
      saiu = true;
      document.removeEventListener('visibilitychange', aoVoltar);
      removeEventListener('online', ligarTodos);
      esperas.forEach((t) => clearTimeout(t));
      ligados.forEach((ws) => ws.close());
    },
  };
}
