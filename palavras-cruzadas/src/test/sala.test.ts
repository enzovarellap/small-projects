import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { entrarNaSala, NINGUEM, type AoVivo, type Presentes } from '../lib/sala';

type Peers = (m: { peers: unknown[] }) => void;
let ouvir: Peers;
let falhar: (e: unknown) => void;
const presence = vi.fn(async (_: unknown) => {});
const leave = vi.fn(async () => {});
const parar = vi.fn();
const join = vi.fn();
const eu: AoVivo = { id: 'eueu', nome: 'ana', marcas: [null], aceito: true, rodada: 0, porcento: 10 };
const pessoa = (presence: Record<string, unknown>, mais = {}) => ({ peer: 'x', isMe: false, sameTab: false, kind: 'viewer', presence, ...mais });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  join.mockImplementation(async () => ({
    presence, leave, onPeers: (f: Peers, erro: (e: unknown) => void) => ((ouvir = f), (falhar = erro), parar),
  }));
  vi.stubGlobal('claude', { use: async () => ({ join }) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const passar = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

it('entra na sala do duelo, conta quem sou e lê os outros sem confiar no formato', async () => {
  const visto: Presentes[] = [];
  const s = entrarNaSala('m201gabc', 1, (p) => visto.push(p));
  s.contar(eu); // antes de conectar: sai quando a sala abrir
  await passar();
  expect(join).toHaveBeenCalledWith('duelo-m201gabc');
  expect(presence.mock.calls).toEqual([[eu]]);
  ouvir({ peers: [
    pessoa({ id: 'beto', nome: 'Betó!', marcas: [100], aceito: true, rodada: 0, porcento: 55.7 }),
    pessoa({ marcas: 'x', rodada: 99, porcento: -3, aceito: 'sim' }),
    pessoa({ nome: 'sem marcas' }),
    pessoa({ marcas: [1] }, { kind: 'bot' }),
    pessoa({ marcas: [1] }, { isMe: true, sameTab: true }),
  ] });
  expect(visto).toEqual([{ ligada: true, outraAba: false, gente: [
    { id: 'beto', nome: 'beto', marcas: [100], aceito: true, rodada: 0, porcento: 55 },
    { id: '', nome: '', marcas: [null], aceito: false, rodada: -1, porcento: 0 },
  ] }]);
  ouvir({ peers: [pessoa({}, { isMe: true })] });
  expect(visto[1]).toEqual({ ligada: true, outraAba: true, gente: [] });
  s.sair();
  expect([parar.mock.calls.length, leave.mock.calls.length]).toEqual([1, 1]);
});
it('falha ao contar ou ao sair não vira erro solto', async () => {
  presence.mockRejectedValueOnce(new Error('caiu'));
  leave.mockRejectedValueOnce(new Error('caiu'));
  const s = entrarNaSala('m201gabc', 1, () => {});
  await passar();
  s.contar(eu);
  s.sair();
  await passar();
  expect([presence.mock.calls.length, leave.mock.calls.length]).toEqual([1, 1]);
});
it('queda passageira volta sozinha, com espera crescente, e desiste depois de cinco vezes', async () => {
  const visto: Presentes[] = [];
  entrarNaSala('m201gabc', 1, (p) => visto.push(p));
  await passar();
  join.mockRejectedValue({ code: 'upstream_error' });
  falhar(undefined);
  expect(visto).toEqual([NINGUEM]);
  expect(parar).toHaveBeenCalledTimes(1);
  await passar(1999);
  expect(join).toHaveBeenCalledTimes(1);
  await passar(1);
  expect(join).toHaveBeenCalledTimes(2);
  await passar(4000);
  expect(join).toHaveBeenCalledTimes(3);
  await passar(300_000);
  expect(join).toHaveBeenCalledTimes(6);
});
it('recusa definitiva não insiste', async () => {
  join.mockRejectedValue({ code: 'permission_denied' });
  entrarNaSala('m201gabc', 1, () => {});
  await passar(300_000);
  expect(join).toHaveBeenCalledTimes(1);
});
it('sair antes de a sala abrir a fecha assim que ela abre; sair durante uma queda não religa', async () => {
  leave.mockRejectedValueOnce(new Error('caiu'));
  const aoMudar = vi.fn();
  entrarNaSala('m201gabc', 1, aoMudar).sair();
  await passar();
  expect([join.mock.calls.length, leave.mock.calls.length]).toEqual([1, 1]);
  const s = entrarNaSala('m201gabc', 1, aoMudar);
  await passar();
  s.sair();
  falhar(null);
  await passar(60_000);
  expect(join).toHaveBeenCalledTimes(2);
  expect(aoMudar).not.toHaveBeenCalled();
});
it('sem sala no visualizador, fica quieto', async () => {
  for (const claude of [undefined, {}, { use: async () => null }]) {
    vi.stubGlobal('claude', claude);
    const aoMudar = vi.fn();
    const s = entrarNaSala('m201gabc', 1, aoMudar);
    s.contar(eu);
    await passar(60_000);
    s.sair();
    expect(aoMudar).not.toHaveBeenCalled();
  }
  expect(join).not.toHaveBeenCalled();
});
