import { formatarTempo } from './cronometro';

/** Fácil: a primeira letra de cada palavra já vem. Difícil: grades maiores e pistas mais duras. */
export type Nivel = 'f' | 'm' | 'd';
export const NIVEIS: Record<Nivel, string> = { f: 'Fácil', m: 'Médio', d: 'Difícil' };
export const MAX_DIRETAS = 5;
export const MAX_PESSOAS = 6;
/** Em duelos.json, as diretas sem tema depois desta são as do nível difícil. */
export const FIM_NORMAIS = 30;

export interface Regras {
  diretas: number[];
  nivel: Nivel;
  pessoas: number;
  /** Segundos que cada letra revelada soma no relógio; 0 = duelo sem dicas. */
  dica: number;
  /** Com banco de palavras. */
  banco: boolean;
}

/** Tempo de uma direta em ms; 'x' = desistiu; null = ainda não jogou. */
export type Marca = number | 'x' | null;

export interface Jogador {
  /** Distingue dois apelidos iguais. Vazio só em link antigo. */
  id?: string;
  nome: string;
  marcas: Marca[];
  /** Com que chave assina os recados deste duelo: ver mural.ts. */
  chave?: string;
}

/** O que este aparelho sabe de um duelo. */
export interface Duelo {
  /** Quando foi aberto aqui pela última vez. */
  quando: number;
  marcas: Marca[];
  /** Início (relógio de parede) da direta em jogo: sair da tela não para o tempo. */
  inicio: number | null;
  rivais: Jogador[];
  /** Quem sou eu neste duelo. */
  id: string;
  /** Criei ou aceitei. */
  aceito: boolean;
  criador: boolean;
  /** Já mandei minha resposta por mensagem. */
  avisou?: boolean;
  /** Código da revanche em que estou depois deste duelo. */
  revanche?: string;
  /** Este duelo é a revanche daquele. */
  de?: string;
}

export const letras = (n: number, sorte: () => number = Math.random) =>
  Array.from({ length: n }, () => String.fromCharCode(97 + Math.floor(sorte() * 26))).join('');

export const semMarcas = (n: number): Marca[] => Array.from({ length: n }, () => null);
export const novoDuelo = (quando: number, rodadas: number, criador: boolean): Duelo => ({
  quando, marcas: semMarcas(rodadas), inicio: null, rivais: [], id: letras(4), aceito: criador, criador,
});

/** Só letras e números sem acento: é o que passa no link. */
export const limparNome = (s: string) =>
  s.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').slice(0, 12).toLowerCase();
export const mostrarNome = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : 'Rival');

/** Custos possíveis de uma letra revelada, em segundos. */
export const DICAS = [0, 10, 20, 30];
/**
 * "m3010203gabc": nível, pessoas, dois dígitos por direta, uma letra para as ajudas (dica e banco) e
 * três que separam duelos com as mesmas diretas. Sem a letra das ajudas: link de antes delas.
 */
export const montarCodigo = ({ diretas, nivel, pessoas, dica, banco }: Regras, marca = letras(3)) =>
  `${nivel}${pessoas}${diretas.map((n) => String(n).padStart(2, '0')).join('')}${'abcdefgh'[Math.max(0, DICAS.indexOf(dica)) + (banco ? 4 : 0)]}${marca}`;

/** null se o código não fala de diretas distintas que existem aqui. Seis dígitos: link da primeira versão. */
export function lerCodigo(codigo: string, total: number): Regras | null {
  const m = /^(?:([fmd])([2-6])((?:\d\d){1,5})([a-h])?[a-z]{3}|(\d{6}))$/.exec(codigo);
  if (!m) return null;
  const diretas = (m[3] ?? m[5])!.match(/\d\d/g)!.map(Number);
  if (new Set(diretas).size !== diretas.length || !diretas.every((n) => n >= 1 && n <= total)) return null;
  const ajudas = m[4] ? m[4].charCodeAt(0) - 97 : 0;
  return { diretas, nivel: (m[1] ?? 'm') as Nivel, pessoas: Number(m[2] ?? 2), dica: DICAS[ajudas % 4]!, banco: ajudas >= 4 };
}

