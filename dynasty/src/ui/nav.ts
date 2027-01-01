import { useSyncExternalStore } from 'react';
/** Tiny router: a stack of sheets (player, team, game, recruit) over one page. Browser back closes the top sheet. */
export type Page = 'home' | 'season' | 'recruiting' | 'team' | 'program';
export type Sheet = { kind: 'player' | 'team' | 'game' | 'recruit'; id: number; /** neighbors to flip through, in the order of the list it came from */ list?: number[]; from?: 1 | -1 };
interface Nav { page: Page; tab: string; sheets: Sheet[] }
let nav: Nav = { page: 'home', tab: '', sheets: [] };
const subs = new Set<() => void>();
const set = (n: Nav) => { nav = n; subs.forEach((f) => f()); };
export const useNav = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => nav);
export function go(page: Page, tab = '') { const depth = nav.sheets.length; set({ page, tab, sheets: [] }); if (depth) history.go(-depth); window.scrollTo(0, 0); }
/** Next or previous card of the same list, without growing the history. */
export function flip(d: 1 | -1) { const s = nav.sheets.at(-1), i = s?.list ? s.list.indexOf(s.id) + d : -1, id = s?.list?.[i]; if (s && id != null) set({ ...nav, sheets: [...nav.sheets.slice(0, -1), { ...s, id, from: d }] }); }
export function openSheet(kind: Sheet['kind'], id: number, list?: number[]) { const top = nav.sheets.at(-1); if (top?.kind === kind && top.id === id) return; history.pushState({ depth: nav.sheets.length + 1 }, ''); set({ ...nav, sheets: [...nav.sheets, { kind, id, ...(list ? { list } : {}) }] }); }
export const closeSheet = () => { if (nav.sheets.length) history.back(); };
if (typeof window !== 'undefined') window.addEventListener('popstate', (e) => { const d = (e.state as { depth?: number } | null)?.depth ?? 0; if (d < nav.sheets.length) set({ ...nav, sheets: nav.sheets.slice(0, d) }); });
