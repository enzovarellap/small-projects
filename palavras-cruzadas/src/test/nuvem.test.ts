import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const P = 'entrelinhas:v1:';
type Doc = { id: string; data: () => Record<string, unknown> | undefined };
type Ouvir = (s: { docs: Doc[]; metadata: { fromCache: boolean } }) => void;
const doc = (id: string, v: unknown, t: unknown): Doc => ({ id, data: () => ({ v, t }) });

let disco: Map<string, string>;
let pagina: EventTarget & { hidden?: boolean };
let janela: EventTarget;
/** O que chegou ao banco, em ordem. */
let gravados: [string, Record<string, unknown>][];
let responder: () => Promise<void>;

/** Banco do artifact com a mesma forma do de verdade: `ouvir` recebe a primeira leitura. */
const banco = (ouvir: (ok: Ouvir, erro: () => void) => void, id: string | null = 'eu') => {
  const parar = vi.fn();
  const caminhos: string[] = [];
  const claude = {
    use: async (nome: string) =>
      nome === 'user' ? { id: async () => id } : {
        collection: (c: string) => {
          caminhos.push(c);
          return {
            doc: (d: string) => ({ set: (x: Record<string, unknown>) => (gravados.push([d, x]), responder()) }),
            onSnapshot: (ok: Ouvir, erro: () => void) => (ouvir(ok, erro), parar),
          };
        },
      },
  };
  vi.stubGlobal('claude', claude);
  return { parar, caminhos };
};
const comDocs = (...docs: Doc[]) => banco((ok) => setTimeout(() => ok({ docs, metadata: { fromCache: false } })));
const carregar = () => import('../lib/nuvem');
const conectar = async () => {
  const m = await carregar();
  const fim = m.conectarNuvem();
  await vi.advanceTimersByTimeAsync(1);
  await fim;
  return m;
};

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: 1_000_000 });
  disco = new Map();
  gravados = [];
  responder = async () => {};
  pagina = new EventTarget();
  janela = new EventTarget();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', pagina);
  vi.stubGlobal('addEventListener', janela.addEventListener.bind(janela));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disco.get(k) ?? null, setItem: (k: string, v: string) => void disco.set(k, v), removeItem: (k: string) => void disco.delete(k),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('sem banco', () => {
  it('fora do artifact não conecta e segue no localStorage', async () => {
    const m = await conectar();
    expect(m.versaoNuvem()).toBe(0);
    m.nuvem.setItem(`${P}nome`, '"ana"');
    expect(disco.get(`${P}nome`)).toBe('"ana"');
    m.nuvem.removeItem(`${P}nome`);
    expect(m.nuvem.getItem(`${P}nome`)).toBeNull();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(gravados).toEqual([]);
  });
  it('módulo carrega onde nem existe página', async () => {
    vi.stubGlobal('document', undefined);
    expect((await carregar()).nuvem.getItem('x')).toBeNull();
  });
  it.each([['sem login', null], ['sem permissão para o banco', undefined]])('%s, não abre coleção nenhuma', async (_, id) => {
    const { caminhos } = banco(() => {}, id ?? null);
    if (id === undefined) vi.stubGlobal('claude', { use: async () => null });
    expect((await conectar()).versaoNuvem()).toBe(0);
    expect(caminhos).toEqual([]);
  });
  it('banco que falha ao abrir avisa no console e não derruba o jogo', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('claude', { use: async () => { throw new Error('fora do ar'); } });
    expect((await conectar()).versaoNuvem()).toBe(0);
    expect(aviso).toHaveBeenCalledWith('Banco do artifact indisponível', expect.any(Error));
  });
  it('com o armazenamento bloqueado guarda em memória o que sincroniza e acusa o que não sincroniza', async () => {
    const nao = () => { throw new Error('bloqueado'); };
    vi.stubGlobal('localStorage', { getItem: nao, setItem: nao, removeItem: nao });
    const { nuvem } = await conectar();
    nuvem.setItem(`${P}nome`, '"ana"');
    expect(nuvem.getItem(`${P}nome`)).toBe('"ana"');
    expect(() => nuvem.setItem(`${P}teste`, '1')).toThrow('sem armazenamento');
    nuvem.removeItem(`${P}nome`);
    expect(nuvem.getItem(`${P}nome`)).toBeNull();
  });
  it('carimbos estragados não impedem de abrir', async () => {
    disco.set('entrelinhas:carimbos', '5');
    const { nuvem } = await carregar();
    nuvem.setItem(`${P}nome`, '"ana"');
    expect(JSON.parse(disco.get('entrelinhas:carimbos')!)).toEqual({ [`${P}nome`]: 1_000_000 });
  });
});

