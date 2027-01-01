import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';

/**
 * Cofre da direta em dupla: tudo o que sai do aparelho sai cifrado e assinado. O segredo vem no convite
 * e só as pessoas da sala o têm; a semente nunca sai do aparelho e dá a cada um a sua assinatura.
 */
const VERSAO = 'entrelinhas/dupla/v1';
/** Tipos de evento: o relay só repassa o vivo, e guarda o retrato mais novo de cada autor. */
export const VIVO = 20078;
export const RETRATO = 30078;
const BLOCO = 512;
/** O retrato cresce com a grade: em blocos pequenos, o relay veria o progresso pelo tamanho. */
const BLOCO_DO_RETRATO = 8192;
const IV = 12;
const ETIQUETA = 16;
/** Maior texto cifrado aceito, em caracteres base64. */
export const LIMITE = 64 * 1024;
const CLARO_MAX = (LIMITE / 4) * 3 - IV - ETIQUETA;
/** O vivo leva poucas casas; o que não couber vai no retrato. */
const VIVO_MAX = 8192;
const blocoDe = (tipo: number) => (tipo === RETRATO ? BLOCO_DO_RETRATO : BLOCO);
const maximoDe = (tipo: number) => (tipo === VIVO ? VIVO_MAX : CLARO_MAX);

/** Os tamanhos que um texto cifrado deste tipo pode ter: dá para recusar o resto sem abrir. */
export function tamanhosDe(tipo: number): Set<number> {
  const todos = new Set<number>();
  for (let claro = blocoDe(tipo); claro <= maximoDe(tipo); claro += blocoDe(tipo)) todos.add(Math.ceil((IV + claro + ETIQUETA) / 3) * 4);
  return todos;
}
/** Chaves de autores guardadas: um estranho pode mandar eventos com milhares de autores. */
const CHAVES_MAX = 16;
const ETIQUETAS_MAX = 20;

export interface Evento {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

export interface Cofre {
  /** Nome público da sala nos relays. Não revela o segredo. */
  readonly sala: string;
  readonly pubkey: string;
  /** Rejeita se os dados não virarem JSON ou passarem do limite. */
  cifrar(tipo: number, dados: unknown): Promise<string>;
  /** null em qualquer falha, sem dizer qual. */
  decifrar(autor: string, tipo: number, texto: string): Promise<unknown>;
  assinar(tipo: number, content: string, created_at: number, extras?: string[][]): Evento;
  conferir(evento: unknown): evento is Evento;
}

type Bytes = Uint8Array<ArrayBuffer>;
const utf8 = (t: string): Bytes => new TextEncoder().encode(t);
const BASE64 = /^(?:[A-Za-z0-9+/]{4})+(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
export const HEX32 = /^[0-9a-f]{64}$/;

function paraBase64(b: Bytes): string {
  let t = '';
  for (const x of b) t += String.fromCharCode(x);
  return btoa(t);
}
function deBase64(t: string): Bytes {
  // Laço simples: Uint8Array.from com função é dezenas de vezes mais lento e trava o celular numa enxurrada.
  const cru = atob(t);
  const b = new Uint8Array(cru.length);
  for (let i = 0; i < b.length; i++) b[i] = cru.charCodeAt(i);
  return b;
}

const material = (ikm: Bytes) => crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits', 'deriveKey']);
const regra = (sal: Bytes, info: Bytes) => ({ name: 'HKDF', hash: 'SHA-256', salt: sal, info });

/** HKDF-SHA-256 (RFC 5869). */
export async function hkdf(ikm: Bytes, sal: Bytes, info: Bytes, tamanho: number): Promise<Bytes> {
  return new Uint8Array(await crypto.subtle.deriveBits(regra(sal, info), await material(ikm), tamanho * 8));
}

const resumo = (e: Omit<Evento, 'id' | 'sig'>) => sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])));

function formaDeEvento(x: unknown): x is Evento {
  if (!x || typeof x !== 'object') return false;
  const e = x as Partial<Record<keyof Evento, unknown>>;
  return (
    typeof e.id === 'string' && HEX32.test(e.id) &&
    typeof e.pubkey === 'string' && HEX32.test(e.pubkey) &&
    typeof e.sig === 'string' && /^[0-9a-f]{128}$/.test(e.sig) &&
    Number.isSafeInteger(e.created_at) && (e.created_at as number) >= 0 &&
    Number.isSafeInteger(e.kind) &&
    typeof e.content === 'string' && e.content.length <= LIMITE &&
    Array.isArray(e.tags) && e.tags.length <= ETIQUETAS_MAX &&
    e.tags.every((t) => Array.isArray(t) && t.every((v) => typeof v === 'string'))
  );
}

