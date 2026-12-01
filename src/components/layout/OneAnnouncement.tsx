// Carte flottante « Inscriptions ouvertes · ONE 2027 » (bas à gauche ; pleine largeur sur téléphone).
// Réglée dans l'admin (Annonces) : textes, lien, date de fin. Fermée par le visiteur : masquée 7 jours (stockage local).
import { track } from '@/lib/analytics'
import { useEffect, useState } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
import { useData } from '@/hooks/useData'
import type { Settings } from '@/types/entities'

export const ANNOUNCE_DEFAULTS = {
  announce_title: 'INSCRIPTIONS OUVERTES',
  announce_text: 'ONE 2027 · 18 au 20 juin',
  announce_cta: 'Visiter le site ONE',
  announce_url: 'https://one-entreprises.ma/',
  announce_end: '2027-06-20',
}
const CLOSED_KEY = 'statfoot:annonce-fermee'
const WEEK = 7 * 24 * 3600 * 1000

export function announcement(s: Settings, now = new Date()) {
  const pick = (k: keyof typeof ANNOUNCE_DEFAULTS) => String((s as unknown as Record<string, unknown>)[k] ?? '').trim() || ANNOUNCE_DEFAULTS[k]
  const a = { title: pick('announce_title'), text: pick('announce_text'), cta: pick('announce_cta'), url: pick('announce_url'), end: pick('announce_end') }
  // visible jusqu'à la fin du jour de fin (heure du Maroc ≈ UTC+1)
  const active = !(s as { announce_hidden?: boolean }).announce_hidden && now.getTime() < new Date(`${a.end}T23:59:59+01:00`).getTime()
  return { ...a, active, id: `${a.text}|${a.url}` }
}

function closedRecently(id: string) {
  try { const v = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? 'null') as { id: string; at: number } | null; return !!v && v.id === id && Date.now() - v.at < WEEK } catch { return false }
}

export function OneAnnouncement() {
  const { settings } = useData()
  const a = announcement(settings)
  const [closed, setClosed] = useState(() => closedRecently(a.id))
  useEffect(() => { setClosed(closedRecently(a.id)) }, [a.id])
  if (!a.active || closed) return null
  const close = () => { setClosed(true); try { localStorage.setItem(CLOSED_KEY, JSON.stringify({ id: a.id, at: Date.now() })) } catch { /* stockage indisponible : fermée pour cette visite */ } }
  return (
    <>
      {/* espace réservé en bas de page : la carte ne recouvre jamais le pied de page */}
      <div aria-hidden className="h-[calc(140px+env(safe-area-inset-bottom))] sm:h-[105px]" />
      <aside aria-label="Annonce" className="one-announce fixed inset-x-3 bottom-[calc(16px+env(safe-area-inset-bottom)+var(--consent-h,0px))] z-40 flex items-center gap-3 rounded-[18px] border border-[#F26B1D] bg-[#080F30] py-2.5 pl-4 pr-1.5 text-white shadow-[0_10px_30px_rgba(0,0,0,.45)] sm:inset-x-auto sm:bottom-[calc(16px+var(--consent-h,0px))] sm:left-4 lg:bottom-4 sm:min-h-[73px] sm:w-[495px] sm:max-w-[calc(100%-32px)] no-print">
        <span className="relative flex size-2.5 shrink-0" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#F26B1D] opacity-70 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2.5 rounded-full bg-[#F85A00]" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="min-w-0 flex-1 leading-tight">
            <div className="font-display text-[15px] font-extrabold tracking-[.04em] text-[#F26B1D]">{a.title}</div>
            <div className="truncate text-[13px] text-[#C9D6F2]">{a.text}</div>
          </div>
          <a href={a.url} target="_blank" rel="noopener" onClick={() => track('click_one_2027', { placement: 'carte_flottante' })} className="inline-flex min-h-11 w-fit shrink-0 items-center gap-1.5 rounded-full bg-[#C24400] px-4 text-[13px] font-bold text-white transition hover:bg-[#A83B00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:min-h-9">
            {a.cta}<ArrowUpRight className="size-4" aria-hidden /><span className="sr-only"> (nouvel onglet)</span>
          </a>
        </div>
        <button type="button" onClick={close} aria-label="Fermer l'annonce" className="flex size-11 shrink-0 items-center justify-center self-start rounded-full text-[#C9D6F2] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white sm:self-center">
          <X className="size-5" aria-hidden />
        </button>
      </aside>
    </>
  )
}
