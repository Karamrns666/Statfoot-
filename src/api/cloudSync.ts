// Synchronisation du store (en mémoire) avec Supabase (table entity_rows).
//  · Visiteur : données publiques servies par le serveur (cache CDN) ; changements relus toutes les 30 s s'il y a un
//    match en cours (2 min sinon), jamais quand l'onglet est caché.
//  · Match suivi (match centre, mode TV, page publique d'un match en direct) : UN abonnement temps réel par match ;
//    à chaque modification annoncée, relecture des seules lignes changées de ce match. Sans temps réel : relecture de
//    ce match toutes les 30 s.
//  · Admin, match centre : seulement le match en cours et ce qu'il faut pour le calculer (équipes, joueurs des deux
//    équipes, matchs de la saison, cartons, règles), jamais toute la base. Autres pages admin : copie complète chargée
//    une fois, puis changements relus à l'ouverture d'une page et toutes les 60 s au plus.
//  · Chaque écriture d'un admin : envoi immédiat (regroupé) de la seule ligne modifiée ; file gardée en IndexedDB et
//    rejouée dans l'ordre au retour du réseau (réécriture par clé : jamais de doublon).
//  · Migrations de données : appliquées une fois sur Supabase par le premier admin qui charge la base complète.
import { store, setWriteHook } from './localStore'
import { FILE_PREFIX } from './fileStore'
import { META, canWrite, cloudEnabled, hasPublicApi, isSynced, matchFilter, onAuthChange, publicPart, pullRows, pushRows, restRows, takeHistory, takeSnapshot, type CloudRow } from './cloud'
import { notifyMatches, subscribeMatch, isJoined } from './realtime'
import { loadQueue, saveQueue, type QueuedRow } from './localCache'
import { SCOPE_CARDS, SCOPE_CONTEXT, citedPlayers } from './matchScope'
import { ENTITY_NAMES, type BaseEntity, type EntityName } from '@/types/entities'
import { PRIVATE_ENTITY, hasPrivate, keepPrivate, mergePrivate, privateId } from './privateFields'

type Pending = { entity: string; id: string; data: unknown; deleted: boolean; at?: number }
const queue = new Map<string, Pending>()
let applying = false
let pulled = false
/** admin : copie AVEC les champs privés reçue (avant, ses modifications attendent pour ne rien effacer) */
let authPulled = false
/** dernière copie d'un admin (champs privés compris), pour compléter une modification faite avant */
let authCopy = new Map<string, Record<string, unknown>>()
/** ce qui est chargé chez un admin : toute la base, ou seulement un match / le programme des matchs */
type Scope = { kind: 'full' } | { kind: 'match'; id?: string }
let loaded: Scope | null = null
/** lignes chargées partiellement (match centre) et celles dont la partie privée est connue */
let loadedKeys: Set<string> | null = null
let privKnown: Set<string> | null = null
/** dernière réponse « changements récents » reçue (visiteur) */
let lastRecent = 0
let lastRefresh = 0
let historyRows: CloudRow[] = []
let refreshTimer: ReturnType<typeof setTimeout> | undefined
let cursor = ''
let timer: ReturnType<typeof setTimeout> | null = null
let started: Promise<void> | null = null
let loading: Promise<void> | null = null
export const cloudState = { initialized: false, lastSync: '', error: '', pending: 0, migrations: 0, scope: '' as string, loadingScope: false }
const listeners = new Set<() => void>()
export const onCloudState = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const emit = () => { cloudState.pending = queue.size; cloudState.scope = loaded ? (loaded.kind === 'full' ? 'full' : `match:${loaded.id ?? ''}`) : ''; listeners.forEach((l) => l()) }
const key = (e: string, id: string) => `${e}\u0000${id}`
const maxStamp = (rows: CloudRow[], from = '') => rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), from)
const visible = () => typeof document === 'undefined' || !document.hidden
const BY_MATCH = new Set(['MatchEvent', 'Lineup', 'LiveState', 'MatchTeamStats', 'MotmVote'])

