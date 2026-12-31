import { formatarTempo } from '../lib/cronometro';
import { dicasDe, MAX_DICAS } from '../lib/dicas';
import type { Palavra } from '../lib/quadro';
import { Modal } from './Modal';

/** Até duas dicas sobre o sentido da palavra; as já abertas ficam à vista e não se pagam de novo. */
export function MenuDicasDaPalavra({ palavra, abertas, custo, onAbrir, onFechar }: {
  palavra: Palavra; abertas: number;
  /** Quanto a próxima soma no relógio, em ms; 0 fora do duelo. */
  custo: number;
  onAbrir: () => void; onFechar: () => void;
}) {
  return (
    <Modal titulo="Dicas da palavra" onFechar={onFechar} testid="clue-hint-menu">
      <p className="px-5 text-[15px] text-suave">{palavra.pista} <span className="whitespace-nowrap">({palavra.celulas.length} letras)</span></p>
      <ol aria-live="polite" className="px-5">
        {dicasDe(palavra).slice(0, abertas).map((d, i) => (
          <li key={i} data-testid={`clue-hint-${i + 1}`} className="mt-3 border-l-2 border-verde pl-3">
            <span className="block text-[13px] text-suave">{i + 1}ª dica</span>
            <span className="text-[17px] leading-snug">{d}</span>
          </li>
        ))}
      </ol>
      <div className="p-5">
        {abertas < MAX_DICAS ? (
          <button type="button" data-testid="clue-hint-open" onClick={onAbrir} className="h-12 w-full rounded-full bg-verde font-semibold text-no-verde">
            Ver a {abertas + 1}ª dica{custo ? ` (+${formatarTempo(custo)})` : ''}
          </button>
        ) : (
          <button type="button" data-testid="clue-hint-done" onClick={onFechar} className="h-12 w-full rounded-full border border-linha font-semibold">Voltar à grade</button>
        )}
      </div>
    </Modal>
  );
}
