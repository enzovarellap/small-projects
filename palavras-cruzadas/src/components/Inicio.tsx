import { useLayoutEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { formatarTempo } from '../lib/cronometro';
import { deposito } from '../lib/deposito';
import { preenchimento } from '../lib/jogo';
import { useInstalar } from '../lib/pwa';
import type { Faixa, Quadro } from '../lib/quadro';
import { TEM_RECADOS } from '../lib/recados';
import { FAIXAS, ORDEM_FAIXAS, QUADROS } from '../lib/quadros';
import { abrirDuelo, abrirDupla, abrirQuadro } from '../lib/rota';
import { BotaoTema } from './BotaoTema';
import { CartaoDiaria } from './CartaoDiaria';
import { IcCerto } from './Icones';
import { Miniatura } from './Miniatura';

type Situacao = 'novo' | 'andamento' | 'concluido';
interface Item {
  quadro: Quadro;
  situacao: Situacao;
  porcento: number;
  ms: number;
}

const SITUACOES: { valor: Situacao | null; nome: string; id: string }[] = [
  { valor: null, nome: 'Todos', id: 'all' },
  { valor: 'novo', nome: 'Não iniciados', id: 'new' },
  { valor: 'andamento', nome: 'Em andamento', id: 'progress' },
  { valor: 'concluido', nome: 'Concluídos', id: 'done' },
];

function lerItens(): Item[] {
  return QUADROS.map((quadro) => {
    const s = deposito.lerQuadro(quadro);
    const porcento = s ? preenchimento(quadro, s.estado.letras) : 0;
    const situacao: Situacao = s?.estado.concluido ? 'concluido' : porcento > 0 ? 'andamento' : 'novo';
    return { quadro, situacao, porcento, ms: s?.ms ?? 0 };
  });
}

// Síncrono: o campo do jogo precisa receber foco ainda dentro do toque para o teclado abrir.
const abrir = (id: number) => flushSync(() => abrirQuadro(id));

// Sobrevivem à ida e volta entre a lista e o jogo.
let rolagem = 0;
let filtros: { faixa: Faixa | null; situacao: Situacao | null } = { faixa: null, situacao: null };

function Ficha({ ativo, onClick, children, id }: { ativo: boolean; onClick: () => void; children: string; id: string }) {
  return (
    <button
      type="button"
      data-testid={`filter-${id}`}
      aria-pressed={ativo}
      onClick={onClick}
      className={`h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors ${
        ativo ? 'border-texto bg-texto text-fundo' : 'border-linha text-texto hover:border-suave'
      }`}
    >
      {children}
    </button>
  );
}

function Cartao({ item }: { item: Item }) {
  const { quadro: q, situacao, porcento, ms } = item;
  const concluido = situacao === 'concluido';
  const estado = concluido ? 'Concluído' : situacao === 'novo' ? 'Não iniciado' : `${porcento}%`;
  return (
    <li>
      <button
        type="button"
        data-testid={`puzzle-card-${q.id}`}
        data-status={situacao}
        onClick={() => abrir(q.id)}
        className="flex h-full w-full items-center gap-4 rounded-xl border border-linha p-3 text-left transition-colors hover:border-suave active:bg-superficie"
      >
        <Miniatura quadro={q} concluido={concluido} className="size-[72px] shrink-0" />
        <span className="flex min-w-0 flex-1 flex-col self-stretch">
          <span className="text-xs text-suave">
            Nº {q.id} · {q.larg}×{q.alt} · {FAIXAS[q.faixa].nivel}
          </span>
          <span className="mt-0.5 font-titulo text-[17px] leading-snug text-balance">{q.titulo}</span>
          {q.tema && <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-suave">{q.tema}</span>}
          <span className="mt-auto block pt-2">
            <span className="block h-1.5 overflow-hidden rounded-full bg-linha">
              <span
                className="block h-full rounded-full bg-verde"
                style={{ width: `${porcento}%` }}
              />
            </span>
            <span className="mt-1.5 flex items-center justify-between text-xs">
              <span className={concluido ? 'flex items-center gap-1 font-semibold text-verde [&_svg]:size-4' : 'text-suave'}>
                {concluido && <IcCerto />}
                {estado}
              </span>
              {ms >= 1000 && <span className="text-suave tabular-nums">{formatarTempo(ms)}</span>}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

export function Inicio() {
  const [itens, setItens] = useState(lerItens);
  // O jogo que acabou de fechar salva o tempo depois da primeira leitura acima.
  useLayoutEffect(() => setItens(lerItens()), []);
  const [{ faixa, situacao }, setFiltro] = useState(filtros);
  const [gravaOk] = useState(() => deposito.disponivel());
  const instalar = useInstalar();

  useLayoutEffect(() => {
    window.scrollTo(0, rolagem);
    const guardar = () => (rolagem = window.scrollY);
    window.addEventListener('scroll', guardar, { passive: true });
    return () => window.removeEventListener('scroll', guardar);
  }, []);

  const filtrar = (f: Partial<typeof filtros>) => {
    filtros = { ...filtros, ...f };
    setFiltro(filtros);
  };

  const continuar = useMemo(() => {
    const ultimo = deposito.lerUltimo();
    return itens.find((i) => i.quadro.id === ultimo && i.situacao !== 'concluido') ?? null;
  }, [itens]);
  const concluidos = itens.filter((i) => i.situacao === 'concluido').length;
  const visiveis = itens.filter(
    (i) => (!faixa || i.quadro.faixa === faixa) && (!situacao || i.situacao === situacao),
  );

  return (
    <div className="mx-auto max-w-5xl px-4 pt-[env(safe-area-inset-top)] pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:px-6">
      <header className="flex items-start justify-between pt-5">
        <div>
          <h1 className="font-titulo text-[34px] leading-none sm:text-5xl">Entrelinhas</h1>
          <p className="mt-2 text-[15px] text-suave">Palavras cruzadas em bom português</p>
        </div>
        <BotaoTema />
      </header>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-texto pt-3 text-sm">
        <span data-testid="home-summary">
          <b className="font-semibold">{concluidos}</b> de {itens.length} quadros concluídos
        </span>
        {instalar && (
          <button type="button" onClick={instalar} className="h-10 font-semibold text-verde underline underline-offset-4">
            Instalar o app
          </button>
        )}
      </div>

      {!gravaOk && (
        <p role="status" className="mt-3 rounded-lg bg-superficie p-3 text-sm">
          Este navegador está bloqueando o armazenamento: o progresso vale só enquanto a página estiver aberta.
        </p>
      )}

      <CartaoDiaria />

      {continuar && (
        <button
          type="button"
          data-testid="continue-btn"
          onClick={() => abrir(continuar.quadro.id)}
          className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl bg-verde px-4 py-3 text-left text-no-verde"
        >
          <span className="min-w-0">
            <span className="block text-[13px]">
              Nº {continuar.quadro.id} · {continuar.porcento}% · {formatarTempo(continuar.ms)}
            </span>
            <span className="block truncate font-titulo text-lg">{continuar.quadro.titulo}</span>
          </span>
          <span className="shrink-0 text-[15px] font-semibold">Continuar</span>
        </button>
      )}

      <button
        type="button" data-testid="duel-btn" onClick={() => abrirDuelo('')}
        className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-linha px-4 py-3 text-left hover:border-suave"
      >
        <span className="min-w-0">
          <span className="block font-titulo text-lg leading-tight">Duelo</span>
          <span className="block text-[13px] text-suave">Diretas contra os amigos, valendo o relógio</span>
        </span>
        <span className="shrink-0 text-[15px] font-semibold text-verde">Desafiar</span>
      </button>
      {TEM_RECADOS && (
        <button
          type="button" data-testid="duo-btn" onClick={() => abrirDupla('')}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-linha px-4 py-3 text-left hover:border-suave"
        >
          <span className="min-w-0">
            <span className="block font-titulo text-lg leading-tight">Em dupla</span>
            <span className="block text-[13px] text-suave">A mesma direta, a quatro mãos, cada um no seu celular</span>
          </span>
          <span className="shrink-0 text-[15px] font-semibold text-verde">Convidar</span>
        </button>
      )}

      <div className="mt-5 flex flex-col gap-2">
        <div role="group" aria-label="Filtrar por dificuldade" className="rolagem-discreta -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:px-0">
          <Ficha id="level-all" ativo={!faixa} onClick={() => filtrar({ faixa: null })}>Todos os níveis</Ficha>
          {ORDEM_FAIXAS.map((f) => (
            <Ficha key={f} id={`level-${f}`} ativo={faixa === f} onClick={() => filtrar({ faixa: f })}>{FAIXAS[f].nivel}</Ficha>
          ))}
        </div>
        <div role="group" aria-label="Filtrar por situação" className="rolagem-discreta -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:px-0">
          {SITUACOES.map((s) => (
            <Ficha key={s.id} id={`status-${s.id}`} ativo={situacao === s.valor} onClick={() => filtrar({ situacao: s.valor })}>{s.nome}</Ficha>
          ))}
        </div>
      </div>

      {ORDEM_FAIXAS.map((f) => {
        const grupo = visiveis.filter((i) => i.quadro.faixa === f);
        if (!grupo.length) return null;
        return (
          <section key={f} className="mt-8" aria-labelledby={`faixa-${f}`}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 id={`faixa-${f}`} className="font-titulo text-[22px] leading-tight">{FAIXAS[f].nome}</h2>
              <span data-testid={`faixa-total-${f}`} className="shrink-0 text-sm text-suave tabular-nums">
                {itens.filter((i) => i.quadro.faixa === f && i.situacao === 'concluido').length} de {itens.filter((i) => i.quadro.faixa === f).length}
              </span>
            </div>
            <p className="mt-0.5 mb-3 text-sm text-suave">{FAIXAS[f].resumo}</p>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {grupo.map((i) => <Cartao key={i.quadro.id} item={i} />)}
            </ul>
          </section>
        );
      })}
      {!visiveis.length && (
        <div className="mt-12 text-center">
          <p className="text-suave">Nenhum quadro com esses filtros.</p>
          <button
            type="button"
            onClick={() => filtrar({ faixa: null, situacao: null })}
            className="mt-2 h-11 px-4 font-semibold text-verde underline underline-offset-4"
          >
            Mostrar todos
          </button>
        </div>
      )}
    </div>
  );
}