/** Page du match centre d'un match (/admin/match-center/<id>) ou programme des matchs (/admin/match-center) */
export function scopeForPath(path: string): Scope {
  const m = path.match(/^\/admin\/match-center(?:\/([^/?#]+))?\/?$/)
  return m ? { kind: 'match', id: m[1] ? decodeURIComponent(m[1]) : undefined } : { kind: 'full' }
}

// ---------------------------------------------------------------------------------------------------------------
//  Écritures
// ---------------------------------------------------------------------------------------------------------------
function onWrite(name: EntityName, before: BaseEntity[], after: BaseEntity[]) {
  if (applying || !pulled || !cloudState.initialized || !isSynced(name) || !canWrite()) return
  const prev = new Map(before.map((r) => [r.id, r]))
  const at = Date.now()
  for (const r of after) {
    if (prev.get(r.id) !== r) { queue.delete(key(name, r.id)); queue.set(key(name, r.id), { entity: name, id: r.id, data: r, deleted: false, at }) }
    prev.delete(r.id)
  }
  for (const [id, r] of prev) { queue.delete(key(name, id)); queue.set(key(name, id), { entity: name, id, data: r, deleted: true, at }) }
  if (queue.size) { persistQueue(); schedule(250) }
}
const persistQueue = () => { void saveQueue([...queue.values()].map((p) => ({ ...p, at: p.at ?? Date.now() }) as QueuedRow)) }

function schedule(ms: number) { if (timer) clearTimeout(timer); timer = setTimeout(flush, ms); emit() }
/** la partie privée de cette ligne est-elle connue ici ? (sinon on ne l'écrase pas) */
const privateKnown = (entity: string, id: string) => !privKnown || privKnown.has(key(entity, id)) || !loadedKeys?.has(key(entity, id))
async function flush() {
  timer = null
  if (!queue.size) return
  // admin dont la copie (champs privés) n'est pas encore arrivée : on attend, puis on complète chaque fiche
  // avec ses champs privés avant l'envoi (une modification faite sur les données publiques ne les efface jamais)
  if (canWrite() && !authPulled) { schedule(500); return }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { emit(); return } // reprise à l'événement « online »
  const orig = [...queue.values()]
  const batch = orig.map((b) => {
    const old = authCopy.get(key(b.entity, b.id))
    return old && !b.deleted ? { ...b, data: keepPrivate(b.entity, b.data as Record<string, unknown>, old) } : b
  })
  try {
    await pushRows(batch.map(({ entity, id, data, deleted }) => ({ entity, id, data, deleted })), { privateKnown })
    for (const b of orig) if (queue.get(key(b.entity, b.id)) === b) queue.delete(key(b.entity, b.id))
    persistQueue()
    cloudState.error = ''; cloudState.lastSync = new Date().toISOString()
    // écrans qui suivent ces matchs (TV, page publique, autre opérateur) : prévenus après l'écriture en base
    const ids = orig.flatMap((b) => {
      const d = b.data as { match_id?: string } | null
      return b.entity === 'Match' ? [b.id] : BY_MATCH.has(b.entity) && d?.match_id ? [d.match_id] : []
    })
    if (ids.length) void notifyMatches(ids)
  } catch (e) {
    cloudState.error = (e as Error).message
    schedule(navigator.onLine === false ? 60_000 : 5000) // nouvel essai
  }
  emit()
}
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (queue.size) schedule(0) })

/** Modifications pas encore envoyées lors d'une visite précédente (réseau coupé, onglet fermé) : remises dans le store
 *  et dans la file, dans l'ordre */
async function restoreQueue() {
  const saved = await loadQueue()
  if (!saved.length) return
  applying = true
  try {
    store.batch(() => {
      for (const p of saved) {
        if (!isSynced(p.entity as EntityName) || queue.has(key(p.entity, p.id))) continue
        const list = store.all(p.entity as EntityName) as BaseEntity[]
        const rest = list.filter((r) => r.id !== p.id)
        store.replace(p.entity as EntityName, p.deleted ? rest : [...rest, p.data as BaseEntity])
        queue.set(key(p.entity, p.id), p)
      }
    })
  } finally { applying = false }
  schedule(0)
}

// ---------------------------------------------------------------------------------------------------------------
//  Application des lignes reçues
// ---------------------------------------------------------------------------------------------------------------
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
      const { ref_entity, ref_id, id: _i, match_id: _m, ...rest } = r.data as unknown as Record<string, unknown> & { ref_entity: string; ref_id: string }; void _i; void _m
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

function markAuthCopy() {
  authCopy = new Map()
  for (const name of ENTITY_NAMES) if (isSynced(name)) for (const r of store.all(name) as BaseEntity[]) authCopy.set(key(name, r.id), r as unknown as Record<string, unknown>)
  authPulled = true
  if (queue.size) schedule(0)
}

// ---------------------------------------------------------------------------------------------------------------
//  Chargements
// ---------------------------------------------------------------------------------------------------------------
/** Premier chargement (et après connexion / déconnexion) */
async function fullPull() {
  const admin = canWrite()
  const path = typeof location !== 'undefined' ? location.pathname : '/'
  // admin dans l'administration : seulement ce que la page demande
  if (admin && /^\/admin(\/|$)/.test(path)) {
    await loadScope(scopeForPath(path))
    await restoreQueue()
    return
  }
  // pages publiques (visiteur ou admin) : données publiques du serveur (cache CDN), jamais toute la table depuis le navigateur
  let rows: CloudRow[] | null = null
  let fromServer = false
  if (hasPublicApi()) {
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
  cursor = maxStamp(all, fromServer ? cursor : '')
  if (fromServer) cursor = cursor || new Date().toISOString()
  pulled = true; lastRecent = Date.now()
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
      cursor = maxStamp(cur, cursor)
      emit()
    }, 20_000)
  }
  // admin sur une page publique : copie complète avec ses champs privés, sans bloquer l'affichage
  if (admin) { void loadFull().then(restoreQueue).catch((e) => { cloudState.error = (e as Error).message; emit() }); return }
  if (!admin && cloudState.initialized && meta(META.migrations)) await migrateCloud()
}

