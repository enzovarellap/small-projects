// Contrato com os relays Nostr: WebSocket de verdade contra relays locais, que guardam, conferem e recusam como os públicos.
import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket as Ligacao, WebSocketServer } from 'ws';
import { Armazenamento } from '../lib/armazenamento';
import { juntarRival, novoDuelo, type Jogador } from '../lib/duelo';
import { rivalDe, type NoMural } from '../lib/mural';

type Evento = { id: string; pubkey: string; created_at: number; kind: number; tags: string[][]; content: string; sig: string };
const CODIGO = 'm201gabc';
const TAG = `entrelinhas-${CODIGO}`;

/**
 * O do navegador avisa quando a conexão é recusada; o do Node 22.23.5 (undici 6.29.1) não manda o `close`. Este
 * segue o navegador em qualquer versão do Node.
 */
class ComoNoNavegador extends Ligacao {
  constructor(url: string) {
    super(url);
    this.on('error', () => {}); // no navegador, erro sem ouvinte não derruba a página
  }
}

/** Relay de NIP-01: confere id e assinatura, guarda o mais novo de cada autor (NIP-33) e repassa a quem pediu a etiqueta. */
class Relay {
  readonly guardados = new Map<string, Evento>();
  readonly pedidos: unknown[] = [];
  readonly recebidos: Evento[] = [];
  readonly ligacoes = new Set<Ligacao>();
  abertas = 0;
  /** Motivo da recusa, ou null para aceitar. */
  recusa: string | null = null;
  /** Recebe e não responde: conexão morta que parece viva. */
  mudo = false;
  private readonly filtros = new Map<Ligacao, [string, string[]]>();
  private constructor(private servidor: WebSocketServer, readonly porta: number) {
    this.ouvir();
  }
  static async abrir(porta = 0): Promise<Relay> {
    const s = new WebSocketServer({ port: porta, host: '127.0.0.1' });
    await new Promise((r) => s.once('listening', r));
    return new Relay(s, (s.address() as AddressInfo).port);
  }
  get url() {
    return `ws://127.0.0.1:${this.porta}`;
  }
  private ouvir() {
    this.servidor.on('connection', (ws) => {
      this.abertas++;
      this.ligacoes.add(ws);
      ws.on('close', () => (this.ligacoes.delete(ws), this.filtros.delete(ws)));
      ws.on('message', (m) => !this.mudo && this.tratar(ws, JSON.parse(String(m))));
    });
  }
  private tratar(ws: Ligacao, [tipo, a, b]: [string, never, { kinds: number[]; '#t': string[]; limit: number }]) {
    if (tipo === 'REQ') {
      this.pedidos.push(b);
      this.filtros.set(ws, [a, b['#t']]);
      this.guardados.forEach((e) => this.entregar(ws, e));
      ws.send(JSON.stringify(['EOSE', a]));
      return;
    }
    const e = a as Evento;
    this.recebidos.push(e);
    const id = bytesToHex(sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]))));
    const motivo = this.recusa ?? (id !== e.id ? 'invalid: id' : !schnorr.verify(e.sig, e.id, e.pubkey) ? 'invalid: signature' : null);
    if (motivo) return ws.send(JSON.stringify(['OK', e.id, false, motivo]));
    const antes = this.guardados.get(e.pubkey);
    if (!antes || antes.created_at < e.created_at) {
      this.guardados.set(e.pubkey, e);
      this.ligacoes.forEach((l) => this.entregar(l, e));
    }
    ws.send(JSON.stringify(['OK', e.id, true, '']));
  }
  private entregar(ws: Ligacao, e: Evento) {
    const f = this.filtros.get(ws);
    if (f && e.tags.some(([k, v]) => k === 't' && f[1].includes(v!))) ws.send(JSON.stringify(['EVENT', f[0], e]));
  }
  mandar(...linhas: unknown[]) {
    for (const ws of this.ligacoes) for (const l of linhas) ws.send(typeof l === 'string' ? l : JSON.stringify(l));
  }
  derrubar() {
    this.ligacoes.forEach((ws) => ws.terminate());
  }
  async fechar() {
    this.derrubar();
    await new Promise((r) => this.servidor.close(r));
  }
  async voltar() {
    this.servidor = new WebSocketServer({ port: this.porta, host: '127.0.0.1' });
    await new Promise((r) => this.servidor.once('listening', r));
    this.ouvir();
  }
}

