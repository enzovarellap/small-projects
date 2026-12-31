import { juntarDuelo, lerDuelo } from './duelo';

/**
 * Armazenamento do artifact: responde na hora pela memória/localStorage e espelha tudo no banco
 * do artifact, na área privada de quem joga. Sem banco (ou sem login), segue só local.
 */
interface Snap {
  id: string;
  data(): Record<string, unknown> | undefined;
}
interface Consulta {
  docs: Snap[];
  metadata: { fromCache: boolean };
}
interface Colecao {
  doc(id: string): { set(d: Record<string, unknown>): Promise<void> };
  onSnapshot(ok: (s: Consulta) => void, erro: (e: unknown) => void): () => void;
}
interface Claude {
  use(nome: 'db'): Promise<{ collection(caminho: string): Colecao } | null>;
  use(nome: 'user'): Promise<{ id(): Promise<string | null> } | null>;
}

const PREFIXO = 'entrelinhas:v1:';
const CARIMBOS = 'entrelinhas:carimbos';
const PAUSA = 1500;
const PAUSA_TEMPO = 60_000;

const memoria = new Map<string, string>();
const lerLocal = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const gravarLocal = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
    return true;
  } catch {
    return false;
  }
};
const json = (s: string | null | undefined): Record<string, unknown> => {
  try {
    const x: unknown = JSON.parse(s ?? '');
    return x && typeof x === 'object' ? (x as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/** Quando cada chave mudou pela última vez, para decidir quem é mais novo. */
const carimbos = json(lerLocal(CARIMBOS)) as Record<string, number>;
const sujas = new Map<string, number>(); // chave -> prazo para subir
let colecao: Colecao | null = null;
let relogio = 0;
let subindo = false;

const sincroniza = (k: string) => /^entrelinhas:v1:(quadro:\d+|diaria:\d|diarias|recordes|ultimo|duelos|placar|nome)$/.test(k);
const idDoc = (k: string) => k.slice(PREFIXO.length).replace(':', '-');
const chaveDe = (id: string) => PREFIXO + id.replace('-', ':');

function guardar(k: string, v: string, quando: number) {
  memoria.set(k, v);
  carimbos[k] = quando;
  gravarLocal(k, v);
  gravarLocal(CARIMBOS, JSON.stringify(carimbos));
}

function agendar() {
  clearTimeout(relogio);
  if (!colecao || !sujas.size) return;
  relogio = window.setTimeout(() => void subir(false), Math.max(0, Math.min(...sujas.values()) - Date.now()));
}

async function subir(tudo: boolean) {
  if (!colecao || subindo) return;
  subindo = true;
  for (const [k, prazo] of [...sujas]) {
    if (!tudo && prazo > Date.now()) continue;
    sujas.delete(k);
    try {
      await colecao.doc(idDoc(k)).set({ v: memoria.get(k) ?? '', t: carimbos[k] ?? 0 });
    } catch (e) {
      const { code } = (e ?? {}) as { code?: string };
      if (code === 'unavailable' || code === 'resource_exhausted') {
        if (!sujas.has(k)) sujas.set(k, Date.now() + 15_000);
      } else {
        colecao = null; // sem permissão de escrita nesta visita: o jogo segue local
        break;
      }
    }
  }
  subindo = false;
  agendar();
}

/** Só o tempo mudou? Então não vale uma escrita a cada poucos segundos. */
const semTempo = (v: string | undefined) => JSON.stringify({ ...json(v), ms: 0 });

export const nuvem = {
  getItem(k: string): string | null {
    return memoria.get(k) ?? lerLocal(k);
  },
  setItem(k: string, v: string): void {
    if (!sincroniza(k)) {
      memoria.set(k, v);
      if (!gravarLocal(k, v) && !colecao) throw new Error('sem armazenamento');
      return;
    }
    const antes = nuvem.getItem(k) ?? undefined;
    if (antes === v) return;
    guardar(k, v, Date.now());
    const prazo = Date.now() + (/quadro:|diaria:/.test(k) && semTempo(antes) === semTempo(v) ? PAUSA_TEMPO : PAUSA);
    sujas.set(k, Math.min(prazo, sujas.get(k) ?? Infinity));
    agendar();
  },
  removeItem(k: string): void {
    memoria.delete(k);
    try {
      localStorage.removeItem(k);
    } catch {
      /* bloqueado */
    }
  },
};

function receber(docs: Snap[]) {
  const vistas = new Set<string>();
  for (const d of docs) {
    const k = chaveDe(d.id);
    const { v, t } = d.data() ?? {};
    if (!sincroniza(k) || typeof v !== 'string' || typeof t !== 'number') continue;
    vistas.add(k);
    const local = nuvem.getItem(k);
    const meu = local === null ? -1 : (carimbos[k] ?? 0);
    if (/recordes$|duelos$|placar$|diarias$/.test(k) && local !== null && local !== v) {
      // Dois aparelhos podem ter concluído quadros diferentes: junta os dois.
      const [velho, novo] = t > meu ? [local, v] : [v, local];
      const junto = { ...json(velho), ...json(novo) };
      // O mesmo duelo dos dois lados: o que acabou de abrir aqui não pode apagar os tempos do banco.
      if (/duelos$/.test(k))
        for (const c of Object.keys(junto)) {
          const [la, aqui] = [lerDuelo(json(v)[c]), lerDuelo(json(local)[c])];
          if (la && aqui) junto[c] = juntarDuelo(la, aqui);
        }
      guardar(k, JSON.stringify(junto), Date.now());
      sujas.set(k, Date.now());
    } else if (t > meu) {
      guardar(k, v, t);
      sujas.delete(k);
    } else if (t < meu) sujas.set(k, Date.now());
  }
  // Jogado aqui antes de o banco responder.
  for (const k of Object.keys(carimbos)) if (sincroniza(k) && !vistas.has(k) && nuvem.getItem(k)) {
    memoria.set(k, nuvem.getItem(k)!);
    sujas.set(k, Date.now());
  }
  for (const k of sujas.keys()) memoria.set(k, nuvem.getItem(k) ?? '');
}

const ouvintes = new Set<() => void>();
let versao = 0;
export const assinarNuvem = (f: () => void) => {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
};
export const versaoNuvem = () => versao;

/** Resolve quando o progresso remoto chegou, ou quando se sabe que não virá. */
export async function conectarNuvem(): Promise<void> {
  const claude = (globalThis as { claude?: Claude }).claude;
  if (!claude?.use) return;
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    const id = await user?.id();
    if (!db || !id) return;
    const col = db.collection(`data/users/${id}`);
    await new Promise<void>((fim) => {
      let parar: (() => void) | null = null;
      let acabou = false;
      const terminar = () => {
        acabou = true;
        parar?.();
        fim();
      };
      parar = col.onSnapshot((s) => {
        // Cópia de cache pode estar velha: espera a resposta definitiva do banco.
        if (acabou || s.metadata.fromCache) return;
        receber(s.docs);
        colecao = col;
        terminar();
      }, terminar);
      if (acabou) parar();
    });
    versao++;
    ouvintes.forEach((f) => f());
    agendar();
  } catch (e) {
    console.warn('Banco do artifact indisponível', e);
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.hidden && void subir(true));
  addEventListener('pagehide', () => void subir(true));
}
