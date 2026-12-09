// Accès React à la synchronisation : état (envois en attente, erreurs), suivi temps réel d'un match.
import { useEffect, useReducer } from 'react'
import { cloudState, onCloudState, watchMatch } from '@/api/cloudSync'
import { cloudEnabled } from '@/api/cloud'

/** État de la synchronisation, mis à jour à chaque changement */
export function useCloudState() {
  const [, force] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onCloudState(force), [])
  return cloudState
}

/** Suit ces matchs en temps réel tant que le composant est affiché (un seul abonnement par match pour tout l'onglet) */
export function useWatchMatches(ids: (string | undefined)[]) {
  const list = [...new Set(ids.filter(Boolean) as string[])].sort().join(',')
  useEffect(() => {
    if (!cloudEnabled || !list) return
    const stops = list.split(',').map((id) => watchMatch(id))
    return () => stops.forEach((s) => s())
  }, [list])
}