/** Les données chargées suffisent-elles à cette page ? */
export function scopeSatisfied(scope: Scope) {
  if (!cloudEnabled || !canWrite() || !loaded) return true
  if (loaded.kind === 'full') return true // tout est déjà là
  return scope.kind === 'match' && (!scope.id || scope.id === loaded.id)
}
/** Admin : charge ce que la page demande (base complète, ou match centre) si ce n'est pas déjà là */
export function ensureScope(scope: Scope): Promise<void> | null {
  if (!canWrite() || !pulled || scopeSatisfied(scope)) return null
  return loadScope(scope)
}
/** Ouverture d'une page admin : changements relus (au plus une fois toutes les 10 s) */
export function refreshOnOpen() {
  if (!canWrite() || !authPulled || Date.now() - lastRefresh < 10_000) return
  void (loaded?.kind === 'full' ? refreshAll() : loaded?.kind === 'match' && !loaded.id ? refreshProgram() : undefined)
}
function loadScope(scope: Scope): Promise<void> {
  const run = async () => {
    cloudState.loadingScope = true; emit()
    try { await (scope.kind === 'full' ? loadFull() : loadMatchScope(scope.id)) } finally { cloudState.loadingScope = false; pulled = true; emit() }
  }
  loading = (loading ?? Promise.resolve()).then(run, run)
  return loading
}

/** Admin : base complète avec son jeton (champs privés compris), sauf journal et erreurs (lus à la demande) */
async function loadFull() {
  const rows = await pullRows()
  const meta = (id: string) => rows.find((r) => r.entity === META.entity && r.id === id && !r.deleted)
  cloudState.initialized = !!meta(META.init)
  pulled = true
  if (!cloudState.initialized) { emit(); return }
  apply(rows, true)
  loaded = { kind: 'full' }; loadedKeys = null; privKnown = null
  cloudState.migrations = Number((meta(META.migrations)?.data as { version?: number } | undefined)?.version ?? 0)
  cursor = maxStamp(rows)
  lastRefresh = Date.now()
  for (const id of watched.keys()) matchCursor.set(id, cursor)
  markAuthCopy()
  emit()
  await migrateCloud()
  await movePrivateFields(rows)
}

const CONTEXT = SCOPE_CONTEXT
const CARDS = SCOPE_CARDS
const inList = (ids: string[]) => `(${ids.map((i) => encodeURIComponent(`"${i}"`)).join(',')})`
const chunks = <T,>(l: T[], n: number) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n))

/** Admin, match centre : le match (ses événements, compositions, chrono…) et ce qu'il faut pour le calculer — matchs de
 *  la saison (classement, XP selon le rang adverse, tableau final), cartons (départage), équipes, joueurs des deux
 *  équipes, règles, arbitres. Sans id : programme des matchs (matchs de la saison et chronos). */
