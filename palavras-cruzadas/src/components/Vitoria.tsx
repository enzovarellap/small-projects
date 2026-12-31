import { useState } from 'react';
import { ARTEFATO } from '../lib/ambiente';
import { calcularEstatisticas } from '../lib/armazenamento';
import { compartilhar, type ResultadoPartilha } from '../lib/compartilhar';
import { formatarTempo } from '../lib/cronometro';
import { deposito } from '../lib/deposito';
import { dicasAbertas, type Estado } from '../lib/jogo';
import type { Quadro } from '../lib/quadro';
import { FAIXAS, ORDEM_FAIXAS, QUADROS } from '../lib/quadros';
import { irParaLista, trocarQuadro } from '../lib/rota';
import { Miniatura } from './Miniatura';
import { Modal } from './Modal';

const vezes = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const RETORNO: Record<ResultadoPartilha, string> = {
  compartilhado: 'Compartilhado!',
  copiado: 'Resultado copiado!',
  cancelado: 'Compartilhar',
  falhou: 'Não deu para copiar',
};

export function Dado({ valor, nome }: { valor: string; nome: string }) {
  return (
    <div className="flex-1 text-center">
      <dd className="font-titulo text-xl tabular-nums">{valor}</dd>
      <dt className="mt-0.5 text-xs text-suave">{nome}</dt>
    </div>
  );
}

export function Vitoria({ quadro, estado, ms, onFechar }: { quadro: Quadro; estado: Estado; ms: number; onFechar: () => void }) {
  const [recordes] = useState(() => deposito.lerRecordes(QUADROS));
  const [botao, setBotao] = useState('Compartilhar');
  const est = calcularEstatisticas(QUADROS, recordes);
  const { verificacoes, revelacoes } = estado;
  const tudoRevelado = quadro.solucao.every((s, i) => !s || estado.reveladas[i]);
  const dicas = dicasAbertas(estado);
  const ajuda = verificacoes + revelacoes + dicas === 0
    ? 'Sem nenhuma ajuda'
    : `${vezes(verificacoes, 'verificação', 'verificações')}${dicas ? ',' : ' e'} ${vezes(revelacoes, 'revelação', 'revelações')}${dicas ? ` e ${vezes(dicas, 'dica', 'dicas')}` : ''}`;

  // O próximo ainda por fazer, dando a volta; se todos já foram, simplesmente o seguinte.
  const i = QUADROS.indexOf(quadro);
  const fila = [...QUADROS.slice(i + 1), ...QUADROS.slice(0, i)];
  const proximo = fila.find((q) => !recordes.has(q.id)) ?? fila[0];

  const enviar = async () => {
    const texto = `Entrelinhas nº ${quadro.id}: ${quadro.titulo}\n${FAIXAS[quadro.faixa].nivel}, ${quadro.larg}×${quadro.alt}, em ${formatarTempo(ms)}\n${ajuda}${ARTEFATO ? '' : `\n${location.href.split('#')[0]}`}`;
    setBotao(RETORNO[await compartilhar(texto)]);
  };

  return (
    <Modal titulo={tudoRevelado ? 'Grade revelada' : 'Quadro concluído!'} onFechar={onFechar} tipo="centro" testid="win-modal">
      <div className="flex items-center gap-4 px-5 pb-4">
        <Miniatura quadro={quadro} concluido className="size-20 shrink-0" />
        <div className="min-w-0">
          <p className="text-sm text-suave">Nº {quadro.id}, {quadro.titulo}</p>
          <p data-testid="win-time" className="font-titulo text-4xl leading-tight tabular-nums">{formatarTempo(ms)}</p>
          <p data-testid="win-help" className="text-sm text-suave">{tudoRevelado ? 'Desta vez a resposta veio pronta' : ajuda}</p>
        </div>
      </div>
      <dl className="flex border-y border-linha px-3 py-3">
        <Dado valor={`${est.concluidos}/${QUADROS.length}`} nome="Concluídos" />
        <Dado valor={est.medio === null ? '-' : formatarTempo(est.medio)} nome="Tempo médio" />
        <Dado valor={String(est.semAjuda)} nome="Sem ajuda" />
      </dl>
      <div className="px-5 py-3">
        <h3 className="text-sm font-semibold">Melhores tempos</h3>
        <dl className="mt-1 text-sm">
          {ORDEM_FAIXAS.map((f) => {
            const melhor = est.melhorPorFaixa[f];
            return (
              <div key={f} className="flex justify-between gap-3 py-0.5">
                <dt className="text-suave">{FAIXAS[f].nome}</dt>
                <dd className="tabular-nums">{melhor === null ? '-' : formatarTempo(melhor)}</dd>
              </div>
            );
          })}
        </dl>
      </div>
      <div className="flex flex-col gap-2 px-5 pb-5">
        {proximo && (
          <button
            type="button" data-testid="win-next" onClick={() => trocarQuadro(proximo.id)}
            className="h-12 w-full shrink-0 rounded-full bg-verde font-semibold text-no-verde"
          >
            Próximo quadro
          </button>
        )}
        <div className="flex gap-2">
          <button type="button" data-testid="win-share" onClick={() => void enviar()} aria-live="polite" className="h-11 flex-1 rounded-full border border-linha text-[15px] font-semibold">{botao}</button>
          <button type="button" data-testid="win-home" onClick={irParaLista} className="h-11 flex-1 rounded-full border border-linha text-[15px] font-semibold">Ver todos</button>
        </div>
      </div>
    </Modal>
  );
}
