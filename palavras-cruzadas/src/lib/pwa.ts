import { useSyncExternalStore } from 'react';
import { ARTEFATO } from './ambiente';

interface EventoInstalar extends Event {
  prompt(): Promise<unknown>;
}

let convite: EventoInstalar | null = null;
let esperando: ServiceWorker | null = null;
let podeAtualizar = false;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

/** Ativa a versão nova já baixada. Só acontece na lista, nunca no meio de uma partida. */
function aplicarAtualizacao() {
  if (!esperando || !podeAtualizar) return;
  const novo = esperando;
  esperando = null;
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  novo.postMessage('ATIVAR_AGORA');
}

export function permitirAtualizacao(sim: boolean) {
  podeAtualizar = sim;
  aplicarAtualizacao();
}

export function iniciarPwa() {
  if (ARTEFATO) return;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    convite = e as EventoInstalar;
    avisar();
  });
  addEventListener('appinstalled', () => {
    convite = null;
    avisar();
  });

  // Em http na rede local não existe serviceWorker: o app funciona sem ele.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const registrar = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      if (!reg) return;
      const conferir = () => {
        // Sem controller é a primeira instalação: não há versão velha a trocar.
        if (reg.waiting && navigator.serviceWorker.controller) {
          esperando = reg.waiting;
          aplicarAtualizacao();
        }
      };
      conferir();
      reg.addEventListener('updatefound', () =>
        reg.installing?.addEventListener('statechange', conferir),
      );
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update().catch(() => {});
      });
    } catch (erro) {
      console.warn('Service worker indisponível', erro);
    }
  };
  // O módulo roda antes do "load" da página, que espera por ele.
  addEventListener('load', () => void registrar());
}

export function useInstalar(): (() => void) | null {
  const c = useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => convite,
  );
  return c
    ? () => {
        void c.prompt();
        convite = null;
        avisar();
      }
    : null;
}