async function loadMatchScope(id?: string) {
  const [own, ctx] = await Promise.all([
    id ? restRows(`${matchFilter(id)}&deleted=is.false`) : Promise.resolve([] as CloudRow[]),
    restRows(`entity=in.(${CONTEXT.join(',')})&deleted=is.false`),
  ])
  const match = own.find((r) => r.entity === 'Match' && r.id === id)?.data as { season_id?: string; home_team_id?: string; away_team_id?: string } | undefined
  const season = match?.season_id ?? (ctx.find((r) => r.entity === 'Season' && (r.data as { is_active?: boolean }).is_active)?.id)
  const teams = [match?.home_team_id, match?.away_team_id].filter(Boolean) as string[]
  const [matches, players, cards, lives] = await Promise.all([
    season ? restRows(`entity=eq.Match&data->>season_id=eq.${encodeURIComponent(season)}&deleted=is.false`) : Promise.resolve([] as CloudRow[]),
    teams.length ? restRows(`entity=eq.Player&data->>team_id=in.${inList(teams)}&deleted=is.false`) : Promise.resolve([] as CloudRow[]),
    id ? restRows(`entity=eq.MatchEvent&data->>type=in.(${CARDS.join(',')})&deleted=is.false`) : Promise.resolve([] as CloudRow[]),
    id ? Promise.resolve([] as CloudRow[]) : restRows(`entity=eq.LiveState&deleted=is.false&updated_at=gt.${encodeURIComponent(new Date(Date.now() - 2 * 86400_000).toISOString())}`),
  ])
  // joueurs cités par ce match sans être dans les deux effectifs (invités, transferts)
  const known = new Set(players.map((r) => r.id))
  const cited = new Set([...citedPlayers(own as never)].filter((p) => !known.has(p)))
  const extra = (await Promise.all(chunks([...cited], 80).map((c) => restRows(`entity=eq.Player&id=in.${inList(c)}&deleted=is.false`)))).flat()
  // parties privées des lignes de ce match (anciennes lignes privées sans match_id) et des joueurs (documents)
  const gotPriv = new Set(own.filter((r) => r.entity === PRIVATE_ENTITY).map((r) => r.id))
  const needPriv = [...own, ...players, ...extra].filter((r) => r.entity !== PRIVATE_ENTITY).map((r) => privateId(r.entity, r.id)).filter((p) => !gotPriv.has(p))
  const priv = (await Promise.all(chunks(needPriv, 60).map((c) => restRows(`entity=eq.${PRIVATE_ENTITY}&id=in.${inList(c)}`)))).flat()
  const rows = dedupe([...ctx, ...matches, ...own, ...players, ...extra, ...cards, ...lives, ...priv])
  const meta = (k: string) => rows.find((r) => r.entity === META.entity && r.id === k && !r.deleted)
  cloudState.initialized = !!meta(META.init)
  pulled = true
  if (!cloudState.initialized) { emit(); return }
  apply(rows, true)
  loaded = { kind: 'match', id }
  loadedKeys = new Set(rows.filter((r) => r.entity !== PRIVATE_ENTITY).map((r) => key(r.entity, r.id)))
  privKnown = new Set([...own, ...players, ...extra].filter((r) => r.entity !== PRIVATE_ENTITY).map((r) => key(r.entity, r.id)))
  cloudState.migrations = Number((meta(META.migrations)?.data as { version?: number } | undefined)?.version ?? 0)
  if (id) matchCursor.set(id, maxStamp([...own, ...priv]))
  cursor = maxStamp(rows)
  lastRefresh = Date.now()
  markAuthCopy()
  cloudState.lastSync = new Date().toISOString(); cloudState.error = ''
  emit()
}
const dedupe = (rows: CloudRow[]) => [...new Map(rows.map((r) => [key(r.entity, r.id), r])).values()]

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
  const { MIGRATION_COUNT } = await import('./seed/migrationCount')
  if (cloudState.migrations >= MIGRATION_COUNT) return
  const { migrateStoreFrom } = await import('./seed/migrations')
  if (canWrite()) {
    if (loaded?.kind !== 'full') return // base partielle (match centre) : les migrations attendent la base complète
    migrateStoreFrom(cloudState.migrations) // les changements partent vers Supabase via onWrite
    await flush()
    await pushRows([{ entity: META.entity, id: META.migrations, data: { id: META.migrations, version: MIGRATION_COUNT }, deleted: false }])
    cloudState.migrations = MIGRATION_COUNT
  } else {
    applying = true
    try { migrateStoreFrom(cloudState.migrations) } finally { applying = false } // affichage seulement
  }
}

