// Synchronisation du store local avec Supabase (table entity_rows).
//  · au démarrage (et après connexion) : copie complète depuis Supabase → le store local ;
//  · toutes les 4 s : changements récents (site public, mode TV, autres admins) ;
//  · chaque écriture d'un admin connecté : envoi immédiat (regroupé) ; suppression = ligne marquée deleted.
//  · migrations de données : appliquées une fois sur Supabase par le premier admin connecté (version dans __meta).
import { store, setWriteHook } from './localStore'
import { FILE_PREFIX } from './fileStore'
import { META, canWrite, cloudEnabled, hasPublicApi, isSynced, onAuthChange, publicPart, pullRows, pushRows, takeHistory, takeSnapshot, type CloudRow } from './cloud'
import { ENTITY_NAMES, type BaseEntity, type EntityName } from '@/types/entities'
import { PRIVATE_ENTITY, hasPrivate, keepPrivate, mergePrivate } from './privateFields'

type Pending = { entity: string; id: string; data: unknown; deleted: boolean }
const queue = new Map<string, Pending>()
let applying = false
let pulled = false
/** admin : copie complète AVEC les champs privés reçue (avant, ses modifications attendent pour ne rien effacer) */
let authPulled = false
/** dernière copie complète d'un admin (champs privés compris), pour compléter une modification faite avant */
let authCopy = new Map<string, Record<string, unknown>>()
/** dernière réponse « changements récents » reçue (visiteur) */
let lastRecent = 0
let historyRows: CloudRow[] = []
let refreshTimer: ReturnType<typeof setTimeout> | undefined
let cursor = ''
let timer: ReturnType<typeof setTimeout> | null = null
let started: Promise<void> | null = null
export const cloudState = { initialized: false, lastSync: '', error: '', pending: 0, migrations: 0 }
const listeners = new Set<() => void>()
export const onCloudState = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const emit = () => { cloudState.pending = queue.size; listeners.forEach((l) => l()) }
const key = (e: string, id: string) => `${e}\u0000${id}`

function onWrite(name: EntityName, before: BaseEntity[], after: BaseEntity[]) {
  if (applying || !pulled || !cloudState.initialized || !isSynced(name) || !canWrite()) return
  const prev = new Map(before.map((r) => [r.id, r]))
  for (const r of after) {
    if (prev.get(r.id) !== r) queue.set(key(name, r.id), { entity: name, id: r.id, data: r, deleted: false })
    prev.delete(r.id)
  }
  for (const [id, r] of prev) queue.set(key(name, id), { entity: name, id, data: r, deleted: true })
  if (queue.size) schedule(250)
}

function schedule(ms: number) { if (timer) clearTimeout(timer); timer = setTimeout(flush, ms); emit() }
async function flush() {
  timer = null
  if (!queue.size) return
  // admin dont la copie complète (champs privés) n'est pas encore arrivée : on attend, puis on complète chaque fiche
  // avec ses champs privés avant l'envoi (une modification faite sur les données publiques ne les efface jamais)
  if (canWrite() && !authPulled) { schedule(500); return }
  const orig = [...queue.values()]
  const batch = orig.map((b) => {
    const old = authCopy.get(key(b.entity, b.id))
    return old && !b.deleted ? { ...b, data: keepPrivate(b.entity, b.data as Record<string, unknown>, old) } : b
  })
  try {
    await pushRows(batch)
    for (const b of orig) if (queue.get(key(b.entity, b.id)) === b) queue.delete(key(b.entity, b.id))
    cloudState.error = ''; cloudState.lastSync = new Date().toISOString()
  } catch (e) {
    cloudState.error = (e as Error).message
    schedule(5000) // nouvel essai
  }
  emit()
}

/** Visiteurs : une image restée dans le navigateur de l'admin qui l'a importée (/_files/…) n'existe pas pour eux →
 *  on l'ignore (silhouette affichée, pas de requête en erreur). Les admins gardent l'adresse pour pouvoir la reprendre. */
function withoutLocalFiles(d: BaseEntity): BaseEntity {
  let out: Record<string, unknown> | null = null
  for (const [k, v] of Object.entries(d)) if (typeof v === 'string' && v.startsWith(FILE_PREFIX)) (out ??= { ...d })[k] = undefined
  return (out ?? d) as unknown as BaseEntity
}

