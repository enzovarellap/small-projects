import { schnorr } from '@noble/curves/secp256k1';
import { hkdf as hkdfNoble } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrirCofre, conferir, hkdf, LIMITE, RETRATO, tamanhosDe, VIVO } from '../lib/cofre';

const SEGREDO = 'AAECAwQFBgcICQoLDA0ODw'; // bytes 0 a 15
const OUTRO = 'EAECAwQFBgcICQoLDA0ODw';
const ANA = 'a'.repeat(64);
const BETO = 'b'.repeat(64);
const bytes = (hex: string) => new Uint8Array(hexToBytes(hex));
const deBase64 = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const paraBase64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

afterEach(() => vi.restoreAllMocks());

describe('derivação', () => {
  it('bate com os vetores 1 e 3 da RFC 5869', async () => {
    const um = await hkdf(bytes('0b'.repeat(22)), bytes('000102030405060708090a0b0c'), bytes('f0f1f2f3f4f5f6f7f8f9'), 42);
    expect(bytesToHex(um)).toBe('3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865');
    const tres = await hkdf(bytes('0b'.repeat(22)), new Uint8Array(), new Uint8Array(), 42);
    expect(bytesToHex(tres)).toBe('8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d9d201395faa4b61a96c8');
  });

  it('sala e chave de cifra saem do segredo com rótulos próprios (conferido por outra implementação)', async () => {
    const c = await abrirCofre(SEGREDO, ANA);
    const ikm = bytes('000102030405060708090a0b0c0d0e0f');
    const deriva = (info: string, n: number) => hkdfNoble(sha256, ikm, undefined, utf8ToBytes(info), n);
    expect(c.sala).toBe(bytesToHex(deriva('entrelinhas/dupla/v1/sala', 16)));
    const chave = await crypto.subtle.importKey('raw', new Uint8Array(deriva(`entrelinhas/dupla/v1/cifra/${c.pubkey}`, 32)), 'AES-GCM', false, ['decrypt']);
    const cru = deBase64(await c.cifrar(20078, { oi: 'josé' }));
    const additionalData = new TextEncoder().encode(JSON.stringify(['entrelinhas/dupla/v1', c.sala, c.pubkey, 20078]));
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: cru.slice(0, 12), additionalData, tagLength: 128 }, chave, cru.slice(12));
    expect(claro.byteLength).toBe(512);
    expect(JSON.parse(new TextDecoder().decode(claro))).toEqual({ oi: 'josé' });
  });

  it('nenhuma chave da sala pode ser exportada', async () => {
    const importar = vi.spyOn(crypto.subtle, 'importKey');
    const derivar = vi.spyOn(crypto.subtle, 'deriveKey');
    const c = await abrirCofre(SEGREDO, ANA);
    await c.cifrar(1, {});
    for (const m of [importar, derivar]) {
      expect(m).toHaveBeenCalled();
      for (const r of m.mock.results) expect(((await r.value) as CryptoKey).extractable).toBe(false);
    }
  });

  it('a identidade é estável ao recarregar, outra em cada sala e em cada aparelho', async () => {
    const chave = async (s: string, semente: string) => (await abrirCofre(s, semente)).pubkey;
    const minha = await chave(SEGREDO, ANA);
    expect(minha).toMatch(/^[0-9a-f]{64}$/);
    expect(await chave(SEGREDO, ANA)).toBe(minha);
    expect(await chave(OUTRO, ANA)).not.toBe(minha);
    expect(await chave(SEGREDO, BETO)).not.toBe(minha);
  });

  it('recusa segredo fora do formato e semente adivinhável, sem repetir o valor no erro', async () => {
    for (const s of ['', SEGREDO.slice(1), `${SEGREDO}A`, `${SEGREDO.slice(0, 21)}+`, `${SEGREDO.slice(0, 21)}x`, `${SEGREDO}\n`]) {
      const e = await abrirCofre(s, ANA).catch((x: unknown) => x);
      expect(String(e)).toBe('Error: Convite inválido.');
    }
    // Quem está na sala conhece o segredo: com semente curta, acharia a chave da outra pessoa por tentativa.
    for (const s of ['', 'semente-curta']) expect(String(await abrirCofre(SEGREDO, s).catch((x: unknown) => x))).toBe('Error: Semente curta demais.');
  });
});

