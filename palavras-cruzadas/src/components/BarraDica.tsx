import type { ReactNode } from 'react';
import type { Estado } from '../lib/jogo';
import type { Palavra } from '../lib/quadro';
import { NOME_SETA, SetaPista } from './SetaPista';
import { IcAvancar, IcBanco, IcLampada, IcLista, IcVoltar } from './Icones';

interface Props {
  palavra: Palavra;
  estado: Estado;
  onPasso: (passo: 1 | -1) => void;
  onGirar: () => void;
  onLista: () => void;
  /** Sem ele (duelo sem banco) o botão não aparece. */
  onBanco?: () => void;
  onCelula: (cel: number) => void;
  /** Sem ele (duelo sem dicas, quadro concluído) o botão não aparece. */
  onDica?: () => void;
}

function Botao({ rotulo, testid, onClick, children }: { rotulo: string; testid: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button" aria-label={rotulo} data-testid={testid} onClick={onClick}
      className="grid min-h-0 w-10 shrink-0 grow place-items-center active:bg-black/10 sm:w-12"
    >
      {children}
    </button>
  );
}

export function BarraDica({ palavra, estado, onPasso, onGirar, onLista, onBanco, onCelula, onDica }: Props) {
  const n = palavra.pista.length;
  const corpo = n > 105 ? 'text-[13px] leading-[1.22] sm:text-[16px]' : n > 70 ? 'text-[14px] leading-[1.25] sm:text-[16px]' : 'text-[16px] leading-[1.25]';
  return (
    // Altura fixa: se ela mudasse a cada pista, a grade ficaria pulando.
    // O preventDefault no mousedown mantém o foco no campo, e o teclado aberto.
    <div
      data-testid="clue-bar"
      onMouseDown={(e) => e.preventDefault()}
      className={`flex shrink-0 items-center bg-[var(--palavra)] text-texto select-none ${palavra.seta ? 'h-[80px]' : 'h-[70px]'}`}
    >
      <div className="flex flex-col self-stretch">
        {onDica && <Botao rotulo="Dica sobre a palavra" testid="clue-hint-btn" onClick={onDica}><IcLampada /></Botao>}
        <Botao rotulo="Pista anterior" testid="clue-prev" onClick={() => onPasso(-1)}><IcVoltar /></Botao>
      </div>
      <div className="flex min-w-0 flex-1 flex-col self-stretch">
      <button
        type="button"
        data-testid="clue-text"
        data-palavra={`${palavra.n}${palavra.dir.toUpperCase()}`}
        onClick={onGirar}
        title="Alternar direção"
        className={`rolagem-discreta min-h-0 w-full flex-1 overflow-y-auto py-1 text-left ${corpo}`}
      >
        {palavra.seta ? (
          <>
            <SetaPista seta={palavra.seta} className="mr-1.5 inline-block size-[1.1em] align-[-0.15em]" />
            <span className="sr-only">Pista {NOME_SETA[palavra.seta]}: </span>
          </>
        ) : (
          <>
            <b className="mr-1.5 font-bold" aria-hidden="true">{palavra.n}{palavra.dir.toUpperCase()}</b>
            <span className="sr-only">{palavra.n} {palavra.dir === 'h' ? 'horizontal' : 'vertical'}: </span>
          </>
        )}
        <span>{palavra.pista}</span>
      </button>
      {/* Nas diretas, a palavra inteira fica aqui, letra a letra, com as que faltam em branco. */}
      {palavra.seta && (
        <div
          aria-hidden="true" data-testid="word-strip" className="flex shrink-0 gap-[3px] pb-1.5"
          onClick={(e) => {
            const alvo = (e.target as HTMLElement).closest<HTMLElement>('[data-k]');
            if (alvo) onCelula(Number(alvo.dataset.k));
          }}
        >
          {palavra.celulas.map((c) => (
            <span key={c} data-k={c} className={`casinha ${c === estado.cursor ? 'casinha-ativa' : ''} ${estado.erradas[c] ? 'text-erro' : ''}`}>{estado.letras[c]}</span>
          ))}
        </div>
      )}
      </div>
      {/* Um sobre o outro, para o texto da pista não perder largura. */}
      <div className="flex flex-col self-stretch">
        {onBanco && <Botao rotulo="Banco de palavras" testid="bank-btn" onClick={onBanco}><IcBanco /></Botao>}
        <Botao rotulo="Lista de pistas" testid="clue-list-btn" onClick={onLista}><IcLista /></Botao>
      </div>
      <div className="flex flex-col self-stretch"><Botao rotulo="Próxima pista" testid="clue-next" onClick={() => onPasso(1)}><IcAvancar /></Botao></div>
    </div>
  );
}
