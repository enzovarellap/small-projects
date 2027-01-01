import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { LINK } from '../lib/ambiente';
import { abrirCanal } from '../lib/canal';
import { abrirCofre } from '../lib/cofre';
import { compartilhar } from '../lib/compartilhar';
import { formatarTempo } from '../lib/cronometro';
import { deposito } from '../lib/deposito';
import { diretaDuelo, TEMAS, TEMAS_DAS_DIRETAS, TOTAL_DIRETAS } from '../lib/diretasDuelo';
import { montarCodigo, mostrarNome, NIVEIS, nivelCom, sortearDiretas, type Nivel } from '../lib/duelo';
import { lerDupla, montarDupla, novoSegredo } from '../lib/dupla';
import { preenchimento } from '../lib/jogo';
import type { Quadro } from '../lib/quadro';
import { RELAYS, TEM_RECADOS } from '../lib/recados';
import { abrirDupla, irParaLista, type Modal } from '../lib/rota';
import {
  esquecerDupla, estaConcluida, guardarDupla, lerGuardada, listarDuplas, nomeDoPar, novaDupla, Sala, situacao, type Item, type Vista,
} from '../lib/salaDupla';
import { EscolhaTema } from './EscolhaTema';
import { IcCerto } from './Icones';
import { Jogo } from './Jogo';
import { CampoNome, Escolha, NOTAS, Pagina, PRINCIPAL, SECUNDARIO } from './TelaDuelo';
import { BotoesDaVitoria, ResumoDupla, VitoriaDupla } from './VitoriaDupla';

const descrever = (q: Quadro) => `Direta ${q.tema ? `de ${q.tema}` : 'variada'}, ${q.larg}×${q.alt}`;
const FALTA_NOME = 'Escreva seu nome antes.';

function Recado({ titulo, children }: { titulo: string; children: string }) {
  return (
    <Pagina titulo={titulo} onVoltar={irParaLista}>
      <p data-testid="duo-off" className="mt-4 text-[15px] leading-relaxed text-suave">{children}</p>
      <button type="button" data-testid="duo-off-back" onClick={irParaLista} className={`mt-6 ${PRINCIPAL}`}>Voltar para a lista</button>
    </Pagina>
  );
}

function linhaDaLista({ quadro, guardada: g }: Item): string {
  if (estaConcluida(quadro, g.doc)) return g.fim === null ? 'Concluída' : formatarTempo(g.fim);
  return g.inicio === null ? 'Não começou' : `${preenchimento(quadro, quadro.solucao.map((_, i) => g.doc[i]?.l ?? ''))}%`;
}

