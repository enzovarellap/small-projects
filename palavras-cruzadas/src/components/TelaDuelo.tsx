import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ARTEFATO, LINK } from '../lib/ambiente';
import { compartilhar } from '../lib/compartilhar';
import { deposito } from '../lib/deposito';
import { diretaDuelo, TEMAS, TEMAS_DAS_DIRETAS, TOTAL_DIRETAS } from '../lib/diretasDuelo';
import {
  acharConvite, descreverRegras, DICAS, formatarMarca, juntarRival, lerCodigo, lerConvite, limparNome, MAX_DIRETAS, MAX_PESSOAS, montarCodigo, montarConvite,
  mostrarNome, NIVEIS, nivelCom, novoDuelo, placar, proximaRodada, sortearDiretas, terminou, vencedorDa,
  type Convite, type Duelo, type Jogador, type Marca, type Nivel, type Regras,
} from '../lib/duelo';
import { estadoComIniciais, estadoInicial } from '../lib/jogo';
import { abrirMural, rivalDe, type NoMural } from '../lib/mural';
import { TEM_RECADOS } from '../lib/recados';
import { meuIdCom, trocado } from '../lib/revanche';
import { abrirDuelo, irParaLista, type Modal } from '../lib/rota';
import { entrarNaSala, NINGUEM, type Presentes } from '../lib/sala';
import { EscolhaTema } from './EscolhaTema';
import { IcCerto, IcVoltar } from './Icones';
import { Jogo } from './Jogo';
import { AvisoDaOrigem, BotaoRevanche, meuRecado, PlacarContra, PlacarGeral, useOrigem } from './Revanche';

/** `tituloMuda`: guarda lugar para duas linhas, para os botões não andarem quando o título troca. */
export function Pagina({ titulo, onVoltar, children, tituloMuda = false }: { titulo: string; onVoltar: () => void; children: ReactNode; tituloMuda?: boolean }) {
  return (
    <div data-testid="duel-screen" className="mx-auto max-w-lg px-4 pt-[env(safe-area-inset-top)] pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
      <header className={`flex items-center gap-1 pt-3 ${tituloMuda ? 'min-h-17' : ''}`}>
        <button type="button" aria-label="Voltar" data-testid="duel-back" onClick={onVoltar} className="-ml-3 grid size-11 place-items-center rounded-full hover:bg-superficie"><IcVoltar /></button>
        <h1 className="font-titulo text-[28px] leading-none">{titulo}</h1>
      </header>
      {children}
    </div>
  );
}

export const PRINCIPAL = 'h-12 w-full rounded-full bg-verde px-4 font-semibold text-no-verde disabled:opacity-60';
export const SECUNDARIO = 'h-12 w-full rounded-full border border-linha px-4 font-semibold hover:border-suave';

export function CampoNome({ nome, onNome, rotulo = 'Seu nome no placar' }: { nome: string; onNome: (n: string) => void; rotulo?: string }) {
  return (
    <label className="mt-5 block">
      <span className="text-sm font-semibold">{rotulo}</span>
      <input
        data-testid="duel-name" value={nome && mostrarNome(nome)} maxLength={12} autoComplete="off" autoCapitalize="words" spellCheck={false}
        placeholder="Apelido curto, sem espaço" onChange={(e) => onNome(limparNome(e.target.value))}
        className="mt-1 h-12 w-full rounded-xl border border-linha bg-fundo px-4 text-base"
      />
    </label>
  );
}

/** Para quando o link não abre direto no duelo: a pessoa cola a mensagem inteira. */
function ColarLink({ rotulo }: { rotulo: string }) {
  const [erro, setErro] = useState(false);
  return (
    <label className="mt-6 block">
      <span className="text-sm font-semibold">{rotulo}</span>
      <input
        data-testid="duel-paste" value="" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Cole aqui a mensagem"
        onChange={(e) => {
          const c = acharConvite(e.target.value);
          const ok = c && typeof lerConvite(`duelo-${c}`, TOTAL_DIRETAS) === 'object';
          setErro(!ok);
          if (ok) abrirDuelo(c);
        }}
        className="mt-1 h-12 w-full rounded-xl border border-linha bg-fundo px-4 text-base"
      />
      {erro && <span role="alert" className="mt-1 block text-sm text-erro">Não achei um link de duelo inteiro aí.</span>}
    </label>
  );
}