describe('cifra', () => {
  const sala = async () => [await abrirCofre(SEGREDO, ANA), await abrirCofre(SEGREDO, BETO)] as const;

  it('ida e volta entre duas pessoas', async () => {
    const [ana, beto] = await sala();
    for (const dados of [{ a: 1, b: ['ção', null] }, [], 'texto', 7, false]) {
      expect(await beto.decifrar(ana.pubkey, 1, await ana.cifrar(1, dados))).toEqual(dados);
    }
  });

  it('autor, tipo ou sala trocados não abrem', async () => {
    const [ana, beto] = await sala();
    const t = await ana.cifrar(1, { a: 1 });
    expect(await beto.decifrar(beto.pubkey, 1, t)).toBeNull();
    expect(await beto.decifrar(ana.pubkey, 2, t)).toBeNull();
    expect(await (await abrirCofre(OUTRO, BETO)).decifrar(ana.pubkey, 1, t)).toBeNull();
  });

  it('qualquer bit trocado não abre: IV, texto e etiqueta', async () => {
    const [ana, beto] = await sala();
    const cru = deBase64(await ana.cifrar(1, { a: 1 }));
    for (let i = 0; i < cru.length; i++) {
      const mau = cru.slice();
      mau[i] = mau[i]! ^ (1 << i % 8);
      expect(await beto.decifrar(ana.pubkey, 1, paraBase64(mau))).toBeNull();
    }
  });

  it('texto truncado, vazio, fora de base64 ou grande demais dá null, sem exceção', async () => {
    const [ana, beto] = await sala();
    const t = await ana.cifrar(1, { a: 1 });
    const cru = deBase64(t);
    const maus: unknown[] = ['', t.slice(4), t.slice(0, -4), t.slice(0, -1), ` ${t}`, `${t}\n`, '====', 'é'.repeat(720), paraBase64(cru.slice(0, 28)), paraBase64(cru.slice(0, 5)), null, 7, {}];
    for (const m of maus) expect(await beto.decifrar(ana.pubkey, 1, m as string)).toBeNull();
    for (const autor of ['', 'x'.repeat(64), ana.pubkey.toUpperCase(), null]) expect(await beto.decifrar(autor as string, 1, t)).toBeNull();
  });

  it('confere o tamanho antes de decodificar', async () => {
    const [ana] = await sala();
    const decodificar = vi.spyOn(globalThis, 'atob');
    expect(await ana.decifrar(ana.pubkey, 1, 'A'.repeat(LIMITE + 4))).toBeNull();
    expect(decodificar).not.toHaveBeenCalled();
  });

  it('conteúdo aberto que não é JSON dá null', async () => {
    const [ana] = await sala();
    const original = crypto.subtle.encrypt.bind(crypto.subtle);
    for (const byte of [0x7b, 0xff]) {
      vi.spyOn(crypto.subtle, 'encrypt').mockImplementationOnce((a, k) => original(a, k, new Uint8Array(512).fill(byte)));
      expect(await ana.decifrar(ana.pubkey, 1, await ana.cifrar(1, {}))).toBeNull();
    }
  });

  it('nunca repete o IV em 10 mil mensagens', async () => {
    const [ana] = await sala();
    const ivs = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const lote = await Promise.all(Array.from({ length: 100 }, () => ana.cifrar(1, {})));
      for (const t of lote) ivs.add(t.slice(0, 16)); // 12 bytes = 16 caracteres
    }
    expect(ivs.size).toBe(10_000);
  });

  it('o tamanho cifrado só cresce de 512 em 512 bytes', async () => {
    const [ana] = await sala();
    const tamanho = async (n: number) => deBase64(await ana.cifrar(1, 'x'.repeat(n))).length;
    for (const n of [0, 1, 300, 510]) expect(await tamanho(n)).toBe(12 + 512 + 16); // 510 + aspas = 512
    expect(await tamanho(511)).toBe(12 + 1024 + 16);
    expect(deBase64(await ana.cifrar(1, 'é'.repeat(256))).length).toBe(12 + 1024 + 16); // conta bytes, não letras
  });

  it('retrato tem tamanho fixo de 8 KiB, ou múltiplos: o relay não mede o progresso', async () => {
    const [ana, beto] = await sala();
    const casas = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, { l: 'A', r: i, a: 'x'.repeat(16) }]));
    const tamanho = async (tipo: number, d: unknown) => deBase64(await ana.cifrar(tipo, d)).length;
    for (const n of [0, 1, 50, 150]) expect(await tamanho(RETRATO, casas(n))).toBe(12 + 8192 + 16);
    expect(await tamanho(RETRATO, 'x'.repeat(8191))).toBe(12 + 2 * 8192 + 16);
    expect(await tamanho(VIVO, casas(1))).toBe(12 + 512 + 16);
    const cheio = 'x'.repeat(5 * 8192 - 2);
    const t = await ana.cifrar(RETRATO, cheio);
    expect(t.length).toBeLessThanOrEqual(LIMITE);
    expect(await beto.decifrar(ana.pubkey, RETRATO, t)).toBe(cheio);
    await expect(ana.cifrar(RETRATO, `${cheio}x`)).rejects.toThrow('Mensagem grande demais.');
  });

  it('vivo vai até 8 KiB', async () => {
    const [ana, beto] = await sala();
    const cheio = 'x'.repeat(8190);
    expect(await beto.decifrar(ana.pubkey, VIVO, await ana.cifrar(VIVO, cheio))).toBe(cheio);
    await expect(ana.cifrar(VIVO, `${cheio}x`)).rejects.toThrow('Mensagem grande demais.');
  });

  it('tamanhosDe lista só o que cifrar produz', async () => {
    const [ana] = await sala();
    for (const [tipo, bloco, maior] of [[VIVO, 512, 16], [RETRATO, 8192, 5]] as const) {
      const saem = await Promise.all(Array.from({ length: maior }, async (_, i) => (await ana.cifrar(tipo, 'x'.repeat(bloco * (i + 1) - 2))).length));
      expect([...tamanhosDe(tipo)]).toEqual(saem);
    }
  });

  it('decodifica sem chamar uma função por byte, que trava o celular em mensagem grande', async () => {
    const [ana] = await sala();
    const t = await ana.cifrar(RETRATO, 'x');
    const porByte = vi.spyOn(Uint8Array, 'from');
    expect(await ana.decifrar(ana.pubkey, RETRATO, t)).toBe('x');
    expect(porByte).not.toHaveBeenCalled();
  });

  it('o maior texto que cifra também abre; acima disso recusa, e o que não vira JSON também', async () => {
    const [ana, beto] = await sala();
    const cheio = 'x'.repeat(95 * 512 - 2);
    const t = await ana.cifrar(1, cheio);
    expect(t.length).toBeLessThanOrEqual(LIMITE);
    expect(await beto.decifrar(ana.pubkey, 1, t)).toBe(cheio);
    await expect(ana.cifrar(1, `${cheio}x`)).rejects.toThrow('Mensagem grande demais.');
    await expect(ana.cifrar(1, undefined)).rejects.toThrow('Mensagem vazia.');
  });

  it('muitos autores não acumulam chaves, e quem saiu da memória volta a abrir', async () => {
    const [ana, beto] = await sala();
    const t = await ana.cifrar(1, { a: 1 });
    const derivar = vi.spyOn(crypto.subtle, 'deriveKey');
    expect(await beto.decifrar(ana.pubkey, 1, t)).toEqual({ a: 1 });
    expect(await beto.decifrar(ana.pubkey, 1, t)).toEqual({ a: 1 });
    expect(derivar).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 20; i++) expect(await beto.decifrar(i.toString(16).padStart(64, '0'), 1, t)).toBeNull();
    expect(await beto.decifrar(ana.pubkey, 1, t)).toEqual({ a: 1 });
    expect(derivar).toHaveBeenCalledTimes(22);
  });
});