describe('primeira leitura', () => {
  it('ignora a cópia de cache e espera a resposta do banco; depois dela, para de ouvir', async () => {
    let ouvir!: Ouvir;
    const { parar, caminhos } = banco((ok) => (ouvir = ok));
    const m = await carregar();
    const avisado = vi.fn();
    const sair = m.assinarNuvem(avisado);
    const fim = m.conectarNuvem();
    await vi.advanceTimersByTimeAsync(1);
    expect(caminhos).toEqual(['data/users/eu']);
    ouvir({ docs: [doc('nome', '"velho"', 9)], metadata: { fromCache: true } });
    expect(m.nuvem.getItem(`${P}nome`)).toBeNull();
    ouvir({ docs: [doc('nome', '"novo"', 9)], metadata: { fromCache: false } });
    await fim;
    expect(m.nuvem.getItem(`${P}nome`)).toBe('"novo"');
    expect([m.versaoNuvem(), avisado.mock.calls.length, parar.mock.calls.length]).toEqual([1, 1, 1]);
    ouvir({ docs: [doc('nome', '"tarde"', 99)], metadata: { fromCache: false } });
    expect(m.nuvem.getItem(`${P}nome`)).toBe('"novo"');
    sair();
    comDocs();
    await conectar();
    expect(m.versaoNuvem()).toBe(2);
    expect(avisado).toHaveBeenCalledTimes(1);
  });
  it('resposta que chega antes de o ouvinte ser devolvido também encerra a escuta', async () => {
    const { parar } = banco((ok) => ok({ docs: [doc('ultimo', '7', 9)], metadata: { fromCache: false } }));
    expect((await conectar()).nuvem.getItem(`${P}ultimo`)).toBe('7');
    expect(parar).toHaveBeenCalledTimes(1);
  });
  it('erro na leitura libera a tela, sem passar a gravar', async () => {
    banco((_, erro) => setTimeout(erro));
    const { nuvem } = await conectar();
    nuvem.setItem(`${P}nome`, '"ana"');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(gravados).toEqual([]);
  });
  it('documento estranho é ignorado; vale o mais novo, e o daqui sobe se for ele', async () => {
    disco.set(`${P}quadro:1`, 'daqui');
    disco.set(`${P}quadro:2`, 'daqui');
    disco.set(`${P}quadro:3`, 'igual');
    disco.set('entrelinhas:carimbos', JSON.stringify({ [`${P}quadro:1`]: 10, [`${P}quadro:2`]: 10, [`${P}quadro:3`]: 10 }));
    comDocs(
      doc('quadro-1', 'de la', 20), doc('quadro-2', 'de la', 5), doc('quadro-3', 'igual', 10),
      doc('segredo', 'x', 99), doc('quadro-4', 4, 99), doc('quadro-5', 'x', 'ontem'), { id: 'quadro-6', data: () => undefined },
    );
    const { nuvem } = await conectar();
    expect([1, 2, 3, 4, 5, 6].map((n) => nuvem.getItem(`${P}quadro:${n}`))).toEqual(['de la', 'daqui', 'igual', null, null, null]);
    expect(nuvem.getItem(`${P}segredo`)).toBeNull();
    await vi.advanceTimersByTimeAsync(10);
    expect(gravados).toEqual([['quadro-2', { v: 'daqui', t: 10 }]]);
  });
  it('guardado sem carimbo perde para o banco, menos se o horário de lá não faz sentido', async () => {
    disco.set(`${P}quadro:1`, 'daqui');
    disco.set(`${P}quadro:2`, 'daqui');
    comDocs(doc('quadro-1', 'de la', 1), doc('quadro-2', 'de la', -1));
    const { nuvem } = await conectar();
    expect([1, 2].map((n) => nuvem.getItem(`${P}quadro:${n}`))).toEqual(['de la', 'daqui']);
    await vi.advanceTimersByTimeAsync(10);
    expect(gravados).toEqual([['quadro-2', { v: 'daqui', t: 0 }]]);
  });
  it.each([['de lá é mais novo', 20, 'la'], ['daqui é mais novo', 5, 'aqui']])('recordes dos dois lados se juntam; no mesmo quadro vale o mais novo: o %s', async (_, t, vale) => {
    disco.set(`${P}recordes`, JSON.stringify({ 1: 'aqui', 2: 'aqui' }));
    disco.set('entrelinhas:carimbos', JSON.stringify({ [`${P}recordes`]: 10 }));
    comDocs(doc('recordes', JSON.stringify({ 2: 'la', 3: 'la' }), t));
    const { nuvem } = await conectar();
    expect(JSON.parse(nuvem.getItem(`${P}recordes`)!)).toEqual({ 1: 'aqui', 2: vale, 3: 'la' });
    await vi.advanceTimersByTimeAsync(10);
    expect(gravados.map(([d]) => d)).toEqual(['recordes']);
  });
  it('o mesmo duelo dos dois lados não perde tempo já feito', async () => {
    const duelo = (marcas: unknown[]) => ({ quando: 1, marcas, id: 'eueu', rivais: [] });
    disco.set(`${P}duelos`, JSON.stringify({ m2010203gabc: duelo([null, null, null]), soaqui: duelo([1]) }));
    disco.set('entrelinhas:carimbos', JSON.stringify({ [`${P}duelos`]: 50 }));
    comDocs(doc('duelos', JSON.stringify({ m2010203gabc: duelo([100, 200, null]), sola: duelo([2]) }), 10));
    const { nuvem } = await conectar();
    const junto = JSON.parse(nuvem.getItem(`${P}duelos`)!);
    expect(junto.m2010203gabc.marcas).toEqual([100, 200, null]);
    expect(Object.keys(junto).sort()).toEqual(['m2010203gabc', 'soaqui', 'sola']);
  });
  it('o que foi jogado antes de o banco responder sobe; o apagado não volta', async () => {
    let ouvir!: Ouvir;
    banco((ok) => (ouvir = ok));
    const m = await carregar();
    const fim = m.conectarNuvem();
    await vi.advanceTimersByTimeAsync(1);
    m.nuvem.setItem(`${P}nome`, '"ana"');
    m.nuvem.setItem(`${P}ultimo`, '3');
    m.nuvem.removeItem(`${P}ultimo`);
    ouvir({ docs: [], metadata: { fromCache: false } });
    await fim;
    await vi.advanceTimersByTimeAsync(2000);
    expect(gravados.map(([d, x]) => [d, x.v])).toEqual([['nome', '"ana"'], ['ultimo', '']]);
  });
});

