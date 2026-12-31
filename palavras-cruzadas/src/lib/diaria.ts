import type { Diaria } from './armazenamento';
import { ARTEFATO, LINK } from './ambiente';
import { formatarTempo } from './cronometro';
import { numeroDo, type Dia } from './dia';
import { dicasAbertas, type Estado } from './jogo';
import { montarQuadro, type Quadro, type QuadroCru } from './quadro';

const arquivo = import.meta.glob<Pick<QuadroCru, 'grade' | 'pistas'>[]>('../data/diarias.json', { eager: true, import: 'default' });
const crus = Object.values(arquivo)[0] ?? [];
export const TOTAL_DIARIAS = crus.length;
/** Dia da edição nº 1. */
export const PRIMEIRO_DIA: Dia = '2027-01-01';
/** Longe dos ids da lista e dos do duelo: é por ele que o banco acha as palavras. */
const BASE = 2000;

/** Nº da edição, que só cresce. Antes de PRIMEIRO_DIA dá zero ou menos: é a estreia. */
export const edicaoDe = (dia: Dia): number => numeroDo(dia) - numeroDo(PRIMEIRO_DIA) + 1;
/** Posição na lista, dando a volta. A véspera do nº 1 cai na última. */
export const posicaoDe = (edicao: number, total: number): number => (((edicao - 1) % total) + total) % total;
export const nomeDaEdicao = (dia: Dia): string => (edicaoDe(dia) < 1 ? 'edição de estreia' : `nº ${edicaoDe(dia)}`);

export function quadroDoDia(dia: Dia): Quadro {
  const i = posicaoDe(edicaoDe(dia), TOTAL_DIARIAS);
  return { ...montarQuadro({ ...crus[i]!, id: BASE + i + 1, titulo: `Direta do dia, ${nomeDaEdicao(dia).replace(' ', '\u00a0')}`, tema: null, faixa: 6, nivel: 'diaria', tipo: 'direta' }), dia };
}

/** Dias seguidos até hoje (ou até ontem, enquanto dá tempo de jogar a de hoje) e a maior série já feita. */
export function sequencias(feitas: Iterable<Dia>, hoje: Dia): { atual: number; recorde: number } {
  const dias = new Set([...feitas].map(numeroDo));
  const ate = (n: number) => {
    let k = 0;
    while (dias.has(n - k)) k++;
    return k;
  };
  const h = numeroDo(hoje);
  return {
    atual: ate(dias.has(h) ? h : h - 1),
    recorde: Math.max(0, ...[...dias].filter((n) => !dias.has(n + 1)).map(ate)),
  };
}

export const diasSeguidos = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
const vezes = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function ajudaUsada({ v, r, d = 0 }: Pick<Diaria, 'v' | 'r' | 'd'>): string {
  const usos = [v && vezes(v, 'verificação', 'verificações'), r && vezes(r, 'revelação', 'revelações'), d && vezes(d, 'dica', 'dicas')].filter(Boolean);
  return usos.length ? `com ajuda (${usos.join(', ').replace(/, (?=[^,]*$)/, ' e ')})` : 'sem ajuda';
}

/** Dez quadradinhos para a grade toda: os amarelos são a parte das letras que foi revelada. */
export function quadradinhos(q: Quadro, e: Pick<Estado, 'reveladas'>): string {
  const total = q.solucao.filter(Boolean).length;
  const dadas = q.solucao.filter((s, i) => s && e.reveladas[i]).length;
  // Uma letra só já aparece, e uma letra própria também.
  const n = dadas === 0 ? 0 : dadas === total ? 10 : Math.min(9, Math.max(1, Math.round((dadas / total) * 10)));
  return '🟩'.repeat(10 - n) + '🟨'.repeat(n);
}

export const LINK_DIARIA = () => `${LINK()}${ARTEFATO ? '#diaria' : '#/diaria'}`;

export function textoDiaria(q: Quadro, e: Estado, ms: number, sequencia: number, link: string): string {
  const revelouTudo = q.solucao.every((s, i) => !s || e.reveladas[i]);
  return [
    `Entrelinhas: direta do dia, ${nomeDaEdicao(q.dia!)}`,
    `${formatarTempo(ms)}, ${revelouTudo ? 'com a grade revelada' : ajudaUsada({ v: e.verificacoes, r: e.revelacoes, d: dicasAbertas(e) })}`,
    quadradinhos(q, e),
    ...(sequencia > 1 ? [`Sequência: ${diasSeguidos(sequencia)}`] : []),
    link,
  ].join('\n');
}