export function Escolha<T extends string | number>({ titulo, id, opcoes, valor, onEscolher, nota }: {
  titulo: string; id: string; opcoes: [T, string][]; valor: T; onEscolher: (v: T) => void; nota?: string;
}) {
  return (
    <fieldset className="mt-5">
      <legend className="text-sm font-semibold">{titulo}</legend>
      <div className="mt-1.5 flex rounded-full bg-superficie p-1">
        {opcoes.map(([v, texto]) => (
          <button
            key={v} type="button" aria-pressed={v === valor} data-testid={`${id}-${v}`} onClick={() => onEscolher(v)}
            className={`h-11 min-w-0 flex-1 rounded-full text-[15px] font-semibold ${v === valor ? 'bg-texto text-fundo' : 'text-suave'}`}
          >
            {texto}
          </button>
        ))}
      </div>
      {nota && <p className="mt-1.5 text-[13px] text-suave">{nota}</p>}
    </fieldset>
  );
}
const numeros = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i): [number, string] => [de + i, String(de + i)]);
export const NOTAS: Record<Nivel, string> = {
  f: 'A primeira letra de cada palavra já vem escrita.',
  m: 'Diretas curtas, sem nenhuma letra.',
  d: 'Diretas maiores, com pistas mais duras.',
};
const descrever = (regras: Regras) => descreverRegras(regras, TEMAS_DAS_DIRETAS);
const ajudas = ({ dica, banco }: Regras) =>
  `${banco ? 'Com' : 'Sem'} banco de palavras. ${dica ? `Cada letra de dica soma ${dica} s; a palavra toda, até ${dica * 3} s. As duas dicas sobre a palavra somam ${dica / 2} s e ${dica} s.` : 'Sem dicas.'}`;

function resumo(d: Duelo, pessoas: number): string {
  if (!d.aceito) return 'Convite por aceitar';
  if (!terminou(d.marcas)) return proximaRodada(d.marcas) || d.inicio ? 'Em andamento' : 'Não começou';
  if (d.rivais.length < pessoas - 1) return 'Esperando gente';
  const { campeao } = placar([{ nome: '', marcas: d.marcas }, ...d.rivais], pessoas);
  return campeao === null ? 'Rival ainda jogando' : campeao === 'empate' ? 'Empate' : campeao === 0 ? 'Você venceu' : `${mostrarNome(d.rivais[campeao - 1]!.nome)} venceu`;
}

