import { ARTEFATO } from './ambiente';

/** Mede a área realmente visível: com o teclado aberto, tudo acima dele. */
let maior = 0;
let larguraAnterior = 0;
let tecladoAberto = false;
/** Altura presumida do teclado quando o iframe do artifact não é avisado de que ele abriu. */
let presumido = 0;

function medir() {
  const vv = window.visualViewport;
  // Multiplicar pela escala neutraliza o zoom de pinça.
  const altura = vv ? vv.height * vv.scale : window.innerHeight;
  const topo = vv && vv.scale === 1 ? vv.offsetTop : 0;
  if (window.innerWidth !== larguraAnterior) {
    larguraAnterior = window.innerWidth;
    maior = 0;
  }
  maior = Math.max(maior, altura);
  tecladoAberto = maior - altura > 120;
  const raiz = document.documentElement;
  raiz.style.setProperty('--tela-altura', `${altura - (tecladoAberto ? 0 : presumido)}px`);
  raiz.style.setProperty('--tela-topo', `${topo}px`);
  raiz.classList.toggle('teclado-aberto', tecladoAberto);
}

export function iniciarTela() {
  medir();
  window.visualViewport?.addEventListener('resize', medir);
  window.visualViewport?.addEventListener('scroll', medir);
  window.addEventListener('resize', medir);
  if (!ARTEFATO) return;
  document.documentElement.classList.add('artefato');
  if (!matchMedia('(pointer: coarse)').matches) return;
  let espera = 0;
  const conferir = (focado: boolean) => {
    clearTimeout(espera);
    espera = window.setTimeout(() => {
      // Se a área visível encolheu de verdade, medir() já cuidou disso.
      presumido = focado && !tecladoAberto ? Math.min(screen.height * 0.42, maior * 0.5) : 0;
      medir();
    }, focado ? 500 : 100);
  };
  const ehCampo = (e: FocusEvent) => e.target instanceof HTMLInputElement;
  document.addEventListener('focusin', (e) => ehCampo(e) && conferir(true));
  document.addEventListener('focusout', (e) => ehCampo(e) && conferir(false));
}

export const tecladoVisivel = () => tecladoAberto;
