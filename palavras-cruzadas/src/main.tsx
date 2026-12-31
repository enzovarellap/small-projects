import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/roboto-condensed/latin-500.css';
import '@fontsource/young-serif/latin-400.css';
import './index.css';
import { App } from './App';
import { ARTEFATO } from './lib/ambiente';
import { conectarNuvem } from './lib/nuvem';
import { iniciarPwa } from './lib/pwa';
import { iniciarTela } from './lib/tela';

iniciarTela();
iniciarPwa();
// Espera um pouco pelo progresso salvo; se o banco demorar, a lista se atualiza quando ele chegar.
if (ARTEFATO) await Promise.race([conectarNuvem(), new Promise((r) => setTimeout(r, 4000))]);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
