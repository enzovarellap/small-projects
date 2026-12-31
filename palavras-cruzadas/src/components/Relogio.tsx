import { useEffect, useState } from 'react';
import { formatarTempo } from '../lib/cronometro';
import type { Partida } from '../lib/loja';
import { IcPausa } from './Icones';

/** O cronômetro só anda com a página visível e em foco. */
export function Relogio({ partida, parado, onPausar }: {
  partida: Partida; parado: boolean;
  /** Sem ele (duelo) não há pausa: o tempo corre mesmo com a página escondida. */
  onPausar?: () => void;
}) {
  const [presente, setPresente] = useState(!document.hidden);
  const [texto, setTexto] = useState(() => formatarTempo(partida.cronometro.ms));

  useEffect(() => {
    const voltou = () => setPresente(!document.hidden);
    const saiu = () => setPresente(false);
    window.addEventListener('focus', voltou);
    window.addEventListener('blur', saiu);
    document.addEventListener('visibilitychange', voltou);
    return () => {
      window.removeEventListener('focus', voltou);
      window.removeEventListener('blur', saiu);
      document.removeEventListener('visibilitychange', voltou);
    };
  }, []);

  const rodando = (presente || !onPausar) && !parado;
  useEffect(() => {
    const { cronometro } = partida;
    const pintar = () => setTexto(formatarTempo(cronometro.ms));
    cronometro.rodar(rodando);
    pintar();
    if (!rodando) return;
    const tique = setInterval(pintar, 250);
    const salvar = setInterval(partida.salvar, 5000);
    return () => {
      clearInterval(tique);
      clearInterval(salvar);
      cronometro.rodar(false);
    };
  }, [partida, rodando]);

  const { concluido } = partida.estado;
  return (
    <button
      type="button"
      data-testid="pause-btn"
      disabled={concluido || !onPausar}
      aria-label={!onPausar ? `Tempo: ${texto}` : concluido ? `Tempo final: ${texto}` : `Pausar, ${texto}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPausar}
      className="flex h-11 items-center gap-1.5 rounded-full px-2 text-[15px] tabular-nums enabled:hover:bg-superficie"
    >
      <span role="timer" data-testid="timer">{texto}</span>
      {!concluido && onPausar && <IcPausa />}
    </button>
  );
}
