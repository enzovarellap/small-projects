import { useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { deposito } from '../lib/deposito';
import { diaDe, somarDias, type Dia } from '../lib/dia';
import { quadroDoDia } from '../lib/diaria';
import { diaGuardado, fecharModal, guardarDia, type Modal } from '../lib/rota';
import { Jogo } from './Jogo';
import { useAgora } from './useAgora';

const estadoSalvo = (dia: Dia) => deposito.lerQuadro(quadroDoDia(dia))?.estado;
const temLetras = (dia: Dia) => !!estadoSalvo(dia)?.letras.some(Boolean);

/** Se o Android recarregou a página depois da meia-noite, a de ontem que ficou pela metade continua. */
function diaAoAbrir(): Dia {
  const hoje = diaDe(Date.now());
  const antes = diaGuardado();
  return antes === somarDias(hoje, -1) && temLetras(antes) && !estadoSalvo(antes)!.concluido ? antes : hoje;
}

export function TelaDiaria({ modal }: { modal: Modal | null }) {
  // Fixo enquanto se joga: a virada do dia não troca a grade de quem já começou.
  const [dia, setDia] = useState(diaAoAbrir);
  const hoje = useAgora(diaDe);
  const quadro = useMemo(() => quadroDoDia(dia), [dia]);

  useEffect(() => {
    if (!modal) guardarDia(dia);
  }, [dia, modal]);

  const irParaHoje = useCallback(() => {
    fecharModal();
    flushSync(() => setDia(diaDe(Date.now())));
  }, []);
  useEffect(() => {
    // Aberta ontem e nunca começada: quem volta ao app quer a de hoje.
    const voltou = () => {
      if (!document.hidden && dia !== diaDe(Date.now()) && !temLetras(dia)) irParaHoje();
    };
    document.addEventListener('visibilitychange', voltou);
    return () => document.removeEventListener('visibilitychange', voltou);
  }, [dia, irParaHoje]);

  return <Jogo key={dia} quadro={quadro} modal={modal} onHoje={hoje === dia ? undefined : irParaHoje} />;
}
