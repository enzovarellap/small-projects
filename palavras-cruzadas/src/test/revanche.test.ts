import { describe, expect, it, vi } from 'vitest';
import { Armazenamento } from '../lib/armazenamento';
import { TEMAS_DAS_DIRETAS, TOTAL_DIRETAS } from '../lib/diretasDuelo';
import { juntarDuelo, lerCodigo, lerDuelo, novoDuelo, type Duelo, type Marca } from '../lib/duelo';
import { lerRegistro, registroDe, somar } from '../lib/placarGeral';
import { criarRevanche, escolher, lerPedido, meuIdCom, origemDe, outroVale, pedidosDe, trocado, type Pedido } from '../lib/revanche';

const O = 'm2010203gabc';
const X = 'm2040506gaaa';
const Y = 'm2070809gbbb';
const duelo = (id: string, minhas: Marca[], rivais: [string, string, Marca[]][] = [], quando = 1): Duelo =>
  ({ ...novoDuelo(quando, minhas.length, true), id, marcas: minhas, rivais: rivais.map(([i, nome, marcas]) => ({ id: i, nome, marcas })) });
const deposito = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};

describe('código da revanche', () => {
  it('mantém as regras, evita as diretas que já saíram e é igual em aparelhos com o mesmo histórico', () => {
    const jogados = [O, 'm3101112habc'];
    const novo = criarRevanche(O, TEMAS_DAS_DIRETAS, jogados);
    expect(novo).toBe(criarRevanche(O, TEMAS_DAS_DIRETAS, jogados));
    const { diretas, ...regras } = lerCodigo(novo, TOTAL_DIRETAS)!;
    expect(regras).toEqual({ nivel: 'm', pessoas: 2, dica: 20, banco: true });
    expect(diretas).toHaveLength(3);
    expect(diretas.filter((d) => [1, 2, 3, 10, 11, 12].includes(d))).toEqual([]);
    expect(criarRevanche(O, TEMAS_DAS_DIRETAS, [...jogados, novo])).not.toBe(novo);
  });
  it('duelo de tema continua no tema, mesmo já tendo jogado todas', () => {
    const temas = [null, null, 'mar', 'mar', 'mar', 'mar', null];
    const novo = criarRevanche('m20304gabc', temas, ['m20304gabc']);
    expect([...lerCodigo(novo, 7)!.diretas].sort()).toEqual([5, 6]);
    expect(lerCodigo(criarRevanche('m2030405gabc', temas, ['m2030405gabc']), 7)!.diretas).toHaveLength(3);
  });
  it('na primeira versão o código é igual para todos: duplas diferentes não caem na mesma revanche', () => {
    const da = (...quem: string[]) => criarRevanche('010203', TEMAS_DAS_DIRETAS, ['010203'], quem);
    expect(da('anaa', 'beto')).toBe(da('beto', 'anaa'));
    expect(da('anaa', 'beto')).not.toBe(da('caio', 'dora'));
  });
  it('convite de quem já jogou comigo mantém meu id', () => {
    const g: [string, Duelo][] = [[O, duelo('euuu', [1], [['beto', 'beto', [1]]])]];
    expect(meuIdCom([{ id: 'beto' }], g)).toBe('euuu');
    expect(meuIdCom([{ id: 'caio' }, {}], g)).toBeUndefined();
  });
  it('sai também de link da primeira versão', () => expect(lerCodigo(criarRevanche('010203', TEMAS_DAS_DIRETAS, []), TOTAL_DIRETAS)).toMatchObject({ nivel: 'm', pessoas: 2, dica: 0, banco: false }));
});

describe('pedido vindo de fora', () => {
  it('só aceita código que existe, com as mesmas regras, e que não é o próprio duelo', () => {
    expect(lerPedido(X, O, TOTAL_DIRETAS)).toBe(X);
    for (const ruim of [O, undefined, null, 7, {}, [X], '', 'javascript:alert(1)', `${X}-ana`, 'm2990506gaaa', 'm3040506gaaa', 'd2040506gaaa', 'm20405gaaa', 'm2040506haaa'])
      expect(lerPedido(ruim, O, TOTAL_DIRETAS), String(ruim)).toBeUndefined();
  });
  it('recado de estranho e o meu próprio não contam', () => {
    const d = duelo('euuu', [1], [['beto', 'beto', [1]]]);
    expect(pedidosDe(d, [{ id: 'xxxx', revanche: X }, { id: 'euuu', revanche: X }, { id: 'beto', revanche: Y, comecou: true }, { id: 'beto' }])).toEqual([{ codigo: Y, comecou: true }]);
  });
  it('a origem só vale se eu terminei aquele duelo com quem diz isso', () => {
    const g = [{ id: 'beto', de: O }];
    expect(origemDe(g, [[O, duelo('euuu', [100], [['beto', 'beto', [1]]])]])).toBe(O);
    expect(origemDe(g, [[O, duelo('euuu', [null], [['beto', 'beto', [1]]])]])).toBeNull();
    expect(origemDe(g, [[O, duelo('euuu', [100], [['caio', 'caio', [1]]])]])).toBeNull();
    expect(origemDe(g, [])).toBeNull();
  });
});