function Criar({ incompleto }: { incompleto: boolean }) {
  const [nome, setNome] = useState(() => deposito.lerNome());
  const [duelos] = useState(() => deposito.lerDuelos().filter(([, d]) => !trocado(d)));
  const [quantas, setQuantas] = useState(3);
  const [tema, setTema] = useState<string | null>(null);
  const [nivelPedido, setNivel] = useState<Nivel>('m');
  const nivel = nivelCom(tema, nivelPedido);
  const [pessoas, setPessoas] = useState(2);
  const [dica, setDica] = useState(20);
  const [banco, setBanco] = useState('sim');
  const criar = () => {
    const codigo = montarCodigo({ diretas: sortearDiretas(TEMAS_DAS_DIRETAS, { nivel, quantas, tema }, duelos.map(([c]) => c)), nivel, pessoas, dica, banco: banco === 'sim' });
    deposito.gravarDuelo(codigo, novoDuelo(Date.now(), quantas, true));
    abrirDuelo(codigo);
  };
  return (
    <Pagina titulo="Duelo" onVoltar={irParaLista}>
      {incompleto && (
        <p role="alert" data-testid="duel-broken" className="mt-4 rounded-lg bg-superficie p-3 text-sm">Este link de duelo veio cortado. Peça para mandarem de novo.</p>
      )}
      <p className="mt-3 text-[15px] leading-relaxed text-suave">
        As mesmas diretas para todo mundo. Quem terminar mais rápido leva a rodada. Não tem pausa.
      </p>
      <Escolha titulo="Quantas diretas" id="duel-count" opcoes={numeros(1, MAX_DIRETAS)} valor={quantas} onEscolher={setQuantas} />
      <EscolhaTema temas={TEMAS} valor={tema} onEscolher={setTema} />
      <Escolha titulo="Dificuldade" id="duel-level" opcoes={(Object.entries(NIVEIS) as [Nivel, string][]).filter(([n]) => nivelCom(tema, n) === n)} valor={nivel} onEscolher={setNivel} nota={`${NOTAS[nivel]}${tema ? ' O difícil só existe no misturado.' : ''}`} />
      <Escolha titulo="Quantas pessoas, com você" id="duel-people" opcoes={numeros(2, MAX_PESSOAS)} valor={pessoas} onEscolher={setPessoas} />
      <Escolha
        titulo="Cada letra de dica soma no tempo" id="duel-hint" opcoes={DICAS.map((s): [number, string] => [s, s ? `+${s} s` : 'Sem dica'])} valor={dica} onEscolher={setDica}
        nota={dica ? `A palavra toda custa até ${dica * 3} segundos. As duas dicas sobre a palavra, ${dica / 2} e ${dica}.` : 'Ninguém pode pedir dica.'}
      />
      <Escolha titulo="Banco de palavras" id="duel-bank" opcoes={[['sim', 'Com banco'], ['nao', 'Sem banco']]} valor={banco} onEscolher={setBanco} nota="Algumas das respostas mais difíceis, como no rodapé das revistas." />
      <CampoNome
        nome={nome}
        onNome={(n) => {
          setNome(n);
          deposito.gravarNome(n);
        }}
      />
      <button type="button" data-testid="duel-create" onClick={criar} className={`mt-5 ${PRINCIPAL}`}>Criar duelo</button>
      <ColarLink rotulo="Recebeu um link de duelo?" />
      <PlacarGeral />
      {duelos.length > 0 && (
        <section className="mt-8">
          <h2 className="font-titulo text-xl">Seus duelos</h2>
          <ul className="mt-2 divide-y divide-linha border-y border-linha">
            {duelos.map(([codigo, d]) => {
              const regras = lerCodigo(codigo, TOTAL_DIRETAS);
              return regras && (
                <li key={codigo}>
                  <button type="button" data-testid={`duel-item-${codigo}`} onClick={() => abrirDuelo(codigo)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left">
                    <span className="min-w-0">
                      <span className="block truncate">{d.rivais.length ? `Contra ${d.rivais.map((r) => mostrarNome(r.nome)).join(', ')}` : 'Sem rival ainda'}</span>
                      <span className="block truncate text-[13px] text-suave">{descrever(regras)}</span>
                    </span>
                    <span className="shrink-0 text-sm text-suave">{resumo(d, regras.pessoas)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </Pagina>
  );
}

function Tabela({ jogadores, pessoas }: { jogadores: Jogador[]; pessoas: number }) {
  const { pontos } = placar(jogadores, pessoas);
  return (
    <table data-testid="duel-table" className="mt-5 w-full table-fixed text-center tabular-nums">
      <thead>
        <tr className="border-b border-texto text-sm">
          <th scope="col" className="py-2 text-left font-normal text-suave">Direta</th>
          {jogadores.map((j, i) => <th key={i} scope="col" className="truncate px-1 py-2 font-semibold">{i ? mostrarNome(j.nome) : 'Você'}</th>)}
        </tr>
      </thead>
      <tbody>
        {jogadores[0]!.marcas.map((_, r) => {
          const v = vencedorDa(jogadores, r, pessoas);
          return (
            <tr key={r} className="border-b border-linha">
              <th scope="row" className="py-3 text-left font-titulo text-lg font-normal">{r + 1}</th>
              {jogadores.map((j, i) => (
                <td key={i} data-vence={v === i || undefined} className={`px-1 py-3 ${v === i ? 'font-semibold text-verde' : ''}`}>
                  <span className="inline-flex items-center gap-1 [&_svg]:size-4">
                    {formatarMarca(j.marcas[r]!)}
                    {v === i && <><IcCerto /><span className="sr-only">venceu</span></>}
                  </span>
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
      {/* Sozinho não há vitórias, mas a linha já ocupa o lugar dela. */}
      <tfoot className={jogadores.length > 1 ? '' : 'invisible'}>
        <tr>
          <th scope="row" className="py-3 text-left text-sm font-normal text-suave">Vitórias</th>
          {pontos.map((p, i) => <td key={i} data-testid={`duel-points-${i}`} className="py-3 font-titulo text-2xl">{p}</td>)}
        </tr>
      </tfoot>
    </table>
  );
}

/** Quem já entrou e as vagas que sobram. */
function Gente({ nome, duelo, pessoas, presentes, mural }: { nome: string; duelo: Duelo; pessoas: number; presentes: Presentes; mural: NoMural[] }) {
  const situacao = (r: Jogador): [string, boolean] => {
    const vivo = presentes.gente.find((v) => v.aceito && (v.id ? v.id === r.id : v.nome === r.nome));
    if (vivo && vivo.rodada >= 0) return [`jogando a direta ${vivo.rodada + 1}, ${vivo.porcento}%`, true];
    const jogo = mural.find((g) => g.id === r.id)?.rodada ?? -1;
    if (jogo >= 0 && r.marcas[jogo] === null) return [`jogando a direta ${jogo + 1}`, true];
    const feitas = r.marcas.filter((m) => m !== null).length;
    const texto = feitas === r.marcas.length ? 'terminou' : feitas ? `fez ${feitas} de ${r.marcas.length}` : 'entrou';
    return [vivo ? `${texto}, aqui agora` : texto, !!vivo];
  };
  const dentro = duelo.rivais.length + (duelo.aceito ? 1 : 0);
  return (
    <section data-testid="duel-people" className="mt-5">
      <h2 aria-live="polite" data-testid="duel-joined" className="text-sm font-semibold">{dentro === pessoas ? `Todos entraram (${pessoas})` : `Entraram ${dentro} de ${pessoas}`}</h2>
      <ul className="mt-1 divide-y divide-linha border-y border-linha text-[15px]">
        {duelo.aceito && <li className="flex min-h-11 items-center justify-between gap-3"><span className="truncate">{nome ? mostrarNome(nome) : 'Você'}</span><span className="text-sm text-suave">você</span></li>}
        {duelo.rivais.map((r, i) => {
          const [texto, vivo] = situacao(r);
          return (
            <li key={i} data-testid={`duel-person-${i}`} className="flex min-h-11 items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 font-semibold"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-verde text-no-verde [&_svg]:size-3.5"><IcCerto /></span><span className="truncate">{mostrarNome(r.nome)}</span></span>
              <span className={`shrink-0 text-sm ${vivo ? 'font-semibold text-verde' : 'text-suave'}`}>{texto}</span>
            </li>
          );
        })}
        {Array.from({ length: Math.max(0, pessoas - dentro) }, (_, i) => <li key={`v${i}`} className="flex min-h-11 items-center text-suave">Vaga aberta</li>)}
      </ul>
    </section>
  );
}

function Disputa({ convite, modal }: { convite: Convite; modal: Modal | null }) {
  const { codigo, regras } = convite;
  const { pessoas, nivel } = regras;
  const rodadas = regras.diretas.length;
  const [nome, setNome] = useState(() => deposito.lerNome());
  const [pedirNome] = useState(!nome);
  const [duelo, setDuelo] = useState((): Duelo => {
    const guardados = deposito.lerDuelos();
    const novo = novoDuelo(Date.now(), rodadas, false);
    const d = guardados.find(([c]) => c === codigo)?.[1] ?? { ...novo, id: meuIdCom(convite.jogadores, guardados) ?? novo.id };
    // Abrir o próprio link de volta não cria um rival. O link antigo não traz id: compara nome e tempos.
    const eu = (j: Jogador) => !j.id && j.nome === deposito.lerNome() && j.marcas.every((m, i) => m === null || m === arredondar(d.marcas[i]!));
    // Fechou a página logo depois de completar a direta: o resultado guardado na grade ainda vale.
    const r = proximaRodada(d.marcas);
    const salvo = d.inicio && r >= 0 ? deposito.lerQuadro(diretaDuelo(regras.diretas[r]!)) : null;
    const base = salvo?.estado.concluido ? { ...d, inicio: null, marcas: d.marcas.map((m, i) => (i === r ? Math.max(100, salvo.ms) : m)) } : d;
    return convite.jogadores.filter((j) => !eu(j)).reduce((x, j) => juntarRival(x, j, pessoas), base);
  });
  const [jogando, setJogando] = useState(false);
  const [presentes, setPresentes] = useState<Presentes>(NINGUEM);
  const [aviso, setAviso] = useState('');
  const [mural, setMural] = useState<NoMural[]>([]);
  /** O banco guardou minha entrada, então quem criou vai me ver sozinho. */
  const [guardado, setGuardado] = useState(false);
  const quadroAvisos = useRef<ReturnType<typeof abrirMural>>(null);
  const sala = useRef<ReturnType<typeof entrarNaSala>>(null);
  const [porcento, setPorcento] = useState(0);
  const [guarda] = useState(() => deposito.disponivel());

  useEffect(() => deposito.gravarDuelo(codigo, duelo), [codigo, duelo]);
  useEffect(() => {
    // O mesmo duelo em outra aba: esta acompanha, senão contaria aos outros um estado velho.
    const acompanhar = (e: Event) => {
      if (e instanceof StorageEvent && e.key?.endsWith(':duelos')) deposito.devolverDuelos(e.newValue);
      if (!(e instanceof StorageEvent) || e.key?.endsWith(':duelos')) setDuelo((d) => deposito.comGuardado(codigo, d));
    };
    addEventListener('storage', acompanhar);
    document.addEventListener('visibilitychange', acompanhar);
    return () => {
      removeEventListener('storage', acompanhar);
      document.removeEventListener('visibilitychange', acompanhar);
    };
  }, [codigo]);
  useEffect(() => {
    sala.current = entrarNaSala(codigo, rodadas, (p) => {
      setPresentes(p);
      setDuelo((d) => p.gente.filter((v) => v.aceito).reduce((x, { id, nome, marcas }) => juntarRival(x, { ...(id && { id }), nome, marcas }, pessoas), d));
    });
    return () => sala.current?.sair();
  }, [codigo, rodadas, pessoas]);
  useEffect(() => {
    quadroAvisos.current = abrirMural(codigo, rodadas, (gente) => {
      setMural(gente);
      setDuelo((d) => gente.reduce((x, g) => juntarRival(x, rivalDe(g), pessoas), d));
    }, setGuardado, () => deposito.lerDonos(codigo));
    return () => quadroAvisos.current?.sair();
  }, [codigo, rodadas, pessoas]);
  useEffect(() => {
    if (!duelo.aceito) return;
    // Espera o nome terminar de ser digitado.
    const t = setTimeout(() => quadroAvisos.current?.contar(meuRecado(codigo, duelo, nome, jogando ? proximaRodada(duelo.marcas) : -1)), 400);
    return () => clearTimeout(t);
  }, [nome, duelo.id, duelo.aceito, duelo.marcas, duelo.rivais, duelo.revanche, duelo.de, jogando]);
  const origem = useOrigem({ codigo, regras, duelo, setDuelo, nome, mural });
  const rodada = proximaRodada(duelo.marcas);
  useEffect(() => {
    sala.current?.contar({ id: duelo.id, aceito: duelo.aceito, nome, marcas: duelo.marcas, rodada: jogando ? rodada : -1, porcento });
  }, [nome, duelo.id, duelo.aceito, duelo.marcas, jogando, rodada, porcento]);

  const fechar = useCallback((marca: Marca) => {
    setJogando(false);
    setPorcento(0);
    setAviso('');
    setDuelo((d) => {
      const r = proximaRodada(d.marcas);
      return { ...d, quando: Date.now(), inicio: null, marcas: d.marcas.map((m, i) => (i === r ? marca : m)) };
    });
  }, []);

  const marcarAviso = useCallback(() => setDuelo((d) => (d.avisou ? d : { ...d, avisou: true })), []);
  const visto = mural.find((g) => g.id !== duelo.id && g.viu.includes(duelo.id));
  // Alguém do duelo está aqui agora, ou o banco guardou: não precisa de mensagem.
  const chegou = duelo.aceito && !duelo.criador && (guardado || !!visto || presentes.gente.some((v) => v.aceito));
  useEffect(() => {
    if (chegou) marcarAviso();
  }, [chegou, marcarAviso]);

  const quadro = rodada >= 0 ? diretaDuelo(regras.diretas[rodada]!) : null;
  if (jogando && quadro && duelo.inicio) {
    const rivais = duelo.rivais.map((r) => {
      const quem = mostrarNome(r.nome);
      const m = r.marcas[rodada] ?? null;
      if (m !== null) return m === 'x' ? `${quem} desistiu desta` : `${quem} fez em ${formatarMarca(m)}`;
      const vivo = presentes.gente.find((v) => (v.id ? v.id === r.id : v.nome === r.nome));
      const no = mural.find((g) => g.id === r.id);
      return !vivo ? (no?.rodada === rodada ? `${quem} está nesta` : `${quem} entrou`) : vivo.rodada === rodada ? `${quem}: ${vivo.porcento}%` : `${quem} ainda não começou esta`;
    });
    return (
      <Jogo
        key={quadro.id} quadro={quadro} modal={modal}
        duelo={{
          titulo: `Direta ${rodada + 1} de ${rodadas}`, inicio: duelo.inicio, rivais: rivais.join(' · '),
          dica: regras.dica, banco: regras.banco,
          // Recuar o início é o mesmo que somar no relógio, e vale depois de recarregar.
          onCusto: (ms) => setDuelo((d) => (d.inicio ? { ...d, inicio: d.inicio - ms } : d)),
          onProgresso: setPorcento, onFim: (ms) => fechar(Math.max(100, Math.round(ms))), onDesistir: () => fechar('x'),
          onSair: () => setJogando(false),
        }}
      />
    );
  }

  // Síncrono para o teclado abrir ainda dentro do toque.
  const comecar = () => {
    if (!duelo.inicio && quadro) deposito.salvarQuadro(quadro, nivel === 'f' ? estadoComIniciais(quadro) : estadoInicial(quadro), 0);
    flushSync(() => {
      setDuelo((d) => ({ ...d, quando: Date.now(), inicio: d.inicio ?? Date.now() }));
      setJogando(true);
    });
  };
  const eu: Jogador = { id: duelo.id, nome, marcas: duelo.marcas };
  const jogadores = [eu, ...duelo.rivais];
  const { campeao, noTempo } = placar(jogadores, pessoas);
  const faltaGente = duelo.rivais.length < pessoas - 1;
  const jaJogou = duelo.marcas.some((m) => m !== null);
  const mensagem = () => {
    const link = `${LINK()}#${montarConvite(codigo, jogadores)}`;
    const feitos = duelo.marcas.filter((m) => m !== null).map(formatarMarca).join(', ');
    const fala = jaJogou
      ? `Meus tempos no duelo de diretas: ${feitos}. Toque para ver o placar:`
      : duelo.criador
        ? `${duelo.de ? 'Quero revanche' : 'Te desafio num duelo'}: ${descrever(regras)}. Quem termina mais rápido leva. Toque para aceitar:`
        : `Aceitei ${duelo.de ? 'a revanche' : 'o duelo de diretas'}! Toque para eu aparecer no seu placar:`;
    return { link, texto: `${fala}\n${link}` };
  };
  // Depois do clique: tirar o link da tela antes de ele abrir cancelaria a navegação.
  const abriuWhats = () => void setTimeout(marcarAviso, 400);
  const enviar = async () => {
    const { link, texto } = mensagem();
    const r = await compartilhar(texto);
    if (r === 'copiado' || r === 'compartilhado') marcarAviso();
    setAviso({ copiado: 'Link copiado. Cole na conversa.', compartilhado: 'Link enviado.', cancelado: '', falhou: `Copie daqui: ${link}` }[r]);
  };
  const outros = new Set([...convite.jogadores, ...presentes.gente.filter((v) => v.aceito)].map((j) => j.id || j.nome).filter((x) => x !== duelo.id));
  const voltar = () => (ARTEFATO ? abrirDuelo('') : irParaLista());
  const campoNome = (
    <CampoNome
      nome={nome}
      onNome={(n) => {
        setNome(n);
        setAviso('');
        deposito.gravarNome(n);
      }}
    />
  );

  if (!duelo.aceito) {
    const quem = duelo.rivais[0]?.nome;
    const cheio = outros.size >= pessoas;
    const aceitar = () => {
      if (!nome) return setAviso('Escreva seu nome antes: é ele que aparece no placar.');
      setAviso('');
      setDuelo((d) => ({ ...d, aceito: true, quando: Date.now() }));
    };
    return (
      <Pagina titulo={quem ? `${mostrarNome(quem)} te chamou` : 'Te chamaram pra um duelo'} onVoltar={voltar} tituloMuda>
        <p data-testid="duel-status" className="mt-3 text-[15px] leading-relaxed text-suave">
          {descrever(regras)}. Quem terminar cada direta mais rápido leva. Não tem pausa. {ajudas(regras)}
        </p>
        <Gente nome={nome} duelo={duelo} pessoas={pessoas} presentes={presentes} mural={mural} />
        {cheio ? (
          <p data-testid="duel-full" className="mt-5 rounded-lg bg-superficie p-3 text-sm">Este duelo já está completo. Se você é um dos jogadores, abra com a mesma conta de antes.</p>
        ) : (
          <>
            {campoNome}
            <button type="button" data-testid="duel-accept" onClick={aceitar} className={`mt-5 ${PRINCIPAL}`}>Aceitar duelo</button>
          </>
        )}
        <p role="status" data-testid="duel-notice" className="mt-3 text-center text-sm break-all text-suave select-text">{aviso}</p>
      </Pagina>
    );
  }

  const parcial = campeao === null && faltaGente && jogadores.length > 1 ? placar(jogadores).campeao : null;
  const nomeDe = (i: number) => mostrarNome(jogadores[i]!.nome);
  const titulo = campeao === null ? 'Duelo' : campeao === 'empate' ? 'Empate!' : campeao === 0 ? 'Você venceu!' : `${nomeDe(campeao)} venceu`;
  const dono = duelo.rivais[0]?.nome ? mostrarNome(duelo.rivais[0].nome) : 'quem te chamou';
  // Link da primeira versão (só números) não leva quem ainda não jogou.
  const faltaAvisar = !duelo.criador && !jaJogou && !duelo.inicio && !duelo.avisou && !/^\d/.test(codigo);
  const whats = `https://wa.me/?text=${encodeURIComponent(mensagem().texto)}`;
  if (faltaAvisar)
    return (
      <Pagina titulo="Falta um passo" onVoltar={voltar}>
        <p data-testid="duel-warn" className="mt-4 text-lg leading-relaxed">
          Você entrou, mas <b>{dono} ainda não sabe</b>. Mande sua resposta: é ela que põe você no placar de lá.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <a href={whats} target="_blank" rel="noopener" data-testid="duel-whats" onClick={abriuWhats} className={`grid place-items-center ${PRINCIPAL}`}>Mandar pelo WhatsApp</a>
          <button type="button" data-testid="duel-reply" onClick={() => void enviar()} className={SECUNDARIO}>Copiar a resposta</button>
          <button type="button" data-testid="duel-later" onClick={marcarAviso} className="h-11 text-sm text-suave underline">Seguir sem avisar</button>
        </div>
        <p role="status" data-testid="duel-notice" className="mt-3 text-center text-sm break-all text-suave select-text">{aviso}</p>
      </Pagina>
    );
  const paraRevanche = { codigo, duelo, setDuelo, nome, gente: mural, mural: quadroAvisos };
  const curiosos = presentes.gente.filter((v) => !v.aceito);
  // Ficam antes do que muda quando o rival dá notícia: placar que chega não tira o botão de baixo do dedo.
  const acoes = (
    <>
      {pedirNome && !jaJogou && campoNome}
      {!guarda && (
        <p className="mt-4 rounded-lg bg-superficie p-3 text-sm">Este navegador não está guardando nada: não feche a página até mandar seus tempos.</p>
      )}
      <div className="mt-5 flex flex-col gap-3">
        {rodada < 0 && (
          // O lugar da revanche e do aviso já fica guardado, mesmo sem rival.
          <div className="flex min-h-20 flex-col justify-end">
            <BotaoRevanche topo {...paraRevanche} className={PRINCIPAL} />
            <BotaoRevanche {...paraRevanche} className={campeao !== null ? PRINCIPAL : SECUNDARIO} />
          </div>
        )}
        {rodada >= 0 && (
          <button type="button" data-testid="duel-play" onClick={comecar} className={duelo.criador && !duelo.rivais.length && !jaJogou && !duelo.inicio ? SECUNDARIO : PRINCIPAL}>
            {duelo.inicio ? 'Voltar para a' : 'Começar a'} direta {rodada + 1}
          </button>
        )}
        <button type="button" data-testid="duel-share" onClick={() => void enviar()} className={(rodada < 0 && campeao === null) || (duelo.criador && !duelo.rivais.length && !jaJogou && !duelo.inicio) ? PRINCIPAL : SECUNDARIO}>
          {jaJogou ? 'Mandar meus tempos' : duelo.criador ? 'Mandar o convite' : 'Avisar que entrei'}
        </button>
        <a href={whats} target="_blank" rel="noopener" data-testid="duel-whats" onClick={abriuWhats} className={`grid place-items-center ${SECUNDARIO}`}>Mandar pelo WhatsApp</a>
        {rodada < 0 && <button type="button" data-testid="duel-new" onClick={() => abrirDuelo('')} className={SECUNDARIO}>Novo duelo</button>}
        <p role="status" data-testid="duel-notice" className="text-center text-sm break-all text-suave select-text">{aviso}</p>
      </div>
    </>
  );

  return (
    <Pagina titulo={titulo} onVoltar={voltar} tituloMuda>
      <p className="mt-2 text-[13px] text-suave">{descrever(regras)}. {ajudas(regras)}</p>
      <p data-testid="duel-status" className={`mt-2 text-[15px] leading-relaxed text-suave ${rodada < 0 ? 'min-h-[3.25em]' : ''}`}>
        {campeao !== null
          ? noTempo ? 'Vitórias iguais: decidiu a soma dos tempos.' : 'Placar final.'
          : rodada >= 0
            ? duelo.inicio ? 'O relógio desta direta está correndo.' : 'O tempo começa no toque e não para, nem com o app fechado.'
            : typeof parcial === 'number'
              ? `Falta gente entrar. Por enquanto, ${parcial ? `${nomeDe(parcial)} está` : 'você está'} na frente.`
              : 'Você terminou. Mande seus tempos e peça os dos outros.'}
      </p>
      {rodada < 0 && <Tabela jogadores={jogadores} pessoas={pessoas} />}
      {acoes}
      {campeao !== null && pessoas === 2 && <PlacarContra codigo={codigo} duelo={duelo} />}
      {rodada >= 0 && <BotaoRevanche topo {...paraRevanche} className={PRINCIPAL} />}
      <Gente nome={nome} duelo={duelo} pessoas={pessoas} presentes={presentes} mural={mural} />
      <AvisoDaOrigem duelo={duelo} origem={origem} falta={faltaGente} />
      {curiosos.length > 0 && faltaGente && (
        <p data-testid="duel-live" className="mt-2 text-sm font-semibold text-verde">
          {curiosos.length === 1 ? `${curiosos[0]!.nome ? mostrarNome(curiosos[0]!.nome) : 'Alguém'} abriu o convite e ainda não aceitou` : `${curiosos.length} pessoas abriram o convite e ainda não aceitaram`}
        </p>
      )}
      {visto && !duelo.criador && (
        <p data-testid="duel-seen" className="mt-2 text-sm font-semibold text-verde">{mostrarNome(visto.nome)} já vê você no placar.</p>
      )}
      {faltaGente && duelo.criador && !(duelo.de && TEM_RECADOS) && (
        <p className="mt-2 text-[13px] leading-relaxed text-suave">
          {TEM_RECADOS ? 'Quem aceitar aparece aqui sozinho, mesmo que você feche o jogo.' : ARTEFATO ? 'Quem você convidou por e-mail aparece aqui sozinho. Quem abriu só pelo link precisa te mandar a resposta: toque nela ou cole abaixo.' : 'A pessoa aceita e te manda uma resposta: toque nela ou cole abaixo.'}
          {presentes.outraAba && ' Sua conta também está aberta em outro lugar, e ela não conta como rival.'}
        </p>
      )}
      {rodada >= 0 && (jaJogou || duelo.rivais.some((r) => r.marcas.some((m) => m !== null))) && <Tabela jogadores={jogadores} pessoas={pessoas} />}
      {campeao === null && <ColarLink rotulo="Recebeu uma resposta?" />}
    </Pagina>
  );
}
const arredondar = (m: Marca): Marca => (typeof m === 'number' ? Math.round(m / 100) * 100 : m);

export function TelaDuelo({ convite, modal }: { convite: string; modal: Modal | null }) {
  const [lido] = useState(() => (convite ? lerConvite(`duelo-${convite}`, TOTAL_DIRETAS) : null));
  if (!lido || lido === 'incompleto') return <Criar incompleto={lido === 'incompleto'} />;
  return <Disputa convite={lido} modal={modal} />;
}
