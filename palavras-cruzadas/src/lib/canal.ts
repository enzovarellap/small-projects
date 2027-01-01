import { HEX32, LIMITE, RETRATO, tamanhosDe, VIVO } from './cofre';
import type { Cofre, Evento } from './cofre';

/**
 * Canal da direta em dupla: leva mensagens cifradas de um aparelho ao outro por vários relays Nostr.
 * "Vivo" é o recado rápido, que o relay só repassa e pode se perder. "Retrato" é o estado inteiro, que o
 * relay guarda: quem usa o canal pede um retrato a cada mudança, e ele conserta o que os vivos perderam.
 */
const VALIDADE = 7 * 24 * 3600;
const FUTURO = 24 * 3600;
const RITMO = 25_000; // de quanto em quanto tempo confere se a conexão está viva
const PACIENCIA = 5000;
const ABERTURA = 10_000;
const ESPERA_MAX = 30_000;
/** Tempo de pé para esquecer as falhas: há relay que responde e fecha em seguida, sem parar. */
const ESTAVEL = 30_000;
const POR_SEGUNDO = 3;
const ENTRE_RETRATOS = 2000;
const PAUSA = 60_000;
const DESPEDIDA = 3000;
const AUTORES_MAX = 8;
const IDS_MAX = 1000;
/** Conferir assinatura pesa no celular: um relay hostil não pode ocupar o aparelho inteiro. */
const CONFERENCIAS = 60;
/**
 * Mensagens de cada relay esperando para abrir. A sala é pública: de autor desconhecido guarda pouco, o bastante para
 * os 50 retratos do primeiro pedido, e assim uma enxurrada não toma o lugar nem atrasa muito quem já provou ser da sala.
 */
const PENDENTES_MAX = 500;
const ESTRANHOS_MAX = 60;
/** Espaço para o que vai em volta do texto cifrado: id, chave, assinatura e etiquetas. */
const ENVELOPE = 4096;
const TAMANHOS: Record<number, Set<number>> = { [VIVO]: tamanhosDe(VIVO), [RETRATO]: tamanhosDe(RETRATO) };
const SALA = 'dupla';
const VIDA = 'vida';
const LIMITADO = /rate.?limit|too (?:many|fast)|slow down/i;

export type Rede = 'ligando' | 'ligado' | 'caido';
export interface Ouvinte {
  /** Inclui o que a mesma pessoa mandou antes de recarregar ou por outra aba. */
  aoReceber(autor: string, dados: unknown): void;
  aoMudarRede(estado: Rede): void;
}
export interface Canal {
  retrato(dados: object): void;
  vivo(dados: object): void;
  fechar(): void;
}

type Alarme = ReturnType<typeof setTimeout> | undefined;
interface Linha {
  url: string;
  ws: WebSocket | null;
  responde: boolean;
  /** Desde quando responde sem parar. */
  desde: number;
  falhas: number;
  religar: Alarme;
  prazo: Alarme;
  vez: Alarme;
  /** Vivo esperando a vez: só o mais novo, que os outros já estariam velhos. */
  vivo: Evento | null;
  deveRetrato: boolean;
  /** Id do último retrato que o relay aceitou, e do último que ele respondeu, aceitando ou não. */
  aceito: string;
  respondido: string;
  /** Horário dos últimos envios. Continua valendo depois de reconectar. */
  envios: number[];
  proximoRetrato: number;
  semVivosAte: number;
  /** Pedidos da sala ainda sem fim (EOSE), e até quando eles calam os vivos. */
  semFim: number;
  vivosVelhosAte: number;
  pendentes: number;
  segundo: number;
  conferidas: number;
}

/** Relógio que não volta quando a pessoa acerta a hora do aparelho. */
const agora = () => performance.now();
const segundos = () => Math.floor(Date.now() / 1000);

