import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.doUnmock('../data/puzzles/01.json');
  vi.resetModules();
  vi.restoreAllMocks();
});
it('arquivo de quadro malformado some da lista, avisa no console e os outros seguem', async () => {
  const { QUADROS: antes } = await import('../lib/quadros');
  vi.resetModules();
  vi.doMock('../data/puzzles/01.json', () => ({ default: { id: 1, grade: ['AB', 'C'] } }));
  const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { QUADROS } = await import('../lib/quadros');
  expect(QUADROS.map((q) => q.id)).toEqual(antes.map((q) => q.id).filter((id) => id !== 1));
  expect(erro).toHaveBeenCalledTimes(1);
  expect(erro.mock.calls[0]![0]).toBe('Quadro ignorado: ../data/puzzles/01.json');
});
