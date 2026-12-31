import type { ReactNode } from 'react';

function Icone({ children }: { children: ReactNode }) {
  return (
    <svg
      width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const IcVoltar = () => <Icone><path d="M15 5l-7 7 7 7" /></Icone>;
export const IcAvancar = () => <Icone><path d="M9 5l7 7-7 7" /></Icone>;
export const IcLista = () => <Icone><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></Icone>;
export const IcBanco = () => <Icone><path d="M5 4.5h11.5A2.5 2.5 0 0119 7v12.5H7.5A2.5 2.5 0 015 17V4.5zM5 17a2.5 2.5 0 012.5-2.5H19M9 11l3-6.2 3 6.2M10 9.2h4" /></Icone>;
export const IcLampada = () => <Icone><path d="M9.5 17.5h5M10.5 20.5h3M9.5 17.5c0-2-3-3.4-3-7a5.5 5.5 0 0111 0c0 3.6-3 5-3 7" /></Icone>;
export const IcLapis = () => <Icone><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 013 0l.5.5a2.1 2.1 0 010 3L8.5 19 4 20zM14.5 6l3.5 3.5" /></Icone>;
export const IcAjuda = () => <Icone><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.6" /><path d="M5.7 5.7l3.7 3.7M14.6 14.6l3.7 3.7M18.3 5.7l-3.7 3.7M9.4 14.6l-3.7 3.7" /></Icone>;
export const IcReduzir = () => <Icone><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L20.5 20.5M7.8 10.5h5.4" /></Icone>;
export const IcAmpliar = () => <Icone><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L20.5 20.5M7.8 10.5h5.4M10.5 7.8v5.4" /></Icone>;
export const IcBandeira = () => <Icone><path d="M6 21V4M6 4.5h11l-2.5 4 2.5 4H6" /></Icone>;
export const IcFechar = () => <Icone><path d="M6 6l12 12M18 6L6 18" /></Icone>;
export const IcSol = () => <Icone><circle cx="12" cy="12" r="4" /><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M18.4 5.6l-1.1 1.1M6.7 17.3l-1.1 1.1" /></Icone>;
export const IcLua = () => <Icone><path d="M20 14.2A8 8 0 019.8 4 8 8 0 1020 14.2z" /></Icone>;
export const IcCerto = () => <Icone><path d="M5 12.5l4.5 4.5L19 7.5" /></Icone>;
export const IcPausa = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
    <rect x="1.5" y="1" width="3" height="10" rx="1" /><rect x="7.5" y="1" width="3" height="10" rx="1" />
  </svg>
);
