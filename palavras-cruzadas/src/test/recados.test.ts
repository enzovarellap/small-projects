import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { expect, it } from 'vitest';
import { assinar } from '../lib/recados';

it('recado sai no formato que os relays conferem: id, assinatura, etiqueta e validade', () => {
  const e = assinar('m201habc', '{"nome":"josé"}', 1_800_000_000, 'semente');
  expect(e.id).toBe(bytesToHex(sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])))));
  expect(schnorr.verify(e.sig, e.id, e.pubkey)).toBe(true);
  expect(e.tags).toEqual([['d', 'entrelinhas-m201habc'], ['t', 'entrelinhas-m201habc'], ['expiration', '1802592000']]);
});
it('a mesma pessoa tem uma chave por duelo, sempre a mesma', () => {
  const chave = (codigo: string, semente: string) => assinar(codigo, '{}', 1, semente).pubkey;
  expect(chave('m201habc', 'a')).toBe(chave('m201habc', 'a'));
  expect(chave('m201habc', 'a')).not.toBe(chave('m202habc', 'a'));
  expect(chave('m201habc', 'a')).not.toBe(chave('m201habc', 'b'));
});