function apply(rows: CloudRow[], full: boolean) {
  const by = new Map<string, CloudRow[]>()
  // lignes privées (reçues seulement par un admin connecté) : champs à réassembler dans les fiches
  const privByRef = new Map<string, Map<string, Record<string, unknown>>>()
  for (const r of rows) {
    if (r.entity === PRIVATE_ENTITY) {
      if (r.deleted) continue
      const { ref_entity, ref_id, id: _i, ...rest } = r.data as unknown as Record<string, unknown> & { ref_entity: string; ref_id: string }; void _i
      const m = privByRef.get(ref_entity) ?? new Map(); m.set(ref_id, rest); privByRef.set(ref_entity, m)
      continue
    }
    if (r.entity !== META.entity) { const l = by.get(r.entity) ?? []; l.push(r); by.set(r.entity, l) }
  }
  const writer = canWrite()
  applying = true
  try {
    store.batch(() => {
      for (const name of ENTITY_NAMES) {
        if (!isSynced(name)) continue
        const list = by.get(name) ?? []
        const priv = privByRef.get(name)
        const withPriv = (d0: BaseEntity, old?: BaseEntity) => {
          const d = writer ? d0 : withoutLocalFiles(d0)
          const p = priv?.get(d.id)
          const base = keepPrivate(name, d as unknown as Record<string, unknown>, old as unknown as Record<string, unknown>)
          return mergePrivate(base, p) as unknown as BaseEntity
        }
        if (full) { store.replace(name, list.filter((r) => !r.deleted).map((r) => withPriv(r.data))); continue }
        if (!list.length && !priv?.size) continue
        const cur = new Map(store.all(name).map((r) => [r.id, r]))
        for (const r of list) {
          if (queue.has(key(name, r.id))) continue // modification locale pas encore envoyée : elle gagne
          if (r.deleted) cur.delete(r.id); else cur.set(r.id, withPriv(r.data, cur.get(r.id)))
        }
        // partie privée modifiée seule (admin) : réassemblée dans la fiche existante
        if (priv) for (const [id, p] of priv) { const c = cur.get(id); if (c && !queue.has(key(name, id))) cur.set(id, mergePrivate(c as unknown as Record<string, unknown>, p) as unknown as BaseEntity) }
        store.replace(name, [...cur.values()])
      }
    })
  } finally { applying = false }
}

/** Copie complète. Site en ligne : d'abord les données publiques du serveur (cache CDN, instantané), jamais toute la
 *  table depuis le navigateur ; un admin connecté reçoit ensuite, en arrière-plan, sa copie complète (champs privés). */
async function fullPull() {
  const admin = canWrite()
  const onAdminPage = typeof location !== 'undefined' && /^\/admin/.test(location.pathname)
  let rows: CloudRow[] | null = null
  let fromServer = false
  // pages publiques (visiteur ou admin) : données publiques du serveur
  if (hasPublicApi() && !(admin && onAdminPage && !pulled)) {
    rows = await (takeSnapshot() ?? publicPart('current'))
    fromServer = !!rows?.length
  } else takeSnapshot()
  if (!fromServer) rows = await pullRows()
  const history = fromServer ? (takeHistory() ?? publicPart('history')) : (takeHistory(), null)
  const all = rows ?? []
  const meta = (id: string) => all.find((r) => r.entity === META.entity && r.id === id && !r.deleted)
  // le serveur ne renvoie pas les lignes techniques (__meta) des admins : la base est initialisée si elle a des données
  cloudState.initialized = fromServer ? all.length > 0 : !!meta(META.init)
  if (cloudState.initialized) {
    apply(all, true)
    if (!fromServer || meta(META.migrations)) cloudState.migrations = Number((meta(META.migrations)?.data as { version?: number } | undefined)?.version ?? 0)
  }
  cursor = all.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), fromServer ? cursor : '')
  if (fromServer) cursor = cursor || new Date().toISOString()
  pulled = true
  cloudState.lastSync = new Date().toISOString(); cloudState.error = ''
  emit()
  if (history) history.then((h) => {
    if (!h?.length || !cloudState.initialized) return
    historyRows = h
    apply(h, false)
    emit()
  }).catch(() => null)
  if (fromServer && !admin) {
    // la copie du serveur peut avoir quelques minutes (servie depuis le cache puis rafraîchie) : une relecture 20 s
    // plus tard, une fois le cache renouvelé, remet tout exactement à jour (suppressions comprises)
    clearTimeout(refreshTimer)
    refreshTimer = setTimeout(async () => {
      const cur = await publicPart('current')
      if (!cur?.length) return
      apply([...cur, ...historyRows], true)
      cursor = cur.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), cursor)
      emit()
    }, 20_000)
  }
  if (fromServer) {
    // admin sur une page publique : copie complète avec ses champs privés, sans bloquer l'affichage
    if (admin) void fullPullAuth().catch((e) => { cloudState.error = (e as Error).message; emit() })
    else if (cloudState.initialized && meta(META.migrations)) await migrateCloud()
    return
  }
  if (admin) markAuthCopy()
  if (cloudState.initialized) await migrateCloud()
  if (cloudState.initialized && admin) await movePrivateFields(all)
}
/** Admin : copie complète depuis la base avec son jeton (champs privés compris) */
async function fullPullAuth() {
  const rows = await pullRows()
  const meta = (id: string) => rows.find((r) => r.entity === META.entity && r.id === id && !r.deleted)
  cloudState.initialized = !!meta(META.init)
  if (!cloudState.initialized) return
  apply(rows, true)
  cloudState.migrations = Number((meta(META.migrations)?.data as { version?: number } | undefined)?.version ?? 0)
  cursor = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '')
  markAuthCopy()
  emit()
  await migrateCloud()
  await movePrivateFields(rows)
}
function markAuthCopy() {
  authCopy = new Map()
  for (const name of ENTITY_NAMES) if (isSynced(name)) for (const r of store.all(name) as BaseEntity[]) authCopy.set(key(name, r.id), r as unknown as Record<string, unknown>)
  authPulled = true
  if (queue.size) schedule(0)
}