/** Tema comum a todas as diretas de um duelo; null se misturado. */
export function temaDoDuelo(diretas: number[], temas: readonly (string | null)[]): string | null {
  const tema = temas[diretas[0]! - 1] ?? null;
  return diretas.every((d) => (temas[d - 1] ?? null) === tema) ? tema : null;
}

const plural = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;
/** "3 diretas de Futebol, nível médio, 2 pessoas". O tema sai das próprias diretas: o código do link não o leva. */
export function descreverRegras({ diretas, nivel, pessoas }: Regras, temas: readonly (string | null)[]): string {
  const tema = temaDoDuelo(diretas, temas);
  return `${plural(diretas.length, 'direta', 'diretas')}${tema ? ` de ${tema}` : ''}, nível ${NIVEIS[nivel].toLowerCase()}, ${pessoas} pessoas`;
}

/** Só as misturadas têm nível difícil: com tema, ele vira médio. */
export const nivelCom = (tema: string | null, nivel: Nivel): Nivel => (tema && nivel === 'd' ? 'm' : nivel);

/** `temas` tem o tema de cada direta. Sorteia primeiro entre as que saíram menos vezes nos duelos já jogados aqui. */
export function sortearDiretas(temas: readonly (string | null)[], { nivel, quantas, tema = null }: { nivel: Nivel; quantas: number; tema?: string | null }, jogados: string[], sorte: () => number = Math.random): number[] {
  const total = temas.length;
  const usos = new Map<number, number>();
  for (const c of jogados) for (const d of lerCodigo(c, total)?.diretas ?? []) usos.set(d, (usos.get(d) ?? 0) + 1);
  return Array.from({ length: total }, (_, i) => i + 1)
    .filter((d) => (temas[d - 1] ?? null) === tema && (tema !== null || (nivel === 'd' ? d > FIM_NORMAIS : d <= FIM_NORMAIS)))
    .map((d) => ({ d, peso: (usos.get(d) ?? 0) + sorte() * 0.999 }))
    .sort((a, b) => a.peso - b.peso)
    .slice(0, quantas)
    .map((x) => x.d);
}

/** Pega link cortado na hora de copiar; não pretende impedir trapaça. */
function conferencia(s: string): string {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 1296;
  return h.toString(36).padStart(2, '0');
}

const antigo = (codigo: string) => /^\d/.test(codigo);

/** "duelo-m2010203abc" e, para cada pessoa que se conhece, "-ana-kfzq-1k-x-0" (décimos em base 36); no fim, a conferência. */
export function montarConvite(codigo: string, jogadores: Jogador[] = []): string {
  // O link antigo só leva uma pessoa, e só se ela já jogou.
  const vao = antigo(codigo) ? jogadores.slice(0, 1).filter((j) => j.marcas.some((m) => m !== null)) : jogadores;
  if (!vao.length) return `duelo-${codigo}`;
  const corpo = [codigo, ...vao.flatMap((j) => [
    j.nome || '0',
    ...(antigo(codigo) ? [] : [j.id || '0']),
    // Um tempo também pode dar "x" em base 36; o zero à frente desfaz a dúvida.
    ...j.marcas.map((m) => (m === null ? '0' : m === 'x' ? 'x' : Math.max(1, Math.round(m / 100)).toString(36))).map((t, i) => (t === 'x' && j.marcas[i] !== 'x' ? '0x' : t)),
  ])].join('-');
  return `duelo-${corpo}-${conferencia(corpo)}`;
}

export interface Convite {
  codigo: string;
  regras: Regras;
  jogadores: Jogador[];
}

