import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('react', () => ({ useSyncExternalStore: (_: unknown, ler: () => unknown) => ler() }));

/** Histórico de mentira: voltar é assíncrono e avisa com popstate, como no navegador. */
let pilha: { state: unknown; hash: string }[];
let janela: EventTarget;
const topo = () => pilha.at(-1)!;
const abrir = async (hash: string, artefato = false) => {
  pilha = [{ state: null, hash }];
  vi.resetModules();
  vi.doMock('../lib/ambiente', () => ({ ARTEFATO: artefato }));
  return import('../lib/rota');
};
beforeEach(() => {
  vi.useFakeTimers();
  janela = new EventTarget();
  vi.stubGlobal('addEventListener', janela.addEventListener.bind(janela));
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('location', { get hash() { return topo().hash; } });
  vi.stubGlobal('history', {
    get state() { return topo().state; },
    pushState: (state: unknown, _: string, hash?: string) => pilha.push({ state, hash: hash ?? topo().hash }),
    replaceState: (state: unknown, _: string, hash?: string) => (pilha[pilha.length - 1] = { state, hash: hash ?? topo().hash }),
    back: () => setTimeout(() => {
      pilha.pop();
      janela.dispatchEvent(new Event('popstate'));
    }, 5),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const SALA = '03-AAECAwQFBgcICQoLDA0ODw';

it('o endereço da dupla não se confunde com o do duelo', async () => {
  for (const [hash, dupla, duelo] of [['#dupla', '', null], [`#dupla-${SALA}`, SALA, null], [`#/dupla/${SALA}`, SALA, null], ['#duplas', undefined, null], ['#duelo-m2', undefined, 'm2'], ['#/', undefined, null]] as const) {
    const r = (await abrir(hash)).useRota();
    expect([r.dupla, r.duelo, r.quadro]).toEqual([dupla, duelo, null]);
  }
});

it('criar, entrar na sala e voltar leva à lista num passo', async () => {
  const r = await abrir('#/');
  r.abrirDupla('');
  r.abrirDupla(SALA);
  expect(pilha.map((p) => p.hash)).toEqual(['#/', `#dupla-${SALA}`]);
  expect(r.useRota().dupla).toBe(SALA);
  r.irParaLista();
  vi.advanceTimersByTime(10);
  expect(r.useRota().dupla).toBeUndefined();
  expect(pilha).toHaveLength(1);
});

it('"Outra direta" com a vitória aberta fecha o modal antes de trocar', async () => {
  const r = await abrir(`#dupla-${SALA}`);
  r.abrirModal('vitoria');
  expect(r.useRota()).toMatchObject({ dupla: SALA, modal: 'vitoria' });
  r.abrirDupla('');
  vi.advanceTimersByTime(10);
  expect(r.useRota()).toMatchObject({ dupla: '', modal: null });
  expect(pilha.map((p) => p.hash)).toEqual(['#dupla']);
});

it('no artifact a rota vive na memória, e link aberto com o jogo na tela também vale', async () => {
  const r = await abrir('#lista', true);
  r.abrirDupla('');
  expect(topo().hash).toBe('#dupla');
  topo().hash = `#dupla-${SALA}`;
  janela.dispatchEvent(new Event('hashchange'));
  expect(r.useRota()).toMatchObject({ dupla: SALA, modal: null });
  r.irParaLista();
  expect(topo().hash).toBe('#lista');
  expect(r.useRota().dupla).toBeUndefined();
});
