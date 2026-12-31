import { alternarTema, useTema } from '../lib/tema';
import { IcLua, IcSol } from './Icones';

export function BotaoTema() {
  const tema = useTema();
  return (
    <button
      type="button"
      data-testid="theme-btn"
      onClick={alternarTema}
      aria-label={tema === 'claro' ? 'Usar tema escuro' : 'Usar tema claro'}
      className="grid size-11 place-items-center rounded-full hover:bg-superficie"
    >
      {tema === 'claro' ? <IcLua /> : <IcSol />}
    </button>
  );
}
