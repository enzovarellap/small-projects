import { useSyncExternalStore } from 'react';
import type { World } from '../core/types';
/** One mutable World. Nodes change it in place, `act` bumps a version so React re-reads, and saves to IndexedDB. */
let world: World | null = null; let slot = 1; let version = 0;
let toast: { text: string; bad: boolean; id: number } | null = null;
let saving: 'idle' | 'saving' | 'error' = 'idle';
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
  if (!world) return false;
  const err = fn(world);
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
export async function loadSlot(n: number) { const w = await tx<World>('readonly', (t) => t.objectStore('worlds').get(n)); if (!w) throw new Error('That save is empty.'); world = w; slot = n; bump(); }
export const deleteSlot = (n: number) => tx('readwrite', (t) => { t.objectStore('worlds').delete(n); return t.objectStore('meta').delete(n); });
let labelOf: (w: World) => string = () => '';
export const setLabeler = (f: typeof labelOf) => { labelOf = f; };
let timer: ReturnType<typeof setTimeout> | undefined;
export function saveSoon() { clearTimeout(timer); timer = setTimeout(() => void saveNow(), 900); }
export async function saveNow(): Promise<void> {
  clearTimeout(timer); timer = undefined; const w = world, n = slot; if (!w) return;
  saving = 'saving';
  const t0 = w.teams[w.userTeam]!, c = w.coaches[w.userCoach]!;
  try {
    await tx('readwrite', (t) => { t.objectStore('worlds').put(w, n); return t.objectStore('meta').put({ slot: n, team: w.userTeam, coach: `${c.first} ${c.last}`, year: w.year, label: labelOf(w), record: `${t0.w}-${t0.l}`, savedAt: Date.now() } satisfies SlotMeta, n); });
    saving = 'idle';
  } catch { saving = 'error'; say('Could not save: the browser refused storage. Export your dynasty to keep it.', true); }
}
export function start(w: World, n: number) { world = w; slot = n; bump(); void saveNow(); }
export function exit() { const done = timer ? saveNow() : Promise.resolve(); void done.finally(() => { world = null; bump(); }); }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) void saveNow(); });
export function exportFile() {
  if (!world) return; const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(world)], { type: 'application/json' })); a.download = `dynasty-${world.year}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function importFile(f: File, n: number) {
  let w: World; try { w = JSON.parse(await f.text()) as World; } catch { throw new Error('That file is not a dynasty save.'); }
  if (w?.version !== 1 || !Array.isArray(w.teams) || w.teams.length !== 138 || !w.players || !w.recruiting?.boards || !w.recruiting.recruits || !w.coaches?.[w.userCoach] || !w.teams[w.userTeam] || ![w.schedule, w.news, w.archive, w.rng, w.training, w.leavers, w.jobOffers, w.lastClass].every(Array.isArray)) throw new Error('That file is not a dynasty save.');
  start(w, n);
}
