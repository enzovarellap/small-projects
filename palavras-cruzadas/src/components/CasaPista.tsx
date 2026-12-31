import { memo } from 'react';
import { hifenizar } from '../lib/silabas';
import type { Palavra } from '../lib/quadro';
import { NOME_SETA } from './SetaPista';

interface Props {
  l: number;
  c: number;
  /** Uma ou duas palavras, de cima para baixo. */
  palavras: Palavra[];
  /** Posição da pista ativa nesta casa; -1 se nenhuma. */
  ativa: number;
  /** Quantas letras faltam em cada pista, separadas por vírgula. */
  faltam: string;
  onEscolher: (p: Palavra) => void;
}

/** Casa de pista das diretas. O corpo do texto é ajustado depois, em useAjusteDasCasas. */
export const CasaPista = memo(function CasaPista({ l, c, palavras, ativa, faltam, onEscolher }: Props) {
  const faltas = faltam.split(',').map(Number);
  return (
    <div role="gridcell" data-testid={`clue-cell-${l}-${c}`} data-l={l} data-c={c} lang="pt-BR" className="celula casa">
      {palavras.map((p, i) => (
        <button
          key={p.dir + p.n}
          type="button"
          tabIndex={-1}
          data-testid={`clue-slot-${p.dir}-${p.n}`}
          aria-label={`Pista ${NOME_SETA[p.seta!]}: ${p.pista}. ${p.celulas.length} letras${faltas[i] ? `, faltam ${faltas[i]}` : ', preenchida'}`}
          aria-current={i === ativa || undefined}
          className={`pista ${i === ativa ? 'pista-ativa' : !faltas[i] ? 'pista-cheia' : ''}`}
          // Tocar de novo na pista ativa passa para a outra da mesma casa.
          onClick={() => onEscolher(i === ativa && palavras.length > 1 ? palavras[1 - i]! : p)}
        >
          <span>{hifenizar(p.pista)}</span>
          <i className="falta" aria-hidden="true" data-n={faltas[i] || '✓'} />
        </button>
      ))}
    </div>
  );
});
