import type { Acao, Alcance } from '../lib/jogo';
import { formatarTempo } from '../lib/cronometro';
import { Modal } from './Modal';

const ALCANCES: { alcance: Alcance; nome: string; id: string }[] = [
  { alcance: 'letra', nome: 'Letra', id: 'cell' },
  { alcance: 'palavra', nome: 'Palavra', id: 'word' },
  { alcance: 'grade', nome: 'Grade', id: 'grid' },
];

interface Props {
  onFechar: () => void;
  onAcao: (a: Acao) => void;
  /** Sem ele (em dupla) não dá para limpar a grade toda. */
  onLimparGrade?: () => void;
}

export function MenuAjuda({ onFechar, onAcao, onLimparGrade }: Props) {
  const grupo = (titulo: string, texto: string, prefixo: string, botoes: { nome: string; id: string; agir: () => void }[]) => (
    <section className="border-t border-linha px-5 py-4" aria-label={titulo}>
      <h3 className="font-semibold">{titulo}</h3>
      <p className="mt-0.5 text-[13px] text-suave">{texto}</p>
      <div className="mt-3 flex gap-2">
        {botoes.map((b) => (
          <button
            key={b.id} type="button" data-testid={`${prefixo}-${b.id}`} aria-label={`${titulo} ${b.nome.toLowerCase()}`} onClick={b.agir}
            className="h-11 flex-1 rounded-full border border-linha text-[15px] font-medium hover:border-suave active:bg-superficie"
          >
            {b.nome}
          </button>
        ))}
      </div>
    </section>
  );
  return (
    <Modal titulo="Auxílio" onFechar={onFechar} testid="help-menu">
      {grupo('Verificar', 'Risca o que estiver errado, sem apagar.', 'check',
        ALCANCES.map(({ alcance, nome, id }) => ({ nome, id, agir: () => onAcao({ tipo: 'verificar', alcance }) })))}
      {grupo('Revelar', 'Mostra a resposta e marca a célula.', 'reveal',
        ALCANCES.map(({ alcance, nome, id }) => ({ nome, id, agir: () => onAcao({ tipo: 'revelar', alcance }) })))}
      {grupo('Limpar', onLimparGrade ? 'Apaga o que você escreveu; as reveladas ficam.' : 'Apaga a palavra para os dois; as reveladas ficam.', 'clear', [
        { nome: 'Palavra', id: 'word', agir: () => onAcao({ tipo: 'limpar', alcance: 'palavra' }) },
        ...(onLimparGrade ? [{ nome: 'Grade', id: 'grid', agir: onLimparGrade }] : []),
      ])}
    </Modal>
  );
}

/** Dicas do duelo: cada uma soma tempo no relógio na hora. */
export function MenuDicas({ letra, palavra, onLetra, onPalavra, onFechar }: {
  /** Custos em ms; 0 = nada a revelar ali. */
  letra: number; palavra: number; onLetra: () => void; onPalavra: () => void; onFechar: () => void;
}) {
  const botao = (nome: string, id: string, custo: number, agir: () => void) => (
    <button
      type="button" data-testid={id} disabled={!custo} onClick={agir}
      className="flex h-16 flex-1 flex-col items-center justify-center rounded-2xl border border-linha enabled:hover:border-suave enabled:active:bg-superficie disabled:opacity-45"
    >
      <span className="font-semibold">{nome}</span>
      <span className="text-sm text-suave tabular-nums">{custo ? `+${formatarTempo(custo)}` : 'já revelada'}</span>
    </button>
  );
  return (
    <Modal titulo="Pedir uma dica" onFechar={onFechar} testid="hint-menu">
      <p className="px-5 text-[15px] text-suave">A resposta aparece na grade e o tempo entra no seu relógio na hora.</p>
      <div className="flex gap-3 p-5">
        {botao('Esta letra', 'hint-cell', letra, onLetra)}
        {botao('Palavra toda', 'hint-word', palavra, onPalavra)}
      </div>
    </Modal>
  );
}