function Criar({ incompleto }: { incompleto: boolean }) {
  const [nome, setNome] = useState(() => deposito.lerNome());
  const [duplas] = useState(() => listarDuplas(deposito, TOTAL_DIRETAS, diretaDuelo));
  const [tema, setTema] = useState<string | null>(null);
  const [nivelPedido, setNivel] = useState<Nivel>('m');
  const [aviso, setAviso] = useState('');
  const nivel = nivelCom(tema, nivelPedido);
  const criar = () => {
    if (!nome) return setAviso(FALTA_NOME);
    // O sorteio só entende códigos de duelo; assim ele também foge das diretas já feitas em dupla.
    const jogadas = duplas.map((d) => montarCodigo({ diretas: [d.n], nivel: 'm', pessoas: 2, dica: 0, banco: false }));
    const n = sortearDiretas(TEMAS_DAS_DIRETAS, { nivel, quantas: 1, tema }, [...deposito.lerDuelos().map(([c]) => c), ...jogadas])[0]!;
    const convite = montarDupla(n, novoSegredo());
    const quadro = diretaDuelo(n);
    guardarDupla(deposito, convite, quadro, novaDupla(quadro, nivel, true));
    abrirDupla(convite);
  };
  return (
    <Pagina titulo="Em dupla" onVoltar={irParaLista}>
      {incompleto && (
        <p role="alert" data-testid="duo-broken" className="mt-4 rounded-lg bg-superficie p-3 text-sm">Este link de dupla veio cortado. Peça para mandarem de novo.</p>
      )}
      <p className="mt-3 text-[15px] leading-relaxed text-suave">
        Uma direta só para duas pessoas, cada uma no seu celular. O que uma escreve aparece na tela da outra.
      </p>
      <EscolhaTema temas={TEMAS} valor={tema} onEscolher={setTema} />
      <Escolha titulo="Dificuldade" id="duo-level" opcoes={(Object.entries(NIVEIS) as [Nivel, string][]).filter(([n]) => nivelCom(tema, n) === n)} valor={nivel} onEscolher={setNivel} nota={`${NOTAS[nivel]}${tema ? ' O difícil só existe no misturado.' : ''}`} />
      <CampoNome
        rotulo="Seu nome" nome={nome}
        onNome={(n) => {
          setNome(n);
          setAviso('');
          deposito.gravarNome(n);
        }}
      />
      <button type="button" data-testid="duo-create" onClick={criar} className={`mt-5 ${PRINCIPAL}`}>Criar a sala</button>
      <p role="status" data-testid="duo-notice" className="mt-3 text-center text-sm text-suave">{aviso}</p>
      {duplas.length > 0 && (
        <section className="mt-6">
          <h2 className="font-titulo text-xl">Suas duplas</h2>
          <ul className="mt-2 divide-y divide-linha border-y border-linha">
            {duplas.map((d, i) => (
              <li key={d.convite}>
                <button type="button" data-testid={`duo-item-${i}`} onClick={() => abrirDupla(d.convite)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left">
                  <span className="min-w-0">
                    <span className="block truncate">{d.guardada.par ? `Com ${nomeDoPar(d.guardada.par.nome)}` : 'Ninguém entrou ainda'}</span>
                    <span className="block truncate text-[13px] text-suave">{descrever(d.quadro)}</span>
                  </span>
                  <span className="shrink-0 text-sm text-suave tabular-nums">{linhaDaLista(d)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Pagina>
  );
}

/** Ponto na cor do cursor da outra pessoa, para ligar uma coisa à outra. */
const Ponto = ({ aceso }: { aceso: boolean }) => <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${aceso ? 'bg-par' : 'border border-suave'}`} />;

function Barra({ vista }: { vista: Vista }) {
  const fora = vista.rede === 'caido' || vista.outraGrade;
  return (
    <p role="status" data-testid="duo-bar" className={`flex shrink-0 items-center justify-center gap-1.5 border-b border-linha px-4 py-1 text-center text-[13px] ${fora ? 'font-semibold text-erro' : 'text-suave'}`}>
      {!fora && vista.par && <Ponto aceso={vista.par.presente} />}
      {situacao(vista, 'na grade')}
    </p>
  );
}

function Pessoas({ nome, vista }: { nome: string; vista: Vista }) {
  const { par } = vista;
  return (
    <ul data-testid="duo-people" className="mt-5 divide-y divide-linha border-y border-linha text-[15px]">
      <li className="flex min-h-11 items-center justify-between gap-3"><span className="truncate">{nome ? mostrarNome(nome) : 'Você'}</span><span className="text-sm text-suave">você</span></li>
      {par ? (
        <li data-testid="duo-pair" className="flex min-h-11 items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2 font-semibold">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-verde text-no-verde [&_svg]:size-3.5"><IcCerto /></span>
            <span className="truncate">{nomeDoPar(par.nome)}</span>
          </span>
          <span className={`shrink-0 text-sm ${par.presente ? 'font-semibold text-verde' : 'text-suave'}`}>{par.presente ? 'aqui agora' : 'entrou'}</span>
        </li>
      ) : (
        <li className="flex min-h-11 items-center text-suave">Vaga aberta</li>
      )}
    </ul>
  );
}

function Dentro({ sala, convite, modal }: { sala: Sala; convite: string; modal: Modal | null }) {
  const { quadro, partida } = sala;
  const vista = useSyncExternalStore(sala.assinar, sala.ler);
  const concluida = useSyncExternalStore(partida.assinar, () => partida.estado.concluido);
  const [nome, setNome] = useState(() => deposito.lerNome());
  const [aviso, setAviso] = useState('');
  const [guarda] = useState(() => deposito.disponivel());
  const emJogo = vista.entrou && vista.inicio !== null;
  const [jogando, setJogando] = useState(() => {
    const direto = emJogo && !concluida;
    if (direto) sala.posicionar();
    return direto;
  });
  /** O botão do convite some quando a outra pessoa entra: o lugar dele fica, para o dedo não cair em "Começar". */
  const [lugarDoConvite, setLugarDoConvite] = useState(vista.criador && !vista.par);
  const abrirGrade = () => {
    sala.posicionar();
    setJogando(true);
  };
  // O outro começou: o tempo já corre, então a grade abre aqui também. Só na hora em que começa.
  const jaEmJogo = useRef(emJogo);
  useEffect(() => {
    if (emJogo && !jaEmJogo.current) {
      sala.posicionar();
      setJogando(true);
    }
    jaEmJogo.current = emJogo;
  }, [emJogo, sala]);

  const semGuarda = !guarda && (
    <p data-testid="duo-unsaved" className="mt-4 rounded-lg bg-superficie p-3 text-sm">Este navegador não está guardando nada: não feche a página até terminar.</p>
  );
  const { par } = vista;
  if (jogando && !vista.cheia)
    return (
      <Jogo
        key={quadro.id} quadro={quadro} modal={modal}
        dupla={{
          partida,
          par: par?.presente ? { cursor: par.cel, dir: par.dir, nome: nomeDoPar(par.nome) } : null,
          barra: <Barra vista={vista} />,
          vitoria: (onFechar) => <VitoriaDupla sala={sala} vista={vista} nome={nome} onFechar={onFechar} />,
          onSair: () => {
            setLugarDoConvite(vista.criador && !par);
            setJogando(false);
          },
        }}
      />
    );

  if (vista.cheia)
    return (
      <Pagina titulo="Dupla completa" onVoltar={irParaLista}>
        <p role="alert" data-testid="duo-full" className="mt-4 rounded-lg bg-superficie p-3 text-[15px] leading-relaxed">
          Esta dupla já está completa. Se você é uma das duas pessoas, abra no mesmo aparelho e navegador de antes.
        </p>
        <button type="button" data-testid="duo-new" onClick={() => abrirDupla('')} className={`mt-6 ${PRINCIPAL}`}>Criar a minha</button>
      </Pagina>
    );

  // Síncrono para o teclado abrir ainda dentro do toque.
  const comecar = () =>
    flushSync(() => {
      sala.comecar();
      abrirGrade();
    });

  if (!vista.entrou) {
    const entrar = () => {
      if (!nome) return setAviso(FALTA_NOME);
      setAviso('');
      flushSync(() => {
        sala.entrar(nome);
        if (vista.inicio !== null && !concluida) abrirGrade();
      });
    };
    return (
      <Pagina titulo={par ? `${par.nome ? mostrarNome(par.nome) : 'Alguém'} te chamou` : 'Te chamaram para uma dupla'} tituloMuda onVoltar={irParaLista}>
        <p className="mt-3 text-[15px] leading-relaxed text-suave">
          {descrever(quadro)}. Vocês preenchem a mesma grade ao mesmo tempo, cada um no seu celular.
          <span className="block min-h-[1.625em]">{vista.inicio !== null && !concluida && 'O jogo já começou.'}</span>
        </p>
        <CampoNome
          rotulo="Seu nome" nome={nome}
          onNome={(n) => {
            setNome(n);
            setAviso('');
            deposito.gravarNome(n);
          }}
        />
        {semGuarda}
        <button type="button" data-testid="duo-enter" onClick={entrar} className={`mt-5 ${PRINCIPAL}`}>Entrar</button>
        <p role="status" data-testid="duo-notice" className="mt-3 text-center text-sm text-suave">{aviso || (par ? '' : situacao(vista, 'aqui'))}</p>
      </Pagina>
    );
  }

  const enviar = async () => {
    const link = `${LINK()}#dupla-${convite}`;
    const r = await compartilhar(`Vamos fazer uma direta juntos? Toque para entrar na minha grade:\n${link}`);
    setAviso({ copiado: 'Link copiado. Cole na conversa.', compartilhado: 'Link enviado.', cancelado: '', falhou: `Copie daqui: ${link}` }[r]);
  };
  const convidar = vista.criador && !par;
  return (
    <Pagina titulo={concluida ? 'Vocês fecharam!' : 'Em dupla'} onVoltar={irParaLista}>
      <p data-testid="duo-status" className={`mt-2 text-[15px] leading-relaxed text-suave ${concluida ? '' : 'min-h-[4.875em]'}`}>
        {descrever(quadro)}.{' '}
        {concluida
          ? ''
          : vista.inicio !== null
            ? 'O relógio está correndo.'
            : convidar
              ? 'Mande o link para uma pessoa só: a vaga é de quem entrar primeiro.'
              : 'Quando um dos dois começar, a grade abre para os dois. Não tem pausa.'}
      </p>
      {concluida ? <div className="mt-4"><ResumoDupla sala={sala} vista={vista} /></div> : <Pessoas nome={nome} vista={vista} />}
      {semGuarda}
      <div className="mt-5 flex flex-col gap-3">
        {concluida ? (
          <>
            <BotoesDaVitoria sala={sala} vista={vista} nome={nome} />
            <button type="button" data-testid="duo-play" onClick={abrirGrade} className={SECUNDARIO}>Ver a grade</button>
          </>
        ) : (
          <>
            {convidar && <button type="button" data-testid="duo-share" onClick={() => void enviar()} className={PRINCIPAL}>Mandar o link</button>}
            {!convidar && lugarDoConvite && <div aria-hidden="true" className="h-12" />}
            <button type="button" data-testid="duo-play" onClick={comecar} className={convidar ? SECUNDARIO : PRINCIPAL}>
              {vista.inicio !== null ? 'Voltar para a grade' : convidar ? 'Começar sem esperar' : 'Começar'}
            </button>
          </>
        )}
        {/* Abaixo dos botões: esta linha vai e vem com a rede, e em cima ela os faria andar. */}
        {(vista.rede !== 'ligado' || vista.outraGrade) && <p role="status" data-testid="duo-net" className="text-center text-sm text-suave">{situacao(vista, 'aqui')}</p>}
        <p role="status" data-testid="duo-notice" className="text-center text-sm break-all text-suave select-text">{convidar && aviso}</p>
      </div>
    </Pagina>
  );
}

function Abrir({ convite, n, segredo, modal }: { convite: string; n: number; segredo: string; modal: Modal | null }) {
  const [sala, setSala] = useState<Sala | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let saiu = false;
    let minha: Sala | undefined;
    const quadro = diretaDuelo(n);
    abrirCofre(segredo, deposito.lerSemente()).then(
      (cofre) => {
        if (saiu) return;
        minha = new Sala({
          quadro, pubkey: cofre.pubkey, nome: deposito.lerNome(), guardada: lerGuardada(quadro, deposito.lerDuplas()[convite]),
          abrirCanal: (ouvinte, conhecidos) => abrirCanal(cofre, RELAYS, ouvinte, conhecidos),
          guardar: (g) => guardarDupla(deposito, convite, quadro, g),
          esquecer: () => esquecerDupla(deposito, convite),
        });
        setSala(minha);
      },
      // Fora de https o navegador não oferece a cifra.
      () => setFalhou(true),
    );
    return () => {
      saiu = true;
      minha?.fechar();
    };
  }, [convite, n, segredo]);
  if (falhou) return <Recado titulo="Em dupla">Este navegador não consegue cifrar a conversa entre os dois aparelhos, então a sala não abre. Tente pelo endereço https do site, com o navegador atualizado.</Recado>;
  if (!sala) return <Pagina titulo="Em dupla" onVoltar={irParaLista}><p className="mt-4 text-[15px] text-suave">Abrindo a sala...</p></Pagina>;
  return <Dentro sala={sala} convite={convite} modal={modal} />;
}

export function TelaDupla({ convite, modal }: { convite: string; modal: Modal | null }) {
  if (!TEM_RECADOS) return <Recado titulo="Em dupla">A dupla só funciona no site.</Recado>;
  const lido = lerDupla(convite, TOTAL_DIRETAS);
  return lido ? <Abrir convite={convite} {...lido} modal={modal} /> : <Criar incompleto={convite !== ''} />;
}
