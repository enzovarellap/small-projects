import { bancoDe } from '../lib/banco';
import type { Quadro } from '../lib/quadro';
import { Modal } from './Modal';

/** Como no rodapé das revistas: "3/ars — bet. 4/boom.", só com as respostas mais difíceis. */
export function Banco({ quadro, onFechar }: { quadro: Quadro; onFechar: () => void }) {
  return (
    <Modal titulo="Banco" onFechar={onFechar} testid="word-bank">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
        <p data-testid="bank-text" className="border border-texto px-4 py-3 text-lg leading-relaxed">
          {bancoDe(quadro.id).map(([n, palavras]) => (
            <span key={n}><b>{n}/</b>{palavras.join(' — ')}. </span>
          ))}
        </p>
        <p className="mt-3 text-[13px] text-suave">Só as respostas mais difíceis. O número diz quantas letras elas têm.</p>
      </div>
    </Modal>
  );
}
