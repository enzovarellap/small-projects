import type { Quadro } from '../lib/quadro';

/** Desenho da grade vazia: mostra o formato sem entregar nenhuma letra. */
export function Miniatura({ quadro, concluido, className }: { quadro: Quadro; concluido: boolean; className?: string }) {
  const { larg, alt, solucao } = quadro;
  let pretas = '';
  let linhas = '';
  solucao.forEach((s, i) => {
    if (!s) pretas += `M${i % larg} ${Math.floor(i / larg)}h1v1h-1z`;
  });
  for (let c = 1; c < larg; c++) linhas += `M${c} 0V${alt}`;
  for (let l = 1; l < alt; l++) linhas += `M0 ${l}H${larg}`;
  const traco = larg / 60;
  return (
    <svg viewBox={`${-traco} ${-traco} ${larg + 2 * traco} ${alt + 2 * traco}`} className={className} aria-hidden="true">
      <rect width={larg} height={alt} fill={concluido ? 'var(--ativa)' : 'var(--celula)'} />
      <path d={linhas} stroke="var(--celula-linha)" strokeWidth={traco} fill="none" opacity={concluido ? 0.5 : 0.7} />
      <path d={pretas} fill={quadro.direta ? 'var(--casa-mini)' : 'var(--preta)'} />
      <rect width={larg} height={alt} fill="none" stroke="var(--texto)" strokeWidth={traco * 1.6} />
    </svg>
  );
}
