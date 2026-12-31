/**
 * @fileOverview Локальный кэш Наследия (DNA) в IndexedDB — для автономности и быстрого старта.
 * #ЧТО: Чтение/запись `axioms`, `masterpieces`, `syncedAt`, плюс `appendMasterpieceToDnaCache()`
 *       и `saveMasterpiecesOnlyToDnaCache()`.
 * #ЗАЧЕМ: Лайки пользователя должны мгновенно попадать в локальный кэш `masterpieces`
 *         (без ожидания перезагрузки и без затирания кэшированных `axioms`).
 * #ЭФФЕКТ: Обратная связь «лайк -> SuiteDNA» работает и онлайн, и офлайн с капом 500 записей.
 */

const DB_NAME = 'AuraGrooveDNA';
const STORE = 'dna';
const DB_VERSION = 1;
const MAX_CACHED_MASTERPIECES = 500;

export interface DnaCache {
    axioms: any[] | null;
    masterpieces: any[] | null;
    syncedAt: number | null;
}

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

/** Прочитать кэш. Возвращает объект с массивами как на скриншоте. */
export async function loadDnaCache(): Promise<DnaCache> {
    try {
        const db = await openDb();
        const tx = db.transaction(STORE, 'readonly');
        const store = tx.objectStore(STORE);
        
        const get = (k: string) => new Promise<any>((res) => {
            const r = store.get(k);
            r.onsuccess = () => res(r.result ?? null);
            r.onerror = () => res(null);
        });

        const [axioms, masterpieces, syncedAt] = await Promise.all([
            get('axioms'), get('masterpieces'), get('syncedAt'),
        ]);
        
        db.close();
        return { axioms, masterpieces, syncedAt };
    } catch (e) {
        return { axioms: null, masterpieces: null, syncedAt: null };
    }
}

/** Записать данные в формате "ключ - массив". */
export async function saveDnaCache(axioms: any[], masterpieces: any[], now: number): Promise<void> {
    try {
        const db = await openDb();
        const tx = db.transaction(STORE, 'readwrite');
        const store = tx.objectStore(STORE);
        
        store.put(axioms, 'axioms');
        store.put(masterpieces, 'masterpieces');
        store.put(now, 'syncedAt');
        
        await new Promise<void>((res, rej) => {
            tx.oncomplete = () => res();
            tx.onerror = () => rej(tx.error);
        });
        db.close();
    } catch (e) {
        console.warn('[DNA Cache] Save failed', e);
    }
}

/** Сохранить только `masterpieces`, не затирая ранее закэшированные `axioms`. */
export async function saveMasterpiecesOnlyToDnaCache(masterpieces: any[], now: number = Date.now()): Promise<void> {
    if (!Array.isArray(masterpieces)) return;
    const existing = await loadDnaCache();
    await saveDnaCache(existing.axioms || [], masterpieces.slice(-MAX_CACHED_MASTERPIECES), now);
}

/** Мгновенно дописать новый лайкнутый трек (`masterpiece`) в локальный кэш с защитой от дублей. */
export async function appendMasterpieceToDnaCache(masterpiece: any, now: number = Date.now()): Promise<any[]> {
    if (!masterpiece) return [];
    const existing = await loadDnaCache();
    const list = Array.isArray(existing.masterpieces) ? [...existing.masterpieces] : [];
    const sig = (m: any) => `${m?.seed ?? ''}:${String(m?.genre || '').toLowerCase()}:${String(m?.mood || '').toLowerCase()}`;
    const targetSig = sig(masterpiece);
    const deduped = list.filter((m) => sig(m) !== targetSig);
    deduped.push(masterpiece);
    const capped = deduped.slice(-MAX_CACHED_MASTERPIECES);
    await saveDnaCache(existing.axioms || [], capped, now);
    return capped;
}
