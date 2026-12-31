/** Remove diacríticos e tudo que não for letra: "ação!" vira "ACAO". */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase();
}
