import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirCanal } from '../lib/canal';
import type { Canal } from '../lib/canal';
import { abrirCofre, LIMITE, RETRATO, VIVO } from '../lib/cofre';
import type { Cofre, Evento } from '../lib/cofre';

const SEGREDO = 'AAECAwQFBgcICQoLDA0ODw';
const A = 'wss://a';
const B = 'wss://b';
const INICIO = 1_800_000_000_000;
const DIA = 24 * 3600;
/** Guardado antes do relógio falso: deixa o WebCrypto terminar. */
const folga = (globalThis as unknown as { setImmediate: (f: (v?: unknown) => void) => void }).setImmediate;

type Filtro = { kinds?: number[]; '#d'?: string[]; authors?: string[]; since?: number; limit?: number };
/** Relay de mentira: guarda o retrato mais novo de cada autor e, como alguns de verdade, também os vivos, que deveria só repassar. */
class Relay {
  guardados = new Map<string, Evento>();
  vivos: Evento[] = [];
  /** Há relay que trata limit 0 como sem limite. */
  entendeZero = true;
  conexoes: Falso[] = [];
  recebidos: { t: number; e: Evento }[] = [];
  pedidos: { id: string; filtro: Filtro; todos: Filtro[] }[] = [];
  /** Aceita conexões. */
  noAr = true;
  /** Parece aberto, mas nada passa. */
  mudo = false;
  resposta: (e: Evento) => unknown[] | null = (e) => ['OK', e.id, true, ''];
  aoPedir: (id: string) => unknown[] | null = (id) => ['EOSE', id];

  abertas = () => this.conexoes.filter((c) => c.readyState === 1);
  espalhar(e: unknown) {
    this.abertas().forEach((c) => c.entregar(['EVENT', 'dupla', e]));
  }
  tratar(c: Falso, texto: string) {
    if (this.mudo) return;
    const [tipo, a, ...filtros] = JSON.parse(texto) as [string, unknown, ...Filtro[]];
    if (tipo === 'REQ') {
      this.pedidos.push({ id: a as string, filtro: filtros[0]!, todos: filtros });
      // Como os de verdade: em cada filtro os mais novos primeiro, até o limite; repetido entre filtros sai uma vez.
      const saem = filtros.flatMap((f) =>
        [...this.guardados.values(), ...this.vivos]
          .filter((e) => (f.kinds?.includes(e.kind) ?? true) && e.created_at >= (f.since ?? 0) && (f.authors?.includes(e.pubkey) ?? true))
          .sort((x, y) => y.created_at - x.created_at)
          .slice(0, f.limit === 0 && !this.entendeZero ? undefined : f.limit),
      );
      for (const e of new Set(saem)) c.entregar(['EVENT', a, e]);
      const r = this.aoPedir(a as string);
      if (r) c.entregar(r);
      return;
    }
    const e = a as Evento;
    this.recebidos.push({ t: performance.now(), e });
    const r = this.resposta(e);
    if (r?.[2] === true) {
      if (e.kind === RETRATO) {
        if ((this.guardados.get(e.pubkey)?.created_at ?? -1) >= e.created_at) return c.entregar(['OK', e.id, false, 'replaced: have newer event']);
        this.guardados.set(e.pubkey, e);
      } else this.vivos.push(e);
      this.espalhar(e);
    }
    if (r) c.entregar(r);
  }
  de = (tipo: number) => this.recebidos.filter((r) => r.e.kind === tipo);
}

const relays = new Map<string, Relay>();
const relay = (url: string) => {
  let r = relays.get(url);
  if (!r) relays.set(url, (r = new Relay()));
  return r;
};

class Falso {
  static readonly OPEN = 1;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {
    if (url.includes(' ')) throw new SyntaxError('endereço');
    const r = relay(url);
    r.conexoes.push(this);
    setTimeout(() => {
      if (this.readyState !== 0 || url.includes('preso')) return;
      if (!r.noAr) return this.cair();
      this.readyState = 1;
      this.onopen?.();
    }, 5);
  }
  send(t: string) {
    if (this.readyState !== 1) throw new Error('envio com a conexão fechada');
    setTimeout(() => relay(this.url).tratar(this, t), 5);
  }
  entregar(m: unknown) {
    this.cru(JSON.stringify(m));
  }
  cru(data: unknown) {
    if (this.readyState === 1) this.onmessage?.({ data });
  }
  close() {
    this.readyState = 3;
  }
  cair() {
    this.readyState = 3;
    this.onclose?.();
  }
}

let ocupados = 0;
const conta = async <T>(p: Promise<T>) => {
  ocupados++;
  try {
    return await p;
  } finally {
    ocupados--;
  }
};
/** O WebCrypto responde fora do relógio falso: conta o que falta para o teste poder esperar. */
const cofreDe = async (semente: string, segredo = SEGREDO): Promise<Cofre> => {
  const c = await abrirCofre(segredo, semente.repeat(64));
  return { ...c, cifrar: (t, d) => conta(c.cifrar(t, d)), decifrar: (a, t, x) => conta(c.decifrar(a, t, x)) };
};
const assentar = async () => {
  for (let livres = 0; livres < 2; livres = ocupados ? 0 : livres + 1) await new Promise((r) => folga(r));
};
const avancar = async (ms: number) => {
  await assentar();
  for (let t = 0; t < ms; t += 50) {
    vi.advanceTimersByTime(Math.min(50, ms - t));
    await assentar();
  }
};

let tela: EventTarget & { hidden: boolean };
let janela: EventTarget;
let abertos: Canal[] = [];
const abrir = (cofre: Cofre, urls = [A], conhecidos?: string[]) => {
  const x = { recebidos: [] as unknown[], autores: [] as string[], rede: [] as string[] };
  const canal = abrirCanal(cofre, urls, {
    aoReceber: (autor, dados) => {
      x.autores.push(autor);
      x.recebidos.push(dados);
    },
    aoMudarRede: (e) => x.rede.push(e),
  }, conhecidos);
  abertos.push(canal);
  return { ...x, canal };
};
const segundos = () => Math.floor(Date.now() / 1000);
/** Evento montado à mão, como um relay ou uma pessoa mal-intencionada faria. */
const evento = async (c: Cofre, tipo: number, corpo: unknown, quando = segundos()) => c.assinar(tipo, await c.cifrar(tipo, corpo), quando);

