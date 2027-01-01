import { Component, type ReactNode } from 'react';
import { Sure } from './bits';
/** Erro na tela não apaga o save: recarregar volta ao último ponto gravado. */
export class Guard extends Component<{ children: ReactNode }, { err: string }> {
  override state = { err: '' };
  static getDerivedStateFromError(e: unknown) { return { err: e instanceof Error ? e.message : String(e) }; }
  override render() { return this.state.err ? <main className="pad"><h1>Algo quebrou nesta tela</h1><p>Seu jogo está salvo. Recarregue para voltar ao último ponto. Se travar de novo, comece outro jogo: o atual será apagado.</p><p className="sub">{this.state.err}</p><button className="btn hot" onClick={() => location.reload()}>Recarregar</button> <Sure className="btn" ask="Apagar e começar de novo" onYes={() => { indexedDB.deleteDatabase('cs2-manager').onsuccess = () => location.reload(); }}>Outro jogo</Sure></main> : this.props.children; }
}
