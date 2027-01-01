import { describe, expect, it, vi } from 'vitest';
import { Cronometro } from '../lib/cronometro';
import { juntar, lerDoc, MAX_RELOGIO, type Casa, type Doc } from '../lib/dupla';
import type { Acao } from '../lib/jogo';
import { PartidaDupla, type OpcoesDupla } from '../lib/partidaDupla';
import { montarQuadro } from '../lib/quadro';
import { cruTeste } from './fixtures';

const q = montarQuadro(cruTeste);
/** mulberry32: sorteio repetível, para uma falha de propriedade poder ser refeita pela semente. */
function sorteio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const brancas = q.solucao.flatMap((s, i) => (s ? [i] : []));
const casa = (l: string, r = 1, a = 'bia', v?: 1): Casa => ({ l, r, a, ...(v && { v }) });
const certo = (menos: number[] = []): Doc =>
  Object.fromEntries(brancas.filter((i) => !menos.includes(i)).map((i) => [i, casa(q.solucao[i]!)]));
const letra = (t: string): Acao => ({ tipo: 'digitar', texto: t });

function nova(opcoes: Partial<OpcoesDupla> = {}) {
  let t = 0;
  const cronometro = new Cronometro(0, () => t);
  cronometro.rodar(true);
  const enviados: Doc[] = [];
  const salvos: [Doc, string, number][] = [];
  const p = new PartidaDupla(q, {
    autor: 'ana', cronometro,
    aoMudar: (d) => enviados.push(d),
    aoSalvar: (doc, e, ms) => salvos.push([doc, e.letras.join(), ms]),
    agora: () => t,
    ...opcoes,
  });
  const avisos = vi.fn();
  p.assinar(avisos);
  return { p, enviados, salvos, avisos, passar: (ms: number) => (t += ms) };
}

describe('jogada daqui', () => {
  it('atualiza o documento, salva, envia a diferença e avisa', () => {
    const { p, enviados, salvos, avisos, passar } = nova();
    passar(500);
    p.jogar(letra('c'));
    expect(p.doc).toEqual({ 0: casa('C', 1, 'ana') });
    expect(enviados).toEqual([{ 0: casa('C', 1, 'ana') }]);
    expect(salvos.at(-1)).toEqual([p.doc, p.estado.letras.join(), 500]);
    expect(avisos).toHaveBeenCalledTimes(1);
    expect(p.ler()).toBe(p.estado);
  });
  it('navegar e verificar não enviam nada; recomeçar é ignorado', () => {
    const { p, enviados, avisos } = nova();
    p.jogar(letra('z'));
    const depois = p.estado;
    p.jogar({ tipo: 'recomecar' });
    expect(p.estado).toBe(depois);
    p.jogar({ tipo: 'girar' });
    p.jogar({ tipo: 'verificar', alcance: 'grade' });
    p.jogar({ tipo: 'esquecerRastro' });
    p.jogar({ tipo: 'esquecerRastro' });
    expect(enviados).toHaveLength(1);
    expect(avisos).toHaveBeenCalledTimes(3); // esquecer rastro vazio não muda nada
  });
  it('limpar é escrita, e revelar vai como revelada', () => {
    const { p, enviados } = nova();
    p.jogar(letra('z'));
    p.jogar({ tipo: 'limpar', alcance: 'grade' });
    expect(enviados.at(-1)).toEqual({ 0: casa('', 2, 'ana') });
    p.jogar({ tipo: 'revelar', alcance: 'letra' });
    expect(enviados.at(-1)).toEqual({ [p.estado.cursor]: casa('C', 3, 'ana', 1) });
  });
  it('a letra que fecha a grade para o cronômetro', () => {
    const { p, passar } = nova({ doc: certo([0]) });
    passar(100);
    p.jogar({ tipo: 'irPara', cel: 0, dir: 'h' });
    p.jogar(letra('c'));
    passar(1000);
    expect([p.estado.concluido, p.cronometro.ms]).toEqual([true, 100]);
  });
  it('com o relógio no teto, a escrita que perde volta atrás na tela e não é enviada', () => {
    const { p, enviados } = nova({ doc: { 0: casa('X', MAX_RELOGIO, 'zz') } });
    p.jogar(letra('c'));
    expect(p.estado.letras[0]).toBe('X');
    expect(enviados).toEqual([]);
  });
  it('se a jogada fecha a grade e a escrita perde pelo teto, o documento acompanha a tela', () => {
    const { p, enviados } = nova({ doc: { ...certo([0]), 0: casa('X', MAX_RELOGIO, 'zz') } });
    p.jogar({ tipo: 'irPara', cel: 0, dir: 'h' });
    p.jogar(letra('c'));
    expect(p.estado.concluido).toBe(true);
    expect(enviados.at(-1)).toEqual({ 0: casa('C', MAX_RELOGIO, 'ana', 1) });
    expect(p.doc[0]).toEqual(enviados.at(-1)![0]);
  });
});

