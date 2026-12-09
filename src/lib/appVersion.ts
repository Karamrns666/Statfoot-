// Nouvelle version du site pendant qu'un onglet est ouvert :
//  · les fichiers JavaScript des versions précédentes restent en ligne 7 jours (scripts/post-build.mjs), donc un
//    onglet ancien continue de fonctionner ;
//  · une nouvelle version est détectée (version.json, relu au retour sur l'onglet et toutes les 15 min dans l'admin)
//    → message « Nouvelle version disponible – Recharger », sans rechargement automatique ;
//  · si un fichier manque quand même (« Importing a module script failed ») : rechargement automatique une fois, SAUF
//    pendant la saisie d'un match (l'opérateur garde la main, le message lui propose de recharger quand il veut).
const BUILD = (import.meta.env.VITE_BUILD_ID as string | undefined) ?? ''
let stale = false
let lastCheck = 0
const listeners = new Set<() => void>()
export const isStale = () => stale
export const onStale = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
function markStale() { if (stale) return; stale = true; listeners.forEach((l) => l()) }

/** Saisie d'un match en cours sur cette page : jamais de rechargement imposé */
export const inMatchEntry = (path = location.pathname) => /^\/admin\/(match-center\/[^/]+|matchs\/[^/]+\/saisie)/.test(path)

export const CHUNK_ERROR = /Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|is not a valid JavaScript MIME type|Unable to preload CSS|Loading (CSS )?chunk/i

/** Recharge la page (une fois toutes les 5 min au plus, pour ne jamais boucler) ; faux si non autorisé ici */
export function reloadIfSafe(): boolean {
  if (inMatchEntry()) return false
  try {
    const k = 'statfoot:reload-at', last = Number(sessionStorage.getItem(k) ?? 0)
    if (Date.now() - last < 5 * 60_000) return false
    sessionStorage.setItem(k, String(Date.now()))
  } catch { /* stockage indisponible : on recharge quand même une fois */ }
  location.reload()
  return true
}

/** Fichier de code introuvable (ancienne version) */
export function onChunkError() { markStale(); return reloadIfSafe() }

export async function checkVersion(force = false) {
  if (!BUILD || (!force && Date.now() - lastCheck < 60_000)) return
  lastCheck = Date.now()
  try {
    const r = await fetch('/version.json', { cache: 'no-store' })
    const v = r.ok ? await r.json() as { id?: string } : null
    if (v?.id && v.id !== BUILD) markStale()
  } catch { /* hors ligne */ }
}

export function installVersionWatch() {
  if (typeof window === 'undefined') return
  // code chargé à la demande introuvable : Vite prévient avant de lever l'erreur
  window.addEventListener('vite:preloadError', (e) => { if (onChunkError()) e.preventDefault() })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void checkVersion() })
  setInterval(() => { if (!document.hidden && location.pathname.startsWith('/admin')) void checkVersion() }, 15 * 60_000)
}
