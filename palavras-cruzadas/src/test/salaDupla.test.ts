import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Armazenamento } from '../lib/armazenamento';
import type { Canal, Ouvinte } from '../lib/canal';
import { MAX_FIM, type Doc, type Retrato, type Vivo } from '../lib/dupla';
import { montarQuadro } from '../lib/quadro';
import {
  contarLetras, esquecerDupla, estaConcluida, fraseAjudas, fraseResultado, guardarDupla, idDe, lerGuardada, letrasDadas, listarDuplas, nomeDoPar, novaDupla, Sala, situacao, type Guardada, type Vista,
} from '../lib/salaDupla';
import { cruDireta, cruTeste } from './fixtures';

const q = montarQuadro(cruDireta);
const T0 = Date.UTC(2027, 0, 5, 12);
const chave = (c: string) => c.repeat(64);
const [ANA, BETO, CAIO] = [chave('a'), chave('b'), chave('c')];
const SEGREDO = 'AAECAwQFBgcICQoLDA0ODw';

/** Relays de mentira: entregam em 20 ms a quem está ligado e guardam o último retrato de cada um. */
class Relay {
  fios: Fio[] = [];
  guardados = new Map<string, unknown>();
  /** Joga fora o que devolver true. */
  perde: (autor: string, dados: Retrato | Vivo) => boolean = () => false;
  passou: { autor: string; dados: Retrato | Vivo; t: number }[] = [];

  mandar(de: Fio, dados: object) {
    const copia = JSON.parse(JSON.stringify(dados)) as Retrato | Vivo;
    if (!de.ligado || this.perde(de.autor, copia)) return;
    this.passou.push({ autor: de.autor, dados: copia, t: Date.now() });
    if (copia.t === 'r') this.guardados.set(de.autor, copia);
    for (const f of this.fios) if (f !== de) this.entregar(f, de.autor, copia);
  }
  entregar(f: Fio, autor: string, dados: unknown) {
    setTimeout(() => f.ligado && f.ouvinte.aoReceber(autor, dados), 20);
  }
  /** Como o canal de verdade: ao ligar recebe os retratos e manda de novo o seu. */
  ligar(f: Fio) {
    f.ligado = true;
    this.fios.push(f);
    f.ouvinte.aoMudarRede('ligado');
    this.guardados.forEach((d, autor) => this.entregar(f, autor, d));
    if (f.ultimo) this.mandar(f, f.ultimo);
  }
  cortar(f: Fio) {
    f.ligado = false;
    this.fios = this.fios.filter((x) => x !== f);
    f.ouvinte.aoMudarRede('caido');
  }
}
interface Fio {
  autor: string;
  ouvinte: Ouvinte;
  ligado: boolean;
  ultimo?: object;
  fechado: boolean;
}

let relay: Relay;
let tela: EventTarget & { hidden: boolean };
let janela: EventTarget;
let rede: { onLine: boolean };
const abertas: Sala[] = [];

beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
  relay = new Relay();
  tela = Object.assign(new EventTarget(), { hidden: false });
  janela = new EventTarget();
  rede = { onLine: true };
  vi.stubGlobal('document', tela);
  vi.stubGlobal('navigator', rede);
  vi.stubGlobal('addEventListener', janela.addEventListener.bind(janela));
  vi.stubGlobal('removeEventListener', janela.removeEventListener.bind(janela));
});
afterEach(() => {
  abertas.splice(0).forEach((s) => s.fechar());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

interface Lado {
  sala: Sala;
  fio: Fio;
  guardado: () => Guardada | null;
  esqueceu: () => boolean;
  conhecidos: string[];
}
function abrir(pubkey: string, nome: string, guardada: Guardada | null = null, ligado = true, desvio = 0): Lado {
  let guardado = guardada;
  let esqueceu = false;
  let fio!: Fio;
  let conhecidos: string[] = [];
  const sala = new Sala({
    quadro: q, pubkey, nome, guardada, ...(desvio && { agora: () => Date.now() + desvio }),
    abrirCanal: (ouvinte, ids): Canal => {
      conhecidos = ids;
      fio = { autor: pubkey, ouvinte, ligado: false, fechado: false };
      if (ligado) relay.ligar(fio);
      return {
        retrato: (d) => {
          fio.ultimo = d;
          relay.mandar(fio, d);
        },
        vivo: (d) => relay.mandar(fio, d),
        fechar: () => {
          fio.fechado = true;
          fio.ligado = false;
          relay.fios = relay.fios.filter((f) => f !== fio);
        },
      };
    },
    guardar: (g) => (guardado = JSON.parse(JSON.stringify(g)) as Guardada),
    esquecer: () => {
      guardado = null;
      esqueceu = true;
    },
  });
  abertas.push(sala);
  return { sala, fio, guardado: () => guardado, esqueceu: () => esqueceu, conhecidos };
}
const criar = (nivel: 'f' | 'm' = 'm', desvio = 0) => abrir(ANA, 'ana', novaDupla(q, nivel, true), true, desvio);
const passar = (ms = 100) => vi.advanceTimersByTime(ms);
const escrever = ({ sala }: Lado, cel: number, texto = q.solucao[cel]!) => {
  sala.partida.jogar({ tipo: 'irPara', cel, dir: 'h' });
  sala.partida.jogar({ tipo: 'digitar', texto });
};
const letras = ({ sala }: Lado) => sala.partida.estado.letras.map((l) => l || '.').join('');
const brancas = q.solucao.flatMap((s, i) => (s ? [i] : []));
const resolver = (x: Lado, cels = brancas) => cels.forEach((c) => escrever(x, c));
const dupla = (nivel: 'f' | 'm' = 'm', [deA, deB] = [0, 0]) => {
  const a = criar(nivel, deA);
  const b = abrir(BETO, '', null, true, deB);
  passar();
  b.sala.entrar('beto');
  passar();
  return { a, b };
};
const retrato = (x: Partial<Retrato> = {}): Retrato => ({
  t: 'r', hash: q.hash, nome: 'x', criador: false, inicio: null, fim: null, par: null, doc: {}, cel: 1, dir: 'h', ajudas: 0, ...x,
});

describe('entrada', () => {
  it('quem abre o link vê quem chamou, não manda nada, e entra num toque', () => {
    const a = criar();
    const b = abrir(BETO, '');
    passar();
    expect(b.sala.ler()).toMatchObject({ entrou: false, cheia: false, rede: 'ligado', par: { nome: 'ana' } });
    escrever(b, 1, 'Z');
    b.sala.comecar();
    passar(20_000);
    expect(relay.passou.some((m) => m.autor === BETO)).toBe(false);
    expect(b.guardado()).toBeNull();
    expect(a.sala.ler().par).toBeNull();

    b.sala.entrar('beto');
    passar();
    expect(a.sala.ler().par).toMatchObject({ nome: 'beto', presente: true });
    expect(b.sala.ler()).toMatchObject({ entrou: true, par: { nome: 'ana', presente: true } });
    expect(a.guardado()!.par!.pubkey).toBe(BETO);
    expect(b.guardado()!.par!.pubkey).toBe(ANA);
    b.sala.entrar('outro');
    expect((b.fio.ultimo as Retrato).nome).toBe('beto');
  });

  it('dois convidados ao mesmo tempo: o criador fica com um, e o outro vê que está completa', () => {
    const a = criar();
    const b = abrir(BETO, '');
    const c = abrir(CAIO, '');
    passar();
    b.sala.entrar('beto');
    c.sala.entrar('caio');
    escrever(c, 1, 'Z');
    passar(300);
    expect(a.sala.ler().par!.nome).toBe('beto');
    expect(b.sala.ler().cheia).toBe(false);
    expect(c.sala.ler()).toMatchObject({ cheia: true, par: { nome: 'ana' } });
    expect(c.esqueceu()).toBe(true);
    expect(c.fio.fechado).toBe(true);
    expect(letras(a)).toBe(letras(b));
    expect(letras(a)).not.toContain('Z');
    // O que ele fizer depois não sai mais do aparelho nem fica guardado.
    const antes = relay.passou.filter((m) => m.autor === CAIO).length;
    escrever(c, 2, 'Z');
    c.sala.entrar('caio');
    c.fio.ouvinte.aoReceber(ANA, retrato({ criador: true }));
    passar(60_000);
    expect(relay.passou.filter((m) => m.autor === CAIO)).toHaveLength(antes);
    expect(c.guardado()).toBeNull();
  });

  it('terceiro que abre depois nem chega a entrar', () => {
    dupla();
    const c = abrir(CAIO, '');
    passar();
    expect(c.sala.ler()).toMatchObject({ cheia: true, entrou: false, par: { nome: 'ana' } });
    c.sala.entrar('caio');
    expect(c.sala.ler().entrou).toBe(false);
  });

  it('mensagem de outra chave é ignorada, mesmo dizendo que criou', () => {
    const { a, b } = dupla();
    const doc: Doc = { 1: { l: 'Z', r: 50, a: idDe(BETO) } };
    for (const x of [a, b]) for (const criador of [true, false]) x.fio.ouvinte.aoReceber(CAIO, retrato({ criador, doc, par: idDe(CAIO) }));
    b.fio.ouvinte.aoReceber(CAIO, { t: 'v', hash: q.hash, doc, cel: 1, dir: 'h' });
    expect(letras(a) + letras(b)).not.toContain('Z');
    expect(b.sala.ler().cheia).toBe(false);
  });

  it('só serve de par quem tem o papel oposto e não está com outra pessoa', () => {
    const a = criar();
    a.fio.ouvinte.aoReceber(CAIO, retrato({ criador: true }));
    a.fio.ouvinte.aoReceber(CAIO, retrato({ par: idDe(BETO) }));
    a.fio.ouvinte.aoReceber(CAIO, { t: 'v', hash: q.hash, doc: {}, cel: 1, dir: 'h' });
    a.fio.ouvinte.aoReceber(CAIO, 'lixo');
    expect(a.sala.ler().par).toBeNull();
    const b = abrir(BETO, '');
    b.fio.ouvinte.aoReceber(CAIO, retrato());
    expect(b.sala.ler().par).toBeNull();
  });

  it('o próprio link em outra aba é a mesma pessoa', () => {
    const { a, b } = dupla();
    escrever(a, 1);
    passar(300);
    const aba = abrir(ANA, 'ana', a.guardado());
    passar(300);
    expect(aba.sala.ler().par!.nome).toBe('beto');
    expect(a.sala.ler().par!.nome).toBe('beto');
    escrever(aba, 2);
    passar(300);
    expect(letras(a)).toBe(letras(aba));
    expect(letras(b)).toBe(letras(aba));
  });

  it('a aba que ainda não prendeu ninguém espera o par que a outra prendeu', () => {
    const a = criar();
    a.fio.ouvinte.aoReceber(ANA, retrato({ criador: true, par: idDe(CAIO) }));
    a.fio.ouvinte.aoReceber(ANA, retrato({ criador: true }));
    a.fio.ouvinte.aoReceber(BETO, retrato({ nome: 'beto' }));
    expect(a.sala.ler().par).toBeNull();
    a.fio.ouvinte.aoReceber(CAIO, retrato({ nome: 'caio' }));
    expect(a.sala.ler().par!.nome).toBe('caio');
  });

  it('sala que saiu da lista do aparelho volta pelo relay, com o papel certo', () => {
    const { a, b } = dupla();
    a.sala.comecar();
    escrever(a, 1);
    passar(300);
    a.sala.fechar();
    const volta = abrir(ANA, 'ana');
    passar();
    expect(volta.sala.ler()).toMatchObject({ entrou: true, criador: true, cheia: false, inicio: T0 + 200, par: { nome: 'beto' } });
    expect(letras(volta)).toBe(letras(b));
  });

  it('versão diferente da grade avisa e não mistura; some quando ele atualiza', () => {
    const { a } = dupla();
    a.fio.ouvinte.aoReceber(BETO, { t: 'v', hash: 'outra', doc: { 1: { l: 'Z', r: 9, a: 'b' } }, cel: 1, dir: 'h' });
    expect(a.sala.ler().outraGrade).toBe(true);
    expect(letras(a)).not.toContain('Z');
    a.fio.ouvinte.aoReceber(BETO, { t: 'v', hash: q.hash, doc: {}, cel: 1, dir: 'h' });
    expect(a.sala.ler().outraGrade).toBe(false);
    a.fio.ouvinte.aoReceber(ANA, { t: 'v', hash: 'outra', doc: {}, cel: 1, dir: 'h' });
    expect(a.sala.ler().outraGrade).toBe(false);
  });
});

describe('jogo', () => {
  it('a letra chega em menos de meio segundo, com o cursor', () => {
    const { a, b } = dupla();
    b.sala.comecar();
    escrever(a, 1);
    passar(271);
    expect(b.sala.partida.estado.letras[1]).toBe('S');
    expect(b.sala.ler().par).toMatchObject({ cel: 2, dir: 'h' });
    a.sala.partida.jogar({ tipo: 'irPara', cel: 5, dir: 'v' });
    passar(271);
    expect(b.sala.ler().par).toMatchObject({ cel: 5, dir: 'v' });
  });

  it('o vivo junta 250 ms e repete o que mudou nos últimos 3 s', () => {
    const { a, b } = dupla();
    relay.perde = (_, d) => d.t === 'r' || Object.keys(d.doc).length === 1;
    escrever(a, 1);
    passar(260);
    expect(b.sala.partida.estado.letras[1]).toBe('');
    relay.passou = [];
    escrever(a, 2);
    escrever(a, 3);
    passar(280);
    const vivos = relay.passou.filter((m) => m.autor === ANA);
    expect(vivos).toHaveLength(1);
    expect(Object.keys(vivos[0]!.dados.doc)).toEqual(['1', '2', '3']);
    expect(letras(b)).toBe(letras(a));
    passar(3100);
    a.sala.partida.jogar({ tipo: 'irPara', cel: 5, dir: 'v' });
    passar(280);
    expect(relay.passou.at(-1)!.dados.doc).toEqual({});
  });

  it('retrato que o canal segurou não puxa o cursor do outro para trás', () => {
    const { a } = dupla();
    a.fio.ouvinte.aoReceber(BETO, { t: 'v', hash: q.hash, doc: {}, cel: 5, dir: 'v' });
    a.fio.ouvinte.aoReceber(BETO, retrato({ cel: 1, par: idDe(ANA) }));
    expect(a.sala.ler().par).toMatchObject({ cel: 5, dir: 'v' });
  });

  it('vivo perdido: o retrato conserta', () => {
    const { a, b } = dupla();
    relay.perde = (_, d) => d.t === 'v';
    escrever(a, 1);
    passar();
    expect(b.sala.partida.estado.letras[1]).toBe('S');
  });

  it('retrato perdido: o próximo que chegar é respondido com o que falta', () => {
    const { a, b } = dupla();
    relay.perde = () => true;
    escrever(a, 1);
    a.sala.comecar();
    passar(5000);
    relay.perde = () => false;
    escrever(b, 5);
    passar(300);
    expect(letras(a)).toBe(letras(b));
    expect(letras(b)).toContain('S');
    expect(b.sala.ler().inicio).toBe(a.sala.ler().inicio);
    // Os dois já têm tudo: a conversa para.
    relay.passou = [];
    passar(10_000);
    expect(relay.passou.filter((m) => m.dados.t === 'r')).toEqual([]);
  });

  it('entrada perdida: quem criou ainda não me tem, então repito', () => {
    const a = criar();
    const b = abrir(BETO, '');
    passar();
    relay.perde = (autor) => autor === BETO;
    b.sala.entrar('beto');
    passar(1000);
    expect(a.sala.ler().par).toBeNull();
    relay.perde = () => false;
    escrever(a, 1);
    passar();
    expect(a.sala.ler().par!.nome).toBe('beto');
  });

  it('presença: sinal a cada 15 s, some em 40 s; retrato guardado não prova nada', () => {
    const { a, b } = dupla();
    passar(60_000);
    expect(a.sala.ler().par!.presente).toBe(true);
    b.sala.fechar();
    b.sala.fechar();
    passar(39_000);
    expect(a.sala.ler().par!.presente).toBe(true);
    passar(2000);
    expect(a.sala.ler().par!.presente).toBe(false);
    a.sala.fechar();
    const volta = abrir(ANA, 'ana', a.guardado());
    passar();
    expect(volta.conhecidos).toEqual([BETO]);
    expect(volta.sala.ler().par).toMatchObject({ presente: false, cel: 1 });
    abrir(BETO, 'beto', b.guardado());
    passar();
    expect(volta.sala.ler().par!.presente).toBe(true);
  });

  it('quem recarrega pergunta, e o outro responde na hora; até lá o texto é neutro', () => {
    const { a, b } = dupla();
    passar(5000);
    a.sala.fechar();
    const volta = abrir(ANA, 'ana', a.guardado());
    expect(situacao(volta.sala.ler(), 'na grade')).toBe('Procurando Beto');
    relay.passou = [];
    passar(50);
    expect(situacao(volta.sala.ler(), 'na grade')).toBe('Beto está na grade');
    // Uma segunda aba também pergunta, e ninguém fica respondendo a resposta.
    const aba = abrir(ANA, 'ana', a.guardado());
    passar(50);
    expect(aba.sala.ler().par!.presente).toBe(true);
    passar(2000);
    relay.passou = [];
    passar(5000);
    expect(relay.passou).toEqual([]);
    expect(b.sala.ler().par!.presente).toBe(true);
  });

  it('quem demora a tocar em Entrar também procura', () => {
    const a = criar();
    const b = abrir(BETO, '');
    passar();
    a.sala.fechar();
    passar(41_000);
    b.sala.entrar('beto');
    expect(situacao(b.sala.ler(), 'aqui')).toBe('Procurando Ana');
  });

  it('duas abas minhas procurando quem não está não conversam entre si', () => {
    const { a, b } = dupla();
    for (const x of [a, b]) x.sala.fechar();
    abrir(ANA, 'ana', a.guardado());
    abrir(ANA, 'ana', a.guardado());
    passar(1000);
    relay.passou = [];
    passar(10_000);
    expect(relay.passou).toEqual([]);
  });

  it('depois de um ciclo sem resposta, saiu; quando a rede volta, procura de novo', () => {
    const { a, b } = dupla();
    for (const x of [a, b]) x.sala.fechar();
    const volta = abrir(ANA, 'ana', a.guardado());
    const le = () => situacao(volta.sala.ler(), 'aqui');
    passar(14_900);
    expect(le()).toBe('Procurando Beto');
    passar(200);
    expect(le()).toBe('Beto saiu');
    relay.cortar(volta.fio);
    relay.ligar(volta.fio);
    expect(le()).toBe('Procurando Beto');
    relay.passou = [];
    passar(300);
    expect(relay.passou.filter((m) => m.dados.t === 'v').map((m) => (m.dados as Vivo).pede)).toEqual([1]);
    passar(15_000);
    tela.dispatchEvent(new Event('visibilitychange'));
    expect(le()).toBe('Procurando Beto');
  });

  it('com a tela escondida não responde que está', () => {
    const { a } = dupla();
    tela.hidden = true;
    relay.passou = [];
    a.fio.ouvinte.aoReceber(BETO, { t: 'v', hash: q.hash, doc: {}, cel: 1, dir: 'h', pede: 1 });
    expect(relay.passou).toEqual([]);
  });

  it('quem aparece sem perguntar também me vê na hora, uma vez só', () => {
    const { a, b } = dupla();
    b.sala.fechar();
    passar(41_000);
    expect(a.sala.ler().par!.presente).toBe(false);
    relay.passou = [];
    const sinal = { t: 'v', hash: q.hash, doc: {}, cel: 1, dir: 'h' };
    a.fio.ouvinte.aoReceber(BETO, sinal);
    expect(relay.passou.map((m) => [m.autor, m.dados.t])).toEqual([[ANA, 'v']]);
    a.fio.ouvinte.aoReceber(BETO, sinal);
    expect(relay.passou).toHaveLength(1);
  });

  it('duas abas da mesma pessoa: as ajudas juntam pelo maior valor, e o total é igual em todas as telas', () => {
    const { a, b } = dupla();
    const ajudar = (x: Lado) => x.sala.partida.jogar({ tipo: 'dica' });
    ajudar(a);
    passar(2500);
    const aba = abrir(ANA, 'ana', lerGuardada(q, a.guardado()));
    passar(300);
    const totais = () => [a.sala.ler().ajudas, aba.sala.ler().ajudas, b.sala.ler().par!.ajudas];
    expect(totais()).toEqual([1, 1, 1]);
    ajudar(a);
    passar(300);
    expect(totais()).toEqual([2, 2, 2]);
    a.sala.partida.jogar({ tipo: 'irPara', cel: 5, dir: 'h' });
    aba.sala.partida.jogar({ tipo: 'irPara', cel: 5, dir: 'h' });
    ajudar(aba);
    passar(300);
    ajudar(a);
    passar(300);
    expect(totais()).toEqual([4, 4, 4]);
    // Retrato atrasado, com menos, não diminui nada.
    b.fio.ouvinte.aoReceber(ANA, retrato({ criador: true, par: idDe(BETO), ajudas: 1 }));
    expect(totais()).toEqual([4, 4, 4]);
    aba.sala.fechar();
    expect(abrir(ANA, 'ana', lerGuardada(q, aba.guardado())).sala.ler().ajudas).toBe(4);
  });

  it('com a tela escondida não dá sinal; ao esconder manda o que juntava, ao voltar se mostra', () => {
    const { a } = dupla();
    escrever(a, 1);
    relay.passou = [];
    tela.hidden = true;
    tela.dispatchEvent(new Event('visibilitychange'));
    expect(relay.passou.filter((m) => m.autor === ANA && m.dados.t === 'v')).toHaveLength(1);
    tela.dispatchEvent(new Event('visibilitychange'));
    relay.passou = [];
    passar(60_000);
    expect(relay.passou).toEqual([]);
    tela.hidden = false;
    tela.dispatchEvent(new Event('visibilitychange'));
    expect(relay.passou.filter((m) => m.autor === ANA)).toHaveLength(1);
  });

  it('fora do ar os dois seguem jogando, e na volta tudo se junta', () => {
    const { a, b } = dupla();
    relay.cortar(b.fio);
    expect(b.sala.ler().rede).toBe('caido');
    escrever(a, 1);
    escrever(b, 1, 'Z');
    escrever(b, 5);
    passar(5000);
    expect(letras(a)).not.toBe(letras(b));
    relay.ligar(b.fio);
    passar(300);
    expect(letras(a)).toBe(letras(b));
    expect(letras(a)).toContain(q.solucao[5]!);
  });

  it('o aviso de rede do aparelho vale na hora', () => {
    const a = criar();
    let avisos = 0;
    const parar = a.sala.assinar(() => avisos++);
    rede.onLine = false;
    janela.dispatchEvent(new Event('offline'));
    expect(a.sala.ler().rede).toBe('caido');
    rede.onLine = true;
    janela.dispatchEvent(new Event('online'));
    expect(a.sala.ler().rede).toBe('ligado');
    expect(avisos).toBe(2);
    parar();
    janela.dispatchEvent(new Event('online'));
    expect(avisos).toBe(2);
  });

  it('recarregar os dois recupera grade, cursor, início e ajudas', () => {
    const { a, b } = dupla();
    a.sala.comecar();
    a.sala.posicionar();
    escrever(a, 1);
    a.sala.partida.jogar({ tipo: 'verificar', alcance: 'letra' });
    a.sala.partida.jogar({ tipo: 'revelar', alcance: 'letra' });
    passar(300);
    expect(b.sala.ler().par!.ajudas).toBe(1);
    const cursor = a.sala.partida.estado.cursor;
    a.sala.fechar();
    b.sala.fechar();
    passar(60_000);
    const a2 = abrir(ANA, 'ana', lerGuardada(q, a.guardado()));
    const b2 = abrir(BETO, 'beto', lerGuardada(q, b.guardado()));
    passar();
    expect(letras(a2)).toBe(letras(a));
    expect(letras(b2)).toBe(letras(a));
    expect(a2.sala.partida.estado.cursor).toBe(cursor);
    expect(a2.sala.ler().inicio).toBe(a.sala.ler().inicio);
    expect(a2.sala.partida.cronometro.ms).toBeGreaterThan(60_000);
    expect(b2.sala.ler().par!.ajudas).toBe(1);
  });

  it('com perdas e pessoas escrevendo por cima uma da outra, as grades terminam iguais', () => {
    let s = 7;
    const sorte = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const { a, b } = dupla();
    relay.perde = () => sorte() < 0.4;
    for (let k = 0; k < 400; k++) {
      const x = sorte() < 0.5 ? a : b;
      const cel = brancas[Math.floor(sorte() * brancas.length)]!;
      if (sorte() < 0.2) {
        x.sala.partida.jogar({ tipo: 'irPara', cel, dir: 'h' });
        x.sala.partida.jogar({ tipo: 'apagar' });
      } else escrever(x, cel, 'QWZ'[Math.floor(sorte() * 3)]);
      passar(Math.floor(sorte() * 200));
    }
    relay.perde = () => false;
    escrever(a, 1, 'K');
    passar(1000);
    expect(letras(a)).toBe(letras(b));
  });
});

describe('começo e fim', () => {
  it('os dois tocam em Começar: vale o menor início, nos dois', () => {
    const { a, b } = dupla();
    a.sala.comecar();
    passar(10);
    b.sala.comecar();
    const inicio = a.sala.ler().inicio;
    passar();
    expect(b.sala.ler().inicio).toBe(inicio);
    a.sala.comecar();
    expect(a.sala.ler().inicio).toBe(inicio);
    expect(a.sala.tempo()).toBe(b.sala.tempo());
  });

  it('começar antes de o outro chegar', () => {
    const a = criar();
    expect(a.sala.tempo()).toBe(0);
    a.sala.comecar();
    escrever(a, 1);
    passar(5000);
    const b = abrir(BETO, '');
    passar();
    expect(b.sala.ler().inicio).toBe(T0);
    b.sala.entrar('beto');
    expect(letras(b)).toBe(letras(a));
  });

  it('fecham juntos, cada um com a última letra: o mesmo tempo nas duas telas', () => {
    const { a, b } = dupla();
    a.sala.comecar();
    passar();
    const [x, y] = [brancas.at(-1)!, brancas.at(-2)!];
    resolver(a, brancas.filter((c) => c !== x && c !== y));
    passar(3000);
    escrever(a, x);
    passar(7);
    escrever(b, y);
    passar(500);
    for (const l of [a, b]) expect(l.sala.partida.estado.concluido).toBe(true);
    expect(a.sala.ler().fim).toBeGreaterThan(3000);
    expect(a.sala.ler().fim).toBe(b.sala.ler().fim);
    expect(a.sala.tempo()).toBe(a.sala.ler().fim);
    expect(a.guardado()!.fim).toBe(b.guardado()!.fim);
    passar(60_000);
    expect(b.sala.tempo()).toBe(a.sala.ler().fim);
  });

  it('fora do ar, cada um fecha num tempo: vale o menor', () => {
    const { a, b } = dupla();
    a.sala.comecar();
    passar();
    relay.cortar(b.fio);
    resolver(b);
    passar(9000);
    resolver(a);
    const cedo = b.sala.ler().fim!;
    expect(a.sala.ler().fim).toBeGreaterThan(cedo);
    relay.ligar(b.fio);
    passar(300);
    expect(a.sala.ler().fim).toBe(cedo);
    expect(b.sala.ler().fim).toBe(cedo);
  });

  it('a duração cabe no que o outro aceita', () => {
    const { a } = dupla();
    a.sala.comecar();
    vi.setSystemTime(T0 + 2 * MAX_FIM);
    resolver(a);
    expect(a.sala.ler().fim).toBe(MAX_FIM);
  });

  it('relógio do aparelho atrasado não dá tempo negativo', () => {
    const { a } = dupla();
    a.sala.comecar();
    vi.setSystemTime(T0 - 60_000);
    expect(a.sala.tempo()).toBe(0);
  });

  it('no fácil, quem cria já traz a primeira letra de cada palavra, e cada um começa numa ponta', () => {
    const { a, b } = dupla('f');
    expect(letras(b)).toBe(letras(a));
    expect(q.palavras.every((p) => b.sala.partida.estado.reveladas[p.celulas[0]!])).toBe(true);
    a.sala.posicionar();
    b.sala.posicionar();
    for (const { sala } of [a, b]) expect(sala.partida.estado.letras[sala.partida.estado.cursor]).toBe('');
    const antes = a.sala.partida.estado;
    a.sala.posicionar();
    expect(a.sala.partida.estado).toBe(antes);
    expect(a.guardado()!.local).toMatchObject({ cursor: antes.cursor });
  });

  it('grade já fechada: posicionar não procura vaga', () => {
    const { a } = dupla();
    resolver(a);
    a.sala.posicionar();
    expect(a.sala.partida.estado.concluido).toBe(true);
  });

  it('conta as letras de cada um; reveladas à parte, dadas fora', () => {
    const { a, b } = dupla('f');
    const livres = brancas.filter((c) => !a.sala.partida.estado.letras[c]);
    escrever(a, livres[0]!);
    escrever(a, livres[1]!, 'Z');
    passar(300);
    escrever(b, livres[1]!);
    b.sala.partida.jogar({ tipo: 'irPara', cel: livres[2]!, dir: 'h' });
    b.sala.partida.jogar({ tipo: 'revelar', alcance: 'letra' });
    passar(300);
    expect(contarLetras(a.sala.partida.doc, a.sala.eu)).toEqual({ minhas: 1, dele: 1, reveladas: 1 });
    expect(estaConcluida(q, a.sala.partida.doc)).toBe(false);
    resolver(b);
    passar(300);
    expect(estaConcluida(q, a.sala.partida.doc)).toBe(true);
    expect(Object.keys(letrasDadas(q, 'x')).length).toBeGreaterThan(0);
  });

  it('fechar solta canal, temporizadores e ouvintes', () => {
    const { a, b } = dupla();
    escrever(a, 1);
    passar(300);
    escrever(a, 2);
    a.sala.fechar();
    b.sala.fechar();
    passar(20);
    expect(vi.getTimerCount()).toBe(0);
    expect(a.fio.fechado).toBe(true);
    relay.passou = [];
    tela.dispatchEvent(new Event('visibilitychange'));
    a.fio.ouvinte.aoReceber(BETO, retrato());
    passar(60_000);
    expect(relay.passou).toEqual([]);
  });
});

describe('relógio de um dos aparelhos errado', () => {
  const MIN = 60_000;
  for (const desvio of [10 * MIN, -10 * MIN])
    for (const torto of ['criou', 'entrou'])
      for (const quem of ['criou', 'entrou'])
        it(`${desvio > 0 ? 'adiantado' : 'atrasado'} 10 min em quem ${torto}, e quem ${quem} começa`, () => {
          const { a, b } = dupla('m', torto === 'criou' ? [desvio, 0] : [0, desvio]);
          (quem === 'criou' ? a : b).sala.comecar();
          passar(5000);
          for (const x of [a, b]) expect(Math.abs(x.sala.tempo() - 5000)).toBeLessThan(2000);
          resolver(a);
          passar(500);
          expect(a.sala.ler().fim).toBe(b.sala.ler().fim);
          expect(Math.abs(a.sala.ler().fim! - 5000)).toBeLessThan(2000);
        });
});

describe('tempo de quem começou', () => {
  const vivo = (x: Partial<Vivo>): Vivo => ({ t: 'v', hash: q.hash, doc: {}, cel: 1, dir: 'h', ...x });
  /** Beto recebeu o começo de Ana, mas ainda nenhum tempo. */
  const semTempo = (inicio = T0 - 10 * 60_000, de = 10 * 60_000) => {
    const d = dupla();
    relay.perde = () => true;
    d.b.fio.ouvinte.aoReceber(ANA, retrato({ criador: true, par: idDe(BETO), inicio, dono: 1 }));
    expect(Math.abs(d.b.sala.tempo() - de)).toBeLessThan(500);
    return d;
  };
  it('só o dono do início manda o tempo, e só enquanto joga', () => {
    const { a, b } = dupla();
    a.sala.comecar();
    passar(3000);
    relay.passou = [];
    escrever(a, 1);
    escrever(b, 5);
    passar(300);
    const ms = (autor: string) => relay.passou.filter((m) => m.autor === autor && m.dados.t === 'v').map((m) => (m.dados as Vivo).ms);
    expect(ms(ANA)[0]).toBeGreaterThan(2999);
    expect(new Set(ms(BETO))).toEqual(new Set([undefined]));
    resolver(a);
    passar(4000);
    relay.passou = [];
    passar(20_000);
    expect(ms(ANA)).toEqual([undefined]);
    expect([a.fio.ultimo, b.fio.ultimo].map((r) => (r as Retrato).dono)).toEqual([1, undefined]);
  });
  it('diferença abaixo de 2 s não mexe no relógio; a partir daí, acerta', () => {
    const { b } = semTempo(T0, 0);
    const antes = b.sala.tempo();
    b.fio.ouvinte.aoReceber(ANA, vivo({ ms: antes + 1999 }));
    expect(b.sala.tempo()).toBe(antes);
    b.fio.ouvinte.aoReceber(ANA, vivo({ ms: antes + 2000 }));
    expect(b.sala.tempo()).toBe(antes + 2000);
    b.fio.ouvinte.aoReceber(ANA, vivo({ ms: antes + 1 }));
    expect(b.sala.tempo()).toBe(antes + 2000);
    b.fio.ouvinte.aoReceber(ANA, vivo({ ms: 0 }));
    expect(b.sala.tempo()).toBe(0);
  });
  it('o tempo que chega antes do começo é lembrado', () => {
    const { b } = dupla();
    b.fio.ouvinte.aoReceber(ANA, vivo({ ms: 7 }));
    expect(b.sala.tempo()).toBe(0);
    passar(100);
    b.fio.ouvinte.aoReceber(ANA, retrato({ criador: true, par: idDe(BETO), inicio: T0 - 600_000, dono: 1 }));
    expect(b.sala.tempo()).toBe(107);
  });
  it('quem fecha sem nunca ter ouvido o dono não impõe o seu tempo', () => {
    const { b } = semTempo();
    resolver(b);
    expect(b.sala.ler().fim).not.toBeNull();
    expect((b.fio.ultimo as Retrato).fim).toBeNull();
    b.fio.ouvinte.aoReceber(ANA, vivo({ ms: 3 }));
    b.fio.ouvinte.aoReceber(ANA, retrato({ criador: true, par: idDe(BETO), inicio: T0 - 600_000, dono: 1, fim: 4321 }));
    expect(b.sala.tempo()).toBe(4321);
    expect((b.guardado()!.fim)).toBe(4321);
  });
  it('nem quando o seu tempo é menor que o certo', () => {
    const { b } = semTempo(T0, 0);
    resolver(b);
    expect(b.sala.ler().fim).toBeLessThan(4321);
    b.fio.ouvinte.aoReceber(ANA, retrato({ criador: true, par: idDe(BETO), inicio: T0, dono: 1, fim: 4321 }));
    expect(b.sala.tempo()).toBe(4321);
  });
  it('o dono não acerta o relógio pelo que o outro disser', () => {
    const { a } = dupla();
    a.sala.comecar();
    a.fio.ouvinte.aoReceber(BETO, vivo({ ms: 900_000 }));
    expect(a.sala.tempo()).toBe(0);
  });
  it('quem perdeu a sala e a recebe do outro continua dono do início', () => {
    const { a, b } = dupla();
    a.sala.comecar();
    passar(3000);
    a.sala.fechar();
    relay.guardados.delete(ANA);
    const volta = abrir(ANA, 'ana', { ...novaDupla(q, 'm', true) });
    passar();
    expect(volta.sala.tempo()).toBe(b.sala.tempo());
    expect(volta.guardado()).toMatchObject({ dono: true });
    expect(b.guardado()).toMatchObject({ dono: false });
  });
});

describe('o que se lê', () => {
  it('uma linha sobre o outro, com a falta de rede na frente', () => {
    const par = { nome: 'ana', presente: true, cel: 1, dir: 'h' as const, ajudas: 0 };
    const v: Vista = { rede: 'ligado', entrou: true, criador: true, cheia: false, outraGrade: false, procurando: false, par, ajudas: 0, inicio: null, fim: null };
    expect(situacao(v, 'na grade')).toBe('Ana está na grade');
    expect(situacao({ ...v, par: { ...par, presente: false } }, 'na grade')).toBe('Ana saiu');
    expect(situacao({ ...v, procurando: true, par: { ...par, presente: false } }, 'na grade')).toBe('Procurando Ana');
    expect(situacao({ ...v, procurando: true }, 'na grade')).toBe('Ana está na grade');
    expect(situacao({ ...v, par: null }, 'na grade')).toBe('Esperando a outra pessoa');
    expect(situacao({ ...v, rede: 'ligando' }, 'na grade')).toBe('Ligando...');
    expect(situacao({ ...v, outraGrade: true }, 'na grade')).toMatch(/versões diferentes/);
    expect(situacao({ ...v, outraGrade: true, rede: 'caido' }, 'na grade')).toBe('Sem conexão, tentando de novo');
    expect(nomeDoPar('')).toBe('Sua dupla');
  });

  it('resultado para compartilhar', () => {
    expect(fraseAjudas(0)).toBe('Sem nenhuma ajuda');
    const r = { eu: 'ana', par: 'beto', ms: 200_000, minhas: 1, dele: 20, ajudas: 1, site: 'https://x/' };
    expect(fraseResultado(r)).toBe('Fechamos uma direta em dupla em 3:20\nAna: 1 letra, Beto: 20 letras\n1 ajuda no total\nhttps://x/');
    expect(fraseResultado({ ...r, par: null, ajudas: 2 })).toBe('Fechamos uma direta em dupla em 3:20\nAna: 1 letra\n2 ajudas no total\nhttps://x/');
  });
});

describe('o que fica no aparelho', () => {
  const memoria = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  const convite = (n: number, c = 'A') => `${String(n).padStart(2, '0')}-${c}${SEGREDO.slice(1)}`;
  const casa = (l: string, r: number) => ({ l, r, a: 'x' });

  it('só aceita o que faz sentido para a grade', () => {
    const boa: Guardada = {
      ...novaDupla(q, 'f', true), par: { pubkey: BETO, nome: 'beto', ajudas: 2 }, inicio: T0, dono: true, daqui: T0 + 1, fim: 5, ajudas: 4, doc: { 1: casa('S', 1) },
      local: { cursor: 1, dir: 'v', modoLapis: true, dicas: q.palavras.map(() => 1), verificacoes: 1, revelacoes: 2 },
    };
    expect(lerGuardada(q, JSON.parse(JSON.stringify(boa)))).toEqual(boa);
    expect(lerGuardada(q, { ...boa, nivel: 'd' })!.nivel).toBe('d');
    for (const ruim of [null, 7, {}, { ...boa, hash: 'x' }, { ...boa, doc: { 0: casa('S', 1) } }]) expect(lerGuardada(q, ruim)).toBeNull();
    expect(lerGuardada(q, { hash: q.hash, doc: {}, par: { pubkey: 'x' }, inicio: -1, fim: 'x', local: { cursor: 0 } })).toEqual({
      hash: q.hash, quando: 0, criador: false, nivel: 'm', par: null, inicio: null, dono: false, daqui: null, fim: null, ajudas: 0, doc: {}, local: null,
    });
    expect(lerGuardada(q, { hash: q.hash, doc: {}, par: { pubkey: BETO, nome: 'B e!' }, local: { cursor: 2, dicas: [9] } })).toMatchObject({
      par: { nome: 'be', ajudas: 0 }, local: { dir: 'h', modoLapis: false, dicas: q.palavras.map((_, i) => (i ? 0 : 2)), verificacoes: 0, revelacoes: 0 },
    });
    expect(lerGuardada(q, { hash: q.hash, doc: {}, local: { cursor: 2 } })!.local!.dicas).toEqual(q.palavras.map(() => 0));
  });

  it('guarda as 10 mais recentes, da mais nova para a mais velha, e junta com outra aba', () => {
    const dep = new Armazenamento(memoria());
    for (let i = 0; i < 12; i++) guardarDupla(dep, convite(1, 'ABCDEFGHIJKL'[i]), q, { ...novaDupla(q, 'm', true), quando: i });
    const lista = listarDuplas(dep, 64, () => q);
    expect(lista.map((x) => x.guardada.quando)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
    expect(lista[0]).toMatchObject({ convite: convite(1, 'L'), n: 1, quadro: q });

    const c = convite(1, 'L');
    const par = { pubkey: BETO, nome: 'beto', ajudas: 0 };
    const local = { cursor: 1, dir: 'h' as const, modoLapis: false, dicas: q.palavras.map(() => 0), verificacoes: 0, revelacoes: 0 };
    guardarDupla(dep, c, q, { ...novaDupla(q, 'm', true), par, inicio: 9, dono: true, daqui: 9, fim: 4, ajudas: 3, local, doc: { 1: casa('S', 1) } });
    guardarDupla(dep, c, q, { ...novaDupla(q, 'm', true), inicio: 5, daqui: 6, ajudas: 1, doc: { 2: casa('O', 1) } });
    expect(lerGuardada(q, dep.lerDuplas()[c])).toMatchObject({ par, local, inicio: 5, dono: false, daqui: 6, fim: 4, ajudas: 3, doc: { 1: casa('S', 1), 2: casa('O', 1) } });
    guardarDupla(dep, c, q, { ...novaDupla(q, 'm', true), par: { ...par, ajudas: 2 }, inicio: 5 });
    guardarDupla(dep, c, q, { ...novaDupla(q, 'm', true), par, inicio: 7, daqui: 7, dono: true });
    expect(lerGuardada(q, dep.lerDuplas()[c])).toMatchObject({ par: { ajudas: 2 }, inicio: 5, dono: false, daqui: 6 });
    esquecerDupla(dep, c);
    expect(dep.lerDuplas()[c]).toBeUndefined();
    expect(listarDuplas(dep, 64, () => q)).toHaveLength(9);
  });

  it('o fim medido com o relógio certo substitui o provisório, mesmo sendo maior', () => {
    const fim = (antes: Partial<Guardada>, depois: Partial<Guardada>) => {
      const dep = new Armazenamento(memoria());
      for (const x of [antes, depois]) guardarDupla(dep, convite(1), q, { ...novaDupla(q, 'm', true), inicio: 9, ...x });
      return lerGuardada(q, dep.lerDuplas()[convite(1)])!.fim;
    };
    expect(fim({ fim: 5 }, { daqui: 9, fim: 80 })).toBe(80);
    expect(fim({ daqui: 9, fim: 80 }, { fim: 5 })).toBe(80);
    expect(fim({ fim: 5 }, { daqui: 9 })).toBe(5);
    expect(fim({ daqui: 9, fim: 80 }, { daqui: 9, fim: 70 })).toBe(70);
    expect(fim({ fim: 80 }, { fim: 70 })).toBe(70);
    expect(fim({}, { fim: 70 })).toBe(70);
    expect(fim({ daqui: 9 }, { fim: 5 })).toBe(5);
  });

  it('lista ignora convite estranho e grade que mudou', () => {
    const dep = new Armazenamento(memoria());
    expect(dep.lerDuplas()).toEqual({});
    dep.gravarDuplas({ lixo: novaDupla(q, 'm', true), [convite(1)]: novaDupla(montarQuadro(cruTeste), 'm', true), [convite(2)]: 3 });
    expect(listarDuplas(dep, 64, () => q)).toEqual([]);
    guardarDupla(dep, convite(3), q, novaDupla(q, 'm', true));
    expect(listarDuplas(dep, 64, () => q).map((x) => x.n)).toEqual([3]);
  });

  it('a semente do aparelho é uma só, e uma estragada é trocada', () => {
    const m = memoria();
    const s = new Armazenamento(m).lerSemente();
    expect(s).toMatch(/^[0-9a-f]{64}$/);
    expect(new Armazenamento(m).lerSemente()).toBe(s);
    m.setItem('entrelinhas:v1:semente', '"curta"');
    expect(new Armazenamento(m).lerSemente()).not.toBe(s);
    const sem = new Armazenamento(null);
    expect(sem.lerSemente()).toBe(sem.lerSemente());
  });
});
