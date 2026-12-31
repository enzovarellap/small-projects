import { useSyncExternalStore } from 'react';
import { deposito } from './deposito';

export type Tema = 'claro' | 'escuro';

const sistema = matchMedia('(prefers-color-scheme: dark)');
/** O visualizador de artifacts informa o tema em data-theme; fora dele, vale o do aparelho. */
const doSistema = (): Tema => {
  const { theme } = document.documentElement.dataset;
  return (theme ? theme === 'dark' : sistema.matches) ? 'escuro' : 'claro';
};
let escolhido = deposito.lerTema();
const ouvintes = new Set<() => void>();
const atual = (): Tema => escolhido ?? doSistema();

function aplicar() {
  document.documentElement.dataset.tema = atual();
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', atual() === 'escuro' ? '#141513' : '#ffffff');
  ouvintes.forEach((f) => f());
}
sistema.addEventListener('change', aplicar);
new MutationObserver(aplicar).observe(document.documentElement, { attributeFilter: ['data-theme'] });
aplicar();

/** Voltar ao mesmo tema do sistema apaga a preferência, e o app volta a acompanhá-lo. */
export function alternarTema() {
  const novo: Tema = atual() === 'claro' ? 'escuro' : 'claro';
  escolhido = novo === doSistema() ? null : novo;
  deposito.gravarTema(escolhido);
  aplicar();
}

export const useTema = () =>
  useSyncExternalStore((f) => {
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  }, atual);
