// Persistent browser storage backed by IndexedDB (handles large parsed PDFs/EPUBs safely)
// with graceful fallback to localStorage if IndexedDB is unavailable.

const DB_NAME = "GolpoBuriLibraryDB";
const DB_VERSION = 1;
const STORE_NAME = "kv";

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function idbGet<T>(key: string, fallback: T): Promise<T> {
  const db = await openDatabase();
  if (db) {
    try {
      const result = await new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      });
      if (result !== undefined) {
        return result;
      }
    } catch {
      // Fall through to localStorage migration/fallback
    }
  }

  // Fallback or one-time migration from localStorage
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T;
      if (db) {
        void idbSet(key, parsed);
      }
      return parsed;
    }
  } catch {
    // Ignore parse errors
  }

  return fallback;
}

export async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      return;
    } catch {
      // Fall back to localStorage below
    }
  }

  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors on fallback
  }
}
