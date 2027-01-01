import { useEffect, useSyncExternalStore } from 'react';
import { Inicio } from './components/Inicio';
import { TelaDiaria } from './components/TelaDiaria';
import { TelaDuelo } from './components/TelaDuelo';
import { TelaDupla } from './components/TelaDupla';
import { Jogo } from './components/Jogo';
import { assinarNuvem, versaoNuvem } from './lib/nuvem';
import { permitirAtualizacao } from './lib/pwa';
import { QUADROS } from './lib/quadros';
import { useRota } from './lib/rota';

export function App() {
  const { quadro: id, duelo, diaria, dupla, modal } = useRota();
  const versao = useSyncExternalStore(assinarNuvem, versaoNuvem);
  const quadro = QUADROS.find((q) => q.id === id);
  useEffect(() => {
    permitirAtualizacao(!quadro && duelo === null && !diaria && dupla === undefined);
    document.title = quadro ? `${quadro.titulo} | Entrelinhas` : diaria ? 'Direta do dia | Entrelinhas' : dupla !== undefined ? 'Em dupla | Entrelinhas' : duelo !== null ? 'Duelo | Entrelinhas' : 'Entrelinhas: palavras cruzadas';
  }, [quadro, duelo, diaria, dupla]);
  if (dupla !== undefined) return <TelaDupla key={dupla} convite={dupla} modal={modal} />;
  if (duelo !== null) return <TelaDuelo key={`${duelo} ${versao}`} convite={duelo} modal={modal} />;
  if (diaria) return <TelaDiaria modal={modal} />;
  return quadro ? <Jogo key={quadro.id} quadro={quadro} modal={modal} /> : <Inicio key={versao} />;
}