/** Une fois : les fiches encore publiques qui contiennent des champs privés sont renvoyées (et donc séparées) */
async function movePrivateFields(rows: CloudRow[]) {
  const todo = rows.filter((r) => !r.deleted && hasPrivate(r.entity, r.data))
  if (!todo.length) return
  try {
    const local = (e: string, id: string) => (store.all(e as EntityName) as BaseEntity[]).find((x) => x.id === id)
    await pushRows(todo.map((r) => ({ entity: r.entity, id: r.id, data: local(r.entity, r.id) ?? r.data, deleted: false })))
  } catch (e) { cloudState.error = (e as Error).message; emit() }
}

async function migrateCloud() {
  const { MIGRATION_COUNT, migrateStoreFrom } = await import('./seed/migrations')
  if (cloudState.migrations >= MIGRATION_COUNT) return
  if (canWrite()) {
    migrateStoreFrom(cloudState.migrations) // les changements partent vers Supabase via onWrite
    await flush()
    await pushRows([{ entity: META.entity, id: META.migrations, data: { id: META.migrations, version: MIGRATION_COUNT }, deleted: false }])
    cloudState.migrations = MIGRATION_COUNT
  } else {
    applying = true
    try { migrateStoreFrom(cloudState.migrations) } finally { applying = false } // affichage seulement
  }
}

async function poll() {
  if (!pulled || document.hidden) return
  try {
    // visiteur du site en ligne : changements récents via le serveur (réponse commune en cache 3 s), pas la base
    if (hasPublicApi() && !canWrite()) {
      if (cursor && Date.now() - Date.parse(cursor) > 150_000 && lastRecent && Date.now() - lastRecent > 150_000) { lastRecent = Date.now(); await fullPull(); return }
      const recent = await publicPart('recent')
      if (!recent) return
      lastRecent = Date.now()
      const fresh = recent.filter((r) => r.updated_at > cursor)
      if (!fresh.length) return
      cursor = fresh.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), cursor)
      apply(fresh, false)
      cloudState.lastSync = new Date().toISOString(); cloudState.error = ''
      emit()
      return
    }
    const rows = await pullRows(cursor)
    if (!rows.length) return
    cursor = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), cursor)
    if (rows.some((r) => r.entity === META.entity)) { await fullPull(); return }
    apply(rows, false)
    cloudState.lastSync = new Date().toISOString(); cloudState.error = ''
  } catch (e) { cloudState.error = (e as Error).message }
  emit()
}

/** Démarre la synchronisation ; la promesse se résout après la première copie depuis Supabase. */
export function startCloudSync(): Promise<void> {
  if (!cloudEnabled) return Promise.resolve()
  started ??= (async () => {
    setWriteHook(onWrite)
    onAuthChange(() => { fullPull().catch((e) => { cloudState.error = (e as Error).message; emit() }) })
    setInterval(poll, 4000)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll() })
    await fullPull().catch((e) => { cloudState.error = (e as Error).message; pulled = true; emit() })
  })()
  return started
}

/** Super-admin : envoie toutes les données de ce navigateur vers Supabase (première mise en service). */
export async function initializeCloud(onProgress?: (done: number, total: number) => void) {
  if (!canWrite()) throw new Error('Connexion super-admin requise.')
  // sécurité : ne jamais écraser une base déjà initialisée avec les données (peut-être anciennes) d'un navigateur
  if ((await pullRows()).some((r) => r.entity === META.entity && r.id === META.init && !r.deleted)) {
    await fullPull()
    throw new Error('La base Supabase est déjà initialisée : rien n’a été envoyé.')
  }
  const { MIGRATION_COUNT } = await import('./seed/migrations')
  const rows: Pending[] = []
  for (const name of ENTITY_NAMES) if (isSynced(name)) for (const r of store.all(name)) rows.push({ entity: name, id: r.id, data: r, deleted: false })
  for (let i = 0; i < rows.length; i += 400) { await pushRows(rows.slice(i, i + 400)); onProgress?.(Math.min(i + 400, rows.length), rows.length) }
  await pushRows([
    { entity: META.entity, id: META.migrations, data: { id: META.migrations, version: MIGRATION_COUNT }, deleted: false },
    { entity: META.entity, id: META.init, data: { id: META.init, at: new Date().toISOString() }, deleted: false },
  ])
  await fullPull()
  return rows.length
}
