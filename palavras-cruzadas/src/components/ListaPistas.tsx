import { useLayoutEffect, useRef } from 'react';
import { palavraAtiva, palavraCheia, type Estado } from '../lib/jogo';
import { SetaPista } from './SetaPista';
import type { Dir, Quadro } from '../lib/quadro';

export const NOME_DIR: Record<Dir, string> = { h: 'Horizontais', v: 'Verticais' };

interface Props {
  quadro: Quadro;
  estado: Estado;
  dir: Dir;
  /** Prefixo dos data-testid: a lista lateral e a do modal coexistem no desktop. */
  testid: string;
  onEscolher: (indice: number) => void;
}

/** Pistas de uma direção; mantém a pista ativa à vista. */
export function ListaPistas({ quadro, estado, dir, testid, onEscolher }: Props) {
  const ativa = palavraAtiva(quadro, estado);
  const cruzada = quadro.indice[dir][estado.cursor];
  const lista = useRef<HTMLOListElement>(null);

  useLayoutEffect(() => {
    const ol = lista.current;
    const item = ol?.querySelector<HTMLElement>('[data-foco]');
    if (!ol || !item) return;
    const topo = item.offsetTop - ol.offsetTop;
    if (topo < ol.scrollTop || topo + item.offsetHeight > ol.scrollTop + ol.clientHeight)
      ol.scrollTop = topo - ol.clientHeight / 3;
  }, [cruzada, dir]);

  return (
    <ol ref={lista} aria-label={NOME_DIR[dir]} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {quadro.palavras.map((p, i) => {
        if (p.dir !== dir) return null;
        const cheia = palavraCheia(estado, p);
        return (
          <li key={p.n} data-foco={i === cruzada ? '' : undefined}>
            <button
              type="button"
              data-testid={`${testid}-${dir}-${p.n}`}
              data-filled={cheia}
              aria-current={p === ativa || undefined}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onEscolher(i)}
              className={`flex min-h-11 w-full gap-3 border-l-4 px-3 py-2.5 text-left text-[15px] leading-snug ${
                p === ativa
                  ? 'border-ativa bg-verde-claro'
                  : i === cruzada
                    ? 'border-verde'
                    : 'border-transparent hover:bg-superficie'
              }`}
            >
              <span className="flex w-6 shrink-0 justify-end font-semibold tabular-nums">
                {p.seta ? <SetaPista seta={p.seta} className="mt-0.5 size-4" /> : p.n}
              </span>
              <span className={cheia ? 'text-suave opacity-85' : ''}>
                {p.pista}
                {cheia && <span className="sr-only"> (preenchida)</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
