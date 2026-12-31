import { flushSync } from 'react-dom';
import { formatarTempo } from '../lib/cronometro';
import { deposito } from '../lib/deposito';
import { diaDe, faltaParaProxima } from '../lib/dia';
import { diasSeguidos, nomeDaEdicao, quadroDoDia, sequencias } from '../lib/diaria';
import { abrirDiaria } from '../lib/rota';
import { Miniatura } from './Miniatura';
import { useAgora } from './useAgora';

export function CartaoDiaria() {
  const dia = useAgora(diaDe);
  const falta = useAgora(faltaParaProxima);
  const quadro = quadroDoDia(dia);
  const salvo = deposito.lerQuadro(quadro);
  const feitas = deposito.lerDiarias();
  const ms = feitas.get(dia)?.ms ?? (salvo?.estado.concluido ? salvo.ms : null);
  const { atual } = sequencias(feitas.keys(), dia);
  const situacao = ms !== null ? 'concluido' : salvo?.estado.letras.some(Boolean) ? 'andamento' : 'novo';
  const data = new Date(`${dia}T12:00:00Z`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <button
      type="button" data-testid="daily-btn" data-status={situacao} data-dia={dia}
      // Síncrono pelo mesmo motivo dos cartões da lista: o teclado só abre dentro do toque.
      onClick={() => flushSync(abrirDiaria)}
      className="mt-4 flex w-full items-center gap-4 rounded-xl border border-verde bg-verde-claro p-3 text-left"
    >
      <Miniatura quadro={quadro} concluido={ms !== null} className="h-[72px] shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block font-titulo text-xl leading-tight">Direta do dia</span>
        <span className="mt-0.5 block text-[13px]">{nomeDaEdicao(dia).replace(/^./, (l) => l.toUpperCase())} · {data}</span>
        {ms !== null && <span data-testid="daily-done" className="mt-1 block text-[13px]">Feita em <b className="tabular-nums">{formatarTempo(ms)}</b>, próxima em {falta}</span>}
        {atual > 0 && <span data-testid="daily-streak" className="block text-[13px]">Sequência: <b>{diasSeguidos(atual)}</b></span>}
      </span>
      <span className="shrink-0 text-[15px] font-semibold text-verde">{situacao === 'concluido' ? 'Ver' : situacao === 'andamento' ? 'Continuar' : 'Jogar'}</span>
    </button>
  );
}
