import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { ChevronDown, Menu, X, Lock, Tv, Mail, Phone, MapPin, Globe } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { IconInstagram, IconLinkedin, IconWhatsapp } from './SocialIcons'
import { useLeague } from '@/hooks/useLeague'
import { mapsHref, telHref, whatsappHref } from '@/config/league'
import { Logo, MBL_LOGO } from './Logo'
import { SeasonSelector } from './SeasonSelector'
import { ScoreTicker } from '@/components/match/ScoreTicker'
import { cn } from '@/lib/utils'
import { SimBanner } from '@/components/sim/SimBanner'
import { OneAnnouncement } from './OneAnnouncement'
import { CupHeaderButton } from '@/components/cup/ChallengeCupCard'
import { CUP_PATH } from '@/lib/challengeCup'
import { useEffect } from 'react'
import { routeMeta } from '@/lib/pageMeta'
import { openConsent } from '@/lib/analytics'

export const PUBLIC_NAV = [
  { to: '/', label: 'Accueil', end: true },
  { to: '/matchs', label: 'Matchs' },
  { to: '/pre-saison', label: 'Pré-saison' },
  { to: '/classement', label: 'Classement' },
  { to: '/equipes', label: 'Équipes' },
  { to: '/joueurs', label: 'Joueurs' },
  { to: '/equipe-type', label: 'Équipe type', more: true },
  { to: '/trophees', label: 'Trophées' },
  { to: '/match-des-capitaines', label: 'Capitaines', more: true },
  { to: '/badges', label: 'Badges', more: true },
  { to: '/glossaire', label: 'Glossaire', more: true },
  { to: '/statistiques', label: 'Stats', more: true },
  { to: '/media', label: 'Média', more: true },
  { to: '/historique', label: 'Historique', more: true },
  { to: '/reglement', label: 'Règlement' },
] as { to: string; label: string; end?: boolean; more?: boolean }[]

export function PublicLayout() {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  const onSignup = loc.pathname.startsWith(CUP_PATH)
  useEffect(() => { setOpen(false); window.scrollTo({ top: 0 }); routeMeta(loc.pathname) }, [loc.pathname])
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <SimBanner />
      <ScoreTicker />
      <header className="sticky top-[var(--sim-h,0px)] z-40 border-b border-white/5 bg-night-900/95 md:bg-night-900/80 md:backdrop-blur-xl no-print">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
          <Logo subtitle="" className="shrink-0" />
          <nav className="ml-6 hidden min-w-0 flex-1 items-center gap-0.5 xl:flex">
            {PUBLIC_NAV.filter((n) => !n.more).map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('whitespace-nowrap rounded-lg px-1.5 py-1.5 font-display text-[14px] font-bold uppercase tracking-wide text-muted-foreground transition-colors hover:text-white', isActive && 'text-neon bg-neon/10')}>{n.label}</NavLink>
            ))}
            {/* pages secondaires : menu « Plus » (le menu principal tient sur une ligne à toutes les largeurs) */}
            <DropdownMenu>
              <DropdownMenuTrigger className={cn('inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 font-display text-[14px] font-bold uppercase tracking-wide text-muted-foreground outline-none transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-neon', PUBLIC_NAV.some((n) => n.more && loc.pathname.startsWith(n.to)) && 'bg-neon/10 text-neon')}>Plus<ChevronDown className="size-4" /></DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {PUBLIC_NAV.filter((n) => n.more).map((n) => <DropdownMenuItem key={n.to} asChild><Link to={n.to} className={cn('font-display text-[15px] font-bold uppercase', loc.pathname.startsWith(n.to) && 'text-neon')}>{n.label}</Link></DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {!onSignup && <CupHeaderButton />}
            <SeasonSelector className="hidden sm:flex" />
            <Link to="/tv" title="Mode TV" className="hidden rounded-lg p-2 text-muted-foreground hover:bg-white/10 hover:text-white sm:block"><Tv className="size-5" /></Link>
            <Link to="/admin" title="Espace admin" className="hidden rounded-lg p-2 text-muted-foreground hover:bg-white/10 hover:text-white sm:block"><Lock className="size-5" /></Link>
            <button className="cursor-pointer rounded-lg p-2.5 hover:bg-white/10 xl:hidden" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
          </div>
        </div>
        {open && (
          <div className="border-t border-white/5 bg-night-900/95 px-4 pb-4 xl:hidden">
            {!onSignup && <CupHeaderButton full className="mt-3" />}
            <SeasonSelector className="mt-3 w-full sm:hidden" />
            <nav className="mt-2 grid grid-cols-2 gap-1">
              {PUBLIC_NAV.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('rounded-lg px-3 py-2.5 font-display text-lg font-bold uppercase tracking-wide text-muted-foreground', isActive && 'text-neon bg-neon/10')}>{n.label}</NavLink>
              ))}
              <NavLink to="/tv" className="rounded-lg px-3 py-2.5 font-display text-lg font-bold uppercase text-muted-foreground">Mode TV</NavLink>
              <NavLink to="/admin" className="rounded-lg px-3 py-2.5 font-display text-lg font-bold uppercase text-muted-foreground">Admin</NavLink>
            </nav>
          </div>
        )}
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:py-8"><Outlet /></main>
      <Footer />
      {/* page d'inscription : pas d'annonce d'un autre événement par-dessus le formulaire */}
      {!onSignup && <OneAnnouncement />}
    </div>
  )
}

