import type { Seta } from '../lib/quadro';

const DESENHO: Record<Seta, string> = {
  d: 'M1 6H8M6 2.5L10.5 6L6 9.5Z',
  b: 'M6 1V8M2.5 6L6 10.5L9.5 6Z',
  bd: 'M3 1V7H8M6.5 3.8L11 7L6.5 10.2Z',
  db: 'M1 3H7V8M3.8 6.5L7 11L10.2 6.5Z',
};

export const NOME_SETA: Record<Seta, string> = {
  d: 'para a direita',
  b: 'para baixo',
  bd: 'da linha de baixo, para a direita',
  db: 'da coluna ao lado, para baixo',
};

export function SetaPista({ seta, className }: { seta: Seta; className?: string }) {
  return (
    <svg viewBox="0 0 12 12" className={className} aria-hidden="true">
      <path d={DESENHO[seta]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d={DESENHO[seta].slice(DESENHO[seta].lastIndexOf('M'))} fill="currentColor" />
    </svg>
  );
}
