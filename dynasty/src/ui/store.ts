import { useSyncExternalStore } from 'react';
import type { World } from '../core/types';
/** One mutable World. Nodes change it in place, `act` bumps a version so React re-reads, and saves to IndexedDB. */
let world: World | null = null; let slot = 1; let version = 0;
let toast: { text: string; bad: boolean; id: number } | null = null;
let saving: 'idle' | 'saving' | 'error' = 'idle';
/** Set when a change blew up halfway. The world in memory can no longer be trusted, so it must never reach the disk. */
let broken = false; const BROKEN = 'This dynasty hit an error. Save and quit, then open it again to go back to your last save.';
const subs = new Set<() => void>();
const bump = () => { version++; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useVersion = () => useSyncExternalStore(subscribe, () => version);
export const useWorld = (): World => { useVersion(); return world!; };
export const current = () => world;
export const getToast = () => toast;
export const getSaving = () => saving;
export function say(text: string, bad = false) { const id = Date.now() + Math.random(); toast = { text, bad, id }; bump(); setTimeout(() => { if (toast?.id === id) { toast = null; bump(); } }, 3200); }
/** Run a change. If it returns a string, that is the reason it was refused. */
export function act(fn: (w: World) => string | null | undefined | void, ok?: string): boolean {
  if (!world) return false; if (broken) { say(BROKEN, true); return false; }
  let err: string | null | undefined | void; try { err = fn(world); } catch (e) { broken = true; clearTimeout(timer); timer = undefined; bump(); throw e; }
  if (typeof err === 'string') { say(err, true); return false; }
  if (ok) say(ok); else bump();
  saveSoon(); return true;
}

const DB = 'saturday-dynasty';
const open = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('worlds'); r.result.createObjectStore('meta'); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
export interface SlotMeta { slot: number; team: number; coach: string; year: number; label: string; record: string; savedAt: number }
async function tx<T>(mode: IDBTransactionMode, run: (t: IDBTransaction) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try { return await new Promise<T>((res, rej) => { const t = db.transaction(['worlds', 'meta'], mode); const q = run(t); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); } finally { db.close(); }
}
export const listSlots = () => tx<SlotMeta[]>('readonly', (t) => t.objectStore('meta').getAll());
export async function loadSlot(n: number) { await claim(n); const w = await tx<World>('readonly', (t) => t.objectStore('worlds').get(n)); if (!w) { letGo(); throw new Error('That save is empty.'); } world = w; slot = n; broken = false; bump(); }
export const deleteSlot = async (n: number) => { await claim(n); try { await tx('readwrite', (t) => { t.objectStore('worlds').delete(n); return t.objectStore('meta').delete(n); }); } finally { letGo(); } };
/** One tab per dynasty: two would save over each other without a word. The browser frees the lock when the tab closes or reloads. */
let letGo: () => void = () => {};
async function claim(n: number): Promise<void> {
  letGo(); if (typeof navigator === 'undefined' || !navigator.locks) return; // a browser without locks plays as before
  const ok = await new Promise<boolean>((res) => { navigator.locks.request(`saturday-dynasty-${n}`, { ifAvailable: true }, (lock) => { res(!!lock); return lock ? new Promise<void>((free) => { letGo = free; }) : undefined; }).catch(() => res(true)); });
  if (!ok) throw new Error('This dynasty is open in another tab. Close it there first.');
}
let labelOf: (w: World) => string = () => '';
export const setLabeler = (f: typeof labelOf) => { labelOf = f; };
let timer: ReturnType<typeof setTimeout> | undefined;
/** Writing a whole dynasty freezes a slow phone for half a second, so ordinary taps wait for a pause. Time moving or a call in a game is saved right away. */
export function saveSoon() { const w = world, at = w ? `${w.year}${w.phase}${w.week}${w.step}${w.live?.answers.length}` : '', quick = at !== moment; moment = at; clearTimeout(timer); timer = setTimeout(() => void saveNow(), quick || hurry ? 900 : 2200); hurry ||= quick; }
let moment = '', hurry = false;
export async function saveNow(): Promise<void> {
  clearTimeout(timer); timer = undefined; const w = world, n = slot; if (!w || broken) return;
  saving = 'saving'; hurry = false;
  const t0 = w.teams[w.userTeam]!, c = w.coaches[w.userCoach]!;
  try {
    await tx('readwrite', (t) => { t.objectStore('worlds').put(w, n); return t.objectStore('meta').put({ slot: n, team: w.userTeam, coach: `${c.first} ${c.last}`, year: w.year, label: labelOf(w), record: `${t0.w}-${t0.l}`, savedAt: Date.now() } satisfies SlotMeta, n); });
    saving = 'idle';
  } catch { saving = 'error'; say('Could not save: the browser refused storage. Export your dynasty to keep it.', true); }
}
export async function start(w: World, n: number) { await claim(n); world = w; slot = n; broken = false; bump(); void navigator.storage?.persist?.().catch(() => false); await saveNow(); }
/** Leaves only once the dynasty is on disk. A failed save keeps it open, so it can still be exported. */
export async function exit(): Promise<void> { if (!broken) { await saveNow(); if (saving === 'error') return; } world = null; broken = false; saving = 'idle'; letGo(); bump(); }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) void saveNow(); });
export function exportFile() {
  if (!world) return; const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(world)], { type: 'application/json' })); a.download = `dynasty-${world.year}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function importFile(f: File, n: number) {
  let w: World; try { w = JSON.parse(await f.text()) as World; } catch { throw new Error('That file is not a dynasty save.'); }
  if (w?.version !== 1 || !Array.isArray(w.teams) || w.teams.length !== 138 || !w.players || !w.recruiting?.boards || !w.recruiting.recruits || !w.coaches?.[w.userCoach] || !w.teams[w.userTeam] || ![w.schedule, w.news, w.archive, w.rng, w.training, w.leavers, w.jobOffers, w.lastClass].every(Array.isArray)) throw new Error('That file is not a dynasty save.');
  await start(w, n);
}
