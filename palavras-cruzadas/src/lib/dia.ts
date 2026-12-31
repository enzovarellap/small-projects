/** Dia do calendário de Brasília, "2027-01-01". */
export type Dia = string;

const UM_DIA = 86_400_000;

/** Dias desde 1970. */
export const numeroDo = (dia: Dia) => Date.parse(`${dia}T00:00:00Z`) / UM_DIA;
const diaNumero = (n: number): Dia => new Date(n * UM_DIA).toISOString().slice(0, 10);
export const somarDias = (dia: Dia, n: number): Dia => diaNumero(numeroDo(dia) + n);

export function ehDia(x: string): boolean {
  const n = /^\d{4}-\d\d-\d\d$/.test(x) ? numeroDo(x) : NaN;
  return Number.isFinite(n) && diaNumero(n) === x;
}

const relogio = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const partes = (agora: number) => Object.fromEntries(relogio.formatToParts(agora).map((p) => [p.type, p.value]));

/** O dia é o mesmo para todos, seja qual for o fuso do aparelho. */
export function diaDe(agora: number): Dia {
  const { year, month, day } = partes(agora);
  return `${year}-${month}-${day}`;
}

/** "5 h" ou "12 min" até a próxima edição. */
export function faltaParaProxima(agora: number): string {
  const p = partes(agora);
  const min = 1440 - Number(p.hour) * 60 - Number(p.minute);
  return min >= 60 ? `${Math.round(min / 60)} h` : `${min} min`;
}
