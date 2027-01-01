import { lerId, lerMarcas, limparNome, type Jogador } from './duelo';
import { TOTAL_DIRETAS } from './diretasDuelo';
import { lerPedido } from './revanche';
import { abrirRecados, TEM_RECADOS, type Recado } from './recados';

/**
 * Quem entrou no duelo. Na versão site, fica nos recados (ver recados.ts). No artifact, no banco dele: vale mesmo com as duas pessoas nunca online juntas.
 * Escreve quem é da organização do dono ou Editor convidado. Quem abre por link público, com login, só lê:
 * assim vê os tempos de quem criou e se já apareceu para ele.
 */
interface Snap {
  id: string;
  data(): Record<string, unknown> | undefined;
}
interface Colecao {
  doc(id: string): { set(d: Record<string, unknown>): Promise<void> };
  onSnapshot(ok: (s: { docs: Snap[] }) => void, erro: (e: unknown) => void): () => void;
}
interface Claude {
  use(nome: 'db'): Promise<{ collection(caminho: string): Colecao } | null>;
}

export interface NoMural extends Jogador {
  id: string;
  /** Ids de quem esta pessoa já vê no placar dela. */
  viu: string[];
  /** Direta em jogo agora, ou -1. */
  rodada: number;
  /** Código da revanche em que a pessoa está, e se já joga lá. */
  revanche?: string;
  comecou?: boolean;
  /** Código do duelo de que este é a revanche. */
  de?: string;
}

function lerPessoa(codigo: string, id: string, x: Record<string, unknown>, rodadas: number): NoMural[] {
  const [revanche, de] = [x.revanche, x.de].map((c) => lerPedido(c, codigo, TOTAL_DIRETAS));
  return id ? [{
    id, nome: limparNome(typeof x.nome === 'string' ? x.nome : ''), marcas: lerMarcas(x.marcas, rodadas),
    viu: Array.isArray(x.viu) ? x.viu.map(lerId).filter(Boolean) : [],
    rodada: typeof x.rodada === 'number' && x.rodada >= 0 && x.rodada < rodadas ? Math.floor(x.rodada) : -1,
    ...(revanche && { revanche, comecou: x.comecou === true }), ...(de && { de }),
  }] : [];
}

/** O que entra no placar. A chave só vale neste duelo: cada um tem a sua. */
export const rivalDe = ({ id, nome, marcas, chave }: NoMural): Jogador => ({ id, nome, marcas, ...(chave && { chave }) });

/**
 * O id é público, e quem souber o código do duelo pode escrever um recado com ele. Por isso o id fica com a primeira
 * chave vista, guardada com o duelo (`donos`), e recado de outra chave com esse id é ignorado.
 * Não protege o primeiro contato: se o falso chegar antes do verdadeiro, é o verdadeiro que fica de fora, e os tempos
 * dele só entram pelo link da mensagem.
 */
function semImpostor(gente: (NoMural & { chave: string })[], donos: Map<string, string>): NoMural[] {
  const dono = new Map(donos);
  return gente.filter(({ id, chave }) => {
    if (!dono.has(id)) dono.set(id, chave);
    return dono.get(id) === chave;
  });
}

/** `donos`: a chave já conhecida de cada id deste duelo. No artifact quem confere é o banco. */
export function abrirMural(
  codigo: string, rodadas: number, aoLer: (gente: NoMural[]) => void, aoGravar: (deu: boolean) => void, donos: () => Map<string, string>,
) {
  if (TEM_RECADOS) {
    const ler = (todos: Recado[]) => todos.flatMap(({ chave, dados }) => lerPessoa(codigo, lerId(dados.id), dados, rodadas).map((p) => ({ ...p, chave })));
    const r = abrirRecados(codigo, (todos) => aoLer(semImpostor(ler(todos), donos())), () => aoGravar(true));
    return { contar: (eu: NoMural) => r.contar({ ...eu }), sair: r.sair };
  }
  let col: Colecao | null = null;
  let parar: (() => void) | null = null;
  let saiu = false;
  let podeGravar = true;
  let gravando = false;
  let meu: NoMural | null = null;
  let gravado = '';
  let espera = 0;

  const gravar = async () => {
    if (!col || !meu || gravando || !podeGravar) return;
    const { id, ...dados } = meu;
    const texto = JSON.stringify(meu);
    if (texto === gravado) return;
    gravando = true;
    try {
      await col.doc(id).set(dados);
      gravado = texto;
      if (!saiu) aoGravar(true);
    } catch (e) {
      const { code } = (e ?? {}) as { code?: string };
      if (code === 'unavailable' || code === 'resource_exhausted') espera = window.setTimeout(() => void gravar(), 10_000);
      else {
        podeGravar = false;
        if (!saiu) aoGravar(false);
      }
      gravando = false;
      return;
    }
    gravando = false;
    void gravar(); // o que mudou enquanto gravava
  };

  void (async () => {
    try {
      const claude = (globalThis as { claude?: Claude }).claude;
      const db = await claude?.use?.('db');
      if (!db || saiu) return;
      col = db.collection(`duelos/${codigo}/gente`);
      parar = col.onSnapshot(({ docs }) => {
        if (saiu) return;
        aoLer(docs.flatMap((d) => lerPessoa(codigo, lerId(d.id), d.data() ?? {}, rodadas)));
      }, () => {});
      void gravar();
    } catch {
      /* sem banco nesta visita: vale a resposta por mensagem */
    }
  })();

  return {
    contar(eu: NoMural) {
      meu = eu;
      void gravar();
    },
    sair() {
      saiu = true;
      clearTimeout(espera);
      parar?.();
    },
  };
}
