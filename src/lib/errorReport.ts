// Envoi des erreurs JavaScript du site en ligne vers /api/client-error (admin → Erreurs du site).
// Ignoré en local ; 5 erreurs maximum par visite ; bruit connu des navigateurs filtré.
import { cloudEnabled } from '@/api/cloud'

// bruit des navigateurs et des extensions (portefeuilles crypto, navigateurs intégrés…) ; code d'une ancienne version
// introuvable : géré par le message « Nouvelle version disponible »
const IGNORE = /ResizeObserver loop|Script error\.?$|Load failed|NetworkError|Failed to fetch|AbortError|chrome-extension|moz-extension|safari-(web-)?extension|webkit-masked-url|ethereum|__firefox__|Java object is gone|Importing a module script failed|dynamically imported module|is not a valid JavaScript MIME type/i
let sent = 0
const done = new Set<string>()

function send(kind: string, message: string, stack?: string) {
  if (!cloudEnabled || sent >= 5 || !message || IGNORE.test(message) || IGNORE.test(stack ?? '') || done.has(message)) return
  done.add(message); sent++
  const body = JSON.stringify({ kind, message, stack, url: location.href.replace(/(\/conseil\/vote\/|#k=).+/, '$1…'), release: import.meta.env.MODE })
  try { navigator.sendBeacon?.('/api/client-error', new Blob([body], { type: 'application/json' })) || fetch('/api/client-error', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }) } catch { /* rien */ }
}

export function installErrorReport() {
  addEventListener('error', (e) => { if (e.error || e.message) send('error', e.message || String(e.error), (e.error as Error | undefined)?.stack) })
  addEventListener('unhandledrejection', (e) => { const r = e.reason as Error | undefined; send('promise', r?.message ?? String(e.reason), r?.stack) })
}