describe('o que vem do outro', () => {
  it('aplica, salva e avisa, sem devolver', () => {
    const { p, enviados, salvos, avisos } = nova();
    p.receber({ 0: casa('C') });
    expect(p.estado.letras[0]).toBe('C');
    expect(enviados).toEqual([]);
    expect([salvos.length, avisos.mock.calls.length]).toEqual([1, 1]);
    p.receber({ 0: casa('C') });
    p.receber({});
    expect([salvos.length, avisos.mock.calls.length]).toEqual([1, 1]);
  });
  it('a conclusão remota para o cronômetro', () => {
    const { p, enviados, passar } = nova({ doc: certo([0]) });
    passar(300);
    p.receber({ 0: casa('C') });
    passar(1000);
    expect([p.estado.concluido, p.cronometro.ms]).toEqual([true, 300]);
    expect(enviados).toEqual([]);
  });
  it('depois do fim, letra errada atrasada não regride e a certa é reafirmada para o outro', () => {
    const { p, enviados } = nova({ doc: certo() });
    p.receber({ 0: casa('Z', 40), 1: casa('', 41) });
    expect(p.estado.concluido).toBe(true);
    expect([p.estado.letras[0], p.estado.letras[1]]).toEqual(['C', 'A']);
    expect(enviados).toEqual([{ 0: casa('C', 42, 'ana'), 1: casa('A', 42, 'ana') }]);
    expect(p.doc[0]).toEqual(casa('C', 42, 'ana'));
  });
  it('mesmo com o relógio no teto a grade certa prevalece', () => {
    const { p, enviados } = nova({ doc: certo() });
    p.receber({ 0: casa('Z', MAX_RELOGIO, 'zz') });
    expect(p.doc[0]).toEqual(casa('C', MAX_RELOGIO, 'ana', 1));
    expect(lerDoc(q, enviados[0])).not.toBeNull();
    expect(p.estado.letras[0]).toBe('C');
    expect(p.estado.reveladas[0]).toBe(true);
  });
  it('a revelada reafirmada continua revelada', () => {
    const { p } = nova({ doc: certo() });
    p.receber({ 0: casa('C', 2, 'bia', 1) });
    expect(p.estado.reveladas[0]).toBe(true);
    expect(p.doc[0]!.v).toBe(1);
  });
});

