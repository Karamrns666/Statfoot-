// Accueil : carte « Challenge Cup 2027 » (tournoi de fin de saison) avec le compteur de places et le bouton d'inscription.
// Compteur, prix et affichage réglés dans Admin → Inscriptions.
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, Download, MapPin } from 'lucide-react'
import { SectionTitle } from '@/components/league/Bits'
import { Button } from '@/components/ui/button'
import { useData } from '@/hooks/useData'
import { CUP_BROCHURE, CUP_LOGO, CUP_PATH, cupConfig, publicPlaces } from '@/lib/challengeCup'
import { cn } from '@/lib/utils'

export function PlacesCounter({ className }: { className?: string }) {
  const { settings } = useData()
  const { taken, total } = publicPlaces(cupConfig(settings.challenge_cup))
  const pct = total ? Math.round((taken / total) * 100) : 0
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <span><span className="num text-3xl text-white">{taken}/{total}</span> <span className="text-sm text-muted-foreground">places réservées</span></span>
        {total > taken && <span className="text-sm font-bold text-neon-soft">{total - taken} restante{total - taken > 1 ? 's' : ''}</span>}
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10" aria-hidden><div className="h-full rounded-full bg-neon" style={{ width: `${pct}%` }} /></div>
    </div>
  )
}

export function ChallengeCupCard({ className }: { className?: string }) {
  const { settings } = useData()
  const cfg = cupConfig(settings.challenge_cup)
  if (cfg.card_hidden) return null
  return (
    <section className={className} aria-label="Challenge Cup 2027">
      <SectionTitle title="Tournoi de fin de saison" />
      <div className="glass grid items-center gap-5 rounded-2xl p-5 sm:grid-cols-[auto_1fr] sm:gap-7 sm:p-6 lg:grid-cols-[auto_1fr_minmax(280px,340px)]">
        <img src={CUP_LOGO} alt="" width={132} height={132} loading="lazy" className="hidden size-32 sm:block" />
        <div className="min-w-0">
          <div className="flex items-center gap-4"><img src={CUP_LOGO} alt="" width={80} height={80} loading="lazy" className="size-20 sm:hidden" /><h3 className="title-caps text-3xl sm:text-4xl">Challenge Cup 2027</h3></div>
          <p className="mt-3 text-muted-foreground sm:mt-1">32 équipes d’entreprises, en foot à 6, un match par semaine.</p>
          <ul className="mt-3 space-y-1.5 text-sm">
            <li className="flex items-center gap-2"><CalendarDays className="size-4 shrink-0 text-neon" aria-hidden />Du 29 mars au 10 mai 2027</li>
            <li className="flex items-center gap-2"><MapPin className="size-4 shrink-0 text-neon" aria-hidden />Atlantique Club, Casablanca</li>
          </ul>
        </div>
        <div className="space-y-4 sm:col-span-2 lg:col-span-1">
          <PlacesCounter />
          {cfg.closed
            ? <p className="rounded-xl border border-white/15 px-4 py-3 text-center text-sm font-semibold">Inscriptions fermées</p>
            : <Button asChild size="lg" className="w-full"><Link to={CUP_PATH} state={{ source: 'carte' }}>Inscrire mon équipe<ArrowRight /></Link></Button>}
          <Button asChild variant="outline" className="w-full"><a href={CUP_BROCHURE} download="CHALLENGE_CUP_2027.pdf"><Download />Télécharger la brochure</a></Button>
        </div>
      </div>
    </section>
  )
}

/** Bouton du menu : visible sur toutes les pages, y compris sur téléphone */
export function CupHeaderButton({ full, className }: { full?: boolean; className?: string }) {
  const { settings } = useData()
  if (cupConfig(settings.challenge_cup).closed) return null
  return (
    <Link to={CUP_PATH} state={{ source: 'menu' }} className={cn('shrink-0 rounded-xl bg-neon font-display font-extrabold uppercase leading-none text-primary-foreground outline-none transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-white', full ? 'flex min-h-12 items-center justify-center gap-2 px-4 text-lg' : 'flex min-h-11 flex-col items-start justify-center px-3 text-[13px]', className)}>
      <span className="leading-none">Inscription{full ? ' Challenge Cup 2027' : ''}</span>{!full && <span className="mt-1 whitespace-nowrap leading-none">Challenge Cup 2027</span>}
      {full && <ArrowRight className="size-5" aria-hidden />}
    </Link>
  )
}
