// Visuels réseaux sociaux : configuration, aperçu (URL d'objet), génération + rangement, génération automatique.
// Générés UNE fois quand le match est validé, puis seulement si le score ou l'homme du match change ; jamais pendant
// la saisie d'un match ni quand un match est en cours. Rangés en WebP/JPEG légers ; PNG seulement au téléchargement.
import { useEffect, useMemo, useRef, useState } from 'react'
import { base44 } from '@/api/base44Client'
import { deleteFile } from '@/api/fileStore'
import { useData } from './useData'
import { configFromSettings, matchVisualPlan, renderMatchVisual } from '@/lib/visuals'
import { canvasToCompact, canvasToPng } from '@/lib/visuals/render'
import type { VisualsConfig } from '@/lib/visuals/config'
import type { LeagueData } from '@/lib/stats'
import type { Match } from '@/types/entities'

/** Les visuels sont générés automatiquement pour les matchs clôturés à partir de cette date (les plus anciens : à la demande). */
export const AUTO_VISUALS_SINCE = '2026-11-09'

export function useVisualsConfig(): VisualsConfig {
  const { settings } = useData()
  return useMemo(() => configFromSettings(settings), [settings])
}

/** Aperçu d'un visuel (rendu dans le navigateur) — URL d'objet, régénérée quand le contenu change. */
export function useVisualPreview(kind: 'resultat' | 'mvp', match: Match | undefined, opts: { showZones?: boolean; cfg?: VisualsConfig; enabled?: boolean } = {}) {
  const { league } = useData()
  const base = useVisualsConfig()
  const cfg = opts.cfg ?? base
  const plan = useMemo(() => (match ? matchVisualPlan(league, match, cfg) : undefined), [league, match, cfg])
  const [state, setState] = useState<{ url?: string; busy: boolean; error?: string }>({ busy: false })
  const key = `${kind}:${plan?.hash}:${opts.showZones ? 1 : 0}:${JSON.stringify(cfg).length}:${match?.visual_mvp_template}`
  useEffect(() => {
    if (!match || opts.enabled === false || (kind === 'mvp' && !plan?.mvp)) { setState({ busy: false }); return }
    let alive = true, url: string | undefined
    setState((s) => ({ ...s, busy: true, error: undefined }))
    renderMatchVisual(kind, league, match, cfg, { showZones: opts.showZones })
      .then((c) => (c ? canvasToPng(c) : null))
      .then((b) => { if (!alive) return; url = b ? URL.createObjectURL(b) : undefined; setState({ url, busy: false }) })
      .catch((e: Error) => alive && setState({ busy: false, error: e.message }))
    return () => { alive = false; if (url) URL.revokeObjectURL(url) }
  }, [key, opts.enabled]) // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, plan }
}

const bare = (u?: string) => u?.split('?')[0]

/** Ce qui déclenche une nouvelle génération : le score (tirs au but compris) et l'homme du match */
export const visualKey = (m: Match) => `${m.home_score ?? ''}-${m.away_score ?? ''}|${m.home_pens ?? ''}-${m.away_pens ?? ''}|${m.motm_player_id ?? ''}`

/** Génère les 2 visuels (images légères), les range et note la version dans le match (URL …?v=N contre les vieux caches). */
export async function generateAndStoreVisuals(league: LeagueData, match: Match, cfg: VisualsConfig) {
  const plan = matchVisualPlan(league, match, cfg)
  const draw = async (kind: 'resultat' | 'mvp') => { const c = await renderMatchVisual(kind, league, match, cfg); return c ? canvasToCompact(c) : null }
  const res = await draw('resultat')
  const mvp = plan.mvp ? await draw('mvp') : null
  const { storeFile } = await import('@/api/fileStore')
  const version = (match.visuals?.version ?? 0) + 1
  const resultat_url = res ? `${await storeFile(res, 'visuel-resultat')}?v=${version}` : undefined
  const mvp_url = mvp ? `${await storeFile(mvp, 'visuel-mvp')}?v=${version}` : undefined
  const old = match.visuals
  await base44.entities.Match.update(match.id, { visuals: { hash: plan.hash, key: visualKey(match), version, resultat_url, mvp_url, generated_at: new Date().toISOString(), format: res?.type } })
  void deleteFile(bare(old?.resultat_url)); void deleteFile(bare(old?.mvp_url))
  return { resultat_url, mvp_url, version }
}

/** À (re)générer : match validé jamais généré, ou dont le score / l'homme du match a changé depuis */
export function needsVisuals(m: Match) {
  if (m.status !== 'finished' || !m.validated || m.published === false) return false
  if (m.visuals) return !!m.visuals.key && m.visuals.key !== visualKey(m)
  return (m.validated_at ?? '') >= AUTO_VISUALS_SINCE
}

/** Génération automatique (admin connecté, hors match centre) : une fois le match validé, et si le score ou l'homme du
 *  match change. Rien tant qu'un match est en cours (le téléphone de l'opérateur ne doit rien télécharger d'autre). */
export function useAutoVisuals(enabled: boolean) {
  const { db, league } = useData()
  const cfg = useVisualsConfig()
  const running = useRef(false)
  const [tick, setTick] = useState(0)
  const liveNow = db.Match.some((m) => m.status === 'live')
  const todo = useMemo(() => (enabled && !liveNow ? db.Match.filter(needsVisuals) : []), [enabled, liveNow, db.Match])
  useEffect(() => {
    if (!enabled || liveNow || running.current || !todo.length) return
    running.current = true
    const m = todo[0]
    // petite attente : laisse l'admin finir ses corrections avant de dessiner
    const t = window.setTimeout(() => {
      generateAndStoreVisuals(league, m, cfg).catch(() => undefined).finally(() => { running.current = false; setTick((x) => x + 1) })
    }, 5000)
    return () => { window.clearTimeout(t); running.current = false }
  }, [enabled, liveNow, todo.length, todo[0]?.id, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  return { pending: todo.length }
}