describe('gravação', () => {
  const quadro = (letras: string, ms: number) => JSON.stringify({ letras, ms });
  it('junta as mudanças por 1,5 s e não gasta escrita quando só o tempo andou', async () => {
    comDocs();
    const { nuvem } = await conectar();
    nuvem.setItem(`${P}quadro:1`, quadro('A', 1));
    nuvem.setItem(`${P}quadro:1`, quadro('AB', 2));
    nuvem.setItem(`${P}quadro:1`, quadro('AB', 2)); // igual: nem conta
    await vi.advanceTimersByTimeAsync(1400);
    expect(gravados).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(gravados.map(([, x]) => x.v)).toEqual([quadro('AB', 2)]);
    nuvem.setItem(`${P}quadro:1`, quadro('AB', 5000));
    await vi.advanceTimersByTimeAsync(59_000);
    expect(gravados).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1100);
    expect(gravados).toHaveLength(2);
  });
  it('o que foi apagado antes de subir sobe vazio, e não com o valor velho', async () => {
    comDocs();
    const { nuvem } = await conectar();
    nuvem.setItem(`${P}nome`, 'ana');
    nuvem.removeItem(`${P}nome`);
    await vi.advanceTimersByTimeAsync(1600);
    expect(gravados.map(([d, x]) => [d, x.v])).toEqual([['nome', '']]);
  });
  it('sobe só o que venceu, e tudo ao esconder ou fechar a página', async () => {
    comDocs();
    const { nuvem } = await conectar();
    nuvem.setItem(`${P}quadro:1`, quadro('A', 1));
    await vi.advanceTimersByTimeAsync(1600);
    nuvem.setItem(`${P}quadro:1`, quadro('A', 2)); // só o tempo: daqui a um minuto
    nuvem.setItem(`${P}nome`, '"ana"');
    await vi.advanceTimersByTimeAsync(1600);
    expect(gravados.map(([d]) => d)).toEqual(['quadro-1', 'nome']);
    pagina.hidden = false;
    pagina.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1);
    expect(gravados).toHaveLength(2);
    pagina.hidden = true;
    pagina.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1);
    expect(gravados).toHaveLength(3);
    nuvem.setItem(`${P}nome`, '"bia"');
    janela.dispatchEvent(new Event('pagehide'));
    await vi.advanceTimersByTimeAsync(1);
    expect(gravados.at(-1)).toEqual(['nome', { v: '"bia"', t: expect.any(Number) }]);
  });
  it('uma gravação por vez: a que chega no meio espera a primeira', async () => {
    comDocs();
    const { nuvem } = await conectar();
    let soltar!: () => void;
    responder = () => new Promise((r) => (soltar = r));
    nuvem.setItem(`${P}nome`, '"ana"');
    await vi.advanceTimersByTimeAsync(1600);
    nuvem.setItem(`${P}nome`, '"bia"');
    janela.dispatchEvent(new Event('pagehide'));
    expect(gravados).toHaveLength(1);
    responder = async () => {};
    soltar();
    await vi.advanceTimersByTimeAsync(1600);
    expect(gravados.map(([, x]) => x.v)).toEqual(['"ana"', '"bia"']);
  });
  it.each(['unavailable', 'resource_exhausted'])('%s: tenta de novo em 15 s', async (code) => {
    comDocs();
    const { nuvem } = await conectar();
    responder = async () => { throw { code }; };
    nuvem.setItem(`${P}nome`, '"ana"');
    await vi.advanceTimersByTimeAsync(1600);
    expect(gravados).toHaveLength(1);
    responder = async () => {};
    await vi.advanceTimersByTimeAsync(14_000);
    expect(gravados).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1100);
    expect(gravados).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(gravados).toHaveLength(2);
  });
  it('o que mudou enquanto a gravação falhava mantém o prazo curto', async () => {
    comDocs();
    const { nuvem } = await conectar();
    responder = async () => {
      nuvem.setItem(`${P}nome`, '"bia"');
      responder = async () => {};
      throw { code: 'unavailable' };
    };
    nuvem.setItem(`${P}nome`, '"ana"');
    await vi.advanceTimersByTimeAsync(3200);
    expect(gravados.map(([, x]) => x.v)).toEqual(['"ana"', '"bia"']);
  });
  it.each([['permission_denied', { code: 'permission_denied' }], ['erro vazio', null]])('%s: para de gravar e o jogo segue local', async (_, erro) => {
    comDocs();
    const { nuvem } = await conectar();
    responder = async () => { throw erro; };
    nuvem.setItem(`${P}nome`, '"ana"');
    nuvem.setItem(`${P}ultimo`, '2');
    await vi.advanceTimersByTimeAsync(1600);
    nuvem.setItem(`${P}nome`, '"bia"');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(gravados).toHaveLength(1);
    expect(nuvem.getItem(`${P}nome`)).toBe('"bia"');
  });
});
