import { lerId, lerMarcas, limparNome, type Jogador } from './duelo';

/**
 * Placar ao vivo entre quem está com o mesmo duelo aberto agora. Só conecta quem o Claude admite
 * (gente da organização do dono ou convidada por e-mail); para os outros o duelo segue pelo link.
 */
interface Pessoa {
  peer: string;
  isMe: boolean;
  sameTab: boolean;
  kind: string;
  presence: Readonly<Record<string, unknown>>;
}
interface Sala {
  presence(p: Record<string, unknown>): Promise<void>;
  onPeers(f: (m: { peers: readonly Pessoa[] }) => void, erro?: (e: unknown) => void): () => void;
  leave(): Promise<void>;
}
interface Claude {
  use(nome: 'room'): Promise<{ join(nome: string): Promise<Sala> } | null>;
}

export interface AoVivo extends Jogador {
  aceito: boolean;
  /** Direta em jogo agora, ou -1, e quanto dela já está preenchido. */
  rodada: number;
  porcento: number;
}

export interface Presentes {
  /** false enquanto conecta e para quem não pode entrar na sala. */
  ligada: boolean;
  gente: AoVivo[];
  /** A própria conta com o duelo aberto em outro lugar: não conta como rival. */
  outraAba: boolean;
}
export const NINGUEM: Presentes = { ligada: false, gente: [], outraAba: false };

const inteiro = (x: unknown, max: number) => (typeof x === 'number' && x >= 0 && x <= max ? Math.floor(x) : -1);
/** Falhas que passam sozinhas; as outras valem até a página recarregar. */
const passageira = (e: unknown) => ['upstream_error', 'limit_reached', undefined].includes((e as { code?: string } | null)?.code);
const TENTATIVAS = 6;

export function entrarNaSala(codigo: string, rodadas: number, aoMudar: (p: Presentes) => void) {
  let sala: Sala | null = null;
  let saiu = false;
  let parar: (() => void) | null = null;
  let espera = 0;
  let tentativas = 0;
  let meu: Record<string, unknown> | null = null;
  const enviar = () => void (meu && sala?.presence(meu).catch(() => {}));
  const caiu = (e: unknown) => {
    parar?.();
    parar = null;
    sala = null;
    if (saiu) return;
    aoMudar(NINGUEM);
    if (passageira(e) && ++tentativas < TENTATIVAS) espera = window.setTimeout(() => void conectar(), 2000 * tentativas);
  };
  const conectar = async () => {
    try {
      const claude = (globalThis as { claude?: Claude }).claude;
      const s = await (await claude?.use?.('room'))?.join(`duelo-${codigo}`);
      if (!s) return;
      if (saiu) return void s.leave().catch(() => {});
      sala = s;
      parar = s.onPeers(({ peers }) => {
        tentativas = 0;
        const pessoas = peers.filter((p) => p.kind === 'viewer');
        aoMudar({
          ligada: true,
          outraAba: pessoas.some((p) => p.isMe && !p.sameTab),
          gente: pessoas.filter((p) => !p.isMe && 'marcas' in p.presence).map(({ presence: p }) => ({
            id: lerId(p.id),
            nome: limparNome(String(p.nome ?? '')),
            marcas: lerMarcas(p.marcas, rodadas),
            aceito: p.aceito === true,
            rodada: inteiro(p.rodada, 9),
            porcento: Math.max(0, inteiro(p.porcento, 100)),
          })),
        });
      }, caiu);
      enviar();
    } catch (e) {
      caiu(e);
    }
  };
  void conectar();
  return {
    contar(eu: AoVivo) {
      meu = { ...eu };
      enviar();
    },
    sair() {
      saiu = true;
      clearTimeout(espera);
      parar?.();
      void sala?.leave().catch(() => {});
    },
  };
}