/** Recalcula o id a partir do conteúdo e confere a assinatura do autor. */
export function conferir(evento: unknown): evento is Evento {
  if (!formaDeEvento(evento)) return false;
  const id = resumo(evento);
  // O id primeiro: custa bem menos que a assinatura. A biblioteca devolve false para chave ou assinatura malformada.
  return bytesToHex(id) === evento.id && schnorr.verify(evento.sig, id, evento.pubkey);
}

export async function abrirCofre(segredo: string, semente: string): Promise<Cofre> {
  // 16 bytes dão 22 caracteres, e o último só carrega 2 bits.
  if (!/^[\w-]{21}[AQgw]$/.test(segredo)) throw new Error('Convite inválido.');
  // Quem está na sala sabe o segredo; se também adivinhasse a semente, assinaria pela outra pessoa.
  if (semente.length < 22) throw new Error('Semente curta demais.');

  const ikm = deBase64(segredo.replace(/-/g, '+').replace(/_/g, '/'));
  const vazio = new Uint8Array();
  const base = await material(ikm);
  const sala = bytesToHex(await hkdf(ikm, vazio, utf8(`${VERSAO}/sala`), 16));
  const privada = await hkdf(utf8(semente), ikm, utf8(`${VERSAO}/pessoa`), 32);
  const pubkey = bytesToHex(schnorr.getPublicKey(privada));

  const chaves = new Map<string, Promise<CryptoKey>>();
  const chaveDe = (autor: string) => {
    let k = chaves.get(autor);
    if (!k) {
      k = crypto.subtle.deriveKey(regra(vazio, utf8(`${VERSAO}/cifra/${autor}`)), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      if (chaves.size >= CHAVES_MAX) chaves.delete(chaves.keys().next().value as string);
      chaves.set(autor, k);
    }
    return k;
  };
  const parametros = (autor: string, tipo: number, iv: Bytes) => ({
    name: 'AES-GCM',
    iv,
    additionalData: utf8(JSON.stringify([VERSAO, sala, autor, tipo])),
    tagLength: ETIQUETA * 8,
  });

  return {
    sala,
    pubkey,
    async cifrar(tipo, dados) {
      const json = JSON.stringify(dados) as string | undefined;
      if (json === undefined) throw new Error('Mensagem vazia.');
      const texto = utf8(json);
      const bloco = blocoDe(tipo);
      const tamanho = Math.ceil(texto.length / bloco) * bloco;
      if (tamanho > maximoDe(tipo)) throw new Error('Mensagem grande demais.');
      // Preenche com espaços, que o JSON ignora na volta.
      const claro = new Uint8Array(tamanho).fill(0x20);
      claro.set(texto);
      const iv = crypto.getRandomValues(new Uint8Array(IV));
      const cifrado = new Uint8Array(await crypto.subtle.encrypt(parametros(pubkey, tipo, iv), await chaveDe(pubkey), claro));
      const tudo = new Uint8Array(IV + cifrado.length);
      tudo.set(iv);
      tudo.set(cifrado, IV);
      return paraBase64(tudo);
    },
    async decifrar(autor, tipo, texto) {
      if (typeof texto !== 'string' || texto.length > LIMITE || typeof autor !== 'string' || !HEX32.test(autor) || !BASE64.test(texto)) return null;
      try {
        const cru = deBase64(texto);
        const claro = await crypto.subtle.decrypt(parametros(autor, tipo, cru.slice(0, IV)), await chaveDe(autor), cru.slice(IV));
        return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(claro)) as unknown;
      } catch {
        // Texto quebrado, chave errada e adulteração dão a mesma resposta.
        return null;
      }
    },
    assinar(tipo, content, created_at, extras = []) {
      const e = { pubkey, created_at, kind: tipo, tags: [['d', sala], ...extras], content };
      const id = resumo(e);
      return { id: bytesToHex(id), ...e, sig: bytesToHex(schnorr.sign(id, privada)) };
    },
    conferir,
  };
}