/** `conhecidos`: chaves públicas de quem já esteve na sala, guardadas por quem chama. Têm vaga garantida e são pedidas pelo nome. */
export function abrirCanal(cofre: Cofre, relays: string[], ouvinte: Ouvinte, conhecidos: string[] = []): Canal {
  const linhas = [...new Set(relays)]
    .filter((url) => url.startsWith('wss://'))
    .map((url): Linha => ({
      url, ws: null, responde: false, desde: 0, falhas: 0, religar: undefined, prazo: undefined, vez: undefined, vivo: null,
      deveRetrato: false, aceito: '', respondido: '', envios: [], proximoRetrato: 0, semVivosAte: 0, semFim: 0, vivosVelhosAte: 0, pendentes: 0, segundo: 0, conferidas: 0,
    }));
  const vistos = new Set<string>();
  /** Último número visto de cada autor, por tipo. Além dos conhecidos, só entra quem provou ter o segredo da sala. */
  const autores = new Map<string, Record<number, number>>(
    [...new Set([cofre.pubkey, ...conhecidos.filter((c) => HEX32.test(c))])].slice(0, AUTORES_MAX).map((a) => [a, {}]),
  );
  let rede: Rede | null = null;
  /** Já pediu para fechar, mas o último retrato pode estar saindo. */
  let fechando = false;
  let encerrado = false;
  let despedida: Alarme;
  let entrada = Promise.resolve();
  let saida = Promise.resolve();

  /** Número da última mensagem, que vai dentro da cifra: quem recebe descarta os que não crescem. */
  let numero = 0;
  let horario = 0;
  let pedido: object | undefined;
  let ultimo: object | undefined;
  let meu: Evento | undefined;
  let numeroDoRetrato = 0;
  let alarmeDoRetrato: Alarme;
  let proximoRetrato = 0;
  let emitindo = false;
  /** Reenvios do retrato atual, até um por relay: outra aba com a mesma sala responderia sem fim. */
  let insistiu = 0;

  const proximoNumero = () => (numero = Math.max(Date.now(), numero + 1));
  const lembrar = (id: string) => {
    vistos.add(id);
    if (vistos.size > IDS_MAX) vistos.delete(vistos.values().next().value as string);
  };
  const aberta = (l: Linha) => l.ws?.readyState === WebSocket.OPEN;
  const mandar = (l: Linha, m: unknown[]) => l.ws?.send(JSON.stringify(m));

  const avisar = () => {
    if (fechando) return;
    const nova = linhas.some((l) => l.responde) ? 'ligado' : linhas.every((l) => l.falhas > 0) ? 'caido' : 'ligando';
    if (nova === rede) return;
    rede = nova;
    ouvinte.aoMudarRede(nova);
  };

  /** Manda o que puder agora e marca a vez do resto. O retrato passa na frente. */
  const escoar = (l: Linha) => {
    clearTimeout(l.vez);
    while (aberta(l) && (l.deveRetrato || l.vivo)) {
      const t = agora();
      l.envios = l.envios.filter((e) => t - e < 1000);
      // Na despedida o intervalo do retrato não segura: depois de 3 s não haveria mais como mandar.
      const cedo = fechando ? 0 : l.proximoRetrato - t;
      const vaiRetrato = l.deveRetrato && cedo <= 0;
      const falta = l.envios.length >= POR_SEGUNDO ? l.envios[0]! + 1000 - t : vaiRetrato || l.vivo ? 0 : cedo;
      if (falta > 0) {
        l.vez = setTimeout(() => escoar(l), Math.ceil(falta));
        return;
      }
      mandar(l, ['EVENT', vaiRetrato ? meu : l.vivo]);
      l.envios.push(t);
      if (vaiRetrato) {
        l.deveRetrato = false;
        l.proximoRetrato = t + ENTRE_RETRATOS;
      } else l.vivo = null;
    }
  };

  const encerrar = () => {
    encerrado = true;
    clearTimeout(despedida);
    clearTimeout(alarmeDoRetrato);
    linhas.forEach(soltar);
  };
  const talvezEncerrar = () => {
    if (!fechando || pedido || emitindo) return;
    if (!meu || linhas.every((l) => !l.ws || l.respondido === meu?.id)) encerrar();
  };

  const emitir = async () => {
    alarmeDoRetrato = undefined;
    emitindo = true;
    ultimo = pedido;
    pedido = undefined;
    numeroDoRetrato = proximoNumero();
    // Só falha se passar do limite de tamanho: não há o que mandar, e o próximo pedido tenta de novo.
    const content = await cofre.cifrar(RETRATO, { n: numeroDoRetrato, d: ultimo }).catch(() => null);
    emitindo = false;
    if (encerrado) return;
    proximoRetrato = agora() + ENTRE_RETRATOS;
    if (content === null) ultimo = undefined;
    else {
      // O relay só troca o retrato por outro de horário maior.
      horario = Math.max(segundos(), horario + 1);
      meu = cofre.assinar(RETRATO, content, horario, [['expiration', String(horario + VALIDADE)]]);
      lembrar(meu.id);
      for (const l of linhas) {
        l.deveRetrato = true;
        escoar(l);
      }
    }
    agendar();
    talvezEncerrar();
  };
  const agendar = () => {
    if (!pedido || emitindo || alarmeDoRetrato !== undefined) return;
    alarmeDoRetrato = setTimeout(() => void emitir(), Math.max(0, Math.ceil(proximoRetrato - agora())));
  };

  /** Um retrato meu, de antes de recarregar ou de outra aba. Se passa na frente do atual, manda o atual de novo. */
  const acertarRelogio = (e: Evento, n: number, d: unknown) => {
    numero = Math.max(numero, n);
    horario = Math.max(horario, e.created_at);
    if (!ultimo || pedido || insistiu >= linhas.length) return;
    if (n < numeroDoRetrato && e.created_at < (meu?.created_at ?? Infinity)) return;
    if (JSON.stringify(d) === JSON.stringify(ultimo)) return;
    insistiu++;
    pedido = ultimo;
    agendar();
  };

  /**
   * Abre antes de conferir a assinatura: a sala é pública, e um estranho pode assinar o que quiser. Só quem tem o
   * segredo gasta a conta de assinaturas. O id só entra na memória depois de provado: um falso não bloqueia o verdadeiro.
   */
  const abrir = async (l: Linha, e: Evento) => {
    if (vistos.has(e.id)) return; // outro relay entregou enquanto este esperava
    const corpo = await cofre.decifrar(e.pubkey, e.kind, e.content);
    if (encerrado) return;
    const { n, d } = (corpo ?? {}) as { n?: unknown; d?: unknown };
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n <= 0 || d === undefined) return;
    const s = Math.floor(agora() / 1000);
    if (l.segundo !== s) [l.segundo, l.conferidas] = [s, 0];
    if (++l.conferidas > CONFERENCIAS || !cofre.conferir(e)) return;
    lembrar(e.id);
    if (e.pubkey === cofre.pubkey && e.kind === RETRATO) acertarRelogio(e, n, d);
    const numeros = autores.get(e.pubkey) ?? {};
    if (n <= (numeros[e.kind] ?? 0) || (!autores.has(e.pubkey) && autores.size >= AUTORES_MAX)) return;
    numeros[e.kind] = n;
    autores.set(e.pubkey, numeros);
    if (fechando) return;
    try {
      ouvinte.aoReceber(e.pubkey, d);
    } catch {
      /* erro de quem ouve: não pode calar as próximas mensagens */
    }
  };

  /** O que dá para recusar sem abrir. */
  const receber = (l: Linha, e: Evento) => {
    if (!TAMANHOS[e.kind]?.has(e.content.length) || vistos.has(e.id)) return;
    // Antes do EOSE é coisa guardada: mostraria na grade quem já saiu. O que se perder aqui vem no retrato.
    if (e.kind === VIVO && agora() < l.vivosVelhosAte) return;
    if (e.tags.find((t) => t[0] === 'd')?.[1] !== cofre.sala) return;
    // O meu vale mesmo "no futuro": é o relógio deste aparelho que ficou para trás.
    if (e.pubkey !== cofre.pubkey && e.created_at > segundos() + FUTURO) return;
    if (!autores.has(e.pubkey) && autores.size >= AUTORES_MAX) return;
    if (l.pendentes >= (autores.has(e.pubkey) ? PENDENTES_MAX : ESTRANHOS_MAX)) return;
    l.pendentes++;
    const fim = () => void l.pendentes--;
    entrada = entrada.then(() => abrir(l, e)).then(fim, fim); // uma falha não pode calar as próximas
  };

  const esperarResposta = (l: Linha, ms: number) => {
    clearTimeout(l.prazo);
    l.prazo = setTimeout(() => cair(l), ms);
  };
  const pedir = (l: Linha) => {
    const sala = { '#d': [cofre.sala] };
    // Alguns relays guardam os vivos, que deveriam só repassar: limit 0 pede só os novos. O terceiro filtro acha os retratos de quem importa mesmo que estranhos encham a sala além do limite do segundo.
    mandar(l, [
      'REQ',
      SALA,
      { kinds: [VIVO], ...sala, limit: 0 },
      { kinds: [RETRATO], ...sala, limit: 50 },
      { kinds: [RETRATO], ...sala, authors: [...autores.keys()] },
    ]);
    // Cada pedido tem o seu EOSE. O prazo é para o relay que nunca o manda.
    l.semFim = agora() < l.vivosVelhosAte ? l.semFim + 1 : 1;
    l.vivosVelhosAte = agora() + PACIENCIA;
    esperarResposta(l, PACIENCIA);
  };
  /** Pergunta que nunca traz nada: só confere se o relay responde, sem baixar os retratos de novo. */
  const sondar = (l: Linha) => {
    mandar(l, ['REQ', VIDA, { kinds: [RETRATO], '#d': [cofre.sala], since: segundos() + 365 * 24 * 3600, limit: 1 }]);
    esperarResposta(l, PACIENCIA);
  };
  const respondeu = (l: Linha) => {
    clearTimeout(l.prazo);
    if (!l.responde) l.desde = agora();
    l.responde = true;
    avisar();
  };
  const falhou = (l: Linha) => {
    l.falhas = l.responde && agora() - l.desde >= ESTAVEL ? 1 : l.falhas + 1;
    l.responde = false;
  };
  const pausarVivos = (l: Linha, motivo: unknown) => {
    if (!LIMITADO.test(String(motivo))) return;
    l.semVivosAte = agora() + PAUSA;
    l.vivo = null;
  };

  const tratar = (l: Linha, texto: unknown) => {
    if (typeof texto !== 'string' || texto.length > LIMITE + 8192) return;
    const [tipo, a, b, c] = JSON.parse(texto) as unknown[];
    if (tipo === 'EVENT') {
      respondeu(l);
      const e = b as Evento;
      if (texto.length <= e.content.length + ENVELOPE) receber(l, e);
    } else if (tipo === 'EOSE') {
      if (a === SALA && --l.semFim <= 0) l.vivosVelhosAte = 0;
      respondeu(l);
    } else if (tipo === 'NOTICE') pausarVivos(l, a);
    else if (tipo === 'CLOSED') {
      pausarVivos(l, b);
      clearTimeout(l.prazo);
      if (a !== SALA) return;
      // Está de pé, mas não vai mandar nada: a próxima conferência pede de novo.
      falhou(l);
      avisar();
    } else if (tipo === 'OK') {
      if (b !== true) pausarVivos(l, c);
      if (a !== meu?.id) return;
      l.respondido = String(a);
      if (b === true) l.aceito = l.respondido;
      talvezEncerrar();
    }
  };

  /** Larga a conexão e tudo o que esperava por ela. */
  const soltar = (l: Linha) => {
    clearTimeout(l.religar);
    clearTimeout(l.prazo);
    clearTimeout(l.vez);
    const { ws } = l;
    l.ws = null;
    l.vivosVelhosAte = 0;
    l.vivo = null;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onclose = null;
    ws.close();
  };
  const cair = (l: Linha) => {
    soltar(l);
    falhou(l);
    if (fechando) return talvezEncerrar();
    l.religar = setTimeout(() => ligar(l), Math.min(ESPERA_MAX, 1000 * 2 ** (l.falhas - 1)));
    avisar();
  };
  const ligar = (l: Linha) => {
    clearTimeout(l.religar);
    let ws: WebSocket;
    try {
      ws = new WebSocket(l.url);
    } catch {
      return cair(l); // endereço que o navegador recusa
    }
    l.ws = ws;
    esperarResposta(l, ABERTURA);
    ws.onopen = () => {
      pedir(l);
      l.deveRetrato = !!meu;
      escoar(l);
    };
    ws.onmessage = (m) => {
      try {
        tratar(l, m.data);
      } catch {
        /* resposta fora do padrão */
      }
    };
    ws.onclose = () => cair(l);
  };

  /** O celular derruba a conexão com a tela apagada e nem sempre avisa: ela parece aberta, mas nada passa. */
  const conferir = (voltou: boolean) => {
    if (document.hidden) return;
    for (const l of linhas) {
      if (!l.ws) {
        if (voltou) ligar(l);
      } else if (aberta(l)) {
        // Depois de voltar pede tudo de novo: pode ter perdido mensagens.
        if (voltou || !l.responde) pedir(l);
        else sondar(l);
        if (meu && l.aceito !== meu.id) l.deveRetrato = true;
        escoar(l);
      }
    }
  };
  const aoVoltar = () => conferir(true);
  const ritmo = setInterval(() => conferir(false), RITMO);
  document.addEventListener('visibilitychange', aoVoltar);
  addEventListener('online', aoVoltar);
  avisar();
  linhas.forEach(ligar);

  return {
    retrato(dados) {
      if (fechando) return;
      pedido = dados;
      insistiu = 0;
      agendar();
    },
    vivo(dados) {
      if (fechando) return;
      // Cifra já, com os dados deste momento; a fila só garante que saiam na ordem.
      const cifrado = cofre.cifrar(VIVO, { n: proximoNumero(), d: dados }).catch(() => null);
      saida = saida.then(async () => {
        const content = await cifrado;
        if (content === null || fechando) return;
        const e = cofre.assinar(VIVO, content, segundos());
        lembrar(e.id);
        for (const l of linhas) {
          if (!aberta(l) || agora() < l.semVivosAte) continue;
          l.vivo = e;
          escoar(l);
        }
      });
    },
    fechar() {
      if (fechando) return;
      fechando = true;
      clearInterval(ritmo);
      document.removeEventListener('visibilitychange', aoVoltar);
      removeEventListener('online', aoVoltar);
      for (const l of linhas) {
        clearTimeout(l.religar);
        l.vivo = null;
        escoar(l);
      }
      despedida = setTimeout(encerrar, DESPEDIDA);
      talvezEncerrar();
    },
  };
}
