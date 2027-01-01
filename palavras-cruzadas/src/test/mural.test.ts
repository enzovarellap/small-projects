import { afterEach, expect, it, vi } from 'vitest';
import { abrirMural, type NoMural } from '../lib/mural';

const semDonos = () => new Map<string, string>();
afterEach(() => vi.unstubAllGlobals());
it('recado malformado não cala os outros nem leva código estranho', async () => {
  const docs = [
    { id: 'ruim', data: () => ({ nome: { toString: 1 }, marcas: {}, viu: [{}], revanche: { a: 1 }, comecou: 'sim', de: 'm2990506gaaa' }) },
    { id: 'beto', data: () => ({ nome: 'beto', marcas: [100], revanche: 'm202gaaa' }) },
  ];
  const col = { doc: () => ({ set: async () => {} }), onSnapshot: (ok: (s: unknown) => void) => (ok({ docs }), () => {}) };
  vi.stubGlobal('claude', { use: async () => ({ collection: () => col }) });
  const gente = await new Promise<NoMural[]>((fim, erro) => {
    abrirMural('m201gabc', 1, fim, () => {}, semDonos);
    setTimeout(() => erro(new Error('ninguém chegou')), 500);
  });
  expect(gente).toEqual([
    { id: 'ruim', nome: '', marcas: [null], viu: [], rodada: -1 },
    { id: 'beto', nome: 'beto', marcas: [100], viu: [], rodada: -1, revanche: 'm202gaaa', comecou: false },
  ]);
});

const eu: NoMural = { id: 'eueu', nome: 'ana', marcas: [null], viu: [], rodada: -1 };
/** Banco com respostas de gravação encomendadas; `ouvir` entrega documentos na hora. */
const banco = (...respostas: (() => Promise<void>)[]) => {
  const gravados: unknown[] = [];
  const parar = vi.fn();
  let ouvir!: (s: { docs: unknown[] }) => void;
  let falhar!: (e: unknown) => void;
  const col = {
    doc: (id: string) => ({ set: (d: unknown) => (gravados.push([id, d]), (respostas.shift() ?? (async () => {}))()) }),
    onSnapshot: (ok: typeof ouvir, erro: typeof falhar) => ((ouvir = ok), (falhar = erro), parar),
  };
  const collection = vi.fn((_: string) => col);
  vi.stubGlobal('claude', { use: async () => ({ collection }) });
  vi.stubGlobal('window', globalThis);
  return { gravados, parar, collection, ouvir: (docs: unknown[]) => ouvir({ docs }), falhar: () => falhar(new Error('caiu')) };
};
const { id: _, ...dados } = eu;

it('grava uma vez cada estado, na coleção do duelo, e avisa que deu', async () => {
  const b = banco();
  const aoGravar = vi.fn();
  const m = abrirMural('m201gabc', 1, () => {}, aoGravar, semDonos);
  m.contar(eu);
  await vi.waitFor(() => expect(aoGravar.mock.calls).toEqual([[true]]));
  m.contar({ ...eu }); // igual: não gasta escrita
  m.contar({ ...eu, rodada: 0 });
  await vi.waitFor(() => expect(b.gravados).toEqual([['eueu', dados], ['eueu', { ...dados, rodada: 0 }]]));
  expect(b.collection.mock.calls).toEqual([['duelos/m201gabc/gente']]);
});
it('o que muda enquanto grava sai em seguida', async () => {
  let soltar!: () => void;
  const b = banco(() => new Promise((r) => (soltar = r)));
  const m = abrirMural('m201gabc', 1, () => {}, () => {}, semDonos);
  m.contar(eu);
  await vi.waitFor(() => expect(b.gravados).toHaveLength(1));
  m.contar({ ...eu, rodada: 0 });
  expect(b.gravados).toHaveLength(1);
  soltar();
  await vi.waitFor(() => expect(b.gravados).toEqual([['eueu', dados], ['eueu', { ...dados, rodada: 0 }]]));
});
it('banco ocupado: tenta de novo em 10 s; sem permissão: avisa e para', async () => {
  vi.useFakeTimers();
  const b = banco(...['unavailable', 'resource_exhausted'].map((code) => () => Promise.reject({ code })), () => Promise.reject(null));
  const aoGravar = vi.fn();
  const m = abrirMural('m201gabc', 1, () => {}, aoGravar, semDonos);
  m.contar(eu);
  await vi.advanceTimersByTimeAsync(0);
  for (const n of [1, 2]) {
    expect(b.gravados).toHaveLength(n);
    await vi.advanceTimersByTimeAsync(9999);
    expect(b.gravados).toHaveLength(n);
    await vi.advanceTimersByTimeAsync(1);
  }
  expect(b.gravados).toHaveLength(3);
  expect(aoGravar.mock.calls).toEqual([[false]]);
  m.contar({ ...eu, rodada: 0 });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(b.gravados).toHaveLength(3);
  vi.useRealTimers();
});
it('depois de sair, nada mais chega à tela', async () => {
  let recusar!: (e: unknown) => void;
  const b = banco(() => new Promise((_, r) => (recusar = r)));
  const [aoLer, aoGravar] = [vi.fn(), vi.fn()];
  const m = abrirMural('m201gabc', 1, aoLer, aoGravar, semDonos);
  m.contar(eu);
  await vi.waitFor(() => expect(b.gravados).toHaveLength(1));
  b.falhar(); // a leitura caiu: fica com o que já tem
  m.sair();
  recusar({ code: 'permission_denied' });
  b.ouvir([{ id: 'beto', data: () => ({}) }]);
  await new Promise((r) => setTimeout(r));
  expect(b.parar).toHaveBeenCalledTimes(1);
  expect(aoLer).not.toHaveBeenCalled();
  expect(aoGravar).not.toHaveBeenCalled();
});
it('documento com id estranho ou vazio não vira pessoa', async () => {
  const b = banco();
  const aoLer = vi.fn();
  abrirMural('m201gabc', 1, aoLer, () => {}, semDonos);
  await vi.waitFor(() => expect(b.collection).toHaveBeenCalled());
  b.ouvir([{ id: '../x', data: () => ({ nome: 'x' }) }, { id: 'beto', data: () => undefined }]);
  expect(aoLer.mock.calls).toEqual([[[{ id: 'beto', nome: '', marcas: [null], viu: [], rodada: -1 }]]]);
});
it('banco que falha ao abrir, ou que nem existe, não derruba a tela', async () => {
  for (const claude of [undefined, { use: async () => null }, { use: async () => { throw new Error('fora'); } }]) {
    vi.stubGlobal('claude', claude);
    const aoLer = vi.fn();
    const m = abrirMural('m201gabc', 1, aoLer, () => {}, semDonos);
    m.contar(eu);
    await new Promise((r) => setTimeout(r));
    m.sair();
    expect(aoLer).not.toHaveBeenCalled();
  }
});
