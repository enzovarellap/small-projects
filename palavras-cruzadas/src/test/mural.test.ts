import { afterEach, expect, it, vi } from 'vitest';
import { abrirMural, type NoMural } from '../lib/mural';

afterEach(() => vi.unstubAllGlobals());
it('recado malformado não cala os outros nem leva código estranho', async () => {
  const docs = [
    { id: 'ruim', data: () => ({ nome: { toString: 1 }, marcas: {}, viu: [{}], revanche: { a: 1 }, comecou: 'sim', de: 'm2990506gaaa' }) },
    { id: 'beto', data: () => ({ nome: 'beto', marcas: [100], revanche: 'm202gaaa' }) },
  ];
  const col = { doc: () => ({ set: async () => {} }), onSnapshot: (ok: (s: unknown) => void) => (ok({ docs }), () => {}) };
  vi.stubGlobal('claude', { use: async () => ({ collection: () => col }) });
  const gente = await new Promise<NoMural[]>((fim, erro) => {
    abrirMural('m201gabc', 1, fim, () => {});
    setTimeout(() => erro(new Error('ninguém chegou')), 500);
  });
  expect(gente).toEqual([
    { id: 'ruim', nome: '', marcas: [null], viu: [], rodada: -1 },
    { id: 'beto', nome: 'beto', marcas: [100], viu: [], rodada: -1, revanche: 'm202gaaa', comecou: false },
  ]);
});
