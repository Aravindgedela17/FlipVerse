/* ==========================================================================
   FolioPress — Local IndexedDB Storage
   Private, client-side persistence for uploaded PDF flipbooks & settings.
   ========================================================================== */

const DB_NAME = 'foliopress_studio_v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const MAX_PROJECTS = 6;

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const store = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveRecentProject({ id, title, pageCount, thumbSrc, settings, pdfBuffer }) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);

    const entry = {
      id: id || `pdf-${Date.now()}`,
      title: title || 'Untitled Publication',
      pageCount,
      thumbSrc: thumbSrc || '',
      settings: { ...settings, customBgImage: '', brandLogoDataUrl: '' },
      pdfBuffer: pdfBuffer || null,
      updatedAt: Date.now(),
    };

    store.put(entry);

    // Keep storage tidy
    await new Promise((resolve) => {
      const allReq = store.getAll();
      allReq.onsuccess = () => {
        const sorted = (allReq.result || []).sort((a, b) => b.updatedAt - a.updatedAt);
        if (sorted.length > MAX_PROJECTS) {
          for (const old of sorted.slice(MAX_PROJECTS)) {
            store.delete(old.id);
          }
        }
        resolve();
      };
      allReq.onerror = () => resolve();
    });

    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    return entry.id;
  } catch {
    return null;
  }
}

export async function listRecentProjects() {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result || [])
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .map(({ pdfBuffer, ...meta }) => ({
            ...meta,
            hasPdfData: Boolean(pdfBuffer),
          }));
        resolve(list);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function loadRecentProject(id) {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteRecentProject(id) {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export function saveStudioPrefs(settings) {
  try {
    const { customBgImage, brandLogoDataUrl, ...safe } = settings;
    localStorage.setItem('foliopress_prefs_v1', JSON.stringify(safe));
  } catch {
    // Ignore quota/privacy restrictions
  }
}

export function loadStudioPrefs() {
  try {
    const raw = localStorage.getItem('foliopress_prefs_v1');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