describe('teclado enquanto o outro escreve', () => {
  it('a correção não toca na casa que o outro acabou de mudar, e o resto cai no lugar certo', () => {
    const { p } = nova();
    p.jogar(letra('c'));
    p.jogar(letra('a'));
    p.receber({ 0: casa('X', 9) });
    p.jogar({ tipo: 'retificar', manter: 0, texto: 'so' });
    p.jogar(letra('s'));
    expect(p.estado.letras.slice(0, 4)).toEqual(['X', 'O', 'S', '']);
    p.jogar({ tipo: 'retificar', manter: 0, texto: 'po' });
    expect(p.estado.letras.slice(0, 4)).toEqual(['X', 'O', '', '']);
    expect(p.estado.cursor).toBe(2);
    // O campo de texto foi zerado: o que vier é palavra nova.
    p.jogar({ tipo: 'esquecerRastro' });
    p.jogar(letra('m'));
    p.jogar({ tipo: 'retificar', manter: 0, texto: 'n' });
    expect(p.estado.letras[2]).toBe('N');
  });
  it('a correção que passa para a palavra seguinte ainda respeita a letra dele', () => {
    const { p } = nova();
    for (const l of 'cas') p.jogar(letra(l));
    p.receber({ 1: casa('X', 9) });
    p.jogar(letra('e'));
    expect(p.estado.cursor).toBeGreaterThan(3);
    p.jogar({ tipo: 'retificar', manter: 1, texto: 'osa' });
    expect(p.estado.letras.slice(0, 4)).toEqual(['C', 'X', 'S', 'A']);
  });
  it('a letra que ele põe à frente não desloca o que digito, letra a letra', () => {
    const { p, enviados } = nova();
    p.jogar(letra('c'));
    p.receber({ 2: casa('X') });
    p.jogar({ tipo: 'esquecerRastro' });
    p.jogar(letra('a'));
    p.receber({ 3: casa('A') });
    for (const l of 'sa') {
      p.jogar({ tipo: 'esquecerRastro' });
      p.jogar(letra(l));
    }
    expect(p.estado.letras.slice(0, 4)).toEqual(['C', 'A', 'S', 'A']);
    expect([p.doc[2]!.a, p.doc[3]!.a]).toEqual(['ana', 'bia']); // a mesma letra por cima não é escrita
    expect(enviados).toHaveLength(3);
  });
  it('nem com o teclado compondo e corrigindo', () => {
    const { p } = nova();
    p.jogar(letra('c'));
    p.receber({ 2: casa('X') });
    p.jogar({ tipo: 'retificar', manter: 0, texto: 'ca' });
    expect(p.estado.cursor).toBe(2);
    p.jogar(letra('s'));
    p.jogar(letra('a'));
    expect(p.estado.letras.slice(0, 4)).toEqual(['C', 'A', 'S', 'A']);
  });
  it('por cima da letra dele o cursor segue pulando a que já estava lá antes', () => {
    const { p } = nova({ doc: { 2: casa('S') } });
    p.jogar(letra('c'));
    p.receber({ 1: casa('X') });
    p.jogar(letra('a'));
    expect(p.estado.cursor).toBe(3);
  });
  it('a letra dele atrás não chama o cursor de volta', () => {
    const { p } = nova();
    p.jogar({ tipo: 'irPara', cel: 1, dir: 'h' });
    for (const l of 'as') p.jogar(letra(l));
    p.receber({ 0: casa('C') });
    p.jogar(letra('a'));
    expect(p.estado.cursor).toBeGreaterThan(3);
  });
  describe('1,5 s sem digitar: já vi a letra dele', () => {
    /** Cursor na 1ª casa de CASA; ele põe a 2ª e a 4ª. */
    const comLetras = () => {
      const x = nova();
      x.p.receber({ 1: casa('A'), 3: casa('A') });
      return x;
    };
    it('depois de pensar, digito só as que faltam e as dele ficam', () => {
      const { p, passar } = comLetras();
      passar(15_000);
      for (const l of 'cs') {
        p.jogar(letra(l));
        p.jogar({ tipo: 'esquecerRastro' });
        passar(500);
      }
      expect(p.estado.letras.slice(0, 4)).toEqual(['C', 'A', 'S', 'A']);
      expect([p.doc[1]!.a, p.doc[3]!.a]).toEqual(['bia', 'bia']);
    });
    it.each([[1499, 1], [1500, 2]])('com %i ms o cursor vai para a casa %i', (ms, cel) => {
      const { p, passar } = comLetras();
      passar(ms);
      p.jogar(letra('c'));
      expect(p.estado.cursor).toBe(cel);
    });
    it('conta da última tecla, não da chegada: quem digita sem parar ainda não viu', () => {
      const { p, passar } = nova();
      p.jogar(letra('c'));
      p.jogar({ tipo: 'esquecerRastro' });
      p.receber({ 3: casa('A') });
      for (const l of 'as') {
        passar(1400); // ao todo 2,8 s: o tempo desde a chegada, sozinho, não basta
        p.jogar(letra(l));
        p.jogar({ tipo: 'esquecerRastro' });
      }
      expect(p.estado.cursor).toBe(3);
    });
    it('uma pausa basta: apagar depois dela não faz esquecer o que já vi', () => {
      const { p, passar } = nova();
      p.jogar(letra('c'));
      p.jogar({ tipo: 'esquecerRastro' });
      p.receber({ 1: casa('A') });
      p.jogar({ tipo: 'irPara', cel: 0, dir: 'h' });
      p.receber({ 1: casa('E', 5) });
      passar(1500);
      p.jogar({ tipo: 'apagar' });
      p.jogar(letra('c'));
      expect(p.estado.cursor).toBe(2);
    });
    it('com a composição aberta a pausa também conta', () => {
      const { p, passar } = nova();
      p.jogar(letra('c'));
      passar(5000);
      p.receber({ 2: casa('S') });
      passar(5000);
      p.jogar(letra('a'));
      expect(p.estado.cursor).toBe(3);
      p.jogar(letra('a'));
      expect(p.estado.letras.slice(0, 4)).toEqual(['C', 'A', 'S', 'A']);
      expect(p.doc[2]!.a).toBe('bia');
    });
    it('compondo sem parar, a correção do teclado conta como digitar', () => {
      const { p, passar } = nova();
      p.jogar(letra('c'));
      p.receber({ 2: casa('X') });
      passar(1000);
      p.jogar({ tipo: 'retificar', manter: 0, texto: 'c' });
      passar(1000);
      p.jogar(letra('a'));
      expect(p.estado.cursor).toBe(2);
    });
    it('fechar a composição não é digitar: a pausa conta da última letra', () => {
      const { p, passar } = nova();
      p.jogar(letra('c'));
      p.receber({ 2: casa('S') });
      passar(1000);
      p.jogar({ tipo: 'esquecerRastro' });
      passar(500);
      p.jogar(letra('a'));
      expect(p.estado.cursor).toBe(3);
    });
    it('a correção do teclado segue sem tocar na casa que ele trocou', () => {
      const { p, passar } = nova();
      for (const l of 'ca') p.jogar(letra(l));
      p.receber({ 0: casa('X', 9) });
      passar(15_000);
      p.jogar({ tipo: 'retificar', manter: 0, texto: 'so' });
      expect(p.estado.letras.slice(0, 3)).toEqual(['X', 'O', '']);
    });
    it('apagar não leva a letra dele por mais que demore', () => {
      const { p, passar } = nova();
      p.jogar(letra('c'));
      p.jogar({ tipo: 'esquecerRastro' });
      p.receber({ 1: casa('A') });
      passar(60_000);
      p.jogar({ tipo: 'apagar' });
      expect(p.estado.letras[1]).toBe('A');
    });
  });
  it('depois de navegar, a letra dele já foi vista e o cursor a pula como sempre', () => {
    const { p } = nova();
    p.jogar(letra('c'));
    p.receber({ 2: casa('S') });
    p.jogar({ tipo: 'irPara', cel: 1, dir: 'h' });
    p.jogar(letra('a'));
    expect(p.estado.cursor).toBe(3);
  });
  it('ao entrar noutra palavra, o que ele escreveu antes conta como escrito', () => {
    const { p } = nova();
    for (const l of 'cas') p.jogar(letra(l));
    p.receber({ 10: casa('L'), 12: casa('L') });
    p.jogar(letra('a'));
    expect(p.estado.cursor).toBe(11);
    p.jogar(letra('u'));
    expect(p.estado.cursor).toBe(13);
  });
  it('corrige normalmente quando o outro mexeu longe', () => {
    const { p } = nova();
    p.jogar(letra('c'));
    p.receber({ 20: casa('X') });
    p.jogar({ tipo: 'retificar', manter: 0, texto: 'd' });
    expect(p.estado.letras[0]).toBe('D');
    p.receber({ 0: casa('D', 99) });
    expect(p.estado.rastro).toHaveLength(1);
  });
});

