import { memo, useMemo, useRef, type CSSProperties, type RefObject } from 'react';
import type { Estado, Posicao } from '../lib/jogo';
import { faltamNaPalavra, palavraAtiva } from '../lib/jogo';
import { palavraEm, type Palavra, type Quadro, type Seta } from '../lib/quadro';
import { CasaPista } from './CasaPista';
import { NOME_SETA, SetaPista } from './SetaPista';
import { useAjusteDasCasas } from './useAjusteDasCasas';

/** Seta desenhada na borda da primeira letra. `lugar` evita que duas da mesma borda se cubram. */
interface SetaNaCelula {
  seta: Seta;
  lugar: 'meio' | 'inicio' | 'fim';
  indice: number;
}

interface PropsCelula {
  l: number;
  c: number;
  preta: boolean;
  num: number;
  letra: string;
  classe: string;
  lapis: boolean;
  ativa: boolean;
  rotulo: string;
  setas?: SetaNaCelula[];
  /** Índice da palavra ativa, só quando ela começa nesta célula. */
  setaAtiva: number;
}

const Celula = memo(function Celula({ l, c, preta, num, letra, classe, lapis, ativa, rotulo, setas, setaAtiva }: PropsCelula) {
  return (
    <div
      role="gridcell"
      data-testid={`cell-${l}-${c}`}
      data-cel={preta ? undefined : ''}
      data-l={l}
      data-c={c}
      aria-label={rotulo}
      aria-selected={preta ? undefined : ativa}
      className={classe}
      style={{ '--ordem': l + c } as CSSProperties}
    >
      {setas?.map((s) => (
        <SetaPista
          key={s.indice} seta={s.seta}
          className={`seta seta-${s.seta[0]} seta-${s.lugar} ${s.indice === setaAtiva ? 'seta-ativa' : ''}`}
        />
      ))}
      {num > 0 && <span className="num" aria-hidden="true">{num}</span>}
      {letra && <span className={lapis ? 'letra lapis' : 'letra'} aria-hidden="true">{letra}</span>}
    </div>
  );
});

interface Props {
  quadro: Quadro;
  estado: Estado;
  tam: number;
  /** Nas diretas: o tamanho atual permite ler as pistas dentro da grade. */
  legivel: boolean;
  festa: boolean;
  /** Índices das palavras com erro, quando a grade encheu e falta pouco. */
  suspeitas?: number[];
  /** Onde está a outra pessoa da dupla. */
  par?: (Posicao & { nome: string }) | null;
  campo: RefObject<HTMLInputElement | null>;
  onTocar: (cel: number) => void;
  onPista: (p: Palavra) => void;
}

