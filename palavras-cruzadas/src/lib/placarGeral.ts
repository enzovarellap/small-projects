import { lerId, limparNome, MAX_PESSOAS, placar, type Duelo } from './duelo';

export type Resultado = 'v' | 'd' | 'e';
/** O que fica de um duelo terminado, mesmo depois que ele sai da lista. */
export interface Registro {
  quando: number;
  rivais: { id?: string; nome: string; r: Resultado }[];
}
export type Registros = Record<string, Registro>;

/**
 * null enquanto alguém não terminou. Em grupo, só conta quem levou: o campeão vence cada um dos outros, e entre
 * os outros nada muda. Assim o placar é o mesmo visto dos dois lados. Empate em grupo não diz entre quem foi: não conta.
 */
export function registroDe(d: Duelo, pessoas: number): Registro | null {
  const { campeao } = placar([{ nome: '', marcas: d.marcas }, ...d.rivais], pessoas);
  if (campeao === null || (campeao === 'empate' && pessoas > 2)) return null;
  const vao = campeao === 'empate' || campeao === 0 ? d.rivais : [d.rivais[campeao - 1]!];
  const r: Resultado = campeao === 'empate' ? 'e' : campeao === 0 ? 'v' : 'd';
  return { quando: d.quando, rivais: vao.map(({ id, nome }) => ({ ...(id && { id }), nome, r })) };
}

export function lerRegistro(x: unknown): Registro | null {
  if (!x || typeof x !== 'object') return null;
  const { quando, rivais } = x as Record<string, unknown>;
  if (!Array.isArray(rivais)) return null;
  const lidos = rivais.slice(0, MAX_PESSOAS - 1).flatMap((v: { id?: unknown; nome?: unknown; r?: unknown } | null) => {
    if (v?.r !== 'v' && v?.r !== 'd' && v?.r !== 'e') return [];
    const id = lerId(v.id);
    return [{ ...(id && { id }), nome: limparNome(String(v.nome ?? '')), r: v.r as Resultado }];
  });
  return lidos.length ? { quando: typeof quando === 'number' && Number.isFinite(quando) ? quando : 0, rivais: lidos } : null;
}

export interface Contra {
  nome: string;
  v: number;
  d: number;
  e: number;
}

/**
 * Um placar por rival, do mais recente para o mais antigo. O nome junta duelos soltos; o id, que passa de revanche
 * em revanche, segue a pessoa que trocou de apelido.
 */
export function somar(registros: Registros): Contra[] {
  const chaves = new Map<string, Contra>();
  const ordem = new Set<Contra>();
  for (const { rivais } of Object.values(registros).sort((a, b) => a.quando - b.quando)) {
    // Dois rivais com o mesmo apelido no mesmo duelo são duas pessoas.
    const usados = new Set<Contra>();
    for (const { id, nome, r } of rivais) {
      const minhas = [id && `#${id}`, nome].filter(Boolean) as string[];
      const c = minhas.map((k) => chaves.get(k)).find((x) => x && !usados.has(x)) ?? { nome, v: 0, d: 0, e: 0 };
      minhas.forEach((k) => chaves.set(k, c));
      c.nome = nome || c.nome;
      c[r]++;
      usados.add(c);
      ordem.delete(c);
      ordem.add(c);
    }
  }
  return [...ordem].reverse();
}