describe('convergência', () => {
  it('menor código; quem já começou ganha', () => {
    expect(escolher([])).toBeNull();
    expect(escolher([{ codigo: Y, comecou: false }, { codigo: X, comecou: false }])).toBe(X);
    expect(escolher([{ codigo: Y, comecou: true }, { codigo: X, comecou: false }])).toBe(Y);
    expect(outroVale(Y, { comecou: false }, null, [{ codigo: X, comecou: false }])).toBe(X);
    expect(outroVale(X, { comecou: false }, null, [{ codigo: Y, comecou: false }])).toBeNull();
    expect(outroVale(Y, null, { codigo: X, comecou: false }, [])).toBe(X);
  });
  it('com recados atrasados e fora de ordem, todos param no mesmo duelo e ninguém sai de jogo começado', () => {
    let s = 1;
    const sorte = () => (s = (s * 48271) % 2147483647) / 2147483647;
    const codigos = ['m2040506gaaa', 'm2040506gbbb', 'm2040506gccc', 'm2040506gddd'];
    for (let vez = 0; vez < 3000; vez++) {
      const n = 2 + Math.floor(sorte() * 3);
      const gente: Pedido[] = codigos.slice(0, n).map((codigo) => ({ codigo, comecou: false })).sort(() => sorte() - 0.5);
      const visto: (Pedido | null)[][] = gente.map(() => gente.map(() => null));
      const fila: [number, number, Pedido][] = [];
      const contar = (i: number) => gente.forEach((_, j) => j !== i && fila.push([i, j, { ...gente[i]! }]));
      const entregar = (k: number) => {
        const [de, para, p] = fila.splice(k, 1)[0]!;
        visto[para]![de] = p;
        const eu = gente[para]!;
        const vale = outroVale(eu.codigo, eu, null, visto[para]!.filter((x) => x !== null));
        if (vale && !eu.comecou) {
          gente[para] = { codigo: vale, comecou: false };
          contar(para);
        }
      };
      gente.forEach((_, i) => contar(i));
      let comecados = 0;
      while (fila.length) {
        if (sorte() < 0.05 && comecados < 2) {
          const i = Math.floor(sorte() * n);
          if (!gente[i]!.comecou) comecados++;
          gente[i] = { ...gente[i]!, comecou: true };
          contar(i);
        }
        // De cada pessoa os recados chegam em ordem, mas atrasam de jeito diferente para cada um.
        const k = Math.floor(sorte() * fila.length);
        entregar(fila.findIndex(([a, b]) => a === fila[k]![0] && b === fila[k]![1]));
      }
      const jogando = new Set(gente.filter((g) => g.comecou).map((g) => g.codigo));
      const finais = new Set(gente.filter((g) => !g.comecou).map((g) => g.codigo));
      expect(finais.size).toBeLessThanOrEqual(1);
      if (jogando.size && finais.size) expect([...finais][0]).toBe([...jogando].sort()[0]);
      if (!jogando.size) expect(finais.size).toBe(1);
    }
  });
});

