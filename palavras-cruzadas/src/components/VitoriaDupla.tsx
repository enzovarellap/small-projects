import { useState } from 'react';
import { LINK } from '../lib/ambiente';
import { compartilhar } from '../lib/compartilhar';
import { formatarTempo } from '../lib/cronometro';
import { contarLetras, fraseAjudas, fraseResultado, nomeDoPar, type Sala, type Vista } from '../lib/salaDupla';
import { abrirDupla } from '../lib/rota';
import { Modal } from './Modal';
import { Dado, RETORNO } from './Vitoria';

/** Tempo, letras de cada um e ajudas dos dois. */
export function ResumoDupla({ sala, vista }: { sala: Sala; vista: Vista }) {
  const { minhas, dele, reveladas } = contarLetras(sala.partida.doc, sala.eu);
  return (
    <>
      <div className="px-5 pb-4 text-center">
        <p data-testid="duo-time" className="font-titulo text-5xl leading-tight tabular-nums">{formatarTempo(sala.tempo())}</p>
        <p data-testid="duo-help" className="text-sm text-suave">{fraseAjudas(vista.ajudas + (vista.par?.ajudas ?? 0))}</p>
      </div>
      <dl data-testid="duo-letters" className="flex border-y border-linha px-3 py-3">
        <Dado valor={String(minhas)} nome="Suas letras" />
        {vista.par && <Dado valor={String(dele)} nome={`De ${nomeDoPar(vista.par.nome)}`} />}
        {reveladas > 0 && <Dado valor={String(reveladas)} nome="Reveladas" />}
      </dl>
    </>
  );
}

export function BotoesDaVitoria({ sala, vista, nome }: { sala: Sala; vista: Vista; nome: string }) {
  const [botao, setBotao] = useState('Compartilhar');
  const enviar = async () => {
    const texto = fraseResultado({
      eu: nome, par: vista.par && vista.par.nome, ms: sala.tempo(), ...contarLetras(sala.partida.doc, sala.eu),
      ajudas: vista.ajudas + (vista.par?.ajudas ?? 0), site: LINK(),
    });
    setBotao(RETORNO[await compartilhar(texto)]);
  };
  return (
    <div className="flex flex-col gap-3">
      <button type="button" data-testid="duo-new" onClick={() => abrirDupla('')} className="h-12 w-full shrink-0 rounded-full bg-verde font-semibold text-no-verde">Outra direta</button>
      <button type="button" data-testid="duo-share-result" onClick={() => void enviar()} aria-live="polite" className="h-12 w-full shrink-0 rounded-full border border-linha font-semibold">{botao}</button>
    </div>
  );
}

export function VitoriaDupla({ sala, vista, nome, onFechar }: { sala: Sala; vista: Vista; nome: string; onFechar: () => void }) {
  return (
    <Modal titulo="Vocês fecharam!" onFechar={onFechar} tipo="centro" testid="duo-win">
      <ResumoDupla sala={sala} vista={vista} />
      <div className="p-5"><BotoesDaVitoria sala={sala} vista={vista} nome={nome} /></div>
    </Modal>
  );
}
