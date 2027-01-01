import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { Cronometro, formatarTempo } from '../lib/cronometro';
import { deposito } from '../lib/deposito';
import { custoDaDica } from '../lib/dicas';
import { custoPalavra, errosDaGrade, palavraAtiva, preenchimento, type Acao, type Posicao } from '../lib/jogo';
import { Partida } from '../lib/loja';
import type { PartidaDupla } from '../lib/partidaDupla';
import { palavraEm, type Dir, type Palavra, type Quadro } from '../lib/quadro';
import { abrirModal, fecharModal, irParaLista, type Modal as NomeModal } from '../lib/rota';
import { ladosDaCelula, rolagemPara } from '../lib/visao';
import { Banco } from './Banco';
import { BarraDica } from './BarraDica';
import { Grade } from './Grade';
import { IcAjuda, IcAmpliar, IcBandeira, IcLapis, IcReduzir, IcVoltar } from './Icones';
import { ListaPistas, NOME_DIR } from './ListaPistas';
import { MenuAjuda, MenuDicas } from './MenuAjuda';
import { MenuDicasDaPalavra } from './MenuDicasDaPalavra';
import { Modal } from './Modal';
import { Relogio } from './Relogio';
import { useEntradaNativa } from './useEntradaNativa';
import { Vitoria } from './Vitoria';
import { VitoriaDiaria } from './VitoriaDiaria';

/** Quadros em visão geral. Vive fora do componente para durar entre idas e voltas à lista. */
const emVisaoGeral = new Set<number>();
/** Nas diretas a escolha vale para todas; null segue o melhor para a tela. */
let diretaGeral: boolean | null = null;

function BotaoBarra({ rotulo, testid, onClick, ligado, disabled, children }: {
  rotulo: string; testid: string; onClick: () => void; ligado?: boolean; disabled?: boolean; children: ReactNode;
}) {
  return (
    <button
      type="button" aria-label={rotulo} title={rotulo} data-testid={testid} aria-pressed={ligado} disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className={`grid size-11 shrink-0 place-items-center rounded-full disabled:opacity-35 ${
        ligado ? 'bg-texto text-fundo' : 'enabled:hover:bg-superficie'
      }`}
    >
      {children}
    </button>
  );
}

function Confirmar({ titulo, texto, acao, onSim, onNao }: {
  titulo: string; texto: string; acao: string; onSim: () => void; onNao: () => void;
}) {
  return (
    <Modal titulo={titulo} onFechar={onNao} tipo="centro" testid="confirm-modal">
      <p className="px-5 text-[15px] leading-relaxed text-suave">{texto}</p>
      <div className="flex gap-3 p-5">
        <button type="button" onClick={onNao} className="h-12 flex-1 rounded-full border border-linha font-semibold">Cancelar</button>
        <button type="button" data-testid="confirm-yes" onClick={onSim} className="h-12 flex-1 rounded-full bg-texto font-semibold text-fundo">{acao}</button>
      </div>
    </Modal>
  );
}

/** Direta jogada dentro de um duelo: relógio sem pausa, dica que custa tempo, e quem cuida do fim é o duelo. */
export interface JogoDuelo {
  titulo: string;
  /** Quando esta direta começou, no relógio de parede. */
  inicio: number;
  rivais: string;
  /** Segundos por letra revelada; 0 = sem dicas. */
  dica: number;
  banco: boolean;
  /** Uma dica somou este tempo ao relógio. */
  onCusto: (ms: number) => void;
  onProgresso: (porcento: number) => void;
  onFim: (ms: number) => void;
  onDesistir: () => void;
  onSair: () => void;
}

/** Direta em dupla: a partida é da sala, que também cuida do tempo e do que se guarda. */
export interface JogoDupla {
  partida: PartidaDupla;
  /** Onde a outra pessoa está agora; null se não está. */
  par: (Posicao & { nome: string }) | null;
  /** Linha fina abaixo do título. */
  barra: ReactNode;
  vitoria: (onFechar: () => void) => ReactNode;
  onSair: () => void;
}

