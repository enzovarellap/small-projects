import { useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { flushSync } from 'react-dom';
import { deposito } from '../lib/deposito';
import { TEMAS_DAS_DIRETAS, TOTAL_DIRETAS } from '../lib/diretasDuelo';
import { juntarRival, lerCodigo, mostrarNome, novoDuelo, semMarcas, terminou, type Duelo, type Regras } from '../lib/duelo';
import { abrirMural, rivalDe, type NoMural } from '../lib/mural';
import { registroDe, somar, type Contra } from '../lib/placarGeral';
import { TEM_RECADOS } from '../lib/recados';
import { comecou, criarRevanche, escolher, origemDe, outroVale, pedidosDe, trocado, type Pedido } from '../lib/revanche';
import { abrirDuelo } from '../lib/rota';

type Mural = ReturnType<typeof abrirMural>;

const jaJogo = (codigo: string) => {
  const d = deposito.lerDuelo(codigo);
  return !!d && comecou(d);
};
const meuPedido = (d: Duelo): Pedido | null => (d.revanche ? { codigo: d.revanche, comecou: jaJogo(d.revanche) } : null);

/** Outra aba pode ter pedido a revanche deste duelo terminado. */
const comRevanche = (codigo: string, d: Duelo): Duelo => {
  const revanche = d.revanche ?? (terminou(d.marcas) ? deposito.lerDuelo(codigo)?.revanche : undefined);
  return revanche ? { ...d, revanche } : d;
};

/** O que conto aos outros sobre mim neste duelo, com a revanche dele, se houver. */
export function meuRecado(codigo: string, duelo: Duelo, nome: string, rodada = -1): NoMural {
  const d = comRevanche(codigo, duelo);
  return {
    id: d.id, nome, marcas: d.marcas, viu: d.rivais.flatMap((r) => r.id ?? []), rodada,
    ...(d.revanche && { revanche: d.revanche, comecou: jaJogo(d.revanche) }), ...(d.de && { de: d.de }),
  };
}

const juntarNomes = (nomes: string[]) => new Intl.ListFormat('pt-BR').format(nomes.map(mostrarNome));
const quemEsta = (d: Duelo, gente: NoMural[], codigo: string) => gente.filter((g) => g.revanche === codigo && g.id !== d.id && d.rivais.some((r) => r.id === g.id));

/** Leva para a revanche `alvo` do duelo `de`, com quem já se sabe que está lá. O id segue o mesmo, e o rival me reconhece. */
function entrar(de: string, origem: Duelo, alvo: string, gente: NoMural[], { criador = false, aceito = true } = {}) {
  const base: Duelo = deposito.lerDuelo(alvo) ?? { ...novoDuelo(Date.now(), origem.marcas.length, criador), id: origem.id, ...(TEM_RECADOS && { avisou: true }) };
  const { revanche, ...limpo } = base;
  const { pessoas } = lerCodigo(alvo, TOTAL_DIRETAS)!;
  const d = quemEsta(origem, gente, alvo).reduce<Duelo>(
    (x, { id, nome }) => juntarRival(x, { id, nome, marcas: semMarcas(x.marcas.length) }, pessoas),
    { ...limpo, ...(revanche && !trocado(base) && { revanche }), aceito: base.aceito || aceito, de },
  );
  deposito.gravarDuelo(alvo, d);
  abrirDuelo(alvo);
}

/**
 * No duelo que é revanche, segue ouvindo o anterior: é lá que o pedido fica para quem não viu, que chegam os tempos
 * de quem ainda não tinha terminado e que se descobre que outra pessoa pediu revanche ao mesmo tempo.
 */
export function useOrigem({ codigo, regras, duelo, setDuelo, nome, mural }: {
  codigo: string; regras: Regras; duelo: Duelo; setDuelo: Dispatch<SetStateAction<Duelo>>; nome: string; mural: NoMural[];
}) {
  const { de, aceito, revanche } = duelo;
  const rodadas = regras.diretas.length;
  const [gente, setGente] = useState<NoMural[]>([]);
  const [entregue, setEntregue] = useState(false);
  const [outra, setOutra] = useState<string | null>(null);
  const [origemFechada, setOrigemFechada] = useState(false);
  const ligacao = useRef<Mural>(null);
  const jogueiAqui = comecou(duelo);
  const ligada = !!de && !(origemFechada && duelo.rivais.length >= regras.pessoas - 1 && terminou(duelo.marcas));

  useEffect(() => {
    const o = de ? null : origemDe(mural, deposito.lerDuelos());
    if (o) setDuelo((d) => ({ ...d, de: o }));
  }, [de, mural, setDuelo]);
  useEffect(() => {
    if (!de || !ligada) return;
    const m = (ligacao.current = abrirMural(de, rodadas, setGente, setEntregue, () => deposito.lerDonos(de)));
    return () => m.sair();
  }, [de, ligada, rodadas]);
  useEffect(() => {
    const guardado = de && ligada ? deposito.lerDuelo(de) : null;
    if (!guardado || !de) return;
    const joguei = jogueiAqui || jaJogo(codigo); // talvez em outra aba
    let o = gente.reduce((x, g) => juntarRival(x, rivalDe(g), regras.pessoas), guardado);
    const meu = o.revanche === codigo ? null : meuPedido(o);
    const aqui = aceito && (joguei || !revanche) ? { comecou: joguei } : null;
    const vale = outroVale(codigo, aqui, meu, pedidosDe(o, gente));
    if (vale && !joguei) {
      // Ninguém perde jogo: aqui eu ainda não abri nenhuma direta.
      const vou = aceito || meu?.codigo === vale;
      if (vou) o = { ...o, revanche: vale };
      deposito.gravarDuelo(de, o);
      deposito.gravarDuelo(codigo, { ...duelo, revanche: vale });
      if (vou) ligacao.current?.contar(meuRecado(de, o, nome));
      return entrar(de, o, vale, gente, { aceito: vou });
    }
    if (revanche && !joguei) setDuelo(({ revanche: _, ...d }) => d); // todos voltaram para este
    if (aqui && o.revanche !== codigo && (!vale || !o.revanche)) o = { ...o, revanche: codigo };
    if (o !== guardado) deposito.gravarDuelo(de, o);
    if (o.revanche) ligacao.current?.contar(meuRecado(de, o, nome));
    setOutra(vale);
    setOrigemFechada(o.rivais.length >= regras.pessoas - 1 && o.rivais.every((r) => terminou(r.marcas)));
  }, [de, ligada, gente, codigo, jogueiAqui, aceito, revanche, nome]);

  return {
    /** O pedido já está guardado onde os outros leem. */
    entregue,
    gente,
    outra,
    irParaOutra() {
      // `outra` só existe depois de ler o anterior, mas outra aba pode tê-lo apagado desde então.
      const o = deposito.lerDuelo(de!);
      if (!o) return;
      const novo = { ...o, revanche: outra! };
      deposito.gravarDuelo(de!, novo);
      ligacao.current!.contar(meuRecado(de!, novo, nome));
      entrar(de!, novo, outra!, gente);
    },
  };
}

/** Recado na tela da revanche: se o pedido já chegou lá, ou se alguém começou a jogar em outra. */
export function AvisoDaOrigem({ duelo, origem, falta }: { duelo: Duelo; origem: ReturnType<typeof useOrigem>; falta: boolean }) {
  const [antes] = useState(() => (duelo.de ? deposito.lerDuelo(duelo.de) : null));
  if (!antes || !falta) return null;
  if (origem.outra)
    return (
      <div data-testid="rematch-other" className="mt-4 rounded-lg bg-superficie p-3 text-sm">
        <p>{juntarNomes(quemEsta(antes, origem.gente, origem.outra).map((g) => g.nome)) || 'Seu rival'} já começou outra revanche. O que você jogou aqui continua guardado.</p>
        <button type="button" data-testid="rematch-switch" onClick={origem.irParaOutra} className="mt-2 h-11 w-full rounded-full border border-linha px-4 font-semibold hover:border-suave">Ir para a outra revanche</button>
      </div>
    );
  const faltam = antes.rivais.filter((r) => !duelo.rivais.some((x) => (x.id && r.id ? x.id === r.id : x.nome === r.nome)));
  if (!faltam.length || !(TEM_RECADOS || origem.entregue)) return null;
  const quem = juntarNomes(faltam.map((r) => r.nome));
  return (
    <p data-testid="rematch-sent" aria-live="polite" className="mt-2 text-[13px] leading-relaxed text-suave">
      {origem.entregue ? `Pedido entregue. ${quem} vai ver ao abrir o duelo anterior. Para chamar agora, mande o convite.` : 'Enviando o pedido de revanche.'}
    </p>
  );
}

/** Na tela do duelo que acabou: pede revanche ou entra na que já pediram. `topo`: só o pedido de outra pessoa, com o aviso. */
export function BotaoRevanche({ codigo, duelo, setDuelo, nome, gente, mural, topo = false, className }: {
  codigo: string; duelo: Duelo; setDuelo: Dispatch<SetStateAction<Duelo>>; nome: string; gente: NoMural[]; mural: RefObject<Mural | null>; topo?: boolean; className: string;
}) {
  if (!duelo.rivais.length) return null;
  const meu = meuPedido(comRevanche(codigo, duelo));
  const pedidos = pedidosDe(duelo, gente);
  const alvoDe = (d: Duelo) => {
    const meu = meuPedido(d);
    return meu?.comecou ? meu.codigo : escolher([...(meu ? [meu] : []), ...pedidos]);
  };
  const quem = [...new Set(gente.filter((g) => pedidos.some((p) => p.codigo === g.revanche) && duelo.rivais.some((r) => r.id === g.id)).map((g) => g.nome))];
  const chamado = !meu && quem.length > 0;
  if (chamado !== topo) return null;
  const acabei = terminou(duelo.marcas);
  const ir = () => {
    const alvo = alvoDe(comRevanche(codigo, duelo));
    const jogados = [...new Set([...deposito.lerDuelos().flatMap(([c, d]) => (trocado(d) ? [] : [c])), ...Object.keys(deposito.lerPlacar())])].sort();
    const novo = alvo ?? criarRevanche(codigo, TEMAS_DAS_DIRETAS, jogados, [duelo.id, ...duelo.rivais.flatMap((r) => r.id ?? [])]);
    // Na hora: a tela vai embora, e o que ela ainda fosse guardar apagaria o código. O `quando` novo o mantém entre os guardados.
    flushSync(() => setDuelo((d) => ({ ...d, quando: Date.now(), revanche: novo })));
    mural.current?.contar(meuRecado(codigo, { ...duelo, revanche: novo }, nome));
    entrar(codigo, duelo, novo, gente, { criador: !alvo });
  };
  const botao = acabei && (
    <button type="button" data-testid="duel-rematch" onClick={ir} className={className}>
      {meu ? 'Ir para a revanche' : pedidos.length ? 'Entrar na revanche' : 'Revanche'}
    </button>
  );
  if (!topo) return botao;
  return (
    <div className={`flex flex-col gap-2 ${acabei ? '' : 'mt-4'}`}>
      <p aria-live="polite" data-testid="rematch-ask" className="text-center font-semibold text-verde">
        {juntarNomes(quem)} {quem.length > 1 ? 'querem' : 'quer'} revanche{!acabei && '. Termine este duelo para entrar'}
      </p>
      {botao}
    </div>
  );
}

const contagem = ({ v, d, e }: Contra) => `${v} x ${d}${e ? ` (${e} ${e === 1 ? 'empate' : 'empates'})` : ''}`;

/** No fim de um duelo de duas pessoas. */
export function PlacarContra({ codigo, duelo }: { codigo: string; duelo: Duelo }) {
  const registro = registroDe(duelo, 2)!; // só aparece com o campeão decidido
  const todos = { [codigo]: registro, ...deposito.lerPlacar() };
  // O registro deste rival por último, para ser o primeiro da lista.
  const { v, d, e } = somar({ ...todos, [codigo]: { ...todos[codigo]!, quando: Infinity } })[0]!;
  return (
    <p data-testid="duel-overall" className="mt-3 rounded-lg bg-verde-claro px-3 py-2.5 text-center font-semibold tabular-nums">
      Placar geral: você {v} x {d} {mostrarNome(duelo.rivais[0]!.nome)}{e > 0 && `, ${e} ${e === 1 ? 'empate' : 'empates'}`}
    </p>
  );
}

const NA_LISTA = 5;
export function PlacarGeral() {
  const [rivais] = useState(() => somar(deposito.lerPlacar()));
  const [todos, setTodos] = useState(false);
  if (!rivais.length) return null;
  return (
    <section data-testid="rivals" className="mt-8">
      <h2 className="font-titulo text-xl">Placar geral</h2>
      <ul className="mt-2 divide-y divide-linha border-y border-linha">
        {(todos ? rivais : rivais.slice(0, NA_LISTA)).map((c, i) => (
          <li key={i} data-testid={`rival-${i}`} className="flex min-h-11 items-center justify-between gap-3">
            <span className="min-w-0 truncate">Você contra {mostrarNome(c.nome)}</span>
            <span className={`shrink-0 font-semibold tabular-nums ${c.v > c.d ? 'text-verde' : ''}`}>{contagem(c)}</span>
          </li>
        ))}
      </ul>
      {!todos && rivais.length > NA_LISTA && (
        <button type="button" data-testid="rivals-all" onClick={() => setTodos(true)} className="mt-1 h-11 text-sm text-suave underline">Ver todos ({rivais.length})</button>
      )}
    </section>
  );
}
