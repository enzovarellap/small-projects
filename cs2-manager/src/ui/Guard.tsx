import { Component, type ReactNode } from 'react';
/** Erro na tela não apaga o save: recarregar volta ao último ponto gravado. */
export class Guard extends Component<{ children: ReactNode }, { err: string }> {
  override state = { err: '' };
  static getDerivedStateFromError(e: unknown) { return { err: e instanceof Error ? e.message : String(e) }; }
  override render() { return this.state.err ? <main className="pad"><h1>Algo quebrou nesta tela</h1><p>Seu jogo está salvo. Recarregue para voltar ao último ponto.</p><p className="sub">{this.state.err}</p><button className="btn hot" onClick={() => location.reload()}>Recarregar</button></main> : this.props.children; }
}