describe('revanche guardada', () => {
  it('sobrevive a gravar, ler e juntar; código estranho cai', () => {
    const a = new Armazenamento(deposito());
    a.gravarDuelo(O, { ...duelo('euuu', [100, 200, 300]), revanche: X, de: '010203' });
    expect(a.lerDuelo(O)).toMatchObject({ revanche: X, de: '010203' });
    const ruim = lerDuelo({ marcas: [null], revanche: '<b>', de: 9 })!;
    expect('revanche' in ruim || 'de' in ruim).toBe(false);
    expect(juntarDuelo({ ...duelo('euuu', [1]), revanche: X }, { ...duelo('euuu', [1]), de: Y })).toMatchObject({ revanche: X, de: Y });
    expect(juntarDuelo({ ...duelo('euuu', [1]), revanche: X }, { ...duelo('euuu', [1]), revanche: Y }).revanche).toBe(Y);
  });
  it('outra aba com o duelo terminado não apaga a revanche, mas duelo por jogar pode voltar a valer', () => {
    const a = new Armazenamento(deposito());
    a.gravarDuelo(O, { ...duelo('euuu', [100]), revanche: X });
    a.gravarDuelo(O, duelo('euuu', [100]));
    expect(a.lerDuelo(O)!.revanche).toBe(X);
    a.gravarDuelo(Y, { ...duelo('euuu', [null]), revanche: X });
    a.gravarDuelo(Y, duelo('euuu', [null]));
    expect(a.lerDuelo(Y)!.revanche).toBeUndefined();
  });
  it('duas abas gravam ao mesmo tempo: o duelo que a minha apagou volta', () => {
    const dep = deposito();
    const a = new Armazenamento(dep);
    a.gravarDuelo(O, { ...duelo('euuu', [100]), quando: 1 });
    const daOutra = JSON.stringify({ [Y]: { ...duelo('euuu', [null]), quando: 9 }, [O]: duelo('euuu', [null]), [X]: 'lixo' });
    a.devolverDuelos(daOutra);
    expect(a.lerDuelos().map(([c, d]) => [c, d.marcas])).toEqual([[Y, [null]], [O, [100]]]);
    // Nada falta: não grava, senão uma aba acordaria a outra sem fim.
    const grava = vi.spyOn(dep, 'setItem');
    for (const x of [daOutra, null, '{', '[]']) a.devolverDuelos(x);
    for (let i = 0; i < 40; i++) a.gravarDuelo(`m2${String(i + 10)}aaaa`, { ...duelo('euuu', [null]), quando: 100 + i });
    grava.mockClear();
    a.devolverDuelos(daOutra);
    expect(grava).not.toHaveBeenCalled();
  });
  it('aba parada não apaga o que outra jogou, e quem está à frente vale', () => {
    const a = new Armazenamento(deposito());
    a.gravarDuelo(O, duelo('euuu', [100, 200, null], [['beto', 'beto', [1, null, null]]]));
    a.gravarDuelo(O, { ...duelo('euuu', [100, null, null]), inicio: 5 });
    expect(a.lerDuelo(O)).toMatchObject({ marcas: [100, 200, null], inicio: null, rivais: [{ id: 'beto' }] });
    a.gravarDuelo(O, { ...a.lerDuelo(O)!, inicio: 50 });
    a.gravarDuelo(O, { ...a.lerDuelo(O)!, inicio: 40 }); // custo de dica
    expect(a.lerDuelo(O)!.inicio).toBe(40);
    a.gravarDuelo(O, { ...a.lerDuelo(O)!, inicio: null, marcas: [100, 200, 300] });
    expect(a.lerDuelo(O)).toMatchObject({ marcas: [100, 200, 300], inicio: null });
    const d = a.lerDuelo(O)!;
    expect(a.comGuardado(O, d)).toBe(d);
    // A revanche trocou enquanto esta aba estava parada: ela segue a troca, e quem troca consegue gravar.
    a.gravarDuelo(O, { ...d, revanche: Y });
    a.gravarDuelo(O, { ...d, revanche: X });
    expect(a.comGuardado(O, { ...d, revanche: Y }).revanche).toBe(X);
  });
  it('sem armazenamento, o duelo e o placar valem enquanto a página está aberta', () => {
    const cheio = { ...deposito(), setItem: () => { throw new Error('cheio'); } };
    for (const a of [new Armazenamento(null), new Armazenamento(cheio)]) {
      a.gravarDuelo(O, duelo('euuu', [100], [['beto', 'beto', [200]]]));
      expect(a.lerDuelo(O)!.id).toBe('euuu');
      expect(somar(a.lerPlacar())[0]).toMatchObject({ nome: 'beto', v: 1 });
    }
  });
  it('trocado é só o que perdeu a vez sem ninguém jogar', () => {
    expect(trocado({ ...duelo('euuu', [null]), revanche: X })).toBe(true);
    expect(trocado({ ...duelo('euuu', [100]), revanche: X })).toBe(false);
    expect(trocado(duelo('euuu', [null]))).toBe(false);
  });
});

