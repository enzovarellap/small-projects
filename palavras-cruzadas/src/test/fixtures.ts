import type { QuadroCru } from '../lib/quadro';

/** Quadro só de teste, no mesmo formato dos arquivos reais. Tem célula sem palavra vertical. */
export const cruTeste: QuadroCru = {
  id: 1,
  titulo: 'Teste',
  tema: null,
  faixa: 1,
  nivel: 'facil',
  //  C A S A #
  //  A # O # M
  //  L U L A R
  //  O # # # E
  //  # P E R #
  grade: ['CASA#', 'A#O#M', 'LULAR', 'O###E', '#PER#'],
  pistas: {
    h: [
      { n: 1, r: 'CASA', p: 'Lar', o: 'BR' },
      // "n" errado de propósito: a pista deve casar pela resposta.
      { n: 99, r: 'LULAR', p: 'Inventada', o: 'GL' },
      { n: 5, r: 'PER', p: 'Sigla do Peru', o: 'GL' },
    ],
    v: [
      { n: 1, r: 'CALO', p: 'Incomoda no sapato', o: 'BR' },
      { n: 2, r: 'SOL', p: 'Astro', o: 'GL' },
      { n: 3, r: 'MRE', p: 'Sigla do Itamaraty', o: 'BR' },
    ],
  },
};

/** Direta mínima. De propósito, a casa do canto é disputada por três pistas: PAR fica sem casa. */
export const cruDireta: QuadroCru = {
  id: 26,
  titulo: 'Direta',
  tema: null,
  faixa: 6,
  nivel: 'superdireta',
  tipo: 'direta',
  //  # S O L
  //  P A R #
  //  # L A R
  grade: ['#SOL', 'PAR#', '#LAR'],
  pistas: {
    h: [
      { n: 1, r: 'SOL', p: 'Astro-rei', c: [0, 0], s: 'd' },
      { n: 4, r: 'PAR', p: 'Dupla' },
      { n: 5, r: 'LAR', p: 'Casa', c: [2, 0], s: 'd' },
    ],
    v: [
      { n: 1, r: 'SAL', p: 'Tempero', c: [0, 0], s: 'db' },
      { n: 2, r: 'ORA', p: 'Reza', c: [0, 0], s: 'b' },
    ],
  },
};