describe('apagar não leva a letra que o outro acabou de pôr', () => {
  const marcas = ['letras', 'lapis', 'verificadas', 'erradas'] as const;
  it('depois do salto de pista, só o cursor volta', () => {
    const { p, enviados } = nova({ doc: certo(brancas.filter((i) => i > 2)) });
    p.jogar({ tipo: 'irPara', cel: 3, dir: 'h' });
    p.jogar(letra('x'));
    expect(p.estado.volta).toEqual({ cursor: 3, dir: 'h' });
    p.receber({ 3: casa('A', 9) });
    const antes = p.estado;
    p.jogar({ tipo: 'apagar' });
    for (const k of marcas) expect(p.estado[k]).toEqual(antes[k]);
    expect(p.estado).toMatchObject({ cursor: 3, dir: 'h', volta: null });
    expect(p.doc[3]).toEqual(casa('A', 9));
    expect(enviados).toHaveLength(1);
    // Já viu a letra: apagar de novo é de propósito.
    p.jogar({ tipo: 'apagar' });
    expect(p.estado.letras[3]).toBe('');
  });
  it('na casa do cursor, a letra dele fica', () => {
    const { p, enviados } = nova();
    p.jogar(letra('c'));
    p.jogar(letra('x'));
    p.receber({ 2: casa('S', 9) });
    p.jogar({ tipo: 'verificar', alcance: 'letra' });
    p.receber({ 2: casa('T', 20) });
    p.jogar({ tipo: 'apagar' });
    expect(p.estado.letras.slice(0, 3)).toEqual(['C', 'X', 'T']);
    expect([p.estado.cursor, enviados.length]).toEqual([2, 2]);
  });
  it('o teclado zerando o rastro sozinho não desfaz a proteção', () => {
    const { p } = nova();
    p.jogar(letra('c'));
    p.receber({ 1: casa('A', 9) });
    p.jogar({ tipo: 'esquecerRastro' });
    p.jogar({ tipo: 'apagar' });
    expect(p.estado.letras[1]).toBe('A');
  });
  it('outra jogada encerra a proteção, e letra minha apaga como sempre', () => {
    const { p } = nova();
    p.jogar(letra('c'));
    p.receber({ 1: casa('A', 9) });
    p.jogar({ tipo: 'girar' });
    p.jogar({ tipo: 'irPara', cel: 1, dir: 'h' });
    p.jogar({ tipo: 'apagar' });
    expect(p.estado.letras[1]).toBe('');
    p.receber({ 20: casa('X') });
    p.jogar({ tipo: 'irPara', cel: 0, dir: 'h' });
    p.receber({ 21: casa('Y') });
    p.jogar({ tipo: 'apagar' });
    expect(p.estado.letras[0]).toBe('');
  });
});

