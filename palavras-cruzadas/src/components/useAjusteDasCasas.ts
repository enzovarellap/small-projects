import { useLayoutEffect, useState, type RefObject } from 'react';

const MAIOR = 13;
const MENOR = 7;
/** Até este corpo, diminuir a letra é melhor do que partir palavra com hífen. */
const SEM_HIFEN = 11;

/** Dá a cada casa de pista o maior corpo de texto que cabe nela. */
export function useAjusteDasCasas(grade: RefObject<HTMLElement | null>, tam: number, ligado: boolean) {
  const [fonte, setFonte] = useState(() => document.fonts.check('500 10px "Roboto Condensed"'));

  useLayoutEffect(() => {
    if (!ligado || fonte) return;
    let vivo = true;
    const pronta = () => vivo && setFonte(true);
    document.fonts.load('500 10px "Roboto Condensed"').then(pronta, pronta);
    return () => {
      vivo = false;
    };
  }, [ligado, fonte]);

  useLayoutEffect(() => {
    if (!ligado) return;
    for (const casa of grade.current?.querySelectorAll<HTMLElement>('.casa') ?? []) {
      const pistas = [...casa.children] as HTMLElement[];
      const cabe = () =>
        casa.scrollHeight <= casa.clientHeight && pistas.every((p) => p.scrollWidth <= p.clientWidth);
      const tentar = (hifen: 'none' | 'manual', menor: number) => {
        casa.style.hyphens = hifen;
        for (let corpo = MAIOR; corpo >= menor; corpo -= 0.5) {
          casa.style.setProperty('--corpo', `${corpo}px`);
          if (cabe()) return true;
        }
        return false;
      };
      if (!tentar('none', SEM_HIFEN)) tentar('manual', MENOR);
    }
  }, [grade, tam, ligado, fonte]);
}
