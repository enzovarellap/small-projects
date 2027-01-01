/** Dia do jogo: número inteiro de dias desde 1970-01-01 (UTC). Sem relógio do sistema. */
export const toDay = (iso: string): number => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5);
export const toIso = (day: number): string => new Date(day * 864e5).toISOString().slice(0, 10);
export const yearOf = (day: number): number => +toIso(day).slice(0, 4);
const M = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'], W = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
export const fmtDay = (day: number): string => { const [, m, d] = toIso(day).split('-'); return `${+d!} ${M[+m! - 1]}`; };
export const fmtFull = (day: number): string => `${W[new Date(day * 864e5).getUTCDay()]}, ${fmtDay(day)} ${yearOf(day)}`;
/** Segunda-feira = 1 */
export const weekday = (day: number): number => new Date(day * 864e5).getUTCDay();
