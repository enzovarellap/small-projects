import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { LeitorDeEntrada, SENTINELA } from '../lib/entrada';
import type { Acao } from '../lib/jogo';
import type { Partida } from '../lib/loja';
import { tecladoVisivel } from '../lib/tela';

const SETAS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** Liga o <input> escondido (teclado do aparelho) e o teclado físico à partida. */
export function useEntradaNativa(campo: RefObject<HTMLInputElement | null>, partida: Partida, bloqueado: boolean) {
  const leitor = useRef<LeitorDeEntrada>(null);
  const compondo = useRef(false);

  /** Devolve o campo ao estado neutro: só a sentinela, com o cursor depois dela. */
  const zerar = useCallback(() => {
    const el = campo.current;
    if (!el) return;
    leitor.current?.zerar(compondo.current);
    if (el.value !== SENTINELA) el.value = SENTINELA;
    if (document.activeElement === el) el.setSelectionRange(1, 1);
    partida.jogar({ tipo: 'esquecerRastro' });
  }, [campo, partida]);

  /** Precisa rodar dentro do toque, senão o Android não abre o teclado. */
  const focar = useCallback(() => {
    const el = campo.current;
    if (!el) return;
    // Teclado fechado pelo botão voltar: o campo segue focado e focus() não faria nada.
    if (
      document.activeElement === el && !partida.estado.concluido && !tecladoVisivel() &&
      matchMedia('(pointer: coarse)').matches
    )
      el.blur();
    // Ao recomeçar, o React ainda não tirou o readOnly, e campo readOnly não abre o teclado.
    if (!partida.estado.concluido) el.readOnly = false;
    el.focus({ preventScroll: true });
    zerar();
  }, [campo, partida, zerar]);

  /** Jogada que não vem do texto digitado: descarta a composição em curso antes. */
  const comando = useCallback(
    (acao: Acao) => {
      zerar();
      partida.jogar(acao);
    },
    [partida, zerar],
  );

  useEffect(() => {
    const el = campo.current;
    if (!el) return;
    const { jogar } = partida;
    leitor.current = new LeitorDeEntrada({
      digitar: (texto) => jogar({ tipo: 'digitar', texto }),
      apagar: () => jogar({ tipo: 'apagar' }),
      retificar: (manter, texto) => jogar({ tipo: 'retificar', manter, texto }),
      espaco: () => jogar({ tipo: 'girar' }),
    });
    zerar();

    let espera = 0;
    const aoCompor = () => {
      clearTimeout(espera);
      compondo.current = true;
    };
    const aoFimDaComposicao = () => {
      compondo.current = false;
      leitor.current?.processar(el.value, true);
      // Alguns teclados encerram uma composição e abrem outra em seguida: não atropelar.
      clearTimeout(espera);
      espera = window.setTimeout(() => compondo.current || zerar(), 50);
    };
    const aoEntrar = (e: Event) => {
      leitor.current?.processar(el.value, compondo.current || (e as InputEvent).isComposing);
      if (!compondo.current) zerar();
    };
    const antesDeEntrar = (e: InputEvent) => {
      // Campo vazio não gera "input" ao apagar; e o Enter de alguns teclados só aparece aqui.
      if (e.inputType === 'deleteContentBackward' && el.value === '') jogar({ tipo: 'apagar' });
      else if (e.inputType === 'insertLineBreak') {
        e.preventDefault();
        comando({ tipo: 'pista', passo: 1 });
      }
    };
    // Um cursor antes da sentinela deixaria o backspace sem efeito.
    const aoSelecionar = () => {
      if (!compondo.current && el.selectionStart === 0 && el.selectionEnd === 0) el.setSelectionRange(1, 1);
    };

    el.addEventListener('compositionstart', aoCompor);
    el.addEventListener('compositionend', aoFimDaComposicao);
    el.addEventListener('input', aoEntrar);
    el.addEventListener('beforeinput', antesDeEntrar);
    el.addEventListener('select', aoSelecionar);
    el.addEventListener('focus', aoSelecionar);
    return () => {
      clearTimeout(espera);
      el.removeEventListener('compositionstart', aoCompor);
      el.removeEventListener('compositionend', aoFimDaComposicao);
      el.removeEventListener('input', aoEntrar);
      el.removeEventListener('beforeinput', antesDeEntrar);
      el.removeEventListener('select', aoSelecionar);
      el.removeEventListener('focus', aoSelecionar);
    };
  }, [campo, partida, zerar, comando]);

  useEffect(() => {
    if (bloqueado) return;
    const aoTeclar = (e: KeyboardEvent) => {
      // 229 é o keydown "vazio" dos teclados virtuais: a letra chega pelo evento input.
      if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
      const noCampo = e.target === campo.current;
      if (!noCampo && e.target !== document.body) return;

      const executar = (acao: Acao) => {
        e.preventDefault();
        if (!noCampo) campo.current?.focus({ preventScroll: true });
        comando(acao);
      };
      const seta = SETAS[e.key];
      if (seta) return executar({ tipo: 'seta', dl: seta[0], dc: seta[1] });
      if (e.key === 'Home' || e.key === 'End') return executar({ tipo: 'borda', fim: e.key === 'End' });
      if (e.key === 'Delete') return executar({ tipo: 'limparCelula' });
      if (!noCampo) {
        // Digitou com o foco solto: o campo assume e recebe esta mesma tecla.
        if (e.key.length === 1 || e.key === 'Backspace') focar();
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') return executar({ tipo: 'pista', passo: e.shiftKey ? -1 : 1 });
      if (e.key === ' ') return executar({ tipo: 'girar' });
      // Saída para quem navega por teclado: Esc solta o Tab para os botões.
      if (e.key === 'Escape') campo.current?.blur();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [bloqueado, campo, comando, focar]);

  return { focar, comando };
}
