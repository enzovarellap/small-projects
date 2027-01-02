import type { World } from '../core/types';
import { SAVE_V, upgrade } from './index';
/** Dois espaços alternados: se a gravação morrer no meio, o anterior continua inteiro. */
const open = (): Promise<IDBDatabase> => new Promise((ok, no) => { const r = indexedDB.open('cs2-manager', 1); r.onupgradeneeded = () => r.result.createObjectStore('save'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
interface Slot { n: number; json: string }
/** número da última gravação que esta aba conhece */
let n = 0;
export class OtherTab extends Error { constructor() { super('O jogo avançou em outra aba'); } }
/** Lê e grava na mesma transação: se outra aba gravou depois de nós, não passa por cima. */
async function put(json: string): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((ok, no) => {
      const t = db.transaction('save', 'readwrite'), s = t.objectStore('save'), r = s.getAll() as IDBRequest<Slot[]>; let other = false;
      r.onsuccess = () => { if (Math.max(0, ...r.result.map((x) => x.n)) > n) { other = true; t.abort(); return; } s.put({ n: n + 1, json } satisfies Slot, (n + 1) % 2 ? 'a' : 'b'); };
      t.oncomplete = () => { n++; ok(); }; t.onabort = t.onerror = () => no(other ? new OtherTab() : t.error);
    });
  } finally { db.close(); }
}
/** fila: uma gravação por vez, sempre a mais nova */
let busy: Promise<void> | null = null, next: string | null = null, asked = false;
export function save(w: World): Promise<void> {
  next = JSON.stringify(w);
  // pede ao navegador para não apagar o jogo quando faltar espaço
  if (!asked) { asked = true; void navigator.storage?.persist?.().catch(() => false); }
  return busy ??= (async () => { try { while (next !== null) { const json = next; next = null; await put(json); } } finally { busy = null; } })();
}
const SHAPE = ['teams', 'players', 'events', 'pool', 'decisions', 'news', 'ledger', 'flags', 'rng'] as const;
/** w = o jogo; bad = há um jogo gravado que esta versão não abre */
export async function load(): Promise<{ w: World | null; bad: boolean }> {
  const db = await open(); let all: Slot[];
  try { all = await new Promise((ok, no) => { const r = db.transaction('save').objectStore('save').getAll() as IDBRequest<Slot[]>; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); } finally { db.close(); }
  all.sort((a, b) => b.n - a.n); n = all[0]?.n ?? 0;
  for (const s of all) try { const w = upgrade(JSON.parse(s.json)); if (w.v === SAVE_V && SHAPE.every((k) => w[k] && typeof w[k] === 'object') && w.teams[w.userTeam]) return { w, bad: false }; } catch { /* tenta o outro */ }
  return { w: null, bad: all.length > 0 };
}