export function lerConvite(texto: string, total: number): Convite | 'incompleto' | null {
  const m = /^#?\/?duelo[-/](.+)$/.exec(texto);
  if (!m) return null;
  const partes = m[1]!.split('-');
  const codigo = partes[0]!;
  const regras = lerCodigo(codigo, total);
  if (!regras) return 'incompleto';
  if (partes.length === 1) return { codigo, regras, jogadores: [] };
  const cabeca = antigo(codigo) ? 1 : 2;
  const passo = cabeca + regras.diretas.length;
  const dados = partes.slice(1, -1);
  if (!dados.length || dados.length % passo || conferencia(partes.slice(0, -1).join('-')) !== partes.at(-1)) return 'incompleto';
  const jogadores: Jogador[] = [];
  for (let i = 0; i < dados.length; i += passo) {
    const tempos = dados.slice(i + cabeca, i + passo);
    if (!tempos.every((t) => /^[0-9a-z]{1,6}$/.test(t))) return 'incompleto';
    const id = cabeca > 1 ? lerId(dados[i + 1]) : '';
    jogadores.push({
      ...(id && { id }), nome: limparNome(dados[i] === '0' ? '' : dados[i]!),
      marcas: tempos.map((t): Marca => (t === 'x' ? 'x' : parseInt(t, 36) * 100 || null)),
    });
  }
  return { codigo, regras, jogadores };
}

/** Acha o convite no meio de uma mensagem colada. */
export const acharConvite = (texto: string): string | null => /duelo-([a-z0-9-]+)/i.exec(texto)?.[1]?.toLowerCase() ?? null;

/** Lê o que veio de fora (banco, outra tela) sem confiar no formato. */
export const lerId = (x: unknown) => (typeof x === 'string' && /^[a-z]{4}$/.test(x) ? x : '');
export function lerMarcas(x: unknown, n: number): Marca[] {
  return semMarcas(n).map((_, i) => {
    const m: unknown = Array.isArray(x) ? x[i] : null;
    return m === 'x' || (typeof m === 'number' && Number.isFinite(m) && m > 0) ? m : null;
  });
}
/** Se as diretas existem aqui, quem usa confere: ver lerPedido. */
const codigoEm = (d: Record<string, unknown>, k: 'revanche' | 'de') => (typeof d[k] === 'string' && lerCodigo(d[k], 99) ? { [k]: d[k] } : {});
export function lerDuelo(x: unknown): Duelo | null {
  if (!x || typeof x !== 'object') return null;
  const d = x as Record<string, unknown>;
  const n = Array.isArray(d.marcas) ? Math.min(MAX_DIRETAS, Math.max(1, d.marcas.length)) : 3;
  return {
    quando: typeof d.quando === 'number' ? d.quando : 0,
    marcas: lerMarcas(d.marcas, n),
    inicio: typeof d.inicio === 'number' ? d.inicio : null,
    rivais: (Array.isArray(d.rivais) ? d.rivais : []).slice(0, MAX_PESSOAS - 1).map((r: { id?: unknown; nome?: unknown; marcas?: unknown; chave?: unknown } | null) => {
      const id = lerId(r?.id);
      const chave = id && typeof r?.chave === 'string' && /^[0-9a-f]{64}$/.test(r.chave) ? r.chave : '';
      return { ...(id && { id }), nome: limparNome(String(r?.nome ?? '')), marcas: lerMarcas(r?.marcas, n), ...(chave && { chave }) };
    }),
    id: lerId(d.id) || letras(4),
    // Duelo da primeira versão não tinha aceite: quem o guardou estava nele.
    aceito: d.aceito !== false,
    criador: d.criador === true,
    ...(d.avisou === true && { avisou: true }),
    ...codigoEm(d, 'revanche'),
    ...codigoEm(d, 'de'),
  };
}

/** Junta o que se soube de um rival; uma marca já feita não volta atrás. Devolve o mesmo objeto se nada mudou ou se não há vaga. */
export function juntarRival(d: Duelo, r: Jogador, pessoas = 2): Duelo {
  if (r.id && r.id === d.id) return d;
  let i = r.id ? d.rivais.findIndex((x) => x.id === r.id) : -1;
  if (i < 0) i = d.rivais.findIndex((x) => x.nome === r.nome && !(x.id && r.id));
  if (i < 0) return d.rivais.length < pessoas - 1 ? { ...d, rivais: [...d.rivais, r] } : d;
  const antes = d.rivais[i]!;
  const marcas = antes.marcas.map((m, k) => m ?? r.marcas[k] ?? null);
  const nome = r.nome || antes.nome;
  if (nome === antes.nome && (antes.id || !r.id) && (antes.chave || !r.chave) && marcas.every((m, k) => m === antes.marcas[k])) return d;
  return { ...d, rivais: d.rivais.map((x, k) => (k === i ? { ...r, ...antes, nome, marcas } : x)) };
}

