// « Nouvelle version disponible – Recharger » (jamais de rechargement imposé pendant la saisie d'un match) et filet
// de sécurité si un morceau de code d'une ancienne version manque.
import { Component, useEffect, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { CHUNK_ERROR, isStale, onChunkError, onStale } from '@/lib/appVersion'

export function NewVersionBanner() {
  const [stale, setStale] = useState(isStale())
  useEffect(() => onStale(() => setStale(true)), [])
  if (!stale) return null
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-3 bg-night-800/95 px-3 py-1.5 text-sm text-white shadow-lg ring-1 ring-white/10 backdrop-blur">
      <span>Nouvelle version disponible</span>
      <button type="button" onClick={() => location.reload()} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-neon px-3 font-semibold text-white"><RefreshCw className="size-4" />Recharger</button>
    </div>
  )
}

/** Erreur de chargement de code (fichier d'une ancienne version) : message + bouton, au lieu d'une page blanche */
export class ChunkErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; error?: unknown }> {
  state: { failed: boolean; error?: unknown } = { failed: false }
  static getDerivedStateFromError(e: unknown) { return { failed: true, error: e } }
  componentDidCatch(e: unknown) { if (CHUNK_ERROR.test(String((e as Error)?.message ?? e))) onChunkError() }
  render() {
    if (!this.state.failed) return this.props.children
    // autre erreur : transmise telle quelle (comportement inchangé)
    if (!CHUNK_ERROR.test(String((this.state.error as Error)?.message ?? this.state.error))) throw this.state.error
    return (
      <div className="mx-auto my-16 max-w-md rounded-2xl border border-white/10 bg-night-900/80 p-6 text-center">
        <p className="title-caps text-xl">Nouvelle version disponible</p>
        <p className="mt-1 text-sm text-muted-foreground">Cette page a été mise à jour. Rechargez pour continuer.</p>
        <button type="button" onClick={() => location.reload()} className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-neon px-4 font-semibold text-white"><RefreshCw className="size-4" />Recharger</button>
      </div>
    )
  }
}
