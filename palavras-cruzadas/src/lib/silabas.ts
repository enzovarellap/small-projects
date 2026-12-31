const VOGAL = 'aeiouáàâãéêíóôõúü';
const HIFEN = '\u00ad';
// Grupos que começam sílaba juntos: "bra", "cha", "nho".
const GRUPO = /^(?:[bcdfgptv][rl]|[lnc]h|[gq]u)$/;

/**
 * Põe hifens opcionais nas palavras longas, pela divisão silábica do português. O hyphens: auto
 * do CSS depende de um dicionário que nem todo Android tem; assim o texto quebra igual em todos.
 * Na dúvida (encontro de vogais) não divide.
 */
export function hifenizar(texto: string): string {
  return texto.replace(/\p{L}{6,}/gu, (palavra) => {
    const p = palavra.toLowerCase();
    const vogal = (i: number) => VOGAL.includes(p[i] ?? '') && !(p[i] === 'u' && /[gq]/.test(p[i - 1] ?? '') && VOGAL.includes(p[i + 1] ?? '-'));
    let saida = '';
    let inicio = 0;
    for (let i = 1; i < p.length; i++) {
      if (vogal(i) || !vogal(i - 1)) continue;
      // p[i] é a primeira consoante depois de uma vogal: acha a vogal seguinte.
      let j = i;
      while (j < p.length && !vogal(j)) j++;
      if (j >= p.length) break;
      const corte = j - i >= 2 && GRUPO.test(p.slice(j - 2, j)) ? j - 2 : j - 1;
      if (corte - inicio >= 2 && p.length - corte >= 2) {
        saida += palavra.slice(inicio, corte) + HIFEN;
        inicio = corte;
      }
      i = j - 1;
    }
    return saida + palavra.slice(inicio);
  });
}