export function Grade({ quadro: q, estado: e, tam, legivel, festa, suspeitas, par, campo, onTocar, onPista }: Props) {
  const raiz = useRef<HTMLDivElement>(null);
  useAjusteDasCasas(raiz, tam, q.direta && legivel);
  const casas = useMemo(
    () => new Map([...q.casas].map(([cel, is]) => [cel, is.map((i) => q.palavras[i]!)])),
    [q],
  );
  const setas = useMemo(() => {
    const mapa = new Map<number, SetaNaCelula[]>();
    for (const indices of q.casas.values()) {
      for (const [k, indice] of indices.entries()) {
        const p = q.palavras[indice]!;
        const irma = indices.length > 1 ? q.palavras[indices[1 - k]!] : undefined;
        // Pela direita a seta acompanha a altura da sua pista; por baixo, só desvia da irmã.
        const divide = irma && (p.seta![0] === 'd' || irma.celulas[0] === p.celulas[0]);
        const lista = mapa.get(p.celulas[0]!) ?? [];
        lista.push({ seta: p.seta!, indice, lugar: !divide ? 'meio' : k ? 'fim' : 'inicio' });
        mapa.set(p.celulas[0]!, lista);
      }
    }
    return mapa;
  }, [q]);

  const palavra = palavraAtiva(q, e);
  const indiceAtivo = q.palavras.indexOf(palavra);
  const naPalavra = new Set(palavra.celulas);
  const naPalavraDoPar = new Set(par && palavraEm(q, par.cursor, par.dir).celulas);
  const comErro = new Set(suspeitas?.flatMap((i) => q.palavras[i]!.celulas));
  const linhaAtiva = Math.floor(e.cursor / q.larg);
  const colunaAtiva = e.cursor % q.larg;

  const celula = (i: number) => {
    const l = Math.floor(i / q.larg);
    const c = i % q.larg;
    const daCasa = casas.get(i);
    if (daCasa)
      return (
        <CasaPista
          key={c} l={l} c={c} palavras={daCasa} ativa={daCasa.indexOf(palavra)}
          faltam={daCasa.map((p) => faltamNaPalavra(e, p)).join()} onEscolher={onPista}
        />
      );
    const preta = !q.solucao[i];
    const letra = e.letras[i]!;
    const marcas = [
      e.reveladas[i] && 'revelada',
      e.erradas[i] && 'errada',
      e.verificadas[i] && 'verificada',
    ].filter(Boolean);
    const rotulo = preta
      ? 'Célula preta'
      : [
          `Linha ${l + 1}, coluna ${c + 1}`,
          q.numeros[i] && !q.direta ? `número ${q.numeros[i]}` : '',
          letra ? `letra ${letra}` : 'vazia',
          e.lapis[i] ? 'a lápis' : '',
          ...marcas,
          comErro.has(i) ? 'palavra com erro' : '',
          par?.cursor === i ? `${par.nome} está aqui` : '',
        ]
          .filter(Boolean)
          .join(', ');
    const classe = [
      'celula',
      preta ? 'preta' : i === e.cursor ? 'ativa' : naPalavra.has(i) ? 'na-palavra' : naPalavraDoPar.has(i) ? 'na-palavra-par' : '',
      par?.cursor === i && 'par',
      comErro.has(i) && 'suspeita',
      ...marcas,
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <Celula
        key={c} l={l} c={c} preta={preta} num={q.direta ? 0 : q.numeros[i]!} letra={letra} classe={classe}
        lapis={e.lapis[i]!} ativa={i === e.cursor} rotulo={rotulo}
        setas={setas.get(i)} setaAtiva={palavra.celulas[0] === i ? indiceAtivo : -1}
      />
    );
  };

  return (
    <div
      ref={raiz}
      role="grid"
      data-testid="grid"
      aria-label={`Grade de ${q.alt} linhas por ${q.larg} colunas`}
      aria-readonly={e.concluido}
      className={`grade m-auto shrink-0 ${festa ? 'festa' : ''} ${q.direta ? 'direta' : ''} ${legivel ? '' : 'reduzida'}`}
      style={
        {
          '--tam': `${tam}px`,
          gridTemplateColumns: `repeat(${q.larg}, ${tam}px)`,
          gridAutoRows: `${tam}px`,
        } as CSSProperties
      }
      // Impede que o toque tire o foco do campo (o que fecharia o teclado).
      onMouseDown={(ev) => ev.preventDefault()}
      onClick={(ev) => {
        const alvo = (ev.target as HTMLElement).closest<HTMLElement>('[data-cel]');
        if (alvo) onTocar(Number(alvo.dataset.l) * q.larg + Number(alvo.dataset.c));
      }}
    >
      {Array.from({ length: q.alt }, (_, l) => (
        <div key={l} role="row" className="contents">
          {Array.from({ length: q.larg }, (_, c) => celula(l * q.larg + c))}
        </div>
      ))}
      <input
        ref={campo}
        data-testid="native-input"
        className="campo-nativo"
        type="text"
        name="celula"
        inputMode="text"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="next"
        readOnly={e.concluido}
        aria-label={`${palavra.seta ? `Pista ${NOME_SETA[palavra.seta]}` : `${palavra.n} ${palavra.dir === 'h' ? 'horizontal' : 'vertical'}`}: ${palavra.pista}. Letra ${
          palavra.celulas.indexOf(e.cursor) + 1
        } de ${palavra.celulas.length}${e.letras[e.cursor] ? `, ${e.letras[e.cursor]}` : ', vazia'}`}
        style={{ left: colunaAtiva * (tam + 1), top: linhaAtiva * (tam + 1), width: tam, height: tam }}
      />
    </div>
  );
}
