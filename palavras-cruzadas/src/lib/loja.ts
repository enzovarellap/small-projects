import type { Armazenamento } from './armazenamento';
import { Cronometro } from './cronometro';
import { estadoInicial, reduzir, type Acao, type Estado } from './jogo';
import type { Quadro } from './quadro';

/**
 * Estado de uma partida fora do React: o teclado dispara eventos mais rápido do que
 * a tela renderiza, e cada letra precisa enxergar o resultado da anterior.
 */
export class Partida {
  estado: Estado;
  readonly quadro: Quadro;
  readonly cronometro: Cronometro;
  private readonly solo: boolean;
  private readonly dep: Armazenamento;
  protected readonly ouvintes = new Set<() => void>();

  /** No duelo o cronômetro vem de fora e a conclusão não conta como recorde. */
  constructor(quadro: Quadro, dep: Armazenamento, duelo?: Cronometro) {
    this.quadro = quadro;
    this.dep = dep;
    const salvo = dep.lerQuadro(quadro);
    this.estado = salvo?.estado ?? estadoInicial(quadro);
    // Direta de duelo já resolvida: vale o tempo em que ela fechou, não o relógio de agora.
    this.cronometro = (salvo?.estado.concluido ? undefined : duelo) ?? new Cronometro(salvo?.ms ?? 0);
    this.solo = !duelo;
  }

  jogar = (acao: Acao): void => {
    const antes = this.estado;
    this.estado = reduzir(this.quadro, antes, acao);
    if (this.estado === antes) return;
    if (acao.tipo === 'recomecar') this.cronometro.zerar();
    if (this.estado.concluido && !antes.concluido) {
      this.cronometro.rodar(false);
      if (this.solo) this.dep.registrarConclusao(this.quadro, this.estado, this.cronometro.ms);
    }
    this.salvar();
    this.ouvintes.forEach((f) => f());
  };

  salvar = (): void => {
    this.dep.salvarQuadro(this.quadro, this.estado, this.cronometro.ms);
  };

  assinar = (f: () => void): (() => void) => {
    this.ouvintes.add(f);
    return () => this.ouvintes.delete(f);
  };

  ler = (): Estado => this.estado;
}