describe('assinatura', () => {
  it('sai no formato que os relays conferem, com a sala na etiqueta', async () => {
    const c = await abrirCofre(SEGREDO, ANA);
    const e = c.assinar(30078, 'conteudo', 1_800_000_000, [['expiration', '1800604800']]);
    expect(e.tags).toEqual([['d', c.sala], ['expiration', '1800604800']]);
    expect(e.pubkey).toBe(c.pubkey);
    expect(e.id).toBe(bytesToHex(sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])))));
    expect(schnorr.verify(e.sig, e.id, e.pubkey)).toBe(true);
    expect(c.assinar(20078, 'x', 1).tags).toEqual([['d', c.sala]]);
  });

  it('confere o verdadeiro e recusa qualquer campo alterado', async () => {
    const e = (await abrirCofre(SEGREDO, ANA)).assinar(20078, 'conteudo', 1_800_000_000);
    const outra = (await abrirCofre(SEGREDO, BETO)).assinar(20078, 'conteudo', 1_800_000_000);
    expect(conferir(e)).toBe(true);
    const trocas: Record<string, unknown>[] = [
      { id: outra.id }, { id: 'x' }, { id: 1 }, { pubkey: outra.pubkey }, { pubkey: 'x' }, { sig: outra.sig }, { sig: '0'.repeat(128) }, { sig: 'x' },
      { content: 'outro' }, { content: 1 }, { content: 'x'.repeat(LIMITE + 1) }, { created_at: 1 }, { created_at: '1' }, { created_at: -1 }, { created_at: 1.5 },
      { kind: 1 }, { kind: '1' }, { tags: [] }, { tags: 'd' }, { tags: ['d'] }, { tags: [[1]] }, { tags: Array.from({ length: 21 }, () => ['a']) },
    ];
    for (const t of trocas) expect(conferir({ ...e, ...t }), Object.keys(t)[0]).toBe(false);
    for (const x of [null, undefined, 1, 'x', [], {}]) expect(conferir(x)).toBe(false);
  });

  it('chave pública que não é ponto da curva dá false, sem exceção', async () => {
    const e = (await abrirCofre(SEGREDO, ANA)).assinar(20078, 'c', 1);
    const pubkey = 'f'.repeat(64);
    const id = bytesToHex(sha256(utf8ToBytes(JSON.stringify([0, pubkey, 1, 20078, e.tags, 'c']))));
    expect(conferir({ ...e, pubkey, id })).toBe(false);
  });
});
