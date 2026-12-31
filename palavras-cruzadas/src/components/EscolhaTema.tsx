import { limparNome } from '../lib/duelo';

/** Grade 2 x 2: os nomes não cabem na barra de segmentos em 360 px. */
export function EscolhaTema({ temas, valor, onEscolher }: { temas: string[]; valor: string | null; onEscolher: (t: string | null) => void }) {
  return (
    <fieldset className="mt-5">
      <legend className="text-sm font-semibold">Tema</legend>
      <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-3xl bg-superficie p-1">
        {[null, ...temas].map((t) => (
          <button
            key={t ?? ''} type="button" aria-pressed={t === valor} data-testid={`duel-theme-${t ? limparNome(t) : 'misturado'}`} onClick={() => onEscolher(t)}
            className={`h-11 min-w-0 rounded-full px-2 text-[15px] font-semibold ${t === valor ? 'bg-texto text-fundo' : 'text-suave'}`}
          >
            {t ?? 'Misturado'}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[13px] text-suave">{valor ? 'Boa parte das respostas é do tema; o resto é variado.' : 'De tudo um pouco.'}</p>
    </fieldset>
  );
}