/** O mesmo duelo guardado em dois lugares: nada do que já foi jogado se perde. */
export function juntarDuelo(guardado: Duelo, daqui: Duelo): Duelo {
  const feitas = (d: Duelo) => d.marcas.filter((m) => m !== null).length;
  const adiante = feitas(daqui) > feitas(guardado) ? daqui : guardado;
  const outro = adiante === guardado ? daqui : guardado;
  const base: Duelo = {
    ...adiante,
    id: guardado.id,
    quando: Math.max(guardado.quando, daqui.quando),
    inicio: adiante.inicio ?? (feitas(outro) === feitas(adiante) ? outro.inicio : null),
    marcas: adiante.marcas.map((m, i) => m ?? outro.marcas[i] ?? null),
    aceito: guardado.aceito || daqui.aceito,
    criador: guardado.criador || daqui.criador,
    ...((guardado.avisou || daqui.avisou) && { avisou: true }),
    ...((daqui.revanche ?? guardado.revanche) && { revanche: daqui.revanche ?? guardado.revanche }),
    ...((guardado.de ?? daqui.de) && { de: guardado.de ?? daqui.de }),
    rivais: adiante.rivais.filter((r) => r.id !== guardado.id),
  };
  return outro.rivais.reduce((d, r) => juntarRival(d, r, MAX_PESSOAS), base);
}

/** Rodada seguinte por jogar, ou -1. */
export const proximaRodada = (marcas: Marca[]) => marcas.findIndex((m) => m === null);
export const terminou = (marcas: Marca[]) => proximaRodada(marcas) < 0;

/** Quem venceu a direta: índice do jogador, 'empate', ou null enquanto falta alguém. */
export function vencedorDa(jogadores: Jogador[], rodada: number, pessoas = 2): number | 'empate' | null {
  const ms = jogadores.map((j) => j.marcas[rodada] ?? null);
  if (ms.length < Math.max(2, pessoas) || ms.some((m) => m === null)) return null;
  const valor = ms.map((m) => (typeof m === 'number' ? Math.round(m / 100) : Infinity));
  const melhor = Math.min(...valor);
  if (melhor === Infinity || valor.filter((v) => v === melhor).length > 1) return 'empate';
  return valor.indexOf(melhor);
}

export interface Placar {
  pontos: number[];
  /** Definido só quando todos terminaram. */
  campeao: number | 'empate' | null;
  /** Vitórias iguais: decidiu a soma dos tempos. */
  noTempo: boolean;
}

/** `pessoas`: enquanto não entrarem todas, ninguém ganha. */
export function placar(jogadores: Jogador[], pessoas = 2): Placar {
  const venc = jogadores[0]!.marcas.map((_, i) => vencedorDa(jogadores, i, pessoas));
  const pontos = jogadores.map((_, j) => venc.filter((v) => v === j).length);
  if (jogadores.length < Math.max(2, pessoas) || !jogadores.every((j) => terminou(j.marcas))) return { pontos, campeao: null, noTempo: false };
  const topo = Math.max(...pontos);
  const lideres = jogadores.flatMap((_, j) => (pontos[j] === topo ? [j] : []));
  if (lideres.length === 1) return { pontos, campeao: lideres[0]!, noTempo: false };
  // Desistência não tem tempo para somar: perde o desempate.
  const soma = lideres.map((j) => jogadores[j]!.marcas.reduce<number>((a, m) => a + (typeof m === 'number' ? Math.round(m / 100) : Infinity), 0));
  const melhor = Math.min(...soma);
  if (melhor === Infinity || soma.filter((s) => s === melhor).length > 1) return { pontos, campeao: 'empate', noTempo: false };
  return { pontos, campeao: lideres[soma.indexOf(melhor)]!, noTempo: true };
}

export const formatarMarca = (m: Marca) => (m === null ? '-' : m === 'x' ? 'desistiu' : formatarTempo(m));