let relays: Relay[];
let pagina: EventTarget & { hidden: boolean };
let janela: EventTarget;
let disco: Map<string, string>;
const abertos: { sair(): void }[] = [];

/** Deixa a rede de verdade andar; os relógios do app são falsos. */
const rede = (ok: () => void) => vi.waitFor(ok, { timeout: 4000, interval: 5 });
const respiro = () => new Promise<void>((r) => setImmediate(() => setImmediate(() => setImmediate(r))));
const passar = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  for (let i = 0; i < 20; i++) await respiro();
};

/** Evento assinado de verdade, com o corpo que eu quiser. */
const assinado = (mais: Record<string, unknown>) => {
  const chave = sha256(utf8ToBytes('mallory'));
  const e = { pubkey: bytesToHex(schnorr.getPublicKey(chave)), created_at: 5, kind: 30078, tags: [['t', TAG]] as unknown, content: '{"nome":"mallory"}', ...mais };
  const id = sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])));
  return { ...e, id: bytesToHex(id), sig: bytesToHex(schnorr.sign(id, chave)) };
};

/** Um aparelho: módulo próprio, com a sua chave. */
async function aparelho(segredo: string, codigo = CODIGO) {
  vi.resetModules();
  const m = await import('../lib/recados');
  disco.set('entrelinhas:segredo', segredo);
  const lidos: Record<string, unknown>[][] = [];
  const aoGravar = vi.fn();
  const r = m.abrirRecados(codigo, (x) => lidos.push(x.map((r) => r.dados)), aoGravar);
  abertos.push(r);
  return { r, lidos, aoGravar, assinar: m.assinar, ultimo: () => lidos.at(-1) ?? [] };
}
const ligados = (n = 1) => rede(() => expect(relays.map((r) => r.pedidos.length >= n)).toEqual(relays.map(() => true)));
const comRelays = (n: number) => vi.stubEnv('VITE_RELAYS', relays.slice(0, n).map((r) => r.url).join());

