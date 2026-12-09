// Implémentation localStorage d'un "store" d'entités.
// ⚠️ C'est le SEUL fichier qui sait que les données vivent en localStorage.
// Dans Base44, il disparaît : base44Client.ts sera remplacé par le SDK officiel.
import { ENTITY_NAMES, type BaseEntity, type EntityName } from '@/types/entities'
import { cloudEnabled } from './cloud'

const PREFIX = 'statfoot:v1:'
const hasLS = typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
/** Site en ligne (Supabase) : les données restent en mémoire, jamais recopiées dans le navigateur (la copie de toute la
 *  ligue — plus de 4 Mo — saturait le stockage des téléphones et était retéléchargée à chaque visite).
 *  Mode local (démonstration, tests sans Supabase) : copie dans localStorage comme avant. */
const persist = hasLS && !cloudEnabled
if (hasLS && cloudEnabled) {
  // nettoyage des appareils qui ont encore l'ancienne copie (statfoot:v1:<Entité>) ; les petits réglages restent
  try { for (const n of ENTITY_NAMES) window.localStorage.removeItem(PREFIX + n) } catch { /* stockage indisponible */ }
}

const memory = new Map<EntityName, BaseEntity[]>()
type Listener = (entity: EntityName) => void
const listeners = new Set<Listener>()

function read<T extends BaseEntity>(name: EntityName): T[] {
  if (!memory.has(name)) {
    let rows: BaseEntity[] = []
    if (persist) {
      try { rows = JSON.parse(window.localStorage.getItem(PREFIX + name) || '[]') } catch { rows = [] }
    }
    memory.set(name, rows)
  }
  return memory.get(name) as T[]
}

/** Appelé à chaque écriture (synchronisation Supabase) avec les lignes avant / après. */
type WriteHook = (name: EntityName, before: BaseEntity[], after: BaseEntity[]) => void
let writeHook: WriteHook | null = null
export function setWriteHook(h: WriteHook | null) { writeHook = h }

function write(name: EntityName, rows: BaseEntity[]) {
  const before = writeHook ? read(name) : []
  memory.set(name, rows)
  writeHook?.(name, before, rows)
  if (persist) {
    try { window.localStorage.setItem(PREFIX + name, JSON.stringify(rows)) } catch (e) { console.error('localStorage plein ?', e) }
  }
  emit(name)
}

let batchDepth = 0
const pending = new Set<EntityName>()
function emit(name: EntityName) {
  if (batchDepth > 0) { pending.add(name); return }
  listeners.forEach((l) => l(name))
}

export const store = {
  all<T extends BaseEntity>(name: EntityName): T[] { return read<T>(name) },
  replace(name: EntityName, rows: BaseEntity[]) { write(name, rows) },
  subscribe(l: Listener) { listeners.add(l); return () => { listeners.delete(l) } },
  /** regroupe plusieurs écritures en une seule notification par entité */
  batch<R>(fn: () => R): R {
    batchDepth++
    try { return fn() } finally {
      batchDepth--
      if (batchDepth === 0) { const names = [...pending]; pending.clear(); names.forEach(emit) }
    }
  },
  getFlag(key: string) { return hasLS ? window.localStorage.getItem(PREFIX + key) : null },
  setFlag(key: string, v: string | null) {
    if (!hasLS) return
    if (v === null) window.localStorage.removeItem(PREFIX + key)
    else window.localStorage.setItem(PREFIX + key, v)
  },
  clearAll() {
    memory.clear()
    if (hasLS) Object.keys(window.localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => window.localStorage.removeItem(k))
  },
}

// Synchronisation entre onglets en mode local (ex. mode TV ouvert dans un autre onglet que le Match Center) ;
// en ligne, chaque onglet suit le match en temps réel
if (persist) {
  window.addEventListener('storage', (e) => {
    if (!e.key || !e.key.startsWith(PREFIX)) return
    const name = e.key.slice(PREFIX.length) as EntityName
    memory.delete(name)
    listeners.forEach((l) => l(name))
  })
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}
