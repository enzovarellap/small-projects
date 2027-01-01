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
const RITMO = 25_000; // de quanto em quanto tempo confere se a conexão está viva
const PACIENCIA = 5000;
/** Depois de sair da tela: quanto se insiste até algum relay confirmar, e quanto se espera pelos outros. */
const INSISTENCIA = 120_000;
const RESTO = 3000;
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

export const RELAYS = String(import.meta.env.VITE_RELAYS ?? '').split(',').filter(Boolean);
export const TEM_RECADOS = RELAYS.length > 0;

/** Horário do último recado de cada duelo: quem reabre logo em seguida não pode empatar com o próprio recado. */
const ultimos = new Map<string, number>();

let naMemoria = '';
function segredo(): string {
  try {
    // Com a página aberta vale a semente já usada: se limparem os dados, ou outra aba sortear outra, o rival ainda me reconhece.
    naMemoria ||= localStorage.getItem(SEGREDO) ?? '';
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

/**
 * O relay é de terceiros e pode trocar o conteúdo de um recado: só passa o que o dono da chave assinou.
 * Isso não diz quem é a pessoa: qualquer um assina com uma chave sua e escreve o id de outro. Quem prende o id à
 * chave é mural.ts.
 */
function autentico(e: Evento): boolean {
  try {
    const id = bytesToHex(sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]))));
    return id === e.id && schnorr.verify(e.sig, id, e.pubkey);
  } catch {
    return false; // chave ou assinatura que nem têm o formato certo
  }
}

/** `chave`: quem assinou. `dados` é o que essa pessoa escreveu, sem conferir. */
export interface Recado {
  chave: string;
  dados: Record<string, unknown>;
}

export function abrirRecados(codigo: string, aoLer: (recados: Recado[]) => void, aoGravar: () => void) {
  const recebidos = new Map<string, { quando: number; dados: Record<string, unknown> }>();
  const ligados = new Map<string, WebSocket>();
  const esperas = new Map<string, number>();
  const falhas = new Map<string, number>();
  /** Quais relays já confirmaram o recado atual. */
  const confirmados = new Set<string>();
  const ouvidos = new Map<string, number>();
  let meu: Evento | null = null;
  let saiu = false;
  /** Insistências do recado atual, até uma por relay: outra aba com o mesmo duelo também responderia, sem fim. */
  let insistiu = 0;
  /** Quem saiu com o recado por confirmar ainda fica ligado um tempo. */
  let fechado = false;

  const receber = (e: Partial<Evento> | undefined) => {
    if (!e || e.kind !== TIPO || typeof e.pubkey !== 'string' || typeof e.created_at !== 'number' || typeof e.content !== 'string') return;
    if (!e.tags?.some((t) => t[0] === 't' && t[1] === `entrelinhas-${codigo}`)) return;
    const novo = (recebidos.get(e.pubkey)?.quando ?? -1) < e.created_at && recebidos.size <= 50;
    // O relógio do aparelho voltou no tempo: um recado antigo meu ganharia do novo.
    const eco = meu;
    const atrasado = eco && insistiu < RELAYS.length && e.pubkey === eco.pubkey && e.id !== eco.id && e.created_at >= eco.created_at && e.content !== eco.content;
    // Conferir a assinatura pesa no celular: o que os relays só repetem sai antes.
    if (!(novo || atrasado) || !autentico(e as Evento)) return;
    if (atrasado) {
      insistiu++;
      mandar(eco.content, e.created_at + 1);
    }
    if (!novo) return;
    try {
      const dados: unknown = JSON.parse(e.content);
      if (!dados || typeof dados !== 'object') return;
      recebidos.set(e.pubkey, { quando: e.created_at, dados: dados as Record<string, unknown> });
    } catch {
      return;
    }
    aoLer([...recebidos].map(([chave, { dados }]) => ({ chave, dados })));
  };

  const mandar = (content: string, quando: number) => {
    meu = assinar(codigo, content, quando);
    ultimos.set(codigo, quando);
    confirmados.clear();
    for (const ws of ligados.values()) if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(['EVENT', meu]));
  };
  const pedir = (ws: WebSocket) => ws.send(JSON.stringify(['REQ', 'duelo', { kinds: [TIPO], '#t': [`entrelinhas-${codigo}`], limit: 50 }]));

  const ligar = (url: string) => {
    clearTimeout(esperas.get(url));
    if (fechado || (ligados.get(url)?.readyState ?? WebSocket.CLOSED) < WebSocket.CLOSING) return;
    const ws = new WebSocket(url);
    ligados.set(url, ws);
    ws.onopen = () => {
      falhas.set(url, 0);
      pedir(ws);
      if (meu) ws.send(JSON.stringify(['EVENT', meu]));
    };
    // Depois de close() o WebSocket não entrega mais nada.
    ws.onmessage = (m) => {
      ouvidos.set(url, Date.now());
      try {
        const [tipo, a, b] = JSON.parse(String(m.data)) as [string, unknown, unknown];
        if (tipo === 'EVENT') return saiu ? undefined : receber(b as Partial<Evento>);
        if (tipo === 'OK' && a === meu?.id && b === true) {
          confirmados.add(url);
          if (!saiu) aoGravar();
          else if (confirmados.size === RELAYS.length) fechar();
          else setTimeout(fechar, RESTO);
        }
      } catch {
        /* resposta fora do padrão */
      }
    };
    ws.onclose = () => {
      if (fechado || ligados.get(url) !== ws) return;
      const n = (falhas.get(url) ?? 0) + 1;
      falhas.set(url, n);
      esperas.set(url, window.setTimeout(() => ligar(url), Math.min(60_000, 2000 * 2 ** n)));
    };
  };
  const ligarTodos = () => RELAYS.forEach(ligar);
  // O celular derruba a conexão com a tela apagada e nem sempre avisa: ela parece aberta, mas nada passa.
  // Pergunta de novo a cada relay (o que também traz recados perdidos) e refaz a conexão de quem não responde.
  const conferir = () => {
    if (fechado || document.hidden) return;
    for (const url of RELAYS) {
      const ws = ligados.get(url);
      if (ws?.readyState !== WebSocket.OPEN) {
        ligar(url);
        continue;
      }
      const agora = Date.now();
      pedir(ws);
      if (meu && !confirmados.has(url)) ws.send(JSON.stringify(['EVENT', meu]));
      setTimeout(() => {
        if (fechado || ligados.get(url) !== ws || (ouvidos.get(url) ?? 0) >= agora) return;
        ligados.delete(url);
        ws.close();
        ligar(url);
      }, PACIENCIA);
    }
  };
  const aoVoltar = conferir;
  const ritmo = setInterval(conferir, RITMO);
  ligarTodos();
  document.addEventListener('visibilitychange', aoVoltar);
  addEventListener('online', ligarTodos);

  const fechar = () => {
    fechado = true;
    clearInterval(ritmo);
    document.removeEventListener('visibilitychange', aoVoltar);
    removeEventListener('online', ligarTodos);
    esperas.forEach((t) => clearTimeout(t));
    ligados.forEach((ws) => ws.close());
  };

  return {
    contar(dados: Record<string, unknown>) {
      const content = JSON.stringify(dados);
      if (content === meu?.content) return;
      insistiu = 0;
      // O relay só troca o recado por outro de horário maior.
      mandar(content, Math.max(Math.floor(Date.now() / 1000), (ultimos.get(codigo) ?? 0) + 1));
    },
    sair() {
      saiu = true;
      if (!meu || confirmados.size) fechar();
      else setTimeout(fechar, INSISTENCIA);
    },
  };
}
