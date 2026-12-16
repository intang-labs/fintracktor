/* One JSON document per app, kept on this device.
   IndexedDB holds it; localStorage is the fallback for private windows and
   browsers that refuse IDB. Files (booking PDFs, tickets) go in a second
   object store as Blobs, which only IndexedDB can hold.

   Every app in the studio opens its database at version 1 with the same two
   stores, so it does not matter which page creates a database first: the
   studio reads an app's summary with this same code. */
'use strict';

window.LocalDoc = function LocalDoc(name) {
  const STATE = 'state', FILES = 'files', KEY = 'doc', LS = name + ':doc';
  let dbp = null;

  function open() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains(STATE)) db.createObjectStore(STATE);
        if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES);
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('blocked'));
    });
    return dbp;
  }

  function tx(store, mode, fn) {
    return open().then(db => new Promise((res, rej) => {
      if (!db.objectStoreNames.contains(store)) { rej(new Error('no store ' + store)); return; }
      const t = db.transaction(store, mode);
      const out = fn(t.objectStore(store));
      t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    }));
  }

  return {
    async read() {
      try { return await tx(STATE, 'readonly', s => s.get(KEY)); }
      catch { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch { return null; } }
    },
    async write(doc) {
      const plain = JSON.parse(JSON.stringify(doc));
      try { await tx(STATE, 'readwrite', s => s.put(plain, KEY)); return true; }
      catch {
        try { localStorage.setItem(LS, JSON.stringify(plain)); return true; } catch { return false; }
      }
    },
    async putFile(id, blob) { await tx(FILES, 'readwrite', s => s.put(blob, id)); },
    async getFile(id) { return tx(FILES, 'readonly', s => s.get(id)); },
    async deleteFile(id) { try { await tx(FILES, 'readwrite', s => s.delete(id)); } catch {} },
  };
};

/* The studio remembers the last app opened, so "open where I left off" works. */
window.markLastApp = function markLastApp(id) {
  try { localStorage.setItem('studio:last', id); } catch {}
};
