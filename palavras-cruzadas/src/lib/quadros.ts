import { montarQuadro, type Faixa, type Quadro, type QuadroCru } from './quadro';

const arquivos = import.meta.glob<QuadroCru>('../data/puzzles/*.json', { eager: true, import: 'default' });

/** Um arquivo malformado some da lista em vez de derrubar o app. */
export const QUADROS: Quadro[] = Object.entries(arquivos)
  .flatMap(([nome, cru]) => {
    try {
      return [montarQuadro(cru)];
    } catch (erro) {
      console.error(`Quadro ignorado: ${nome}`, erro);
      return [];
    }
  })
  // Por dificuldade: os números mais altos também têm quadros fáceis.
  .sort((a, b) => a.faixa - b.faixa || a.id - b.id);

export const FAIXAS: Record<Faixa, { nome: string; nivel: string; resumo: string }> = {
  1: { nome: 'Aquecimento', nivel: 'Fácil', resumo: 'Para resolver entre um café e outro' },
  2: { nome: 'Clássicas', nivel: 'Médio', resumo: 'Cultura geral com jogo de cintura' },
  3: { nome: 'Cultura Pop & Atualidades', nivel: 'Médio-difícil', resumo: 'Telas, palcos, memes e manchetes' },
  4: { nome: 'Desafio', nivel: 'Difícil', resumo: 'Grades temáticas e pistas maliciosas' },
  5: { nome: 'Mestre', nivel: 'Mestre', resumo: 'Grades enormes, para quem não tem pressa' },
  6: { nome: 'Superdiretas', nivel: 'Superdireta', resumo: 'As pistas moram dentro da grade: siga as setas' },
};
/** Só as faixas que têm quadro. */
export const ORDEM_FAIXAS = ([1, 2, 3, 4, 5, 6] as const).filter((f) => QUADROS.some((q) => q.faixa === f));