// ---------------------------------------------------------------------------------------------------------------
//  Relectures
// ---------------------------------------------------------------------------------------------------------------
/** Admin (base complète) : lignes changées depuis la dernière lecture */
let refreshing = false
export async function refreshAll() {
  if (!canWrite() || loaded?.kind !== 'full' || refreshing || !visible()) return
  refreshing = true
  try {
    const rows = await pullRows(cursor)
    lastRefresh = Date.now()
    if (!rows.length) return
    cursor = maxStamp(rows, cursor)
    if (rows.some((r) => r.entity === META.entity)) { await loadScope({ kind: 'full' }); return }
    apply(rows, false)
    cloudState.lastSync = new Date().toISOString(); cloudState.error = ''
  } catch (e) { cloudState.error = (e as Error).message } finally { refreshing = false; emit() }
}

/** Admin, programme du match centre : matchs et chronos changés */
async function refreshProgram() {
  if (!canWrite() || loaded?.kind !== 'match' || refreshing || !visible()) return
  refreshing = true
  try {
    const rows = await restRows(`entity=in.(Match,LiveState,${PRIVATE_ENTITY})&updated_at=gt.${encodeURIComponent(cursor)}`)
    lastRefresh = Date.now()
    if (!rows.length) return
    cursor = maxStamp(rows, cursor)
    apply(rows.filter((r) => r.entity !== PRIVATE_ENTITY || (r.data as { ref_entity?: string }).ref_entity === 'LiveState'), false)
  } catch (e) { cloudState.error = (e as Error).message } finally { refreshing = false; emit() }
}

/** Visiteur : changements des 3 dernières minutes (réponse commune en cache quelques secondes) */
async function refreshPublic() {
  if (cursor && Date.now() - lastRecent > 150_000) { lastRecent = Date.now(); await fullPull(); return }
  const recent = await publicPart('recent')
  if (!recent) return
  lastRecent = Date.now()
  const fresh = recent.filter((r) => r.updated_at > cursor)
  if (!fresh.length) return
  cursor = maxStamp(fresh, cursor)
  apply(fresh, false)
  cloudState.lastSync = new Date().toISOString(); cloudState.error = ''
  emit()
}

// ---- matchs suivis (temps réel) ----------------------------------------------------------------------------------
const watched = new Map<string, { n: number; unsub: () => void; last: number; busy: boolean; again: boolean; v?: string }>()
const matchCursor = new Map<string, string>()
/** Relit les lignes de ce match changées depuis la dernière lecture */
async function syncMatch(id: string, v?: string) {
  const w = watched.get(id)
  if (!w || !pulled) return
  if (v) w.v = v
  if (w.busy) { w.again = true; return }
  w.busy = true
  try {
    do {
      w.again = false
      const since = matchCursor.get(id) || cursor || new Date(Date.now() - 180_000).toISOString()
      let rows: CloudRow[] | null
      if (canWrite() && authPulled) rows = await restRows(`${matchFilter(id)}&updated_at=gt.${encodeURIComponent(since)}`)
      else if (hasPublicApi()) {
        // visiteurs : via le serveur ; la même adresse pour tous les écrans à jour (cache partagé quelques secondes)
        const r = await fetch(`/api/data?part=match&id=${encodeURIComponent(id)}&since=${encodeURIComponent(since)}${w.v ? `&v=${w.v}` : ''}`).catch(() => null)
        rows = r?.ok ? await r.json() as CloudRow[] : null
      } else rows = await restRows(`${matchFilter(id)}&updated_at=gt.${encodeURIComponent(since)}`)
      w.last = Date.now()
      if (rows?.length) {
        matchCursor.set(id, maxStamp(rows, since))
        apply(rows, false)
        cloudState.lastSync = new Date().toISOString(); cloudState.error = ''
        emit()
      }
    } while (w.again)
  } catch (e) { cloudState.error = (e as Error).message; emit() } finally { w.busy = false }
}
/** Suit un match (match centre, mode TV, page publique en direct) : un seul abonnement par match, même appelé plusieurs fois */
export function watchMatch(id: string): () => void {
  let w = watched.get(id)
  if (!w) {
    if (!matchCursor.has(id) && cursor) matchCursor.set(id, cursor)
    const entry = { n: 0, last: Date.now(), busy: false, again: false, unsub: () => undefined as void }
    watched.set(id, entry)
    entry.unsub = subscribeMatch(id, { onChange: (v) => void syncMatch(id, v), onJoin: () => void syncMatch(id) })
    w = entry
  }
  w.n++
  return () => {
    const cur = watched.get(id); if (!cur) return
    if (--cur.n > 0) return
    cur.unsub(); watched.delete(id)
  }
}
export const watchedMatches = () => [...watched.keys()]