/** Gente sem o segredo, com assinatura válida e a etiqueta da sala: passa por qualquer relay honesto. */
const estranhos = async (n: number, tipo: number, quando = segundos()) => {
  const fora = await cofreDe('z', 'EAECAwQFBgcICQoLDA0ODw');
  const lixo = await fora.cifrar(tipo, { n: 1, d: 1 });
  return Promise.all(Array.from({ length: n }, async (_, i) => (await cofreDe(String.fromCharCode(0x100 + i))).assinar(tipo, lixo, quando)));
};

let ana: Cofre;
let beto: Cofre;
beforeEach(async () => {
  vi.useFakeTimers({ now: INICIO });
  relays.clear();
  tela = Object.assign(new EventTarget(), { hidden: false });
  janela = new EventTarget();
  vi.stubGlobal('WebSocket', Falso);
  vi.stubGlobal('document', tela);
  vi.stubGlobal('addEventListener', janela.addEventListener.bind(janela));
  vi.stubGlobal('removeEventListener', janela.removeEventListener.bind(janela));
  ana = await cofreDe('a');
  beto = await cofreDe('b');
});
afterEach(async () => {
  abertos.forEach((c) => c.fechar());
  abertos = [];
  await avancar(3100);
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('conversa', () => {
  it('vivo e retrato chegam uma vez só, mesmo por dois relays, e o eco não volta a quem mandou', async () => {
    const a = abrir(ana, [A, B]);
    const b = abrir(beto, [A, B, A]);
    await avancar(100);
    expect(relay(A).conexoes).toHaveLength(2);
    a.canal.vivo({ v: 1 });
    a.canal.retrato({ r: 1 });
    await avancar(200);
    expect(b.recebidos).toHaveLength(2);
    expect(b.recebidos).toEqual(expect.arrayContaining([{ v: 1 }, { r: 1 }]));
    expect(b.autores).toEqual([ana.pubkey, ana.pubkey]);
    expect(a.recebidos).toEqual([]);
  });

  it('nada legível sai do aparelho, e as etiquetas são só a sala e a validade', async () => {
    const a = abrir(ana);
    await avancar(100);
    a.canal.vivo({ nome: 'Maria' });
    a.canal.retrato({ nome: 'Maria' });
    await avancar(100);
    const saiu = JSON.stringify([relay(A).recebidos, relay(A).pedidos]);
    expect(saiu).not.toContain('Maria');
    expect(saiu).not.toContain(SEGREDO);
    expect(relay(A).de(VIVO)[0]!.e.tags).toEqual([['d', ana.sala]]);
    const r = relay(A).de(RETRATO)[0]!.e;
    expect(r.tags).toEqual([['d', ana.sala], ['expiration', String(r.created_at + 7 * DIA)]]);
  });

  it('quem abre depois recebe o retrato guardado; quem recarrega recebe também o próprio', async () => {
    const a = abrir(ana);
    a.canal.retrato({ r: 1 });
    await avancar(100);
    a.canal.fechar();
    const b = abrir(beto);
    const deNovo = abrir(ana);
    await avancar(100);
    expect(b.recebidos).toEqual([{ r: 1 }]);
    expect(deNovo.recebidos).toEqual([{ r: 1 }]);
  });

  it('entrega em ordem de chegada', async () => {
    const b = abrir(beto);
    await avancar(100);
    const es = await Promise.all(Array.from({ length: 20 }, (_, i) => evento(ana, VIVO, { n: i + 1, d: { i, x: 'x'.repeat(i % 2 ? 1 : 7000) } })));
    es.forEach((e) => relay(A).espalhar(e));
    await avancar(50);
    expect(b.recebidos.map((d) => (d as { i: number }).i)).toEqual(es.map((_, i) => i));
  });

  it('um ouvinte que quebra não impede a entrega seguinte', async () => {
    const recebidos: unknown[] = [];
    const canal = abrirCanal(beto, [A], {
      aoReceber: (_, d) => {
        recebidos.push(d);
        throw new Error('tela');
      },
      aoMudarRede: () => undefined,
    });
    abertos.push(canal);
    await avancar(100);
    for (const n of [1, 2]) relay(A).espalhar(await evento(ana, VIVO, { n, d: n }));
    await avancar(50);
    expect(recebidos).toEqual([1, 2]);
  });

  it('mensagem que não cifra é ignorada e não trava as seguintes', async () => {
    const a = abrir(ana);
    const b = abrir(beto);
    await avancar(100);
    const grande = { x: 'x'.repeat(LIMITE) };
    a.canal.vivo(grande);
    a.canal.retrato(grande);
    a.canal.vivo({ v: 1 });
    await avancar(100);
    a.canal.retrato({ r: 1 });
    await avancar(2100);
    expect(b.recebidos).toEqual([{ v: 1 }, { r: 1 }]);
  });
});

describe('vivo guardado pelo relay', () => {
  const velhos = async () => {
    const a = abrir(ana);
    await avancar(100);
    a.canal.retrato({ r: 1 });
    a.canal.vivo({ v: 'velho' });
    await avancar(100);
    a.canal.fechar();
    expect(relay(A).vivos).toHaveLength(1);
  };

  it.each([[true], [false]])('não chega a quem abre depois; o novo chega (relay entende limit 0: %s)', async (entende) => {
    relay(A).entendeZero = entende;
    await velhos();
    const b = abrir(beto);
    await avancar(100);
    expect(b.recebidos).toEqual([{ r: 1 }]);
    const a = abrir(ana);
    await avancar(100);
    a.canal.vivo({ v: 'novo' });
    await avancar(100);
    expect(b.recebidos).toEqual([{ r: 1 }, { v: 'novo' }]);
  });

  it('muitos vivos guardados não tiram o lugar do retrato', async () => {
    await velhos();
    for (let i = 0; i < 60; i++) relay(A).vivos.push(await evento(ana, VIVO, { n: i + 1, d: i }, segundos() + 60));
    const b = abrir(beto);
    await avancar(100);
    expect(b.recebidos).toEqual([{ r: 1 }]);
  });

  it('o mesmo vivo barrado num relay entra pelo outro que o mandou agora', async () => {
    relay(A).aoPedir = () => null;
    const b = abrir(beto, [A, B]);
    await avancar(100);
    const e = await evento(ana, VIVO, { n: 1, d: 1 });
    relay(A).espalhar(e);
    await avancar(50);
    expect(b.recebidos).toEqual([]);
    relay(B).espalhar(e);
    await avancar(50);
    expect(b.recebidos).toEqual([1]);
  });

  it('ao refazer o pedido na mesma conexão, espera o fim de todos os pedidos abertos', async () => {
    const b = abrir(beto);
    await avancar(100);
    relay(A).aoPedir = () => null;
    tela.dispatchEvent(new Event('visibilitychange'));
    tela.dispatchEvent(new Event('visibilitychange'));
    await avancar(50);
    const [ws] = relay(A).abertas();
    const manda = async (n: number) => {
      relay(A).espalhar(await evento(ana, VIVO, { n, d: n }));
      await avancar(50);
    };
    await manda(1);
    ws!.entregar(['EOSE', 'dupla']);
    await manda(2);
    ws!.entregar(['EOSE', 'vida']);
    await manda(3);
    expect(b.recebidos).toEqual([]);
    ws!.entregar(['EOSE', 'dupla']);
    await manda(4);
    expect(b.recebidos).toEqual([4]);
  });

  it('relay que manda eventos mas nunca o EOSE só cala os vivos por 5 s, também depois de refazer o pedido', async () => {
    relay(A).aoPedir = () => null;
    const b = abrir(beto);
    await avancar(100);
    relay(A).espalhar(await evento(ana, RETRATO, { n: 1, d: 'retrato' }));
    relay(A).espalhar(await evento(ana, VIVO, { n: 1, d: 'cedo' }));
    await avancar(5000);
    relay(A).espalhar(await evento(ana, VIVO, { n: 2, d: 'depois' }));
    await avancar(50);
    expect(b.recebidos).toEqual(['retrato', 'depois']);
    relay(A).aoPedir = (id) => ['EOSE', id];
    tela.dispatchEvent(new Event('visibilitychange'));
    await avancar(50);
    relay(A).espalhar(await evento(ana, VIVO, { n: 3, d: 'já' }));
    await avancar(50);
    expect(relay(A).conexoes).toHaveLength(1);
    expect(b.recebidos).toEqual(['retrato', 'depois', 'já']);
  });
});

describe('o que vem de fora é hostil', () => {
  it('id repetido com conteúdo adulterado não bloqueia o verdadeiro', async () => {
    const b = abrir(beto);
    await avancar(100);
    const e = await evento(ana, VIVO, { n: 1, d: 'certo' });
    relay(A).espalhar({ ...e, content: `AAAA${e.content.slice(4)}` });
    relay(A).espalhar({ ...e, sig: '0'.repeat(128) });
    relay(A).espalhar(e);
    await avancar(50);
    expect(b.recebidos).toEqual(['certo']);
  });

  it('id já visto é descartado antes de conferir a assinatura', async () => {
    const conferir = vi.fn(beto.conferir);
    const b = abrir({ ...beto, conferir: conferir as unknown as Cofre['conferir'] });
    await avancar(100);
    const e = await evento(ana, VIVO, { n: 1, d: 1 });
    for (let i = 0; i < 4; i++) relay(A).espalhar(e);
    await avancar(50);
    expect(conferir).toHaveBeenCalledTimes(1);
    expect(b.recebidos).toEqual([1]);
  });

  it('número menor ou igual ao último visto é repetição, por autor e por tipo', async () => {
    const b = abrir(beto);
    const caio = await cofreDe('c');
    await avancar(100);
    const manda = async (c: Cofre, tipo: number, n: unknown, d: unknown) => relay(A).espalhar(await evento(c, tipo, { n, d }));
    await manda(ana, VIVO, 5, 'v5');
    await manda(ana, VIVO, 5, 'v5 de novo');
    await manda(ana, VIVO, 4, 'v4');
    await manda(ana, RETRATO, 4, 'r4');
    await manda(caio, VIVO, 1, 'caio');
    await manda(ana, VIVO, 6, 'v6');
    await avancar(50);
    expect(b.recebidos).toEqual(['v5', 'r4', 'caio', 'v6']);
  });

  it('corpo cifrado fora do formato é ignorado', async () => {
    const b = abrir(beto);
    await avancar(100);
    for (const corpo of [null, 7, [], {}, { n: 1 }, { n: '1', d: 1 }, { n: 1.5, d: 1 }, { n: 0, d: 1 }, { n: 2 ** 53, d: 1 }]) relay(A).espalhar(await evento(ana, VIVO, corpo));
    await avancar(50);
    expect(b.recebidos).toEqual([]);
  });

  it('mensagem do relay fora do padrão é ignorada sem exceção', async () => {
    const b = abrir(beto);
    await avancar(100);
    const [ws] = relay(A).abertas();
    const bom = await evento(ana, VIVO, { n: 1, d: 1 });
    const outra = await cofreDe('a', 'EAECAwQFBgcICQoLDA0ODw');
    for (const cru of ['', 'x', 'null', '7', '{}', '[]', '["EVENT"]', '["OK"]', '["NOTICE"]', '["CLOSED"]', '["AUTH","x"]', new ArrayBuffer(4), `["EVENT","dupla","${'x'.repeat(2 * LIMITE)}"]`]) ws!.cru(cru);
    const maus: unknown[] = [
      null, 7, 'x', [], {},
      { ...bom, kind: 1 }, { ...bom, id: 1 }, { ...bom, tags: null }, { ...bom, tags: [] }, { ...bom, tags: [null] }, { ...bom, tags: [['d', 'outra']] },
      { ...bom, tags: [['d', 'outra'], ['d', beto.sala]] }, { ...bom, created_at: '1' }, { ...bom, content: null }, { ...bom, pubkey: 'x' },
      await evento(outra, VIVO, { n: 1, d: 1 }), // outra sala
      ana.assinar(VIVO, await outra.cifrar(VIVO, { n: 1, d: 1 }), segundos()), // assinado, mas sem o segredo
    ];
    maus.forEach((e) => relay(A).espalhar(e));
    await avancar(50);
    expect(b.recebidos).toEqual([]);
    relay(A).espalhar(bom);
    await avancar(50);
    expect(b.recebidos).toEqual([1]);
    expect(b.rede).toEqual(['ligando', 'ligado']);
  });

  it('evento de mais de um dia no futuro é ignorado', async () => {
    const b = abrir(beto);
    await avancar(100);
    relay(A).espalhar(await evento(ana, VIVO, { n: 1, d: 'longe' }, segundos() + DIA + 5));
    relay(A).espalhar(await evento(ana, VIVO, { n: 2, d: 'perto' }, segundos() + DIA - 5));
    await avancar(50);
    expect(b.recebidos).toEqual(['perto']);
  });

  it('no máximo 8 autores por sala, contando o próprio; estranho sem o segredo não ocupa vaga', async () => {
    const b = abrir(beto);
    await avancar(100);
    const semSegredo = await cofreDe('z', 'EAECAwQFBgcICQoLDA0ODw');
    const gente = await Promise.all([...'cdefghij'].map((s) => cofreDe(s)));
    for (const c of gente) {
      const falso = c.assinar(VIVO, await semSegredo.cifrar(VIVO, { n: 1, d: 1 }), segundos());
      relay(A).espalhar(falso);
    }
    const es = await Promise.all(gente.map((c, i) => evento(c, VIVO, { n: 1, d: i })));
    es.forEach((e) => relay(A).espalhar(e));
    await avancar(50);
    expect(b.recebidos).toEqual([0, 1, 2, 3, 4, 5, 6]);
    relay(A).espalhar(await evento(gente[7]!, VIVO, { n: 2, d: 'sobrou' }));
    relay(A).espalhar(await evento(gente[0]!, VIVO, { n: 2, d: 'segue' }));
    await avancar(50);
    expect(b.recebidos.slice(7)).toEqual(['segue']);
  });

  it('enxurrada de quem abre a cifra: 60 assinaturas por segundo em cada relay, e a memória de ids não cresce sem fim', async () => {
    let conferidas = 0;
    const falso = (e: unknown): e is Evento => (conferidas++, !!e);
    abrir({ ...beto, conferir: falso, decifrar: () => conta(Promise.resolve({ n: 1, d: 1 })) }, [A, B]);
    await avancar(1000);
    const base = await evento(ana, VIVO, { n: 1, d: 1 });
    const id = (i: number) => i.toString(16).padStart(64, '0');
    for (let i = 0; i < 200; i++) relay(A).espalhar({ ...base, id: id(i) });
    await assentar();
    expect(conferidas).toBe(60);
    relay(B).espalhar({ ...base, id: id(199) });
    await assentar();
    expect(conferidas).toBe(61);
    for (let i = 200; i < 1400; i++) {
      if (i % 50 === 0) await avancar(1000);
      relay(A).espalhar({ ...base, id: id(i) });
    }
    await avancar(1000);
    expect(conferidas).toBe(1261);
    relay(A).espalhar({ ...base, id: id(1399) });
    await assentar();
    expect(conferidas).toBe(1261);
    relay(A).espalhar({ ...base, id: id(0) });
    await assentar();
    expect(conferidas).toBe(1262);
  });

  it('enxurrada de estranhos não gasta assinatura nem cala o par', async () => {
    const conferir = vi.fn(beto.conferir);
    const b = abrir({ ...beto, conferir: conferir as unknown as Cofre['conferir'] }, [A], [ana.pubkey]);
    await avancar(1000);
    (await estranhos(100, VIVO)).forEach((e) => relay(A).espalhar(e));
    relay(A).espalhar(await evento(ana, VIVO, { n: 1, d: 'ana' }));
    await avancar(50);
    expect(b.recebidos).toEqual(['ana']);
    expect(conferir).toHaveBeenCalledTimes(1);
    const caio = await cofreDe('c'); // ainda desconhecido: entra assim que a enxurrada dá folga
    relay(A).espalhar(await evento(caio, VIVO, { n: 1, d: 'caio' }));
    await avancar(50);
    expect(b.recebidos).toEqual(['ana', 'caio']);
  });

  it('espera para abrir: 60 de estranhos por relay, sem tirar o lugar do par nem do outro relay', async () => {
    const abertas: string[] = [];
    const b = abrir({ ...beto, decifrar: (a, t, x) => (abertas.push(a), beto.decifrar(a, t, x)) }, [A, B], [ana.pubkey]);
    await avancar(100);
    const [e] = await estranhos(1, VIVO);
    for (let i = 0; i < 600; i++) relay(A).espalhar({ ...e!, id: String(i) });
    relay(B).espalhar({ ...e!, id: 'b' });
    relay(A).espalhar(await evento(ana, VIVO, { n: 1, d: 'par' }));
    await avancar(50);
    expect(abertas).toHaveLength(62);
    expect(b.recebidos).toEqual(['par']);
    relay(A).espalhar({ ...e!, id: 'depois' });
    await avancar(50);
    expect(abertas).toHaveLength(63);
  });

  it('espera para abrir: nem em nome do par um relay guarda mais de 500', async () => {
    let abertas = 0;
    const b = abrir({ ...beto, decifrar: (a, t, x) => (abertas++, beto.decifrar(a, t, x)) }, [A], [ana.pubkey]);
    await avancar(100);
    const e = await evento(ana, VIVO, { n: 1, d: 1 });
    const falso = { ...e, content: `AAAA${e.content.slice(4)}` };
    for (let i = 0; i < 900; i++) relay(A).espalhar({ ...falso, id: String(i) });
    await avancar(50);
    expect(abertas).toBe(500);
    relay(A).espalhar(e);
    await avancar(50);
    expect(b.recebidos).toEqual([1]);
  });

  it('tamanho que este app nunca manda é recusado antes de entrar na espera', async () => {
    let abertas = 0;
    const b = abrir({ ...beto, decifrar: (a, t, x) => (abertas++, beto.decifrar(a, t, x)) }, [A], [ana.pubkey]);
    await avancar(100);
    const vivo = await evento(ana, VIVO, { n: 1, d: 'x'.repeat(8000) });
    const retrato = await evento(ana, RETRATO, { n: 1, d: 'x'.repeat(8300) });
    const maus: Evento[] = [
      { ...vivo, content: '' }, { ...vivo, content: vivo.content.slice(4) }, { ...vivo, content: `${vivo.content}AAAA` },
      { ...vivo, content: retrato.content }, { ...retrato, content: 'A'.repeat(720) }, { ...retrato, content: 'A'.repeat(LIMITE) },
      { ...vivo, tags: [...vivo.tags, ['x', 'x'.repeat(5000)]] }, { ...vivo, id: 'x'.repeat(5000) },
    ];
    maus.forEach((e) => relay(A).espalhar(e));
    await avancar(50);
    expect(abertas).toBe(0);
    relay(A).espalhar(vivo);
    relay(A).espalhar(retrato);
    await avancar(50);
    expect(b.recebidos).toHaveLength(2);
  });

  it('falha inesperada ao abrir não cala a mensagem seguinte', async () => {
    let vezes = 0;
    const b = abrir({ ...beto, decifrar: (a, t, x) => (vezes++ ? beto.decifrar(a, t, x) : Promise.reject(new Error('cofre'))) });
    await avancar(100);
    for (const n of [1, 2]) relay(A).espalhar(await evento(ana, VIVO, { n, d: n }));
    await avancar(50);
    expect(b.recebidos).toEqual([2]);
  });

  it('enchente guardada no relay não esconde o retrato de quem já é conhecido', async () => {
    const a = abrir(ana);
    a.canal.retrato({ r: 1 });
    await avancar(100);
    a.canal.fechar();
    for (const e of await estranhos(60, RETRATO, segundos() + 600)) relay(A).guardados.set(e.pubkey, e);
    const b = abrir(beto, [A], [ana.pubkey]);
    await avancar(100);
    expect(b.recebidos).toEqual([{ r: 1 }]);
    expect(relay(A).pedidos.at(-1)!.todos[2]).toEqual({ kinds: [RETRATO], '#d': [beto.sala], authors: [beto.pubkey, ana.pubkey] });
  });

  it('quem provou ter o segredo passa a ser pedido pelo nome ao religar; estranho não', async () => {
    abrir(beto);
    await avancar(100);
    relay(A).espalhar(await evento(ana, VIVO, { n: 1, d: 1 }));
    (await estranhos(3, VIVO)).forEach((e) => relay(A).espalhar(e));
    await avancar(50);
    relay(A).abertas()[0]!.cair();
    await avancar(1100);
    expect(relay(A).pedidos.map((p) => p.todos[2]!.authors)).toEqual([[beto.pubkey], [beto.pubkey, ana.pubkey]]);
  });

  it('conhecido tem vaga guardada mesmo com a sala cheia por quem tem o link', async () => {
    const b = abrir(beto, [A], [ana.pubkey]);
    await avancar(100);
    for (const s of 'cdefghij') relay(A).espalhar(await evento(await cofreDe(s), VIVO, { n: 1, d: s }));
    relay(A).espalhar(await evento(ana, VIVO, { n: 1, d: 'ana' }));
    await avancar(50);
    expect(b.recebidos).toEqual([...'cdefgh', 'ana']);
  });

  it('conhecidos fora do formato, repetidos ou demais não vão ao relay', async () => {
    const chave = (i: number) => String(i).repeat(64);
    abrir(beto, [A], ['', 'x', chave(1).slice(1), 'A'.repeat(64), beto.pubkey, chave(1), ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(chave)]);
    await avancar(100);
    expect(relay(A).pedidos[0]!.todos[2]!.authors).toEqual([beto.pubkey, ...[1, 2, 3, 4, 5, 6, 7].map(chave)]);
  });
});

describe('ritmo', () => {
  it('no máximo 3 eventos em qualquer janela de 1 s por relay, somando vivos e retrato', async () => {
    const a = abrir(ana, [A, B]);
    await avancar(100);
    for (let i = 0; i < 40; i++) {
      a.canal.vivo({ i });
      a.canal.retrato({ i });
      await avancar(150);
    }
    for (const url of [A, B]) {
      const t = relay(url).recebidos.map((r) => r.t);
      expect(t.length).toBeGreaterThan(15);
      for (let i = 3; i < t.length; i++) expect(t[i]! - t[i - 3]!).toBeGreaterThanOrEqual(1000);
    }
  });

  it('a reconexão não zera o ritmo', async () => {
    const a = abrir(ana);
    await avancar(100);
    for (let i = 0; i < 3; i++) a.canal.vivo({ i });
    await avancar(50);
    relay(A).abertas()[0]!.cair();
    janela.dispatchEvent(new Event('online'));
    await avancar(50);
    a.canal.vivo({ i: 3 });
    await avancar(500);
    expect(relay(A).recebidos).toHaveLength(3);
    await avancar(500);
    expect(relay(A).recebidos).toHaveLength(4);
  });

  it('com vivos demais, só o mais novo espera a vez', async () => {
    const a = abrir(ana);
    const b = abrir(beto);
    await avancar(100);
    for (let i = 0; i < 30; i++) a.canal.vivo({ i });
    await avancar(1100);
    expect(b.recebidos).toEqual([0, 1, 2, 29].map((i) => ({ i })));
    await avancar(5000);
    expect(b.recebidos).toHaveLength(4);
  });

  it('retrato: no máximo 1 a cada 2 s, e o último pedido sempre sai', async () => {
    const a = abrir(ana);
    const b = abrir(beto);
    await avancar(100);
    for (let i = 0; i < 25; i++) {
      a.canal.retrato({ i });
      await avancar(100);
    }
    await avancar(2100);
    const t = relay(A).de(RETRATO).map((r) => r.t);
    expect(t).toHaveLength(3);
    for (let i = 1; i < t.length; i++) expect(t[i]! - t[i - 1]!).toBeGreaterThanOrEqual(2000);
    expect(b.recebidos.at(-1)).toEqual({ i: 24 });
  });

  it('o intervalo do retrato vale em cada relay, também com a fila cheia e depois de reconectar', async () => {
    const a = abrir(ana);
    await avancar(100);
    for (let i = 0; i < 60; i++) {
      a.canal.vivo({ i });
      a.canal.retrato({ i });
      if (i % 13 === 12) {
        relay(A).abertas()[0]?.cair();
        janela.dispatchEvent(new Event('online'));
      }
      await avancar(150);
    }
    await avancar(3000);
    const t = relay(A).de(RETRATO).map((r) => r.t);
    expect(t.length).toBeGreaterThan(3);
    for (let i = 1; i < t.length; i++) expect(t[i]! - t[i - 1]!).toBeGreaterThanOrEqual(2000);
  });

  it.each([
    ['OK false', (e: Evento) => ['OK', e.id, false, 'rate-limited: noting too much']],
    ['NOTICE', () => ['NOTICE', 'ERROR: Rate limit exceeded']],
  ])('%s com limite de ritmo: 60 s sem vivos naquele relay, mas com retratos', async (_, limitar) => {
    const a = abrir(ana, [A, B]);
    await avancar(100);
    relay(A).resposta = limitar;
    for (let i = 0; i < 6; i++) a.canal.vivo({ i });
    await avancar(50);
    relay(A).resposta = (e) => ['OK', e.id, true, ''];
    await avancar(3000);
    expect(relay(A).de(VIVO)).toHaveLength(3);
    expect(relay(B).de(VIVO)).toHaveLength(4); // três na hora e o mais novo depois
    a.canal.vivo({ i: 6 });
    a.canal.retrato({ r: 1 });
    await avancar(50_000);
    expect(relay(A).de(VIVO)).toHaveLength(3);
    expect(relay(A).de(RETRATO)).toHaveLength(1);
    await avancar(8000);
    a.canal.vivo({ i: 7 });
    await avancar(100);
    expect(relay(A).de(VIVO)).toHaveLength(4);
  });

  it('recusa por outro motivo não pausa os vivos', async () => {
    const a = abrir(ana);
    await avancar(100);
    relay(A).resposta = (e) => ['OK', e.id, false, 'invalid: x'];
    relay(A).abertas()[0]!.entregar(['NOTICE', 'bem-vindo']);
    a.canal.vivo({ i: 1 });
    await avancar(1000);
    a.canal.vivo({ i: 2 });
    await avancar(100);
    expect(relay(A).de(VIVO)).toHaveLength(2);
  });
});

describe('relógio', () => {
  const horarios = (url = A) => relay(url).de(RETRATO).map((r) => r.e.created_at);

  it('created_at do retrato cresce mesmo com o relógio voltando no tempo', async () => {
    const a = abrir(ana);
    const b = abrir(beto);
    a.canal.retrato({ i: 0 });
    a.canal.vivo({ v: 0 });
    await avancar(100);
    vi.setSystemTime(INICIO - 3600_000);
    a.canal.retrato({ i: 1 });
    a.canal.vivo({ v: 1 });
    await avancar(2100);
    expect(horarios()[1]).toBe(horarios()[0]! + 1);
    expect(b.recebidos.slice(-2)).toEqual([{ v: 1 }, { i: 1 }]);
  });

  // No teste o relógio é um só: com 3 dias de atraso, Beto também passa a ver Ana no futuro e a ignora.
  it.each([[3600, [{ i: 0 }, { i: 1 }, { v: 1 }]], [3 * DIA, [{ i: 0 }, { v: 1 }]]])('recarregou com o relógio %i s atrasado: passa à frente do retrato guardado', async (atraso, ouviu) => {
    const a = abrir(ana);
    const b = abrir(beto);
    a.canal.retrato({ i: 0 });
    await avancar(100);
    a.canal.fechar();
    vi.setSystemTime(Date.now() - atraso * 1000);
    const novo = abrir(ana);
    novo.canal.retrato({ i: 1 });
    await avancar(3000);
    novo.canal.vivo({ v: 1 });
    await avancar(100);
    expect(novo.recebidos).toEqual([{ i: 0 }]);
    expect(horarios().at(-1)).toBeGreaterThan(horarios()[0]!);
    expect(b.recebidos).toEqual(ouviu);
    vi.setSystemTime(Date.now() + atraso * 1000);
    const caio = abrir(await cofreDe('c'));
    await avancar(100);
    expect(caio.recebidos).toEqual([{ i: 1 }]);
  });

  it('retrato guardado que chega antes do primeiro pedido já acerta o relógio', async () => {
    relay(A).guardados.set(ana.pubkey, await evento(ana, RETRATO, { n: INICIO + 9e6, d: { i: 0 } }, INICIO / 1000 + 9000));
    const a = abrir(ana);
    await avancar(100);
    a.canal.retrato({ i: 1 });
    await avancar(100);
    expect(horarios()).toEqual([INICIO / 1000 + 9001]);
  });

  it('guardado igual ao meu não pede outro envio', async () => {
    relay(A).guardados.set(ana.pubkey, await evento(ana, RETRATO, { n: INICIO + 9e6, d: { i: 1 } }, INICIO / 1000 + 9000));
    const a = abrir(ana);
    a.canal.retrato({ i: 1 });
    await avancar(5000);
    expect(relay(A).de(RETRATO)).toHaveLength(1);
  });

  it('retrato meu mais velho que o atual não pede outro envio', async () => {
    const a = abrir(ana);
    await avancar(100);
    const velho = async (i: number) => relay(A).espalhar(await evento(ana, RETRATO, { n: i, d: { i } }, INICIO / 1000 - 100 + i));
    a.canal.retrato({ i: 9 });
    await avancar(100);
    await velho(2);
    await avancar(5000);
    expect(relay(A).de(RETRATO)).toHaveLength(1);
  });

  it('retrato antigo que chega enquanto o primeiro ainda cifra não pede outro envio', async () => {
    let soltar = () => undefined as void;
    const lento: Cofre = { ...ana, cifrar: async (t, d) => (await new Promise<void>((ok) => (soltar = ok)), ana.cifrar(t, d)) };
    const a = abrir(lento);
    await avancar(100);
    a.canal.retrato({ i: 1 });
    await avancar(50);
    relay(A).espalhar(await evento(ana, RETRATO, { n: 1, d: { i: 0 } }, INICIO / 1000 + 9000));
    await avancar(50);
    soltar();
    await avancar(5000);
    expect(horarios()).toEqual([INICIO / 1000 + 9001]);
  });

  it('retrato que não cifra não derruba o recebimento quando chega um guardado meu', async () => {
    const a = abrir(ana);
    await avancar(100);
    const volta: Record<string, unknown> = {};
    volta.eu = volta;
    a.canal.retrato(volta);
    await avancar(100);
    relay(A).espalhar(await evento(ana, RETRATO, { n: INICIO + 9e6, d: 'meu' }));
    relay(A).espalhar(await evento(beto, VIVO, { n: 1, d: 'beto' }));
    await avancar(50);
    expect(a.recebidos).toEqual(['meu', 'beto']);
  });

  it('com um pedido novo na fila, o retrato guardado não traz o antigo de volta', async () => {
    const a = abrir(ana);
    await avancar(100);
    a.canal.retrato({ i: 1 });
    await avancar(100);
    a.canal.retrato({ i: 2 });
    relay(A).espalhar(await evento(ana, RETRATO, { n: INICIO + 9e6, d: { i: 0 } }, INICIO / 1000 + 9000));
    await avancar(6000);
    expect(relay(A).de(RETRATO)).toHaveLength(2);
    expect(horarios()[1]).toBe(INICIO / 1000 + 9001);
  });

  it('duas abas da mesma pessoa não disputam o retrato para sempre', async () => {
    const um = abrir(ana);
    const dois = abrir(ana);
    um.canal.retrato({ aba: 1 });
    dois.canal.retrato({ aba: 2 });
    await avancar(20_000);
    const antes = relay(A).de(RETRATO).length;
    expect(antes).toBeLessThanOrEqual(4);
    await avancar(60_000);
    expect(relay(A).de(RETRATO).length - antes).toBeLessThanOrEqual(3); // só a repetição da conferência
  });
});

describe('conexão', () => {
  it('ligando, ligado, caído e ligado de novo; ao voltar pede os retratos e reenvia o meu', async () => {
    const a = abrir(ana);
    expect(a.rede).toEqual(['ligando']);
    a.canal.retrato({ r: 1 });
    await avancar(100);
    expect(a.rede).toEqual(['ligando', 'ligado']);
    expect(relay(A).pedidos[0]!.filtro).toEqual({ kinds: [VIVO], '#d': [ana.sala], limit: 0 });
    expect(relay(A).pedidos[0]!.todos[1]).toEqual({ kinds: [RETRATO], '#d': [ana.sala], limit: 50 });
    relay(A).guardados.clear();
    relay(A).pedidos = [];
    relay(A).abertas()[0]!.cair();
    expect(a.rede.at(-1)).toBe('caido');
    a.canal.vivo({ perdido: 1 });
    await avancar(1100);
    expect(a.rede).toEqual(['ligando', 'ligado', 'caido', 'ligado']);
    expect(relay(A).pedidos).toHaveLength(1);
    await avancar(1000); // o reenvio respeita os 2 s entre retratos
    expect(relay(A).guardados.size).toBe(1);
    expect(relay(A).de(VIVO)).toHaveLength(0);
  });

  it('com um relay de pé segue ligado', async () => {
    const a = abrir(ana, [A, B]);
    await avancar(100);
    relay(B).noAr = false;
    relay(B).abertas()[0]!.cair();
    await avancar(5000);
    expect(a.rede).toEqual(['ligando', 'ligado']);
  });

  it('a espera dobra até 30 s e só zera depois de 30 s de pé', async () => {
    relay(A).noAr = false;
    const a = abrir(ana);
    const tentativas: number[] = [];
    for (let i = 0, n = 0; i < 1400; i++) {
      await avancar(100);
      if (relay(A).conexoes.length > n) tentativas.push(i / 10), (n = relay(A).conexoes.length);
    }
    const esperas = tentativas.slice(1).map((t, i) => Math.round(t - tentativas[i]!));
    expect(esperas.slice(0, 7)).toEqual([1, 2, 4, 8, 16, 30, 30]);
    expect(a.rede).toEqual(['ligando', 'caido']);
    relay(A).noAr = true;
    await avancar(31_000);
    expect(a.rede.at(-1)).toBe('ligado');
    const religa = async (depois: number) => {
      const n = relay(A).conexoes.length;
      relay(A).abertas()[0]!.cair();
      await avancar(depois);
      return relay(A).conexoes.length - n;
    };
    expect(await religa(1100)).toBe(0);
    await avancar(30_000);
    expect(a.rede.at(-1)).toBe('ligado');
    await avancar(30_000);
    expect(await religa(1100)).toBe(1);
  });

  it('relay que responde e fecha em seguida não é martelado', async () => {
    abrir(ana);
    relay(A).aoPedir = (id) => {
      setTimeout(() => relay(A).abertas().forEach((c) => c.cair()), 1);
      return ['EOSE', id];
    };
    await avancar(60_000);
    expect(relay(A).conexoes).toHaveLength(6); // 0, 1, 3, 7, 15 e 31 s
  });

  it('endereço inválido ou sem cifra no transporte nunca liga', async () => {
    const a = abrir(ana, ['wss://x y', 'ws://aberto', 'https://z']);
    await avancar(4000);
    expect(a.rede).toEqual(['ligando', 'caido']);
    expect(relays.size).toBe(0);
    expect(abrir(ana, []).rede).toEqual(['caido']);
  });

  it('relay que nunca abre ou abre e fica calado é trocado por outra conexão', async () => {
    relay(A).mudo = true;
    const a = abrir(ana, [A, 'wss://preso']);
    await avancar(4000);
    expect(a.rede).toEqual(['ligando']);
    await avancar(8000);
    expect(a.rede).toEqual(['ligando', 'caido']);
    expect(relay(A).conexoes.length).toBeGreaterThan(1);
    expect(relay('wss://preso').conexoes.length).toBeGreaterThan(1);
    relay(A).mudo = false;
    await avancar(10_000);
    expect(a.rede.at(-1)).toBe('ligado');
  });

  it('a cada 25 s confere com um pedido vazio; quem não responde em 5 s cai', async () => {
    const a = abrir(ana);
    a.canal.retrato({ r: 1 });
    await avancar(24_000);
    expect(relay(A).pedidos).toHaveLength(1);
    await avancar(2000);
    expect(relay(A).pedidos).toHaveLength(2);
    expect(relay(A).pedidos[1]!.id).not.toBe(relay(A).pedidos[0]!.id);
    expect(relay(A).pedidos[1]!.filtro.since).toBeGreaterThan(segundos() + DIA);
    expect(relay(A).de(RETRATO)).toHaveLength(1);
    await avancar(10_000);
    expect(relay(A).conexoes).toHaveLength(1);
    relay(A).mudo = true;
    await avancar(19_500);
    expect(a.rede.at(-1)).toBe('caido');
  });

  it('retrato não confirmado vai de novo na conferência', async () => {
    const a = abrir(ana);
    relay(A).resposta = () => null;
    a.canal.retrato({ r: 1 });
    await avancar(26_000);
    expect(relay(A).de(RETRATO)).toHaveLength(2);
  });

  it('ao voltar à tela confere na hora: refaz quem caiu e pede de novo a quem parece aberto', async () => {
    abrir(ana, [A, B]);
    await avancar(100);
    relay(B).noAr = false;
    relay(B).abertas()[0]!.cair();
    await avancar(20_000);
    relay(B).noAr = true;
    tela.hidden = true;
    tela.dispatchEvent(new Event('visibilitychange'));
    await avancar(6000); // passa pela conferência dos 25 s, que não roda com a tela apagada
    expect(relay(A).pedidos).toHaveLength(1);
    relay(B).noAr = false;
    relay(B).abertas().forEach((c) => c.cair());
    await avancar(3000);
    relay(B).noAr = true;
    const n = relay(B).conexoes.length;
    tela.hidden = false;
    tela.dispatchEvent(new Event('visibilitychange'));
    tela.dispatchEvent(new Event('visibilitychange'));
    await avancar(100);
    expect(relay(B).conexoes).toHaveLength(n + 1);
    expect(relay(B).abertas()).toHaveLength(1);
    expect(relay(A).pedidos).toHaveLength(3);
    expect(relay(A).pedidos[2]!.id).toBe(relay(A).pedidos[0]!.id);
  });

  it('relay que recusa a inscrição não conta como ligado, e o pedido inteiro é refeito', async () => {
    relay(A).aoPedir = (id) => ['CLOSED', id, 'auth-required: x'];
    const a = abrir(ana);
    await avancar(6000);
    expect(a.rede).toEqual(['ligando', 'caido']);
    expect(relay(A).conexoes).toHaveLength(1);
    relay(A).aoPedir = (id) => ['EOSE', id];
    await avancar(20_000);
    expect(a.rede.at(-1)).toBe('ligado');
    expect(relay(A).pedidos[1]!.id).toBe(relay(A).pedidos[0]!.id);
  });

  it('recusar só o pedido vazio ainda é sinal de vida', async () => {
    const a = abrir(ana);
    await avancar(100);
    relay(A).aoPedir = (id) => ['CLOSED', id, 'unsupported'];
    await avancar(31_000);
    expect(a.rede).toEqual(['ligando', 'ligado']);
    expect(relay(A).conexoes).toHaveLength(1);
  });

  it('inscrição fechada por limite de ritmo também pausa os vivos', async () => {
    const a = abrir(ana);
    await avancar(100);
    relay(A).abertas()[0]!.entregar(['CLOSED', relay(A).pedidos[0]!.id, 'rate-limited: slow down']);
    a.canal.vivo({ v: 1 });
    await avancar(1000);
    expect(a.rede.at(-1)).toBe('caido');
    expect(relay(A).de(VIVO)).toHaveLength(0);
  });
});

describe('fechar', () => {
  it('sem nada pendente fecha na hora, sem temporizador nem ouvinte, e nada mais sai ou chega', async () => {
    const [fora, some] = [vi.spyOn(tela, 'removeEventListener'), vi.fn(janela.removeEventListener.bind(janela))];
    vi.stubGlobal('removeEventListener', some);
    const a = abrir(ana, [A, B]);
    a.canal.retrato({ r: 1 });
    await avancar(100);
    const abertas = [...relay(A).abertas()];
    a.canal.fechar();
    a.canal.fechar();
    expect(vi.getTimerCount()).toBe(0);
    expect(relay(A).abertas()).toHaveLength(0);
    expect(fora).toHaveBeenCalledTimes(1);
    expect(some).toHaveBeenCalledTimes(1);
    a.canal.vivo({ v: 1 });
    a.canal.retrato({ r: 2 });
    abertas.forEach((c) => c.cair());
    tela.dispatchEvent(new Event('visibilitychange'));
    await avancar(5000);
    expect(relay(A).recebidos).toHaveLength(1);
    expect(relay(A).conexoes).toHaveLength(1);
    expect(a.rede).toEqual(['ligando', 'ligado']);
  });

  it('o último retrato sai antes de fechar, sem furar o ritmo, e a tela não ouve mais nada', async () => {
    const a = abrir(ana);
    a.canal.retrato({ r: 1 });
    await avancar(100);
    a.canal.retrato({ r: 2 });
    a.canal.vivo({ v: 1 });
    a.canal.fechar();
    relay(A).espalhar(await evento(beto, VIVO, { n: 1, d: 1 }));
    await avancar(2000);
    expect(relay(A).de(RETRATO)).toHaveLength(2);
    expect(relay(A).abertas()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(a.recebidos).toEqual([]);
    const b = abrir(beto);
    await avancar(100);
    expect(b.recebidos).toEqual([{ r: 2 }]);
  });

  it('abrir, pedir e fechar em seguida ainda manda', async () => {
    const a = abrir(ana);
    a.canal.retrato({ r: 1 });
    a.canal.fechar();
    await avancar(200);
    expect(relay(A).guardados.size).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('relay calado não segura o fechamento além de 3 s', async () => {
    const a = abrir(ana, [A, B]);
    await avancar(100);
    relay(A).mudo = true;
    a.canal.retrato({ r: 1 });
    a.canal.fechar();
    await avancar(2900);
    expect(relay(A).abertas()).toHaveLength(1);
    await avancar(150);
    expect(relay(A).abertas()).toHaveLength(0);
    expect(relay(B).guardados.size).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('conexão que cai durante o fechamento não é refeita', async () => {
    const a = abrir(ana);
    await avancar(100);
    relay(A).mudo = true;
    a.canal.retrato({ r: 1 });
    await avancar(100);
    a.canal.fechar();
    relay(A).abertas()[0]!.cair();
    expect(vi.getTimerCount()).toBe(0);
    await avancar(4000);
    expect(relay(A).conexoes).toHaveLength(1);
  });

  it('o que ainda estava cifrando ou decifrando quando fechou é largado', async () => {
    relay(A).mudo = true;
    let soltar: (t: string) => void = () => undefined;
    const lento: Cofre = { ...ana, cifrar: () => new Promise((r) => (soltar = r)) };
    const a = abrir(lento);
    await avancar(100);
    a.canal.vivo({ v: 1 });
    a.canal.fechar();
    soltar('x');
    await avancar(50);
    let abre: (t: unknown) => void = () => undefined;
    const b = abrir({ ...lento, decifrar: () => new Promise((r) => (abre = r)) });
    await avancar(100);
    relay(A).espalhar(await evento(beto, RETRATO, { n: 1, d: 1 }));
    await avancar(50);
    b.canal.retrato({ r: 1 });
    await avancar(50);
    b.canal.fechar();
    await avancar(3100);
    soltar('x');
    abre({ n: 1, d: 1 });
    await avancar(50);
    expect(b.recebidos).toEqual([]);
    expect(relay(A).recebidos).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});

it('nada vai para o console', async () => {
  const usos = (['log', 'warn', 'error', 'info', 'debug'] as const).map((m) => vi.spyOn(console, m));
  const a = abrir(ana, ['wss://x y', A]);
  await avancar(100);
  relay(A).abertas()[0]!.cru('lixo');
  a.canal.vivo({ x: 'x'.repeat(LIMITE) });
  await avancar(2000);
  usos.forEach((u) => expect(u).not.toHaveBeenCalled());
});
