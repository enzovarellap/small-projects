import { useState } from 'react';
import { compartilhar } from '../lib/compartilhar';
import { formatarTempo } from '../lib/cronometro';
import { deposito } from '../lib/deposito';
import { diaDe, faltaParaProxima } from '../lib/dia';
import { ajudaUsada, LINK_DIARIA, sequencias, textoDiaria } from '../lib/diaria';
import { dicasAbertas, type Estado } from '../lib/jogo';
import type { Quadro } from '../lib/quadro';
import { irParaLista } from '../lib/rota';
import { Miniatura } from './Miniatura';
import { Modal } from './Modal';
import { useAgora } from './useAgora';
import { Dado, RETORNO } from './Vitoria';

export function VitoriaDiaria({ quadro, estado, ms, onFechar, onHoje }: {
  quadro: Quadro; estado: Estado; ms: number; onFechar: () => void;
  /** O dia virou enquanto se jogava: já existe outra edição. */
  onHoje?: () => void;
}) {
  const [feitas] = useState(() => deposito.lerDiarias());
  const [botao, setBotao] = useState('Compartilhar');
  const hoje = useAgora(diaDe);
  const falta = useAgora(faltaParaProxima);
  const { atual, recorde } = sequencias(feitas.keys(), hoje);
  const tudoRevelado = quadro.solucao.every((s, i) => !s || estado.reveladas[i]);
  const ajuda = ajudaUsada({ v: estado.verificacoes, r: estado.revelacoes, d: dicasAbertas(estado) });

  const enviar = async () => setBotao(RETORNO[await compartilhar(textoDiaria(quadro, estado, ms, atual, LINK_DIARIA()))]);

  return (
    <Modal titulo={tudoRevelado ? 'Grade revelada' : 'Direta do dia feita'} onFechar={onFechar} tipo="centro" testid="win-modal">
      <div className="flex items-center gap-4 px-5 pb-4">
        <Miniatura quadro={quadro} concluido className="h-20 shrink-0" />
        <div className="min-w-0">
          <p data-testid="win-edition" className="text-sm text-suave">{quadro.titulo}</p>
          <p data-testid="win-time" className="font-titulo text-4xl leading-tight tabular-nums">{formatarTempo(ms)}</p>
          <p data-testid="win-help" className="text-sm text-suave">{tudoRevelado ? 'Desta vez a resposta veio pronta' : ajuda.replace(/^./, (l) => l.toUpperCase())}</p>
        </div>
      </div>
      <dl data-testid="win-streak" className="flex border-y border-linha px-3 py-3">
        <Dado valor={String(atual)} nome={atual === 1 ? 'Dia na sequência' : 'Dias na sequência'} />
        <Dado valor={String(recorde)} nome="Recorde" />
        <Dado valor={String(feitas.size)} nome={feitas.size === 1 ? 'Feita ao todo' : 'Feitas ao todo'} />
      </dl>
      <p className="px-5 py-4 text-center text-sm text-suave">{onHoje ? 'A de hoje já saiu.' : `A próxima sai em ${falta}.`}</p>
      <div className="flex flex-col gap-2 px-5 pb-5">
        <button type="button" data-testid="win-share" onClick={() => void enviar()} aria-live="polite" className="h-12 w-full shrink-0 rounded-full bg-verde font-semibold text-no-verde">{botao}</button>
        <div className="flex gap-2">
          {onHoje && <button type="button" data-testid="win-today" onClick={onHoje} className="h-11 flex-1 rounded-full border border-linha text-[15px] font-semibold">Jogar a de hoje</button>}
          <button type="button" data-testid="win-home" onClick={irParaLista} className="h-11 flex-1 rounded-full border border-linha text-[15px] font-semibold">Ver os quadros</button>
        </div>
      </div>
    </Modal>
  );
}