/** Horloge commune (5 s) : ne fait une requête que si une relecture est due, jamais onglet caché */
function tick() {
  if (!pulled || !visible()) return
  const now = Date.now()
  // matchs suivis : relecture de secours (30 s sans temps réel ; 5 min avec)
  for (const [id, w] of watched) if (now - w.last > (isJoined(id) ? 300_000 : 30_000)) void syncMatch(id)
  if (canWrite() && authPulled) {
    if (!watched.size && now - lastRefresh > 60_000) void (loaded?.kind === 'full' ? refreshAll() : refreshProgram())
    return
  }
  if (canWrite()) return // admin sur une page publique : copie complète en cours
  if (!hasPublicApi()) { if (now - lastRecent > 30_000) { lastRecent = now; void pullRows(cursor).then((rows) => { if (rows.length) { cursor = maxStamp(rows, cursor); apply(rows, false); emit() } }).catch(() => null) } return }
  const live = store.all('Match').some((m) => (m as { status?: string }).status === 'live')
  const every = live && !watched.size ? 30_000 : 120_000
  if (now - lastRecent > every) void refreshPublic().catch(() => null)
}
function onVisible() {
  if (!pulled || !visible()) return
  if (canWrite() && authPulled) { if (!watched.size) void (loaded?.kind === 'full' ? refreshAll() : refreshProgram()); for (const id of watched.keys()) if (!isJoined(id)) void syncMatch(id); return }
  if (!canWrite() && hasPublicApi() && Date.now() - lastRecent > 20_000) void refreshPublic().catch(() => null)
  for (const id of watched.keys()) if (!isJoined(id)) void syncMatch(id)
}

/** Démarre la synchronisation ; la promesse se résout après la première copie. */
export function startCloudSync(): Promise<void> {
  if (!cloudEnabled) return Promise.resolve()
  started ??= (async () => {
    setWriteHook(onWrite)
    // connexion / déconnexion seulement (un jeton rafraîchi ou un profil relu ne recharge rien)
    let writer = canWrite()
    onAuthChange(() => {
      if (canWrite() === writer) return
      writer = canWrite(); authPulled = false; loaded = null
      fullPull().catch((e) => { cloudState.error = (e as Error).message; emit() })
    })
    setInterval(tick, 5000)
    document.addEventListener('visibilitychange', onVisible)
    await fullPull().catch((e) => { cloudState.error = (e as Error).message; pulled = true; emit() })
  })()
  return started
}

/** Super-admin : envoie toutes les données de ce navigateur vers Supabase (première mise en service). */
export async function initializeCloud(onProgress?: (done: number, total: number) => void) {
  if (!canWrite()) throw new Error('Connexion super-admin requise.')
  // sécurité : ne jamais écraser une base déjà initialisée avec les données (peut-être anciennes) d'un navigateur
  if ((await pullRows()).some((r) => r.entity === META.entity && r.id === META.init && !r.deleted)) {
    await loadScope({ kind: 'full' })
    throw new Error('La base Supabase est déjà initialisée : rien n’a été envoyé.')
  }
  const { MIGRATION_COUNT } = await import('./seed/migrationCount')
  const rows: Pending[] = []
  for (const name of ENTITY_NAMES) if (isSynced(name)) for (const r of store.all(name)) rows.push({ entity: name, id: r.id, data: r, deleted: false })
  for (let i = 0; i < rows.length; i += 400) { await pushRows(rows.slice(i, i + 400)); onProgress?.(Math.min(i + 400, rows.length), rows.length) }
  await pushRows([
    { entity: META.entity, id: META.migrations, data: { id: META.migrations, version: MIGRATION_COUNT }, deleted: false },
    { entity: META.entity, id: META.init, data: { id: META.init, at: new Date().toISOString() }, deleted: false },
  ])
  await loadScope({ kind: 'full' })
  return rows.length
}
