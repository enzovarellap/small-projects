export type ResultadoPartilha = 'compartilhado' | 'copiado' | 'cancelado' | 'falhou';

function copiarAntigo(texto: string): boolean {
  const area = document.createElement('textarea');
  area.value = texto;
  area.readOnly = true;
  area.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
  // Dentro do modal, para o foco preso não atrapalhar a seleção.
  (document.querySelector('[role="dialog"]') ?? document.body).append(area);
  const foco = document.activeElement as HTMLElement | null;
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  foco?.focus();
  return ok;
}

/** navigator.share e clipboard só existem em contexto seguro; execCommand cobre o http local. */
export async function compartilhar(texto: string): Promise<ResultadoPartilha> {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text: texto });
      return 'compartilhado';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado';
    }
  }
  try {
    await navigator.clipboard.writeText(texto);
    return 'copiado';
  } catch {
    return copiarAntigo(texto) ? 'copiado' : 'falhou';
  }
}
