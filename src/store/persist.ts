import { sanitizeDatabase } from '../model/backup';
import { emptyDatabase, type Database } from '../model/types';

// 整个数据库作为一条记录存进 IndexedDB；IndexedDB 不可用时（如部分隐私模式）退回 localStorage。

const DB_NAME = 'account-wallet';
const STORE = 'kv';
const KEY = 'database';
const LS_KEY = 'account-wallet:database';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbRequest<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return openIdb().then(
    (idb) =>
      new Promise<T>((resolve, reject) => {
        const tx = idb.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => {
          idb.close();
          resolve(req.result as T);
        };
        tx.onerror = tx.onabort = () => {
          idb.close();
          reject(tx.error ?? req.error);
        };
      }),
  );
}

export async function loadDatabase(): Promise<Database> {
  let raw: unknown;
  try {
    raw = await idbRequest<unknown>('readonly', (s) => s.get(KEY));
  } catch {
    raw = undefined;
  }
  if (raw === undefined) {
    try {
      const text = localStorage.getItem(LS_KEY);
      if (text) raw = JSON.parse(text);
    } catch {
      /* ignore */
    }
  }
  if (raw === undefined || raw === null) return emptyDatabase();
  try {
    return sanitizeDatabase(raw);
  } catch {
    return emptyDatabase();
  }
}

export async function saveDatabase(db: Database): Promise<void> {
  try {
    await idbRequest('readwrite', (s) => s.put(db, KEY));
  } catch {
    localStorage.setItem(LS_KEY, JSON.stringify(db));
  }
}

export async function clearDatabase(): Promise<void> {
  try {
    await idbRequest('readwrite', (s) => s.delete(KEY));
  } catch {
    /* ignore */
  }
  try {
    localStorage.removeItem(LS_KEY);
  } catch {
    /* ignore */
  }
}
