import { useEffect, useRef, useState } from 'react';

/** Relê o relógio de parede de tempos em tempos e ao voltar para o app. Só renderiza quando o que foi lido muda. */
export function useAgora<T extends string | number>(ler: (agora: number) => T): T {
  const [valor, setValor] = useState(() => ler(Date.now()));
  const atual = useRef(ler);
  atual.current = ler;
  useEffect(() => {
    const olhar = () => setValor(atual.current(Date.now()));
    olhar();
    const t = setInterval(olhar, 15_000);
    document.addEventListener('visibilitychange', olhar);
    window.addEventListener('focus', olhar);
    window.addEventListener('pageshow', olhar);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', olhar);
      window.removeEventListener('focus', olhar);
      window.removeEventListener('pageshow', olhar);
    };
  }, []);
  return valor;
}
