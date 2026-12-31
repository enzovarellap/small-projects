/** Acumula tempo só enquanto está rodando. O relógio é injetável para teste. */
export class Cronometro {
  private acumulado: number;
  private desde: number | null = null;
  private readonly agora: () => number;

  constructor(inicial = 0, agora: () => number = () => performance.now()) {
    this.acumulado = inicial;
    this.agora = agora;
  }

  get ms(): number {
    return this.acumulado + (this.desde === null ? 0 : this.agora() - this.desde);
  }

  rodar(sim: boolean): void {
    if (sim === (this.desde !== null)) return;
    this.acumulado = this.ms;
    this.desde = sim ? this.agora() : null;
  }

  /** Tempo a mais, como o custo de uma dica. */
  somar(ms: number): void {
    this.acumulado += ms;
  }

  zerar(): void {
    this.acumulado = 0;
    if (this.desde !== null) this.desde = this.agora();
  }
}

export function formatarTempo(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