beforeEach(async () => {
  relays = await Promise.all([Relay.abrir(), Relay.abrir()]);
  disco = new Map();
  pagina = Object.assign(new EventTarget(), { hidden: false });
  janela = new EventTarget();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', pagina);
  vi.stubGlobal('addEventListener', janela.addEventListener.bind(janela));
  vi.stubGlobal('removeEventListener', janela.removeEventListener.bind(janela));
  vi.stubGlobal('localStorage', { getItem: (k: string) => disco.get(k) ?? null, setItem: (k: string, v: string) => void disco.set(k, v) });
  comRelays(2);
  vi.stubGlobal('WebSocket', ComoNoNavegador);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], now: 1_800_000_000_000 });
});
afterEach(async () => {
  for (const r of abertos.splice(0)) r.sair();
  await vi.advanceTimersByTimeAsync(200_000);
  vi.useRealTimers();
  await Promise.all(relays.map((r) => r.fechar()));
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('caminho feliz', () => {
  it('pede só os recados do duelo, publica em todos os relays e um aparelho lê o outro', async () => {
    const ana = await aparelho('ana');
    const beto = await aparelho('beto');
    await ligados(2);
    expect(relays[0]!.pedidos[0]).toEqual({ kinds: [30078], '#t': [TAG], limit: 50 });
    ana.r.contar({ nome: 'ana' });
    ana.r.contar({ nome: 'ana' }); // igual: não republica
    await rede(() => expect(beto.ultimo()).toEqual([{ nome: 'ana' }]));
    await rede(() => expect(ana.aoGravar).toHaveBeenCalledTimes(2));
    expect(relays.map((r) => r.recebidos.length)).toEqual([1, 1]);
    // Chegou pelos dois relays, mas a tela só ouviu falar uma vez.
    await passar(0);
    expect(beto.lidos).toHaveLength(1);
  });
  it('recado novo no mesmo segundo leva horário maior, senão o relay o descartaria', async () => {
    const ana = await aparelho('ana');
    await ligados();
    ana.r.contar({ n: 1 });
    ana.r.contar({ n: 2 });
    await rede(() => expect([...relays[0]!.guardados.values()].map((e) => [e.content, e.created_at])).toEqual([['{"n":2}', 1_800_000_001]]));
  });
  it('quem abre depois, com o outro já fora, recebe o que ficou guardado', async () => {
    const ana = await aparelho('ana');
    await ligados();
    ana.r.contar({ nome: 'ana' });
    await rede(() => expect(ana.aoGravar).toHaveBeenCalled());
    ana.r.sair();
    await rede(() => expect(relays.map((r) => r.ligacoes.size)).toEqual([0, 0]));
    const beto = await aparelho('beto');
    await rede(() => expect(beto.ultimo()).toEqual([{ nome: 'ana' }]));
  });
});

describe('relay que não coopera', () => {
  it('recusa por excesso não conta como guardado; na conferência seguinte tenta de novo', async () => {
    comRelays(1);
    relays[0]!.recusa = 'rate-limited: slow down';
    const ana = await aparelho('ana');
    await rede(() => expect(relays[0]!.pedidos).toHaveLength(1));
    ana.r.contar({ nome: 'ana' });
    await rede(() => expect(relays[0]!.recebidos).toHaveLength(1));
    await passar(1000);
    expect(ana.aoGravar).not.toHaveBeenCalled();
    relays[0]!.recusa = null;
    await passar(24_000);
    await rede(() => expect(ana.aoGravar).toHaveBeenCalledTimes(1));
    // Confirmado, não manda outra vez.
    await passar(25_000);
    expect(relays[0]!.recebidos).toHaveLength(2);
  });
  it('um relay fora do ar não impede o outro, e ele recebe tudo quando volta', async () => {
    await relays[1]!.fechar();
    const ana = await aparelho('ana');
    await rede(() => expect(relays[0]!.pedidos).toHaveLength(1));
    ana.r.contar({ nome: 'ana' });
    await rede(() => expect(ana.aoGravar).toHaveBeenCalledTimes(1));
    await relays[1]!.voltar();
    await vi.waitFor(async () => {
      await passar(1000);
      expect(relays[1]!.guardados.size).toBe(1);
    }, { timeout: 4000 });
  });
  it('queda no meio: religa com espera que dobra e pede tudo de novo', async () => {
    comRelays(1);
    const [relay] = relays as [Relay];
    const ana = await aparelho('ana');
    await rede(() => expect(relay.pedidos).toHaveLength(1));
    const beto = (await import('../lib/recados')).assinar(CODIGO, '{"nome":"beto"}', 1_800_000_000, 'beto');
    relay.derrubar();
    await passar(0);
    relay.guardados.set(beto.pubkey, beto); // chegou enquanto Ana estava sem conexão
    await passar(3900);
    expect(relay.abertas).toBe(1);
    await passar(200);
    await rede(() => expect(ana.ultimo()).toEqual([{ nome: 'beto' }]));
    expect(relay.abertas).toBe(2);
  });
  it('conexão muda é trocada em 5 s ao voltar para o app; a que responde fica', async () => {
    const [muda, viva] = relays as [Relay, Relay];
    await aparelho('ana');
    await ligados();
    muda.mudo = true;
    pagina.dispatchEvent(new Event('visibilitychange'));
    await rede(() => expect(viva.pedidos).toHaveLength(2));
    await passar(4900);
    expect([muda.abertas, viva.abertas]).toEqual([1, 1]);
    muda.mudo = false;
    await passar(200);
    await rede(() => expect(muda.abertas).toBe(2));
    expect(viva.abertas).toBe(1);
  });
  it('com a tela apagada não confere nada; "online" religa na hora quem caiu', async () => {
    comRelays(1);
    const [relay] = relays as [Relay];
    await aparelho('ana');
    await rede(() => expect(relay.pedidos).toHaveLength(1));
    pagina.hidden = true;
    await passar(60_000);
    expect(relay.pedidos).toHaveLength(1);
    janela.dispatchEvent(new Event('online')); // já ligada: não abre outra
    await passar(0);
    expect(relay.abertas).toBe(1);
    relay.derrubar();
    await rede(() => expect(relay.ligacoes.size).toBe(0));
    await passar(0);
    janela.dispatchEvent(new Event('online'));
    await rede(() => expect(relay.abertas).toBe(2));
  });
  it('ao voltar para o app, religa na hora quem está fechado', async () => {
    comRelays(1);
    const [relay] = relays as [Relay];
    await aparelho('ana');
    await rede(() => expect(relay.pedidos).toHaveLength(1));
    relay.derrubar();
    await rede(() => expect(relay.ligacoes.size).toBe(0));
    await passar(0);
    pagina.dispatchEvent(new Event('visibilitychange'));
    await rede(() => expect(relay.abertas).toBe(2));
  });
});

describe('o que chega do relay não é de confiança', () => {
  it('lixo, recado de outro duelo, incompleto, adulterado ou sem assinatura válida é ignorado, e o bom que vem depois entra', async () => {
    comRelays(1);
    const [relay] = relays as [Relay];
    const ana = await aparelho('ana');
    await rede(() => expect(relay.pedidos).toHaveLength(1));
    const de = (quem: string, content = '{"nome":"beto"}', codigo = CODIGO) => ana.assinar(codigo, content, 1_800_000_000, quem);
    const bom = de('beto');
    const ruins: [string, unknown][] = [
      ['sem evento', undefined], ['nulo', null], ['de outro tipo', { ...bom, kind: 1 }], ['sem autor', { ...bom, pubkey: 7 }], ['sem horário', { ...bom, created_at: '1' }],
      ['sem texto', { ...bom, content: {} }], ['sem etiquetas', { ...bom, tags: undefined }], ['etiqueta torta', { ...bom, tags: [null] }],
      ['de outro duelo', de('beto', '{"nome":"beto"}', 'm202gabc')],
      // Assinatura certa, corpo fora do combinado.
      ['de outro tipo, assinado', assinado({ kind: 1 })], ['sem horário, assinado', assinado({ created_at: '9' })], ['texto em objeto, assinado', assinado({ content: { nome: 'mallory' } })],
      ['só com a etiqueta "d"', assinado({ tags: [['d', TAG]] })], ['com "t" de outro duelo', assinado({ tags: [['d', TAG], ['t', 'entrelinhas-m202gabc']] })],
      ['texto trocado', { ...bom, content: '{"nome":"falso"}' }],
      ['assinatura de outra pessoa', { ...bom, sig: de('caio').sig }],
      ['assinatura sem formato', { ...bom, sig: 'zz' }],
      ['texto que não é JSON', de('dora', 'oi')], ['JSON que não é objeto', de('edu', '3')], ['JSON nulo', de('eva', 'null')],
    ];
    relay.mandar('isto não é JSON', '{}', ['NOTICE', 'manutenção'], ['OK', 'outro', true, ''], ...ruins.map(([, e]) => ['EVENT', 'duelo', e]));
    relay.mandar(['EVENT', 'duelo', bom]);
    await rede(() => expect(ana.lidos.length).toBeGreaterThan(0));
    expect(ana.lidos).toEqual([[{ nome: 'beto' }]]);
  });
  it('o mesmo evento, só que dentro do combinado, entra', async () => {
    comRelays(1);
    const ana = await aparelho('ana');
    await rede(() => expect(relays[0]!.pedidos).toHaveLength(1));
    relays[0]!.mandar(['EVENT', 'duelo', assinado({})]);
    await rede(() => expect(ana.ultimo()).toEqual([{ nome: 'mallory' }]));
  });
  it('recado mais velho do mesmo autor não desfaz o novo', async () => {
    comRelays(1);
    const ana = await aparelho('ana');
    await rede(() => expect(relays[0]!.pedidos).toHaveLength(1));
    const [velho, novo] = [1, 2].map((n) => ana.assinar(CODIGO, `{"n":${n}}`, 1_800_000_000 + n, 'beto'));
    const fim = ana.assinar(CODIGO, '{"fim":1}', 1, 'caio');
    relays[0]!.mandar(['EVENT', 'duelo', novo], ['EVENT', 'duelo', velho], ['EVENT', 'duelo', fim]);
    await rede(() => expect(ana.ultimo()).toEqual([{ n: 2 }, { fim: 1 }]));
    expect(ana.lidos).toHaveLength(2);
  });
  it('enxurrada de autores para em 51', async () => {
    comRelays(1);
    const ana = await aparelho('ana');
    await rede(() => expect(relays[0]!.pedidos).toHaveLength(1));
    relays[0]!.mandar(...Array.from({ length: 60 }, (_, i) => ['EVENT', 'duelo', ana.assinar(CODIGO, `{"n":${i}}`, 5, `p${i}`)]));
    relays[0]!.mandar(['OK', 'fim', true, '']);
    await rede(() => expect(ana.lidos).toHaveLength(51));
    await passar(0);
    expect(ana.lidos).toHaveLength(51);
  });
  it('recado meu com horário adiantado é superado, uma vez por relay; o forjado em meu nome não mexe em nada', async () => {
    comRelays(1);
    const [relay] = relays as [Relay];
    const ana = await aparelho('ana');
    await rede(() => expect(relay.pedidos).toHaveLength(1));
    ana.r.contar({ n: 'novo' });
    await rede(() => expect(relay.guardados.size).toBe(1));
    const adiantado = (n: number) => ana.assinar(CODIGO, `{"n":"velho ${n}"}`, 1_900_000_000 + n, 'ana');
    relay.mandar(['EVENT', 'duelo', { ...adiantado(0), content: '{"n":"forjado"}' }]);
    await passar(0);
    expect(relay.recebidos).toHaveLength(1);
    relay.mandar(['EVENT', 'duelo', adiantado(1)]);
    await rede(() => expect([...relay.guardados.values()].map((e) => [e.content, e.created_at])).toEqual([['{"n":"novo"}', 1_900_000_002]]));
    // Outra aba com o mesmo duelo responderia para sempre: só insiste uma vez por relay.
    relay.mandar(['EVENT', 'duelo', adiantado(5)]);
    await passar(0);
    expect(relay.recebidos).toHaveLength(2);
  });
});

describe('quem diz ser quem', () => {
  /** A tela do duelo sem a tela: lê o mural e guarda os rivais, como TelaDuelo.tsx. */
  const tela = async (a: Armazenamento) => {
    vi.resetModules();
    const { abrirMural } = await import('../lib/mural');
    const vistos: NoMural[][] = [];
    const m = abrirMural(CODIGO, 1, (gente) => {
      vistos.push(gente);
      a.gravarDuelo(CODIGO, gente.reduce((d, g) => juntarRival(d, rivalDe(g), 2), a.lerDuelo(CODIGO)!));
    }, () => {}, () => a.lerDonos(CODIGO));
    abertos.push(m);
    return { ultimo: () => vistos.at(-1) ?? [], vezes: () => vistos.length };
  };
  const guardado = (rivais: Jogador[] = []) => {
    const mapa = new Map<string, string>();
    const a = new Armazenamento({ getItem: (k) => mapa.get(k) ?? null, setItem: (k, v) => void mapa.set(k, v), removeItem: (k) => void mapa.delete(k) });
    a.gravarDuelo(CODIGO, { ...novoDuelo(1, 1, true), id: 'eueu', rivais });
    return a;
  };
  const recado = async (semente: string, dados: Record<string, unknown>, quando = 1_800_000_000) =>
    (await import('../lib/recados')).assinar(CODIGO, JSON.stringify({ id: 'beto', nome: 'beto', marcas: [null], viu: [], rodada: -1, ...dados }), quando, semente);
  const mandar = (...eventos: unknown[]) => relays[0]!.mandar(...eventos.map((e) => ['EVENT', 'duelo', e]));
  beforeEach(() => comRelays(1));

  it('outra chave com o id do rival não muda os tempos dele nem pede revanche, nem na visita seguinte', async () => {
    // O duelo foi guardado antes de existir a chave: vale a primeira que aparecer.
    const a = guardado([{ id: 'beto', nome: 'beto', marcas: [null] }]);
    const t = await tela(a);
    await rede(() => expect(relays[0]!.pedidos).toHaveLength(1));
    const bom = await recado('beto', {});
    mandar(bom);
    await rede(() => expect(a.lerDuelo(CODIGO)!.rivais).toEqual([{ id: 'beto', nome: 'beto', marcas: [null], chave: bom.pubkey }]));
    const falso = await recado('mallory', { nome: 'falso', marcas: [1], revanche: 'm202gaaa' }, 1_900_000_000);
    mandar(falso);
    await rede(() => expect(t.vezes()).toBe(2));
    expect(t.ultimo().map((g) => [g.id, g.chave])).toEqual([['beto', bom.pubkey]]);
    // Visita nova: o relay entrega primeiro o recado mais novo, que é o falso.
    const t2 = await tela(a);
    await rede(() => expect(relays[0]!.pedidos).toHaveLength(2));
    mandar(falso);
    await rede(() => expect(t2.vezes()).toBe(1));
    expect(t2.ultimo()).toEqual([]);
    mandar(await recado('beto', { marcas: [500] }, 1_800_000_009));
    await rede(() => expect(a.lerDuelo(CODIGO)!.rivais).toEqual([{ id: 'beto', nome: 'beto', marcas: [500], chave: bom.pubkey }]));
  });
  it('sem rival conhecido, a primeira chave fica com o id; quem tem outro id não perde nada', async () => {
    const a = guardado();
    const t = await tela(a);
    await rede(() => expect(relays[0]!.pedidos).toHaveLength(1));
    mandar(await recado('beto', {}), await recado('mallory', { marcas: [1] }), await recado('caio', { id: 'caio', nome: 'caio' }));
    await rede(() => expect(t.vezes()).toBe(3));
    expect(t.ultimo().map((g) => [g.id, g.marcas])).toEqual([['beto', [null]], ['caio', [null]]]);
  });
});

describe('relógio e conexão', () => {
  it('recado meu adiantado que já conheço, repetido pelo relay, também é superado', async () => {
    comRelays(1);
    const [relay] = relays as [Relay];
    const ana = await aparelho('ana');
    await rede(() => expect(relay.pedidos).toHaveLength(1));
    ana.r.contar({ n: 1 });
    const velhos = [1, 9].map((s) => ana.assinar(CODIGO, `{"n":"velho ${s}"}`, 1_900_000_000 + s, 'ana'));
    for (const v of velhos) relay.mandar(['EVENT', 'duelo', v]);
    await rede(() => expect(ana.ultimo()).toEqual([{ n: 'velho 9' }]));
    const lidos = ana.lidos.length;
    ana.r.contar({ n: 2 });
    relay.mandar(['EVENT', 'duelo', velhos[1]]);
    await rede(() => expect([...relay.guardados.values()].map((e) => [e.content, e.created_at])).toEqual([['{"n":2}', 1_900_000_010]]));
    await rede(() => expect(ana.ultimo()).toEqual([{ n: 2 }]));
    expect(ana.lidos).toHaveLength(lidos + 1);
  });
  it('relay que aceita a conexão e nunca responde é trocado', async () => {
    comRelays(1);
    const [relay] = relays as [Relay];
    relay.mudo = true;
    await aparelho('ana');
    await rede(() => expect(relay.ligacoes.size).toBe(1));
    await passar(25_000);
    expect(relay.abertas).toBe(1);
    await passar(5100);
    await rede(() => expect(relay.abertas).toBe(2));
  });
});

describe('sair da tela', () => {
  it('sem confirmação, insiste até um relay guardar, espera 3 s pelos outros e fecha', async () => {
    const [bom, ruim] = relays as [Relay, Relay];
    ruim.recusa = 'rate-limited: ';
    bom.mudo = true;
    const ana = await aparelho('ana');
    await rede(() => expect(ruim.pedidos).toHaveLength(1));
    ana.r.contar({ nome: 'ana' });
    ana.r.sair();
    await rede(() => expect(ruim.recebidos).toHaveLength(1));
    expect(relays.map((r) => r.ligacoes.size)).toEqual([1, 1]);
    bom.mudo = false;
    await passar(25_000);
    await rede(() => expect(bom.guardados.size).toBe(1));
    await passar(0);
    expect(bom.ligacoes.size).toBe(1);
    // Já saiu: o que chega não vai mais para a tela.
    bom.mandar(['EVENT', 'duelo', ana.assinar(CODIGO, '{}', 5, 'beto')]);
    await passar(2900);
    expect(relays.map((r) => r.ligacoes.size)).toEqual([1, 1]);
    await passar(200);
    await rede(() => expect(relays.map((r) => r.ligacoes.size)).toEqual([0, 0]));
    expect(ana.aoGravar).not.toHaveBeenCalled();
    expect(ana.lidos).toEqual([]);
    // Fechado de vez: nem o relógio, nem a volta ao app, nem uma mensagem atrasada religam.
    pagina.dispatchEvent(new Event('visibilitychange'));
    janela.dispatchEvent(new Event('online'));
    await passar(120_000);
    expect(relays.map((r) => r.abertas)).toEqual([1, 1]);
  });
  it('o que chega na mesma leva da confirmação que fechou é descartado', async () => {
    comRelays(1);
    const ana = await aparelho('ana');
    await rede(() => expect(relays[0]!.pedidos).toHaveLength(1));
    relays[0]!.recusa = 'rate-limited: ';
    ana.r.contar({ nome: 'ana' });
    await rede(() => expect(relays[0]!.recebidos).toHaveLength(1));
    ana.r.sair();
    relays[0]!.mandar(['OK', relays[0]!.recebidos[0]!.id, true, ''], ['EVENT', 'duelo', ana.assinar(CODIGO, '{}', 5, 'beto')]);
    await rede(() => expect(relays[0]!.ligacoes.size).toBe(0));
    expect(ana.lidos).toEqual([]);
  });
  it('quando todos confirmam, fecha na hora', async () => {
    const ana = await aparelho('ana');
    ana.r.contar({ nome: 'ana' });
    ana.r.sair(); // antes até de conectar
    await rede(() => expect(relays.map((r) => r.guardados.size)).toEqual([1, 1]));
    await rede(() => expect(relays.map((r) => r.ligacoes.size)).toEqual([0, 0]));
  });
  it('se ninguém confirma, desiste em 2 minutos; sem nada a dizer, fecha logo', async () => {
    relays.forEach((r) => (r.recusa = 'blocked: '));
    const ana = await aparelho('ana');
    const beto = await aparelho('beto');
    await ligados(2);
    beto.r.sair();
    await rede(() => expect(relays.map((r) => r.ligacoes.size)).toEqual([1, 1]));
    ana.r.contar({ nome: 'ana' });
    ana.r.sair();
    await passar(119_000);
    expect(relays.map((r) => r.ligacoes.size)).toEqual([1, 1]);
    await passar(1100);
    await rede(() => expect(relays.map((r) => r.ligacoes.size)).toEqual([0, 0]));
  });
  it('sair com relay caído cancela a próxima tentativa', async () => {
    comRelays(1);
    const ana = await aparelho('ana');
    await rede(() => expect(relays[0]!.pedidos).toHaveLength(1));
    relays[0]!.derrubar();
    await rede(() => expect(relays[0]!.ligacoes.size).toBe(0));
    await passar(0);
    ana.r.sair();
    await passar(120_000);
    expect(relays[0]!.abertas).toBe(1);
  });
});

describe('chave da pessoa', () => {
  it('é sorteada na primeira vez, fica guardada e é a mesma na visita seguinte', async () => {
    const { assinar } = await import('../lib/recados');
    const a = assinar(CODIGO, '{}', 1);
    expect(disco.get('entrelinhas:segredo')).toMatch(/^[0-9a-f]{64}$/);
    vi.resetModules();
    expect((await import('../lib/recados')).assinar(CODIGO, '{}', 1).pubkey).toBe(a.pubkey);
  });
  it('limpar os dados do site com a página aberta não troca a chave de quem está no meio do duelo', async () => {
    disco.set('entrelinhas:segredo', 'de antes');
    vi.resetModules(); // página nova: a semente ainda não está na memória
    const { assinar } = await import('../lib/recados');
    const a = assinar(CODIGO, '{}', 1);
    disco.clear();
    expect(assinar(CODIGO, '{}', 1).pubkey).toBe(a.pubkey);
    expect(disco.get('entrelinhas:segredo')).toBe('de antes');
    // Outra aba, aberta depois da limpeza, já sorteou a dela.
    disco.clear();
    disco.set('entrelinhas:segredo', 'de outra aba');
    expect(assinar(CODIGO, '{}', 1).pubkey).toBe(a.pubkey);
    expect(disco.get('entrelinhas:segredo')).toBe('de antes');
  });
  it('com o armazenamento bloqueado vale a mesma até fechar a página', async () => {
    const nao = () => { throw new Error('bloqueado'); };
    vi.stubGlobal('localStorage', { getItem: nao, setItem: nao });
    vi.resetModules();
    const { assinar } = await import('../lib/recados');
    expect(assinar(CODIGO, '{}', 1).pubkey).toBe(assinar(CODIGO, '{}', 2).pubkey);
  });
});