function Footer() {
  const L = useLeague()
  const o = L.organizer
  const socials = [
    { href: L.instagram, icon: IconInstagram, label: 'Instagram de la Morocco Business League', short: 'MBL' },
    { href: o.instagram, icon: IconInstagram, label: `Instagram de ${o.name}`, short: o.name },
    { href: o.linkedin, icon: IconLinkedin, label: `LinkedIn de ${o.name}`, short: o.name },
  ]
  return (
    <footer className="mt-12 border-t border-white/5 bg-night-950/60 no-print">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 md:grid-cols-[1.3fr_1fr_1fr]">
        <div className="flex items-start gap-4">
          <img src={L.logo || MBL_LOGO} alt={L.name} className="h-24 w-auto" />
          <div>
            <div className="font-display text-2xl font-black uppercase leading-none">{L.name}</div>
            <p className="mt-2 max-w-xs text-sm text-muted-foreground">{L.tagline.replace('INTER-', 'INTER\u2011')}</p>
            <p className="mt-1 max-w-xs text-sm text-muted-foreground" dir="rtl" lang="ar" style={{ fontFamily: "'Cairo MBL', 'Segoe UI', Tahoma, sans-serif", fontWeight: 700, textAlign: 'left' }}>{L.taglineAr}</p>
            <a href={o.website} target="_blank" rel="noreferrer" className="tap-sm mt-4 inline-flex items-center gap-2.5 text-sm text-muted-foreground hover:text-white">Organisé par <img src={o.logo} alt={o.name} className="h-7 w-auto" /></a>
          </div>
        </div>
        <address className="flex flex-col gap-2.5 text-sm not-italic">
          <div className="title-caps text-base">Contact</div>
          <a href={`mailto:${o.email}`} className="flex items-center gap-2 text-muted-foreground hover:text-neon tap"><Mail className="size-4 shrink-0" />{o.email}</a>
          <a href={telHref(o.phone)} className="flex items-center gap-2 text-muted-foreground hover:text-neon tap"><Phone className="size-4 shrink-0" />{o.phone}</a>
          <a href={mapsHref(o.address)} target="_blank" rel="noreferrer" className="flex items-start gap-2 text-muted-foreground hover:text-neon tap"><MapPin className="mt-0.5 size-4 shrink-0" />{o.address}</a>
          <a href={o.website} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-muted-foreground hover:text-neon tap"><Globe className="size-4 shrink-0" />{o.website.replace(/^https?:\/\//, '')}</a>
          <div className="flex flex-wrap gap-2 pt-2">
            <a href={whatsappHref(o.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-2 text-sm font-bold text-[#06210f] hover:brightness-110"><IconWhatsapp className="size-4" />WhatsApp</a>
            <a href={telHref(o.phone)} className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm font-bold hover:bg-white/10"><Phone className="size-4" />Appeler</a>
          </div>
        </address>
        <div className="space-y-3">
          <div className="title-caps text-base">Suivez-nous</div>
          <ul className="space-y-2">
            {socials.map((x) => (
              <li key={x.label}><a href={x.href} target="_blank" rel="noreferrer" title={x.label} className="flex min-h-11 items-center gap-2.5 text-sm text-muted-foreground hover:text-neon"><span className="glass rounded-lg p-2"><x.icon className="size-4" /></span>{x.icon === IconLinkedin ? 'LinkedIn' : 'Instagram'} · {x.short}</a></li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-x-4 gap-y-3 pt-2 text-sm"><Link to="/reglement" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Règlement</Link><Link to="/discipline" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Discipline</Link><Link to="/historique" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Historique</Link><Link to="/pre-saison" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Pré-saison</Link><Link to="/equipe-type" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Équipe type</Link><Link to="/badges" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Badges</Link><Link to="/glossaire" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Glossaire</Link><Link to="/match-des-capitaines" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Match des capitaines</Link><Link to="/media" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Média</Link><Link to="/confidentialite" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Confidentialité</Link><button type="button" onClick={openConsent} className="tap-sm inline-flex text-muted-foreground hover:text-neon">Gérer les cookies</button><Link to="/admin" className="tap-sm inline-flex text-muted-foreground hover:text-neon">Espace admin</Link></div>
        </div>
      </div>
      <div className="border-t border-white/5 py-4 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} {L.name} · organisée par {o.name}</div>
    </footer>
  )
}
