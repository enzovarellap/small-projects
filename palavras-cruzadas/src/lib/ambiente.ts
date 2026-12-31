/** Build para rodar como artifact do Claude: iframe isolado, sem service worker nem histórico próprio. */
export const ARTEFATO = import.meta.env.MODE === 'artefato';
/** Endereço que se manda para outra pessoa. No artifact, o iframe não sabe o próprio link. */
export const LINK = (): string => (ARTEFATO ? String(import.meta.env.VITE_LINK) : location.href.split('#')[0]!);
