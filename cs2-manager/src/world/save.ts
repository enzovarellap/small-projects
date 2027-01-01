import type { World } from '../core/types';
/** Dois espaços alternados: se a gravação morrer no meio, o anterior continua inteiro. */
const open = (): Promise<IDBDatabase> => new Promise((ok, no) => { const r = indexedDB.open('cs2-manager', 1); r.onupgradeneeded = () => r.result.createObjectStore('save'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => { const db = await open(); try { return await new Promise<T>((ok, no) => { const t = db.transaction('save', mode), r = f(t.objectStore('save')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } };
interface Slot { n: number; json: string }
let n = 0;
/** fila: uma gravação por vez, sempre a mais nova */
let busy: Promise<void> | null = null, next: string | null = null;
export function save(w: World): Promise<void> {
  next = JSON.stringify(w);
  return busy ??= (async () => { try { while (next !== null) { const json = next; next = null; n++; await tx('readwrite', (s) => s.put({ n, json } satisfies Slot, n % 2 ? 'a' : 'b')); } } finally { busy = null; } })();
}
export async function load(): Promise<World | null> {
  const all = (await Promise.all(['a', 'b'].map((k) => tx<Slot | undefined>('readonly', (s) => s.get(k))))).filter((x) => !!x).sort((a, b) => b.n - a.n);
  for (const s of all) try { const w = JSON.parse(s.json) as World; if (w.v === 1) { n = all[0]!.n; return w; } } catch { /* tenta o outro */ }
  return null;
}
export const wipe = (): Promise<undefined> => { n = 0; return tx('readwrite', (s) => s.clear()); };