describe('começo', () => {
  it('monta o estado pelo documento e guarda só o que é deste aparelho', () => {
    const { p } = nova({ doc: { 0: casa('C') }, local: { cursor: 10, dir: 'h', dicas: [1, 0, 0, 0, 0, 0], revelacoes: 2 } });
    expect(p.estado).toMatchObject({ cursor: 10, dir: 'h', revelacoes: 2, dicas: [1, 0, 0, 0, 0, 0] });
    expect(p.estado.letras[0]).toBe('C');
  });
  it('documento já fechado nasce concluído e com o relógio parado', () => {
    const { p, passar } = nova({ doc: certo() });
    passar(1000);
    expect([p.estado.concluido, p.cronometro.ms]).toEqual([true, 0]);
  });
  it('não usa o progresso nem os recordes do quadro', () => {
    const set = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('não era para ler'); }, setItem: set, removeItem: set });
    const { p } = nova({ doc: certo([0]) });
    p.jogar({ tipo: 'irPara', cel: 0, dir: 'h' });
    p.jogar(letra('c'));
    p.salvar();
    expect(set).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('duas réplicas com rede ruim', () => {
  it('convergem depois de um retrato completo', () => {
    let fins = 0;
    let reafirmacoes = 0;
    for (let semente = 1; semente <= 600; semente++) {
      const s = sorteio(semente);
      const de = <T,>(v: T[]) => v[Math.floor(s() * v.length)]!;
      const filas: [Doc[], Doc[]] = [[], []];
      let recebendo = false;
      const lados = [0, 1].map((k) => new PartidaDupla(q, {
        autor: k ? 'bia' : 'ana',
        cronometro: new Cronometro(),
        // A rede passa por JSON e pela validação, como no canal de verdade.
        aoMudar: (d) => {
          if (recebendo) reafirmacoes++;
          filas[1 - k]!.push(lerDoc(q, JSON.parse(JSON.stringify(d)))!);
        },
        aoSalvar: () => {},
        // Metade das partidas começa quase pronta, para o fim acontecer no meio da confusão.
        doc: semente % 2 ? certo([brancas[0]!, brancas[1]!, brancas[2]!]) : {},
      }));
      const entregar = (k: number, d: Doc) => {
        recebendo = true;
        lados[k]!.receber(d);
        recebendo = false;
      };
      for (let passo = 0; passo < 120; passo++) {
        const k = s() < 0.5 ? 0 : 1;
        const p = lados[k]!;
        const sorte = s();
        if (sorte < 0.6) {
          const cel = semente % 2 && s() < 0.7 ? brancas[Math.floor(s() * 4)]! : de(brancas);
          p.jogar({ tipo: 'irPara', cel, dir: de(['h', 'v']) });
          const x = s();
          if (x < 0.6) p.jogar(letra(s() < 0.75 ? q.solucao[cel]! : de(['X', 'Z'])));
          else if (x < 0.75) p.jogar({ tipo: 'apagar' });
          else if (x < 0.77) p.jogar({ tipo: 'revelar', alcance: 'letra' });
          else if (x < 0.8) p.jogar({ tipo: 'limpar', alcance: 'palavra' });
          else p.jogar({ tipo: 'retificar', manter: 0, texto: de(['A', 'B']) });
        } else {
          const fila = filas[k]!;
          if (!fila.length) continue;
          const i = Math.floor(s() * fila.length);
          const d = fila[i]!;
          if (s() < 0.8) fila.splice(i, 1); // senão entrega de novo depois
          if (s() < 0.75) entregar(k, d); // senão perdeu
        }
      }
      filas[0].length = filas[1].length = 0;
      const [a, b] = [lados[0]!, lados[1]!];
      const [da, db] = [a.doc, b.doc];
      entregar(0, db);
      entregar(1, da);
      for (let voltas = 0; filas[0].length || filas[1].length; voltas++) {
        expect(voltas, `semente ${semente}`).toBeLessThan(10);
        for (const k of [0, 1]) for (const d of filas[k]!.splice(0)) entregar(k, d);
      }
      expect(a.doc, `semente ${semente}`).toEqual(b.doc);
      expect(a.estado.letras, `semente ${semente}`).toEqual(b.estado.letras);
      expect(a.estado.reveladas, `semente ${semente}`).toEqual(b.estado.reveladas);
      expect(a.estado.concluido, `semente ${semente}`).toBe(b.estado.concluido);
      expect(juntar(a.doc, b.doc)).toBe(a.doc);
      for (const i of brancas) expect(a.estado.letras[i], `semente ${semente} casa ${i}`).toBe(a.doc[i]?.l ?? '');
      if (a.estado.concluido) fins++;
    }
    // Se nada disso acontecer, o teste não está exercitando o que promete.
    expect(fins).toBeGreaterThan(30);
    expect(reafirmacoes).toBeGreaterThan(5);
  });
});
