/**
 * Pictures used as overlays, kept on this computer so they survive a restart. The interface
 * writes them. The engine reads them and deletes the ones no overlay uses.
 */
const STORE = 'files';

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  use: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const opening = indexedDB.open('overlays', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
  const database = await settle(opening);
  try {
    const transaction = database.transaction(STORE, mode);
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    const [result] = await Promise.all([use(transaction.objectStore(STORE)), done]);
    return result;
  } finally {
    database.close();
  }
}

export const putOverlayFile = (id: string, file: Blob): Promise<unknown> =>
  withStore('readwrite', (store) => settle(store.put(file, id)));

export const readOverlayFile = (id: string): Promise<Blob | undefined> =>
  withStore('readonly', (store) => settle<Blob | undefined>(store.get(id)));

export const deleteOverlayFile = (id: string): Promise<unknown> =>
  withStore('readwrite', (store) => settle(store.delete(id)));

/** Deletes files left behind by overlays that were never saved. */
export const keepOverlayFiles = (ids: readonly string[]): Promise<unknown> =>
  withStore('readwrite', async (store) => {
    const keys = await settle(store.getAllKeys());
    const unused = keys.filter((key) => !ids.includes(String(key)));
    await Promise.all(unused.map((key) => settle(store.delete(key))));
  });
