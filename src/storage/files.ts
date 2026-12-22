function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const STORE = 'files';

/** Files kept on this computer, each under its own key. */
export function fileStore<T extends Blob>(name: string) {
  const withStore = async <R>(
    mode: IDBTransactionMode,
    use: (store: IDBObjectStore) => Promise<R>,
  ): Promise<R> => {
    const opening = indexedDB.open(name, 1);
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
  };

  return {
    put: (key: string, file: T): Promise<unknown> =>
      withStore('readwrite', (store) => settle(store.put(file, key))),
    read: (key: string): Promise<T | undefined> =>
      withStore('readonly', (store) => settle<T | undefined>(store.get(key))),
    delete: (key: string): Promise<unknown> =>
      withStore('readwrite', (store) => settle(store.delete(key))),
    /** Deletes every file whose key is not listed. */
    keep: (keys: readonly string[]): Promise<unknown> =>
      withStore('readwrite', async (store) => {
        const found = await settle(store.getAllKeys());
        const unused = found.filter((key) => !keys.includes(String(key)));
        await Promise.all(unused.map((key) => settle(store.delete(key))));
      }),
  };
}
