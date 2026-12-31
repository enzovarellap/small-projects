import type { Quadro } from './quadro';

/** Abaixo disto a letra fica difícil de ler e a célula, de acertar. */
const MINIMO = 25;
/** Casa de pista: menor não dá para ler, maior mostra poucas letras por vez. */
const CASA_MIN = 68;
const CASA_MAX = 78;

export interface Medida {
  larg: number;
  alt: number;
}

/**
 * Lado da célula nos dois tamanhos; são iguais quando a grade já cabe legível na largura.
 * `compacta`: direta em tela estreita, que se joga na visão geral, com todas as colunas à vista.
 */
export function ladosDaCelula(q: Quadro, { larg, alt }: Medida): { leitura: number; geral: number; compacta: boolean } {
  const porLargura = Math.floor((larg - 4 - (q.larg - 1)) / q.larg);
  const porAltura = Math.floor((alt - 4 - (q.alt - 1)) / q.alt);
  if (q.direta) {
    // Um número inteiro de colunas na tela, para nenhuma pista aparecer cortada à toa.
    const colunas = Math.max(1, Math.min(q.larg, Math.floor((larg - 2) / (CASA_MIN + 1))));
    const leitura = Math.max(CASA_MIN, Math.min(CASA_MAX, Math.floor((larg - 4) / colunas) - 1));
    const compacta = porLargura < CASA_MIN;
    return { leitura, compacta, geral: Math.max(14, compacta ? porLargura : Math.min(porLargura, Math.max(porAltura, 22))) };
  }
  const comum = Math.max(12, Math.min(porLargura, Math.max(porAltura, 38), 68));
  return { leitura: Math.max(comum, MINIMO), geral: comum, compacta: false };
}

/**
 * Menor rolagem, em um eixo, que mostra [ini, fim] com folga. Se o trecho não couber,
 * garante só o essencial.
 */
export function rolagemPara(
  atual: number, vista: number, essencial: [number, number], desejado: [number, number], folga: number,
): number {
  const [ini, fim] = desejado[1] - desejado[0] + 2 * Math.min(folga, 8) <= vista ? desejado : essencial;
  // Perto do limite a folga encolhe, para nunca brigar com o próprio trecho.
  const f = Math.max(0, Math.min(folga, (vista - (fim - ini)) / 2));
  if (ini - f < atual) return Math.max(0, ini - f);
  if (fim + f > atual + vista) return fim + f - vista;
  return atual;
}
