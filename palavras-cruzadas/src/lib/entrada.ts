import { normalizar } from './normalizar';

/** Caractere que sempre fica no campo, para o backspace ter o que apagar. */
export const SENTINELA = ' ';

export interface AlvoEntrada {
  digitar(texto: string): void;
  apagar(): void;
  retificar(manter: number, texto: string): void;
  espaco(): void;
}

/**
 * Traduz o conteúdo do <input> nativo em jogadas.
 *
 * O Gboard reescreve o texto em composição a cada tecla ("c", "ca", "cas"...), então
 * comparar o valor atual com o que já foi consumido é o único jeito confiável de não
 * duplicar nem perder letra. Vale também para colagem, swipe e corretor.
 */
export class LeitorDeEntrada {
  private consumido = '';
  private espacos = 0;
  /** Composição descartada à força: alguns teclados ainda a reenviam com a tecla seguinte. */
  private fantasma = '';
  private readonly alvo: AlvoEntrada;

  constructor(alvo: AlvoEntrada) {
    this.alvo = alvo;
  }

  processar(valor: string, compondo = false): void {
    const temSentinela = valor.startsWith(SENTINELA);
    const corpo = temSentinela ? valor.slice(SENTINELA.length) : valor;
    const antes = this.consumido;
    const agora = normalizar(corpo);
    const espacos = corpo.split(/\s/).length - 1;
    const fantasma = this.fantasma;
    if (corpo || !temSentinela) this.fantasma = '';
    this.consumido = agora;

    if (agora === antes) {
      if (!temSentinela && !agora && !corpo) this.alvo.apagar();
      else if (espacos > this.espacos) this.alvo.espaco();
    } else if (agora.startsWith(antes)) {
      const reenviado =
        compondo && !antes && fantasma && agora.startsWith(fantasma) && agora.length === fantasma.length + 1;
      this.alvo.digitar(agora.slice(reenviado ? fantasma.length : antes.length));
    } else if (antes.startsWith(agora)) {
      for (let i = agora.length; i < antes.length; i++) this.alvo.apagar();
    } else {
      let comum = 0;
      while (agora[comum] === antes[comum]) comum++;
      this.alvo.retificar(comum, agora.slice(comum));
    }
    this.espacos = espacos;
  }

  /** Chamar sempre que o campo voltar a conter só a sentinela. */
  zerar(interrompeuComposicao = false): void {
    // Um toque zera duas vezes seguidas: a segunda não pode esquecer o que a primeira guardou.
    if (!interrompeuComposicao) this.fantasma = '';
    else if (this.consumido) this.fantasma = this.consumido;
    this.consumido = '';
    this.espacos = 0;
  }
}
