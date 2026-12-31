import { normalizar } from './normalizar';
import type { Palavra } from './quadro';

const arquivo = import.meta.glob<Record<string, string | [string, string]>>('../data/dicas.json', { eager: true, import: 'default' });
/** Por resposta: uma dica escrita à mão ou, nas palavras com várias pistas, duas delas. */
export const DICAS_DAS_PALAVRAS: Record<string, string | [string, string]> = Object.values(arquivo)[0] ?? {};

export const MAX_DICAS = 2;

/** Primeiro outra definição, diferente da pista impressa; depois as letras das pontas. */
export function dicasDe({ resposta, pista }: Pick<Palavra, 'resposta' | 'pista'>): [string, string] {
  const achada = DICAS_DAS_PALAVRAS[resposta];
  const definicao = typeof achada === 'string' ? achada : achada?.find((d) => !normalizar(pista).startsWith(normalizar(d)));
  const [a, z] = [resposta[0]!, resposta.at(-1)!];
  return [
    definicao ?? `Tem ${resposta.length} letras`,
    // Nas curtas, as duas pontas já seriam quase a resposta.
    resposta.length > 3 ? `Começa com ${a} e termina com ${z}` : `Termina com ${z}`,
  ];
}

/** Quanto a dica custa no duelo: a primeira, meia letra; a segunda, uma letra. */
export const custoDaDica = (abertas: number, porLetra: number) => (abertas === 0 ? porLetra / 2 : porLetra);
