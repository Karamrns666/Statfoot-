// Petit cache local en IndexedDB (jamais localStorage) : la file des modifications pas encore envoyées.
//  · rejouée dans l'ordre au retour du réseau ou au prochain chargement (même onglet fermé entre-temps) ;
//  · chaque ligne est réécrite par sa clé (entité + id) : la rejouer deux fois ne crée jamais de doublon ;
//  · limitée : les modifications de plus de 3 jours sont abandonnées, 5 Mo au plus.
const DB = 'statfoot-cache', STORE = 'queue', MAX_AGE = 3 * 86400_000, MAX_BYTES = 5 * 1024 * 1024
export interface QueuedRow { entity: string; id: string; data: unknown; deleted: boolean; at: number }

let dbp: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  dbp ??= new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('IndexedDB indisponible'))
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  return dbp
}

let saving: Promise<void> = Promise.resolve()
/** Remplace la file enregistrée (appelé à chaque changement de la file ; écritures enchaînées dans l'ordre) */
export function saveQueue(rows: QueuedRow[]) {
  saving = saving.then(async () => {
    try {
      const db = await open()
      let keep = rows.filter((r) => Date.now() - r.at < MAX_AGE)
      while (keep.length > 1 && JSON.stringify(keep).length > MAX_BYTES) keep = keep.slice(1)
      await new Promise<void>((res, rej) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).put(keep, 'rows')
        tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error)
      })
    } catch { /* stockage indisponible (navigation privée) : la file reste en mémoire */ }
  })
  return saving
}

export async function loadQueue(): Promise<QueuedRow[]> {
  try {
    const db = await open()
    const rows = await new Promise<QueuedRow[] | undefined>((res, rej) => {
      const q = db.transaction(STORE, 'readonly').objectStore(STORE).get('rows')
      q.onsuccess = () => res(q.result as QueuedRow[] | undefined); q.onerror = () => rej(q.error)
    })
    return (rows ?? []).filter((r) => Date.now() - r.at < MAX_AGE)
  } catch { return [] }
}
