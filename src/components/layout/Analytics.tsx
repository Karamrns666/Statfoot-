// Mesure d'audience (voir lib/analytics.ts) : page_view à chaque changement de page + bandeau de consentement.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { analyticsAvailable, initAnalytics, isAdminPath, onConsentUi, readConsent, setConsent, track, trackPage } from '@/lib/analytics'

export function AnalyticsRoute() {
  const { pathname } = useLocation()
  useEffect(() => { initAnalytics() }, [])
  useEffect(() => {
    // laisse la page poser son titre (fiches match / équipe / joueur) avant d'envoyer la page vue
    const t = setTimeout(() => trackPage(pathname), 700)
    return () => clearTimeout(t)
  }, [pathname])
  return null
}

/** Bandeau cookies : discret, en bas à droite (au-dessus de l'annonce ONE 2027 sur téléphone), boutons de même poids */
export function ConsentBanner() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(() => analyticsAvailable() && readConsent() === null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => onConsentUi(() => setOpen(true)), [])
  const hidden = !open || isAdminPath(pathname) || /^\/(tv|live)(\/|$)/.test(pathname)
  // hauteur du bandeau publiée en variable CSS : l'annonce flottante se place au-dessus sur téléphone
  useLayoutEffect(() => {
    const root = document.documentElement
    if (hidden || !ref.current) { root.style.removeProperty('--consent-h'); return }
    const set = () => root.style.setProperty('--consent-h', `${(ref.current?.offsetHeight ?? 0) + 8}px`)
    set()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : null
    ro?.observe(ref.current)
    return () => { ro?.disconnect(); root.style.removeProperty('--consent-h') }
  }, [hidden])
  if (hidden) return null
  const choose = (v: 'granted' | 'denied') => { setConsent(v); setOpen(false) }
  return (
    <div ref={ref} role="dialog" aria-modal="false" aria-labelledby="consent-title" className="fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-50 rounded-[18px] border border-white/15 bg-[#080F30]/95 p-4 text-sm text-[#C9D6F2] shadow-[0_10px_30px_rgba(0,0,0,.45)] backdrop-blur no-print lg:inset-x-auto lg:bottom-4 lg:right-4 lg:w-[400px]">
        <p id="consent-title" className="font-display text-[15px] font-extrabold uppercase tracking-wide text-white">Mesure d’audience</p>
        <p className="mt-1 leading-snug">Avec votre accord, nous mesurons la fréquentation du site (Google Analytics, sans publicité). <Link to="/confidentialite" className="text-white underline underline-offset-2 hover:text-neon">En savoir plus</Link></p>
        <p dir="rtl" lang="ar" className="mt-1 text-[13px] leading-relaxed text-[#C9D6F2]/80" style={{ fontFamily: "'Cairo MBL', 'Segoe UI', Tahoma, sans-serif" }}>نقيس عدد زيارات الموقع بموافقتكم فقط، دون إعلانات.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => choose('denied')} className="min-h-11 rounded-full border border-white/40 px-4 font-bold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">Refuser</button>
          <button type="button" onClick={() => choose('granted')} className="min-h-11 rounded-full border border-white/40 px-4 font-bold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">Accepter</button>
        </div>
      </div>
  )
}

/** Téléphone et tablette : réserve la hauteur du bandeau SOUS le pied de page, pour que rien n'y reste caché.
 *  À placer après les pages (placé avant, il laissait un grand vide au-dessus du menu). */
export const ConsentSpacer = () => <div aria-hidden data-testid="reserve-bandeau" className="h-[var(--consent-h,0px)] no-print lg:hidden" />

/** Envoie un événement une fois par valeur de `k` (ex. une fois par fiche ouverte) */
export function TrackOnce({ event, params, k }: { event: string; params?: Record<string, string | number | undefined>; k: string }) {
  useEffect(() => { const t = setTimeout(() => track(event, params), 800); return () => clearTimeout(t) }, [k]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
