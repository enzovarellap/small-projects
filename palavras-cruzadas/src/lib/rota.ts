import { useSyncExternalStore } from 'react';
import { ARTEFATO } from './ambiente';

export type Modal = 'pistas' | 'ajuda' | 'pausa' | 'vitoria' | 'limpar' | 'recomecar' | 'desistir' | 'banco' | 'dica';

interface EstadoHistorico {
  modal?: Modal;
  /** A entrada anterior do histórico é a tela inicial deste app. */
  veioDaLista?: boolean;
  /** Edição aberta na rota da direta do dia. */
  dia?: string;
}

export interface Rota {
  quadro: number | null;
  /** Texto do convite depois de "duelo"; '' é a tela de criar. null fora do duelo. */
  duelo: string | null;
  /** Direta do dia. */
  diaria?: boolean;
  /** Direta em dupla: texto do convite, com o segredo da sala; '' é a tela de criar. Ausente fora dela. */
  dupla?: string;
  modal: Modal | null;
}

const hist = () => (history.state ?? {}) as EstadoHistorico;

function calcular(): Rota {
  const d = /^#\/?duelo(?:[-/](.*))?$/.exec(location.hash);
  const duelo = d ? (d[1] ?? '') : null;
  const j = /^#\/?dupla(?:[-/](.*))?$/.exec(location.hash);
  if (j) return { quadro: null, duelo, dupla: j[1] ?? '', modal: ARTEFATO ? null : (hist().modal ?? null) };
  if (/^#\/?diaria$/.test(location.hash)) return { quadro: null, duelo, diaria: true, modal: ARTEFATO ? null : (hist().modal ?? null) };
  if (ARTEFATO) return { quadro: Number(/^#quadro-(\d+)$/.exec(location.hash)?.[1]) || null, duelo, modal: null };
  const m = /^#\/quadro\/(\d+)$/.exec(location.hash);
  return { quadro: m ? Number(m[1]) : null, duelo, modal: hist().modal ?? null };
}

// Recarregar a página não deve reabrir um modal.
if (!ARTEFATO && hist().modal) {
  history.replaceState({ ...hist(), modal: undefined }, '');
  // Sai também da entrada que era do modal; senão o primeiro "voltar" cairia nesta mesma tela.
  history.back();
}

let rota = calcular();
/** Navegação que espera o modal sair do histórico. */
let pendente: string | null = null;
const ouvintes = new Set<() => void>();
/** history.back() é assíncrono: um segundo toque antes do popstate voltaria duas telas. */
let voltando = 0;

function voltar() {
  if (voltando) return;
  voltando = window.setTimeout(() => (voltando = 0), 500);
  history.back();
}

const hashDuelo = (convite: string) => `#duelo${convite && `-${convite}`}`;
const hashDupla = (convite: string) => `#dupla${convite && `-${convite}`}`;

/** No artifact o histórico é da página do Claude, não nossa: a rota vive na memória. */
function irNaMemoria(nova: Rota) {
  const mudou = nova.quadro !== rota.quadro || nova.duelo !== rota.duelo || nova.dupla !== rota.dupla || !nova.diaria !== !rota.diaria;
  rota = nova;
  if (mudou)
    try {
      history.replaceState(null, '', nova.diaria ? '#diaria' : nova.dupla !== undefined ? hashDupla(nova.dupla) : nova.duelo !== null ? hashDuelo(nova.duelo) : nova.quadro ? `#quadro-${nova.quadro}` : '#lista');
    } catch {
      /* só um conforto para recarregar no mesmo quadro */
    }
  ouvintes.forEach((f) => f());
}

function atualizar() {
  if (ARTEFATO) return;
  if (pendente !== null && !hist().modal) {
    const destino = pendente;
    pendente = null;
    history.replaceState(hist(), '', destino);
  }
  const nova = calcular();
  if (nova.quadro === rota.quadro && nova.duelo === rota.duelo && nova.dupla === rota.dupla && !nova.diaria === !rota.diaria && nova.modal === rota.modal) return;
  rota = nova;
  ouvintes.forEach((f) => f());
}
addEventListener('popstate', () => {
  clearTimeout(voltando);
  voltando = 0;
  atualizar();
});
addEventListener('hashchange', () => {
  if (!ARTEFATO) return atualizar();
  // Link aberto com o jogo já na tela.
  const nova = calcular();
  if ((nova.diaria && !rota.diaria) || (nova.duelo !== null && nova.duelo !== rota.duelo) || (nova.dupla !== undefined && nova.dupla !== rota.dupla)) irNaMemoria(nova);
});

const naLista = () => rota.quadro === null && rota.duelo === null && rota.dupla === undefined && !rota.diaria;
const urlQuadro = (id: number) => `#/quadro/${id}`;

export function abrirQuadro(id: number) {
  if (ARTEFATO) return irNaMemoria({ quadro: id, duelo: null, modal: null });
  history.pushState({ veioDaLista: naLista() } satisfies EstadoHistorico, '', urlQuadro(id));
  atualizar();
}

/** '' abre a tela de criar duelo. De dentro do duelo, troca sem empilhar histórico. */
export function abrirDuelo(convite: string) {
  if (ARTEFATO) return irNaMemoria({ quadro: null, duelo: convite, modal: null });
  if (naLista()) history.pushState({ veioDaLista: true } satisfies EstadoHistorico, '', hashDuelo(convite));
  else history.replaceState(hist(), '', hashDuelo(convite));
  atualizar();
}

/** '' abre a tela de criar dupla. De dentro da dupla, troca sem empilhar histórico. */
export function abrirDupla(convite: string) {
  if (ARTEFATO) return irNaMemoria({ quadro: null, duelo: null, dupla: convite, modal: null });
  if (rota.modal) {
    pendente = hashDupla(convite);
    return voltar();
  }
  if (naLista()) history.pushState({ veioDaLista: true } satisfies EstadoHistorico, '', hashDupla(convite));
  else history.replaceState(hist(), '', hashDupla(convite));
  atualizar();
}

export function abrirDiaria() {
  if (ARTEFATO) return irNaMemoria({ quadro: null, duelo: null, diaria: true, modal: null });
  history.pushState({ veioDaLista: naLista() } satisfies EstadoHistorico, '', '#/diaria');
  atualizar();
}

/** Fica na entrada do histórico, que sobrevive a recarregar; um link aberto de novo começa sem ele. */
export const diaGuardado = (): string | null => (!ARTEFATO && typeof hist().dia === 'string' ? hist().dia! : null);
export function guardarDia(dia: string) {
  if (!ARTEFATO && rota.diaria && hist().dia !== dia) history.replaceState({ ...hist(), dia }, '');
}

/** Troca o quadro atual por outro: voltar continua levando à lista. */
export function trocarQuadro(id: number) {
  if (ARTEFATO) return irNaMemoria({ quadro: id, duelo: null, modal: null });
  // Só se troca pela janela de vitória, que ocupa uma entrada do histórico.
  pendente = urlQuadro(id);
  voltar();
}

export function irParaLista() {
  if (ARTEFATO) return irNaMemoria({ quadro: null, duelo: null, modal: null });
  if (rota.modal) {
    pendente = '#/';
    voltar();
  } else if (hist().veioDaLista) {
    voltar();
  } else {
    history.replaceState(null, '', '#/');
    atualizar();
  }
}

/** Cada modal é uma entrada no histórico, então o botão voltar do Android o fecha. */
export function abrirModal(modal: Modal) {
  if (ARTEFATO) return irNaMemoria({ ...rota, modal });
  const estado: EstadoHistorico = { ...hist(), modal };
  if (rota.modal) history.replaceState(estado, '');
  else history.pushState(estado, '');
  atualizar();
}

export function fecharModal() {
  if (ARTEFATO) return irNaMemoria({ ...rota, modal: null });
  if (rota.modal) voltar();
}

export function useRota(): Rota {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => rota,
  );
}
