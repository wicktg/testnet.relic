const DB_NAME = 'relic_solana_db';
const DB_VERSION = 1;

export type RelicStoreName =
  | 'kv'
  | 'sent_relics'
  | 'inbox'
  | 'notifications'
  | 'seen_nonces'
  | 'directory'
  | 'outbox';

const STORES: RelicStoreName[] = [
  'kv',
  'sent_relics',
  'inbox',
  'notifications',
  'seen_nonces',
  'directory',
  'outbox',
];

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

export function openRelicDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('sent_relics')) {
          db.createObjectStore('sent_relics', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('inbox')) {
          db.createObjectStore('inbox', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('notifications')) {
          db.createObjectStore('notifications', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('seen_nonces')) {
          db.createObjectStore('seen_nonces', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('directory')) {
          db.createObjectStore('directory', { keyPath: 'username' });
        }
        if (!db.objectStoreNames.contains('outbox')) {
          db.createObjectStore('outbox', { keyPath: 'id' });
        }
      };

      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function dbGetAll<T = Record<string, unknown>>(store: RelicStoreName): Promise<T[]> {
  const db = await openRelicDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function dbSetKv(key: string, value: string): Promise<void> {
  const db = await openRelicDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function dbDeleteKv(key: string): Promise<void> {
  const db = await openRelicDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function dbReplaceStore(
  store: RelicStoreName,
  items: Record<string, unknown>[]
): Promise<void> {
  const db = await openRelicDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      const obj = tx.objectStore(store);
      obj.clear();
      for (const item of items) {
        obj.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function dbClearAll(): Promise<void> {
  const db = await openRelicDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORES, 'readwrite');
      for (const s of STORES) {
        tx.objectStore(s).clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