export function Jogo({ quadro, modal, duelo, dupla, onHoje }: {
  quadro: Quadro; modal: NomeModal | null; duelo?: JogoDuelo; dupla?: JogoDupla;
  /** Só na direta do dia, quando a aberta já não é a de hoje. */
  onHoje?: () => void;
}) {
  const [partida] = useState(
    () => dupla?.partida ?? new Partida(quadro, deposito, duelo && new Cronometro(Math.max(0, Date.now() - duelo.inicio), Date.now)),
  );
  const noDuelo = useRef(duelo);
  noDuelo.current = duelo;
  const emDupla = !!dupla;
  const estado = useSyncExternalStore(partida.assinar, partida.ler);
  const palavra = palavraAtiva(quadro, estado);
  const { concluido, cursor } = estado;
  const erros = useMemo(() => errosDaGrade(quadro, estado), [quadro, estado]);
  const chaveErros = !erros ? '' : erros.palavras.length ? `${erros.letras}:${erros.palavras.join()}` : 'muitas';

  const campo = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [medida, setMedida] = useState({ larg: 0, alt: 0 });
  const [aviso, setAviso] = useState('');
  const [festa, setFesta] = useState(false);
  const [aba, setAba] = useState<Dir>('h');
  const { focar, comando } = useEntradaNativa(campo, partida, modal !== null);
  const { leitura, geral, compacta } = ladosDaCelula(quadro, medida);
  const temVisao = geral < leitura;
  const [escolha, setEscolha] = useState(() => (quadro.direta ? diretaGeral : emVisaoGeral.has(quadro.id)));
  const visaoGeral = temVisao && (escolha ?? compacta);
  const tam = visaoGeral ? geral : leitura;

  useLayoutEffect(() => {
    const el = area.current!;
    const medir = () => setMedida({ larg: el.clientWidth - 8, alt: el.clientHeight - 16 });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    // Ainda dentro do toque no cartão (ver flushSync em Inicio): o teclado já abre junto.
    if (!partida.estado.concluido) focar();
    return () => ro.disconnect();
  }, [partida, focar]);

  // Mantém à vista a célula ativa e, nas diretas, também a casa da pista e a palavra toda enquanto couberem.
  const casaAtiva = palavra.casa;
  const direcao = palavra.dir;
  const primeira = palavra.celulas[0]!;
  const ultima = palavra.celulas.at(-1)!;
  useLayoutEffect(() => {
    const el = area.current!;
    const grade = campo.current!.parentElement!;
    const passo = tam + 1;
    const vista = el.getBoundingClientRect();
    const g = grade.getBoundingClientRect();
    const eixo = (origem: number, posicao: number, casa: number, pontas: [number, number], ladoVista: number, atual: number, longo: boolean) => {
      const de = (k: number): [number, number] => [origem + 2 + k * passo, origem + 2 + k * passo + tam];
      const cel = de(posicao);
      const par = de(casa);
      const junto: [number, number] = [Math.min(cel[0], par[0]), Math.max(cel[1], par[1])];
      const toda: [number, number] = [Math.min(junto[0], de(pontas[0])[0]), Math.max(junto[1], de(pontas[1])[1])];
      if (quadro.direta && toda[1] - toda[0] + 16 <= ladoVista) return rolagemPara(atual, ladoVista, cel, toda, 8);
      return rolagemPara(atual, ladoVista, cel, junto, tam * (quadro.direta ? (longo ? 0.9 : 0.2) : 1.5));
    };
    const linha = (k: number) => Math.floor(k / quadro.larg);
    const coluna = (k: number) => k % quadro.larg;
    const casa = casaAtiva ?? cursor;
    const top = eixo(g.top - vista.top + el.scrollTop, linha(cursor), linha(casa), [linha(primeira), linha(ultima)], el.clientHeight, el.scrollTop, direcao === 'v');
    const left = eixo(g.left - vista.left + el.scrollLeft, coluna(cursor), coluna(casa), [coluna(primeira), coluna(ultima)], el.clientWidth, el.scrollLeft, direcao === 'h');
    if (top !== el.scrollTop || left !== el.scrollLeft) el.scrollTo({ top, left });
  }, [cursor, casaAtiva, primeira, ultima, direcao, tam, medida.alt, medida.larg, quadro]);

  // De layout, para salvar o tempo antes de a lista (que monta no mesmo commit) ler os cartões.
  useLayoutEffect(() => {
    if (!noDuelo.current && !emDupla && !quadro.dia) deposito.gravarUltimo(quadro.id);
    const aoEsconder = () => document.hidden && partida.salvar();
    window.addEventListener('pagehide', partida.salvar);
    document.addEventListener('visibilitychange', aoEsconder);
    return () => {
      partida.salvar();
      window.removeEventListener('pagehide', partida.salvar);
      document.removeEventListener('visibilitychange', aoEsconder);
    };
  }, [partida, quadro, emDupla]);

  const concluidoAntes = useRef(concluido);
  useEffect(() => {
    if (concluido === concluidoAntes.current) return;
    concluidoAntes.current = concluido;
    setFesta(concluido);
    if (!concluido) return;
    setAviso('');
    campo.current?.blur();
    if (!noDuelo.current) abrirModal('vitoria');
  }, [concluido, partida]);
  // Deixa a grade comemorar um instante; o tempo já parou. Sair antes disso também registra o resultado.
  const entregue = useRef(false);
  useEffect(() => {
    if (!concluido || !noDuelo.current) return;
    const entregar = () => {
      if (entregue.current) return;
      entregue.current = true;
      noDuelo.current?.onFim(partida.cronometro.ms);
    };
    const t = setTimeout(entregar, 900);
    return () => {
      clearTimeout(t);
      entregar();
    };
  }, [concluido, partida]);

  const porcento = duelo ? preenchimento(quadro, estado.letras) : 0;
  useEffect(() => noDuelo.current?.onProgresso(porcento), [porcento]);

  useEffect(() => {
    if (!chaveErros) return;
    const n = parseInt(chaveErros, 10);
    const texto = !n ? 'Grade cheia, mas com mais de 4 letras erradas.' : n === 1 ? '1 letra errada, na palavra que está piscando.' : `${n} letras erradas, onde está piscando.`;
    setAviso(texto);
    const limpar = () => setAviso((a) => (a === texto ? '' : a));
    const t = setTimeout(limpar, 5000);
    return () => {
      clearTimeout(t);
      limpar();
    };
  }, [chaveErros]);

  /** Foca antes de voltar no histórico: depois disso o toque já "acabou" para o Android. */
  const fechar = useCallback(() => {
    if (!partida.estado.concluido) focar();
    fecharModal();
  }, [focar, partida]);

  // Ao fechar pelo botão voltar não há toque, mas o teclado físico precisa seguir funcionando.
  useEffect(() => {
    if (!modal && !document.activeElement?.closest('.tela-jogo')) campo.current?.focus({ preventScroll: true });
  }, [modal]);

  const auxiliar = (acao: Acao) => {
    comando(acao);
    // Se a jogada concluiu o quadro, a vitória toma o lugar deste modal.
    if (!partida.estado.concluido) fechar();
  };
  const temBanco = !duelo || duelo.banco;
  const porLetra = (duelo?.dica ?? 0) * 1000;
  const pedirDica = (alcance: 'letra' | 'palavra', custo: number) => {
    // O tempo entra antes: a dica pode ser a que completa a grade e para o relógio.
    partida.cronometro.somar(custo);
    duelo?.onCusto(custo);
    setAviso(`Dica: +${formatarTempo(custo)}`);
    auxiliar({ tipo: 'revelar', alcance });
  };
  const temDica = !concluido && (!duelo || porLetra > 0);
  const abertas = estado.dicas[quadro.palavras.indexOf(palavra)]!;
  const custoDica = custoDaDica(abertas, porLetra);
  const abrirDica = () => {
    if (custoDica) {
      partida.cronometro.somar(custoDica);
      duelo?.onCusto(custoDica);
    }
    partida.jogar({ tipo: 'dica' });
  };
  useEffect(() => {
    if (!/^Dica|nesta palavra\.$/.test(aviso)) return;
    const t = setTimeout(() => setAviso(''), 2000);
    return () => clearTimeout(t);
  }, [aviso]);
  const par = dupla?.par;
  const juntos = par && !concluido && palavraEm(quadro, par.cursor, par.dir) === palavra ? quadro.palavras.indexOf(palavra) : -1;
  const nomeDoPar = par?.nome;
  /** Palavras em que já se avisou: uma vez basta. */
  const avisadas = useRef(new Set<number>());
  useEffect(() => {
    if (juntos < 0 || avisadas.current.has(juntos)) return;
    avisadas.current.add(juntos);
    setAviso(`${nomeDoPar} também está nesta palavra.`);
  }, [juntos, nomeDoPar]);
  const tocarNaPista = useCallback(
    (p: Palavra) => {
      focar();
      comando({ tipo: 'irParaPalavra', indice: quadro.palavras.indexOf(p) });
    },
    [focar, comando, quadro],
  );
  const alternarVisao = () => {
    const ligar = !visaoGeral;
    if (quadro.direta) diretaGeral = ligar;
    else if (ligar) emVisaoGeral.add(quadro.id);
    else emVisaoGeral.delete(quadro.id);
    setEscolha(ligar);
    // Ver tudo pede a tela inteira: o teclado sai e volta no próximo toque na grade.
    if (!ligar || compacta) focar();
    else if (matchMedia('(pointer: coarse)').matches) campo.current?.blur();
  };
  const escolherPista = (indice: number) => {
    comando({ tipo: 'irParaPalavra', indice });
    if (modal) fechar();
    else focar();
  };

  return (
    <div className={`tela-jogo ${duelo || dupla ? 'em-duelo' : ''}`}>
        <header className="flex shrink-0 items-center border-b border-linha px-1 pt-[env(safe-area-inset-top)]">
          <BotaoBarra rotulo={duelo ? 'Voltar ao placar' : dupla ? 'Voltar para a sala' : 'Voltar para a lista'} testid="back-btn" onClick={duelo?.onSair ?? dupla?.onSair ?? irParaLista}><IcVoltar /></BotaoBarra>
          <h1 className="line-clamp-2 min-w-0 flex-1 font-titulo text-[15px] leading-tight sm:text-[17px]">{duelo?.titulo ?? (dupla ? 'Em dupla' : quadro.titulo)}</h1>
          <Relogio
            partida={partida}
            parado={concluido || modal === 'pausa' || modal === 'vitoria'}
            onPausar={duelo || dupla ? undefined : () => abrirModal('pausa')}
          />
          {temVisao && (
            <BotaoBarra
              rotulo={visaoGeral ? (quadro.direta ? 'Ler as pistas na grade' : 'Voltar ao tamanho de leitura') : 'Ver a grade toda'} testid="zoom-btn"
              ligado={visaoGeral && !compacta} onClick={alternarVisao}
            >
              {visaoGeral ? <IcAmpliar /> : <IcReduzir />}
            </BotaoBarra>
          )}
          {duelo && porLetra > 0 && (
            <BotaoBarra rotulo="Pedir uma dica" testid="hint-btn" disabled={concluido} onClick={() => abrirModal('ajuda')}><IcAjuda /></BotaoBarra>
          )}
          {!duelo && <BotaoBarra
            rotulo="Modo lápis" testid="pencil-btn" ligado={estado.modoLapis} disabled={concluido}
            onClick={() => partida.jogar({ tipo: 'alternarLapis' })}
          >
            <IcLapis />
          </BotaoBarra>}
          {duelo ? (
            <BotaoBarra rotulo="Desistir desta direta" testid="give-up-btn" disabled={concluido} onClick={() => abrirModal('desistir')}><IcBandeira /></BotaoBarra>
          ) : (
            <BotaoBarra rotulo="Auxílio" testid="help-btn" disabled={concluido} onClick={() => abrirModal('ajuda')}><IcAjuda /></BotaoBarra>
          )}
        </header>
        {duelo?.rivais && (
          <p data-testid="rival-bar" className="shrink-0 truncate border-b border-linha px-4 py-1 text-center text-[13px] text-suave tabular-nums">{duelo.rivais}</p>
        )}
        {dupla?.barra}

        <main className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div ref={area} className="rolagem-discreta flex min-h-0 flex-1 overflow-auto overscroll-contain px-1 py-2">
                <Grade
                  quadro={quadro} estado={estado} tam={tam} festa={festa} campo={campo} suspeitas={erros?.palavras} par={par}
                  legivel={!quadro.direta || !visaoGeral} onPista={tocarNaPista}
                  onTocar={(cel) => {
                    focar();
                    comando({ tipo: 'tocar', cel });
                  }}
                />
              </div>
              <div role="status" className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-4">
                {aviso && (
                  <span data-testid="toast" className="surge rounded-full bg-texto px-4 py-2.5 text-center text-sm font-medium text-fundo shadow-lg">{aviso}</span>
                )}
              </div>
            </div>

            {concluido && !duelo && (
              <div data-testid="done-strip" className="flex shrink-0 items-center justify-between border-t border-linha pl-4 text-sm">
                <span>Concluído em <b className="tabular-nums">{formatarTempo(partida.cronometro.ms)}</b></span>
                <span className="flex">
                  <button type="button" data-testid="result-btn" onClick={() => abrirModal('vitoria')} className="h-11 px-3 font-semibold text-verde">Resultado</button>
                  {!quadro.dia && !dupla && <button type="button" data-testid="restart-btn" onClick={() => abrirModal('recomecar')} className="h-11 px-3 font-semibold text-verde">Recomeçar</button>}
                  {onHoje && <button type="button" data-testid="today-btn" onClick={onHoje} className="h-11 px-3 font-semibold text-verde">A de hoje</button>}
                </span>
              </div>
            )}
            <div className="base-segura shrink-0 bg-[var(--palavra)]">
              <BarraDica
                palavra={palavra} estado={estado}
                onCelula={(cel) => {
                  focar();
                  comando({ tipo: 'irPara', cel, dir: palavra.dir });
                }}
                onPasso={(passo) => comando({ tipo: 'pista', passo })}
                onGirar={() => comando({ tipo: 'girar' })}
                onBanco={temBanco ? () => abrirModal('banco') : undefined}
                onDica={temDica ? () => abrirModal('dica') : undefined}
                onLista={() => {
                  setAba(palavra.dir);
                  abrirModal('pistas');
                }}
              />
            </div>
          </div>

          <aside aria-label="Pistas" className="hidden w-[44%] max-w-2xl gap-4 border-l border-linha px-4 pt-4 lg:flex">
            {(['h', 'v'] as const).map((d) => (
              <section key={d} className="flex min-h-0 flex-1 flex-col">
                <h2 className="border-b border-linha pb-2 pl-3 font-titulo text-lg">{NOME_DIR[d]}</h2>
                <ListaPistas quadro={quadro} estado={estado} dir={d} testid="side-clue" onEscolher={escolherPista} />
              </section>
            ))}
          </aside>
        </main>

      {modal === 'pistas' && (
        <Modal titulo="Pistas" onFechar={fechar} testid="clue-drawer">
          <div role="tablist" aria-label="Direção" className="mx-4 mb-2 flex shrink-0 rounded-full bg-superficie p-1">
            {(['h', 'v'] as const).map((d) => (
              <button
                key={d} type="button" role="tab" aria-selected={aba === d} data-testid={`clue-tab-${d}`} onClick={() => setAba(d)}
                className={`h-10 flex-1 rounded-full text-[15px] font-semibold ${aba === d ? 'bg-texto text-fundo' : 'text-suave'}`}
              >
                {NOME_DIR[d]}
              </button>
            ))}
          </div>
          <ListaPistas quadro={quadro} estado={estado} dir={aba} testid="clue-item" onEscolher={escolherPista} />
        </Modal>
      )}
      {modal === 'banco' && temBanco && (
        <Banco quadro={quadro} onFechar={fechar} />
      )}
      {modal === 'dica' && temDica && (
        <MenuDicasDaPalavra palavra={palavra} abertas={abertas} custo={custoDica} onAbrir={abrirDica} onFechar={fechar} />
      )}
      {modal === 'ajuda' && duelo && porLetra > 0 && !concluido && (
        <MenuDicas
          letra={estado.reveladas[cursor] ? 0 : porLetra} palavra={custoPalavra(estado, palavra) * porLetra} onFechar={fechar}
          onLetra={() => pedirDica('letra', porLetra)} onPalavra={() => pedirDica('palavra', custoPalavra(estado, palavra) * porLetra)}
        />
      )}
      {modal === 'ajuda' && !duelo && !concluido && (
        <MenuAjuda onFechar={fechar} onAcao={auxiliar} onLimparGrade={dupla ? undefined : () => abrirModal('limpar')} />
      )}
      {modal === 'desistir' && duelo && !concluido && (
        <Confirmar
          titulo="Desistir desta direta?" acao="Desistir" onNao={fechar}
          onSim={() => {
            fecharModal();
            duelo.onDesistir();
          }}
          texto="Você perde esta rodada e segue para a próxima."
        />
      )}
      {modal === 'limpar' && !dupla && (
        <Confirmar
          titulo="Limpar a grade?" acao="Limpar" onNao={fechar} onSim={() => auxiliar({ tipo: 'limpar', alcance: 'grade' })}
          texto="Tudo o que você escreveu será apagado. As letras reveladas e o tempo continuam."
        />
      )}
      {modal === 'recomecar' && !dupla && (
        <Confirmar
          titulo="Recomeçar o quadro?" acao="Recomeçar" onNao={fechar} onSim={() => auxiliar({ tipo: 'recomecar' })}
          texto="A grade e o cronômetro voltam ao zero. Suas estatísticas ficam guardadas."
        />
      )}
      {modal === 'pausa' && !dupla && !concluido && (
        <div className="surge absolute inset-0 z-20 bg-fundo" style={{ '--veu': 'transparent' } as CSSProperties}>
          <Modal titulo="Jogo pausado" onFechar={fechar} tipo="centro" testid="pause-modal">
            <p className="px-5 text-[15px] text-suave">
              {!quadro.dia && `Nº ${quadro.id}, `}{quadro.titulo}. Seu tempo até aqui: <b className="text-texto tabular-nums">{formatarTempo(partida.cronometro.ms)}</b>
            </p>
            <div className="p-5">
              <button type="button" data-testid="resume-btn" onClick={fechar} className="h-12 w-full rounded-full bg-verde font-semibold text-no-verde">Voltar ao jogo</button>
            </div>
          </Modal>
        </div>
      )}
      {modal === 'vitoria' && concluido && (dupla ? dupla.vitoria(fechar) : quadro.dia
        ? <VitoriaDiaria quadro={quadro} estado={estado} ms={partida.cronometro.ms} onFechar={fechar} onHoje={onHoje} />
        : <Vitoria quadro={quadro} estado={estado} ms={partida.cronometro.ms} onFechar={fechar} />
      )}
    </div>
  );
}
