import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { IcFechar } from './Icones';

interface Props {
  titulo: string;
  onFechar: () => void;
  children: ReactNode;
  /** "folha" sobe da base no celular; "centro" é um cartão no meio da tela. */
  tipo?: 'folha' | 'centro';
  testid?: string;
}

const FOCAVEIS = 'button:not(:disabled), [href], input, [tabindex="0"]';

export function Modal({ titulo, onFechar, children, tipo = 'folha', testid }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);

  const aoTeclar = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onFechar();
    } else if (e.key === 'Tab') {
      const itens = [...ref.current!.querySelectorAll<HTMLElement>(FOCAVEIS)];
      const borda = e.shiftKey ? itens[0] : itens.at(-1);
      const foraDaLista = !itens.includes(document.activeElement as HTMLElement);
      if (document.activeElement === borda || (foraDaLista && e.shiftKey)) {
        e.preventDefault();
        (e.shiftKey ? itens.at(-1) : itens[0])?.focus();
      }
    }
  };

  const folha = tipo === 'folha';
  return (
    <div
      className={`surge absolute inset-0 z-20 flex justify-center bg-veu ${folha ? 'items-end sm:items-center' : 'items-center p-4'}`}
      onClick={(e) => e.target === e.currentTarget && onFechar()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        data-testid={testid}
        onKeyDown={aoTeclar}
        className={`sobe flex w-full flex-col bg-fundo text-texto shadow-xl outline-none ${
          folha ? 'max-h-[88%] max-w-lg rounded-t-2xl sm:rounded-2xl' : 'max-h-full max-w-sm rounded-2xl'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between py-2 pr-2 pl-5">
          <h2 className="font-titulo text-xl">{titulo}</h2>
          <button
            type="button"
            data-testid="modal-close"
            aria-label="Fechar"
            onClick={onFechar}
            className="grid size-11 place-items-center rounded-full hover:bg-superficie"
          >
            <IcFechar />
          </button>
        </div>
        <div className="base-segura flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}