describe('placar geral', () => {
  const venci = (nome: string, id = 'beto', quando = 1) => duelo('euuu', [100], [[id, nome, [200]]], quando);
  const perdi = (nome: string, id = 'beto', quando = 1) => duelo('euuu', [300], [[id, nome, [200]]], quando);
  it('conta só duelo terminado por todos', () => {
    expect(registroDe(venci('beto'), 2)!.rivais).toEqual([{ id: 'beto', nome: 'beto', r: 'v' }]);
    expect(registroDe(duelo('euuu', [200], [['beto', 'beto', [200]]]), 2)!.rivais[0]!.r).toBe('e');
    expect(registroDe(duelo('euuu', [100], [['beto', 'beto', [null]]]), 2)).toBeNull();
    expect(registroDe(venci('beto'), 3)).toBeNull();
  });
  it('em grupo só o campeão pontua, igual dos dois lados', () => {
    const g = (eu: number, b: number, c: number) => registroDe(duelo('euuu', [eu], [['beto', 'beto', [b]], ['caio', 'caio', [c]]]), 3)?.rivais.map((r) => r.nome + r.r);
    expect(g(100, 200, 300)).toEqual(['betov', 'caiov']);
    expect(g(300, 200, 100)).toEqual(['caiod']);
    expect(g(100, 100, 300)).toBeUndefined();
  });
  it('soma por nome, segue o id de quem trocou de apelido e põe o mais recente na frente', () => {
    const r = (d: Duelo) => registroDe(d, 2)!;
    expect(somar({
      a: r(venci('beto', 'aaaa', 1)), b: r(perdi('beto', 'bbbb', 2)), c: r(venci('betao', 'bbbb', 5)), d: r(venci('leo', 'llll', 4)),
    })).toEqual([{ nome: 'betao', v: 2, d: 1, e: 0 }, { nome: 'leo', v: 1, d: 0, e: 0 }]);
  });
  it('dois rivais com o mesmo apelido num grupo não viram um só com duas vitórias', () => {
    const r = registroDe(duelo('euuu', [100], [['aaaa', 'ana', [200]], ['bbbb', 'ana', [300]]]), 3)!;
    expect(somar({ a: r })).toEqual([{ nome: 'ana', v: 1, d: 0, e: 0 }, { nome: 'ana', v: 1, d: 0, e: 0 }]);
  });
  const codigo = (i: number) => `m201g${String.fromCharCode(97 + Math.floor(i / 26))}${String.fromCharCode(97 + (i % 26))}a`;
  it('não encolhe quando a lista de duelos descarta os antigos, nem soma duas vezes', () => {
    const a = new Armazenamento(deposito());
    for (let i = 0; i < 60; i++) {
      a.gravarDuelo(codigo(i), venci('beto', 'beto', i));
      a.gravarDuelo(codigo(i), venci('beto', 'beto', i));
    }
    expect(a.lerDuelos()).toHaveLength(40);
    expect(somar(a.lerPlacar())).toEqual([{ nome: 'beto', v: 60, d: 0, e: 0 }]);
    expect(somar(a.lerPlacar())[0]!.v).toBe(60);
  });
  it('conta os duelos guardados antes de existir placar, inclusive o que sai da lista na primeira gravação', () => {
    const dep = deposito();
    dep.setItem('entrelinhas:v1:duelos', JSON.stringify(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [codigo(i), venci('beto', 'beto', i)]))));
    expect(somar(new Armazenamento(dep).lerPlacar())[0]!.v).toBe(40);
    dep.removeItem('entrelinhas:v1:placar');
    const a = new Armazenamento(dep);
    a.gravarDuelo(codigo(50), duelo('euuu', [null], [], 99));
    expect(a.lerDuelo(codigo(0))).toBeNull();
    expect(somar(a.lerPlacar())[0]!.v).toBe(40);
  });
  it('registro corrompido não derruba nem conta', () => {
    for (const x of [null, 3, 'v', {}, { rivais: [] }, { rivais: [null, { r: 'z' }] }]) expect(lerRegistro(x)).toBeNull();
    expect(lerRegistro({ quando: 'ontem', rivais: [{ id: 'X', nome: '<b>Zé', r: 'v' }] })).toEqual({ quando: 0, rivais: [{ nome: 'bze', r: 'v' }] });
    const dep = deposito();
    dep.setItem('entrelinhas:v1:placar', '{"a":7,"b":');
    expect(new Armazenamento(dep).lerPlacar()).toEqual({});
  });
});
