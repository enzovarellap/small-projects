import { lerCodigo, letras, montarCodigo, sortearDiretas, temaDoDuelo, terminou, type Duelo, type Regras } from './duelo';

/** O que cada pessoa conta, no recado do duelo que acabou, sobre a revanche em que está. */
export interface Pedido {
  codigo: string;
  /** Já abriu uma direta de lá: esse jogo não pode ser trocado por outro. */
  comecou: boolean;
}

export const comecou = (d: Pick<Duelo, 'inicio' | 'marcas'>) => d.inicio !== null || d.marcas.some((m) => m !== null);

/** Perdeu para o pedido de outra pessoa antes de alguém jogar aqui: só aponta para o que ficou valendo. */
export const trocado = (d: Duelo) => !!d.revanche && !comecou(d);

const iguais = (a: Regras, b: Regras) =>
  a.nivel === b.nivel && a.pessoas === b.pessoas && a.dica === b.dica && a.banco === b.banco && a.diretas.length === b.diretas.length;

/** Código vindo de fora. Só vale outro duelo que exista aqui e com as mesmas regras de `codigo`. */
export function lerPedido(x: unknown, codigo: string, total: number): string | undefined {
  if (typeof x !== 'string' || x === codigo) return undefined;
  const [a, b] = [lerCodigo(x, total), lerCodigo(codigo, total)];
  return a && b && iguais(a, b) ? x : undefined;
}

/**
 * Código da revanche. O acaso sai do código do duelo que acabou: dois aparelhos com o mesmo histórico chegam
 * ao mesmo duelo, até sem conexão. Com históricos diferentes, quem resolve é `escolher`.
 * O código da primeira versão só tem as diretas, igual para muita gente: `quem` separa uma dupla da outra.
 */
export function criarRevanche(codigo: string, temas: readonly (string | null)[], jogados: string[], quem: string[] = []): string {
  const { diretas, ...regras } = lerCodigo(codigo, temas.length)!;
  let h = 2166136261;
  for (const c of /^\d/.test(codigo) ? codigo + [...quem].sort().join('') : codigo) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const sorte = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const novas = sortearDiretas(temas, { nivel: regras.nivel, quantas: diretas.length, tema: temaDoDuelo(diretas, temas) }, jogados, sorte);
  for (;;) {
    const novo = montarCodigo({ ...regras, diretas: novas }, letras(3, sorte));
    if (novo !== codigo && !jogados.includes(novo)) return novo;
  }
}

/** Todo mundo com os mesmos pedidos escolhe o mesmo: um que já começou vale mais; depois, o menor código. */
export function escolher(pedidos: Pedido[]): string | null {
  const comecados = pedidos.filter((p) => p.comecou);
  return (comecados.length ? comecados : pedidos).map((p) => p.codigo).sort()[0] ?? null;
}

/** Pedidos de quem estava no duelo; recado de estranho não conta. */
export const pedidosDe = (d: Duelo, gente: { id: string; revanche?: string; comecou?: boolean }[]): Pedido[] =>
  gente.flatMap((g) => (g.revanche && g.id !== d.id && d.rivais.some((r) => r.id === g.id) ? [{ codigo: g.revanche, comecou: !!g.comecou }] : []));

/** `aqui` é null quando não estou de verdade no duelo aberto. Devolve o duelo que vale, se for outro. */
export function outroVale(codigo: string, aqui: { comecou: boolean } | null, meu: Pedido | null, deles: Pedido[]): string | null {
  const vale = escolher([...(aqui ? [{ codigo, ...aqui }] : []), ...(meu ? [meu] : []), ...deles]);
  return vale === codigo ? null : vale;
}

/** Convite de quem já jogou comigo: sigo com o mesmo id, senão a revanche aberta pelo link me contaria como outra pessoa. */
export const meuIdCom = (jogadores: { id?: string }[], guardados: [string, Duelo][]): string | undefined =>
  guardados.find(([, d]) => d.rivais.some((r) => r.id && jogadores.some((j) => j.id === r.id)))?.[1].id;

/** O duelo que acabou, de onde este saiu: `de` só vale se eu o joguei com quem está dizendo isso. */
export function origemDe(gente: { id: string; de?: string }[], guardados: [string, Duelo][]): string | null {
  for (const g of gente) {
    const o = g.de && guardados.find(([c]) => c === g.de)?.[1];
    if (o && terminou(o.marcas) && (o.id === g.id || o.rivais.some((r) => r.id === g.id))) return g.de!;
  }
  return null;
}
