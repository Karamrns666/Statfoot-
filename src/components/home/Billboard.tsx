// Billboard de l'accueil : écran de stade qui alterne joueurs et équipes mis en avant.
// Séquence : apparition du logo MBL → panneaux. Entre deux panneaux, un ballon traverse l'écran
// et « balaie » l'ancien panneau pendant que le nouveau se révèle ; projecteurs de stade, flash, texte qui glisse.
// Animations CSS (transform / opacity / clip-path) → 60 fps ; tout est coupé avec prefers-reduced-motion
// (pas de défilement automatique, changements instantanés). Pause : bouton, survol, focus, onglet masqué.
import { track } from '@/lib/analytics'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Tagline } from '@/components/league/Tagline'
import { Link } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, ListOrdered, Pause, Play, Volume2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MBL_LOGO, OrganizedBy } from '@/components/layout/Logo'
import { isBrandLogo } from '@/lib/logos'
import { cn } from '@/lib/utils'
import { TeamLogo } from '@/components/league/Identity'
import type { Team } from '@/types/entities'

export type BillboardKind = 'player' | 'team' | 'match' | 'info'
export interface BillboardSlide {
  key: string
  kind?: BillboardKind
  eyebrow: string
  title: ReactNode
  value?: ReactNode
  unit?: string
  sub?: ReactNode
  href?: string
  tone?: 'orange' | 'sky' | 'white' | 'red'
  /** équipe (ou club du joueur) : son logo est affiché par la tuile TeamLogo du site */
  team?: Team
  /** logo d'équipe (équipe, ou club du joueur) */
  image?: string
  /** couleur principale de l'équipe (halo, anneau) */
  color?: string
  /** joueur : photo ou initiales */
  photo?: string
  initials?: string
  /** match : logos des deux équipes */
  images?: [string | undefined, string | undefined]
}

const TONE = { orange: '#FF7A2E', sky: '#8FD0E6', white: '#FFFFFF', red: '#FF5A5A' }
const DURATION = 6500
const BRAND_DURATION = 3400
const POSTER_DURATION = 8000
const VIDEO_DURATION = 12000
const TRANSITION = 950

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!mq) return
    const on = () => setReduced(mq.matches)
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  return reduced
}

/** Ballon de foot (SVG) */
function Ball({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id="bb-ball-shade" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" /><stop offset=".65" stopColor="#e9eef6" /><stop offset="1" stopColor="#9aa8bd" /></radialGradient>
      </defs>
      <circle cx="50" cy="50" r="47" fill="url(#bb-ball-shade)" stroke="#0b1a3a" strokeWidth="2" />
      <polygon points="50,33 66,45 60,64 40,64 34,45" fill="#0b1a3a" />
      {[0, 72, 144, 216, 288].map((r) => (
        <g key={r} transform={`rotate(${r} 50 50)`}><polygon points="44,5 56,5 60,15 50,21 40,15" fill="#0b1a3a" /><line x1="50" y1="21" x2="50" y2="33" stroke="#0b1a3a" strokeWidth="2" /></g>
      ))}
      <circle cx="50" cy="50" r="47" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1" />
    </svg>
  )
}

function Visual({ s, tone }: { s: BillboardSlide; tone: string }) {
  const ring = s.color ?? tone
  if (s.kind === 'player') {
    return (
      <div className="bb-pop relative size-28 shrink-0 sm:size-40">
        <div className="absolute -inset-3 rounded-full opacity-70 blur-xl" style={{ background: ring }} />
        <div className="relative size-full overflow-hidden rounded-full" style={{ boxShadow: `0 0 0 4px ${ring}, 0 0 0 7px rgb(255 255 255 / .12), 0 18px 40px rgb(0 0 0 / .55)` }}>
          {s.photo
            ? <img src={s.photo} alt="" className="size-full object-cover" />
            : <div className="flex size-full items-center justify-center font-display text-5xl font-black text-white sm:text-6xl" style={{ background: `radial-gradient(circle at 30% 25%, ${ring}, #04163D 78%)` }}>{s.initials}</div>}
        </div>
        {s.team ? <TeamLogo team={s.team} size="md" className="absolute -bottom-3 -right-7" />
          : s.image && <img src={s.image} alt="" className={cn('absolute -bottom-1 -right-1 size-10 object-contain', isBrandLogo(s.image) ? 'rounded-[22%] bg-white p-0.5 shadow-lg' : 'drop-shadow-lg')} />}
      </div>
    )
  }
  if (s.kind === 'team' && s.team) {
    return (
      <div className="bb-pop relative shrink-0">
        <div className="absolute -inset-6 rounded-full opacity-60 blur-2xl" style={{ background: ring }} />
        <TeamLogo team={s.team} size="xl" className="relative sm:hidden" /><TeamLogo team={s.team} size="hero" className="relative hidden sm:inline-flex" />
      </div>
    )
  }
  if (s.kind === 'team' && s.image) {
    return (
      <div className="bb-pop relative shrink-0">
        <div className="absolute -inset-6 rounded-full opacity-60 blur-2xl" style={{ background: ring }} />
        <img src={s.image} alt="" className={cn('relative size-28 object-contain sm:size-40', isBrandLogo(s.image) ? 'rounded-[22%] bg-white p-1 shadow-[0_18px_40px_rgb(0_0_0/.55)]' : 'drop-shadow-[0_18px_30px_rgb(0_0_0/.6)]')} />
      </div>
    )
  }
  if (s.kind === 'match' && s.images) {
    return (
      <div className="bb-pop flex shrink-0 items-center gap-3">
        {s.images.map((src, i) => src && <img key={i} src={src} alt="" className={cn('size-16 object-contain sm:size-24', isBrandLogo(src) ? 'rounded-[22%] bg-white p-0.5' : 'drop-shadow-lg')} />)}
      </div>
    )
  }
  return null
}

function SlideView({ s, phase }: { s: BillboardSlide; phase: 'in' | 'out' }) {
  const tone = TONE[s.tone ?? 'orange']
  return (
    <div className={cn('bb-slide grid items-center gap-5 sm:grid-cols-[1fr_auto] sm:gap-8', phase === 'in' ? 'bb-wipe-in' : 'bb-wipe-out')} aria-hidden={phase === 'out'}>
      <div className="min-w-0">
        <div className="bb-text bb-d1 flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-[.14em] sm:text-base" style={{ color: TONE.sky }}>
          <span className="h-0.5 w-6 rounded-full" style={{ background: tone }} />{s.eyebrow}
        </div>
        <div className="bb-text bb-d2 bb-sheen mt-1.5 font-display text-[clamp(2.3rem,7.4vw,5.6rem)] font-black uppercase leading-[.86] text-white">{s.title}</div>
        {s.sub && <div className="bb-text bb-d3 mt-3 max-w-xl text-sm text-sky-soft sm:text-base">{s.sub}</div>}
        {s.href && <Link to={s.href} tabIndex={phase === 'out' ? -1 : undefined} className="bb-text bb-d3 mt-4 inline-block text-sm font-bold underline decoration-2 underline-offset-4 transition hover:text-white" style={{ color: tone }}>Voir le détail</Link>}
      </div>
      <div className="flex items-center gap-5 sm:flex-col sm:items-end sm:gap-3">
        <Visual s={s} tone={tone} />
        {s.value != null && (
          <div className="bb-value text-right font-display font-black leading-none" style={{ color: tone, textShadow: `0 0 28px ${tone}66` }}>
            <span className="text-[clamp(3rem,9vw,6.5rem)]">{s.value}</span>
            {s.unit && <span className="ml-2 text-xl sm:text-2xl">{s.unit}</span>}
          </div>
        )}
      </div>
    </div>
  )
}

function BrandView({ logo, leagueName, seasonLabel, phase, still }: { logo: string; leagueName: string; seasonLabel: string; phase: 'in' | 'out'; still?: boolean }) {
  return (
    <div className={cn('bb-slide flex flex-col items-center justify-center text-center', phase === 'in' ? (still ? 'bb-still' : 'bb-brand-in') : 'bb-wipe-out')} aria-hidden={phase === 'out'}>
      <div className="relative">
        <div className="bb-ring absolute -inset-8 rounded-full" />
        <img src={logo} alt="" className="bb-logo relative h-28 w-auto sm:h-36" />
      </div>
      <div className="bb-text bb-d2 mt-4 font-display text-[clamp(1.8rem,5vw,3.4rem)] font-black uppercase leading-none tracking-wide text-white">{leagueName}</div>
      <div className="bb-text bb-d3 mt-2 text-sm font-semibold uppercase tracking-[.2em] text-sky-soft">{seasonLabel}</div>
    </div>
  )
}

export interface BillboardPoster { src: string; srcSet?: string; alt: string; /** PNG de secours (navigateurs sans WebP) */ fallback?: string; fallbackSrcSet?: string; /** clic sur l'affiche */ href?: string }

/** Affiche de la saison : image ENTIÈRE toujours visible (aucun recadrage), fond flouté de la même image autour */
function PosterView({ poster, phase }: { poster: BillboardPoster; phase: 'in' | 'out' }) {
  const sizes = '(min-width: 1280px) 1240px, 100vw'
  const webp = /\.webp(\?|$)/.test(poster.src)
  // image prioritaire (2e panneau, visible tôt) ; WebP + PNG de secours ; entière (contain), jamais recadrée
  const img = (
    <picture className="relative block size-full">
      {webp && <source type="image/webp" srcSet={poster.srcSet ?? poster.src} sizes={sizes} />}
      <img src={webp ? poster.fallback ?? poster.src : poster.src} srcSet={webp ? poster.fallbackSrcSet : poster.srcSet} sizes={sizes} alt={poster.alt}
        className="block size-full object-contain" decoding="async" fetchPriority="high" draggable={false} />
    </picture>
  )
  return (
    <div className={cn('bb-slide relative -mx-5 -my-7 flex items-center justify-center overflow-hidden sm:-mx-10 sm:-my-9', phase === 'in' ? 'bb-wipe-in' : 'bb-wipe-out')} aria-hidden={phase === 'out'}>
      {/* espace autour de l'affiche (téléphone) : la même affiche floutée et assombrie, jamais de bande vide */}
      <img src={poster.src} srcSet={poster.srcSet} sizes="40vw" alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-2xl brightness-50" />
      {poster.href ? <Link to={poster.href} className="relative block size-full" tabIndex={phase === 'out' ? -1 : 0} aria-label={`${poster.alt} — voir les équipes`}>{img}</Link> : img}
    </div>
  )
}

export interface BillboardVideo {
  poster: string; teaser: string; film: string; url: string
  badge: string; title: string; line: string; filmLabel: string; siteLabel: string
}
/** Économie de données demandée par le visiteur (ou connexion très lente) : pas de lecture automatique */
const saveData = () => { const c = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection; return !!c?.saveData || /(^|-)2g$/.test(c?.effectiveType ?? '') }

/** Film en plein écran : chargé à l'ouverture, déchargé à la fermeture (Échap ou clic à l'extérieur) */
function FilmModal({ v, onClose }: { v: BillboardVideo; onClose: () => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    const ov = document.body.style.overflow; document.body.style.overflow = 'hidden'
    const vid = ref.current
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ov; if (vid) { vid.pause(); vid.removeAttribute('src'); vid.load() } prev?.focus?.() }
  }, [onClose])
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={v.title} className="fixed inset-0 z-[90] flex items-center justify-center bg-black/90 p-3 sm:p-8" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <button ref={closeRef} type="button" onClick={onClose} aria-label="Fermer le film" className="absolute right-3 top-3 flex size-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"><X className="size-5" /></button>
      <video ref={ref} src={v.film} poster={v.poster} controls autoPlay playsInline preload="auto" className="max-h-full w-full max-w-6xl rounded-xl bg-black" />
    </div>, document.body)
}

/** Slide vidéo : affiche seule au chargement ; teaser muet en boucle uniquement quand la slide est visible */
let teaserTracked = false
function VideoView({ v, phase, play, onFilm }: { v: BillboardVideo; phase: 'in' | 'out'; play: boolean; onFilm: () => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [src, setSrc] = useState<string | undefined>()
  // le teaser n'est demandé au serveur qu'à la première lecture (preload="none", pas d'attribut src avant)
  useEffect(() => { if (play && !src) { setSrc(v.teaser); if (!teaserTracked) { teaserTracked = true; track('play_video', { video_type: 'teaser' }) } } }, [play, src, v.teaser])
  useEffect(() => {
    const el = ref.current; if (!el || !src) return
    if (play) el.play().catch(() => null); else el.pause()
  }, [play, src])
  const out = phase === 'out'
  return (
    <div className={cn('bb-slide relative -mx-5 -my-7 overflow-hidden sm:-mx-10 sm:-my-9', out ? 'bb-wipe-out' : 'bb-wipe-in')} aria-hidden={out}>
      <video ref={ref} src={src} poster={v.poster} muted loop playsInline preload="none" aria-hidden className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(4_10_40/.88)_0%,rgb(4_10_40/.55)_48%,rgb(4_10_40/.05)_100%)]" aria-hidden />
      <div className="relative flex h-full flex-col justify-center gap-2 px-5 py-4 sm:gap-3 sm:px-10">
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#F26B1D]/70 bg-[#080F30]/80 px-3 py-1 font-display text-[11px] font-extrabold tracking-[.12em] text-[#F26B1D] sm:text-xs">
          <span className="relative flex size-2" aria-hidden><span className="absolute inline-flex size-full animate-ping rounded-full bg-[#F26B1D] opacity-70 motion-reduce:animate-none" /><span className="relative inline-flex size-2 rounded-full bg-[#F85A00]" /></span>{v.badge}
        </span>
        <h2 className="font-display text-[clamp(2.4rem,8vw,6rem)] font-black uppercase leading-[.9] text-white">{v.title}</h2>
        <p className="max-w-xl text-[13px] leading-snug text-[#D6E1F7] sm:text-base">{v.line}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 sm:mt-2">
          <button type="button" onClick={onFilm} tabIndex={out ? -1 : undefined} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#C24400] px-4 text-sm font-bold text-white hover:bg-[#A83B00] sm:min-h-10"><Play className="size-4 fill-current" aria-hidden />{v.filmLabel}</button>
          <a href={v.url} target="_blank" rel="noopener" onClick={() => track('click_one_2027', { placement: 'billboard' })} tabIndex={out ? -1 : undefined} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/40 px-4 text-sm font-bold text-white hover:bg-white/10 sm:min-h-10">{v.siteLabel}<ArrowUpRight className="size-4" aria-hidden /><span className="sr-only"> (nouvel onglet)</span></a>
        </div>
      </div>
      <button type="button" onClick={onFilm} tabIndex={out ? -1 : undefined} aria-label={`Regarder le film avec le son : ${v.filmLabel}`} className="absolute bottom-3 right-3 flex size-11 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65"><Volume2 className="size-5" aria-hidden /></button>
    </div>
  )
}

export function Billboard({ slides: content, leagueName, seasonLabel, logoUrl, poster, video, layout }: { layout?: { key: string; enabled: boolean }[]; slides: BillboardSlide[]; leagueName: string; seasonLabel: string; logoUrl?: string; poster?: BillboardPoster | null; video?: BillboardVideo | null }) {
  const reduced = useReducedMotion()
  const logo = logoUrl || MBL_LOGO
  // le logo MBL ouvre chaque tour du billboard
  // 1 : logo de la ligue · 2 : affiche de la saison (remplaçable dans l'admin) · puis les panneaux de données
  type Special = { key: 'brand'; brand: true; eyebrow: string } | { key: 'poster'; poster: BillboardPoster; eyebrow: string } | { key: 'video'; video: BillboardVideo; eyebrow: string }
  const all: (BillboardSlide | Special)[] = [{ key: 'brand', brand: true, eyebrow: leagueName }, ...(video ? [{ key: 'video' as const, video, eyebrow: `${video.title} — vidéo` }] : []), ...(poster ? [{ key: 'poster' as const, poster, eyebrow: 'Affiche de la saison' }] : []), ...content]
  const slides: (BillboardSlide | Special)[] = layout
    ? layout.filter((x) => x.enabled).map((x) => all.find((s) => s.key === x.key)).filter((s): s is BillboardSlide | Special => !!s)
    : all
  if (!slides.length) slides.push(all[0])
  const n = slides.length
  const [cur, setCur] = useState(0)
  const [prev, setPrev] = useState<number | null>(null)
  const [tk, setTk] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hover, setHover] = useState(false)
  const [hidden, setHidden] = useState(false)
  const idx = n ? cur % n : 0
  const curRef = useRef(idx)
  curRef.current = idx
  const go = useCallback((to: number) => {
    const from = curRef.current, next = ((to % n) + n) % n
    if (!n || from === next) return
    setPrev(reduced ? null : from)
    setCur(next)
    setTk((t) => t + 1)
  }, [n, reduced])
  useEffect(() => { if (prev === null) return; const t = setTimeout(() => setPrev(null), TRANSITION); return () => clearTimeout(t) }, [tk, prev])
  useEffect(() => {
    const on = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  const [film, setFilm] = useState(false)
  // billboard à l'écran ? (la vidéo s'arrête quand on fait défiler la page plus bas)
  const secRef = useRef<HTMLElement>(null)
  const [onScreen, setOnScreen] = useState(true)
  useEffect(() => {
    const el = secRef.current; if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting && e.intersectionRatio > 0.25), { threshold: [0, 0.25, 0.5] })
    io.observe(el); return () => io.disconnect()
  }, [])
  const closeFilm = useCallback(() => setFilm(false), [])
  const stopped = paused || hover || hidden || reduced || film || n < 2
  const isBrand = 'brand' in slides[idx]
  const isVideo = 'video' in slides[idx]
  const duration = isBrand ? BRAND_DURATION : isVideo ? VIDEO_DURATION : 'poster' in slides[idx] ? POSTER_DURATION : DURATION
  const autoVideo = !reduced && !paused && !hidden && !film && onScreen && !saveData()
  useEffect(() => {
    if (stopped) return
    const t = setTimeout(() => go(idx + 1), duration)
    return () => clearTimeout(t)
  }, [idx, stopped, duration, go, tk])

  const render = (k: number, phase: 'in' | 'out') => {
    const s = slides[k]
    return 'brand' in s
      ? <BrandView key={`${s.key}-${phase}-${tk}`} logo={logo} leagueName={leagueName} seasonLabel={seasonLabel} phase={phase} still={phase === 'in' && tk === 0 && prev === null} />
      : 'poster' in s ? <PosterView key={`${s.key}-${phase}-${tk}`} poster={s.poster} phase={phase} />
      : 'video' in s ? <VideoView key={`${s.key}-${phase}`} v={s.video} phase={phase} play={phase === 'in' && autoVideo} onFilm={() => { setFilm(true); track('play_video', { video_type: 'film' }) }} />
      : <SlideView key={`${s.key}-${phase}-${tk}`} s={s} phase={phase} />
  }

  return (
    <section ref={secRef} aria-roledescription="carrousel" aria-label="Billboard de la ligue" className="relative"
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
      <div className="bb-stadium relative overflow-hidden rounded-[22px] border border-sky/20">
        {/* décor : projecteurs, gradins, pelouse */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="bb-beam bb-beam-l" /><div className="bb-beam bb-beam-r" />
          <div className="bb-pitch" />
          {prev !== null && <div key={`flash-${tk}`} className="bb-flash" />}
        </div>

        {/* rail haut */}
        <div className="relative z-10 flex items-center gap-3 border-b border-white/10 bg-night-950/60 px-4 py-2.5 sm:px-6">
          <img src={logo} alt="" className="h-9 w-auto sm:h-10" />
          <div className="min-w-0 leading-tight">
            <div className="truncate font-display text-[clamp(15px,4.6vw,24px)] font-black uppercase text-white">{leagueName}</div>
            <div className="text-xs font-semibold capitalize text-sky-soft">{seasonLabel}</div>
          </div>
          <OrganizedBy size="sm" className="ml-auto hidden md:inline-flex" />
        </div>
        {/* accroche sous le titre : français puis arabe, une ligne chacune */}
        <div className="relative z-10 border-b border-white/10 bg-night-950/40 px-4 py-2 sm:px-6"><Tagline className="mx-auto max-w-3xl" /></div>

        {/* panneau : largeur FIXÉE à 100 % — sinon, sur un écran peu haut (portable 1366 × 768), la hauteur maximale
            est reportée sur la largeur par le rapport 16:9 et le panneau se tasse à gauche (tiers droit vide) */}
        <div className="bb-panel relative z-10 grid h-[320px] w-full grid-rows-[minmax(0,1fr)] px-5 py-7 sm:aspect-[16/9] sm:h-auto sm:max-h-[calc(100svh-9rem)] sm:min-h-[340px] sm:px-10 sm:py-9" aria-live={hover || paused ? 'polite' : 'off'}>
          {prev !== null && render(prev, 'out')}
          {n > 0 && render(idx, 'in')}
          {prev !== null && (
            <div key={`ball-${tk}`} className="bb-ball-track" aria-hidden>
              <div className="bb-ball"><span className="bb-trail" /><Ball className="bb-ball-spin size-full" /></div>
            </div>
          )}
        </div>

        {/* rail bas : navigation, progression, pause */}
        <div className="relative z-10 flex flex-wrap items-center gap-3 border-t border-white/10 bg-night-950/60 px-4 py-3 sm:px-6">
          <div className="-my-2 flex items-center gap-0.5">
            <button onClick={() => go(idx - 1)} className="cursor-pointer rounded-md p-2.5 text-white/60 hover:text-white" aria-label="Panneau précédent"><ChevronLeft className="size-4" /></button>
            {/* téléphone : compteur (12 points ne tiennent pas sur la largeur) ; ordinateur et tablette : points */}
            <span className="num min-w-12 text-center text-sm text-white/70 sm:hidden" aria-live="off">{idx + 1} / {n}</span>
            <div className="hidden items-center sm:flex" role="tablist" aria-label="Panneaux">
              {slides.map((x, k) => (
                <button key={x.key} role="tab" aria-selected={k === idx} aria-label={'brand' in x ? 'Logo de la ligue' : x.eyebrow} onClick={() => go(k)}
                  className="group/dot flex h-11 min-w-6 cursor-pointer items-center justify-center px-1">
                  <span className={cn('relative block h-2 overflow-hidden rounded-full bg-white/15 transition-all', k === idx ? 'w-10' : 'w-2 group-hover/dot:bg-white/40')}>
                    {k === idx && <span key={tk} className="absolute inset-0 origin-left rounded-full bg-neon" style={{ animation: stopped ? 'none' : `board-progress ${duration}ms linear forwards`, transform: stopped ? 'scaleX(1)' : undefined }} />}
                  </span>
                </button>
              ))}
            </div>
            <button onClick={() => go(idx + 1)} className="cursor-pointer rounded-md p-2.5 text-white/60 hover:text-white" aria-label="Panneau suivant"><ChevronRight className="size-4" /></button>
            {n > 1 && !reduced && (
              <button onClick={() => setPaused((p) => !p)} className="cursor-pointer rounded-md p-2.5 text-white/60 hover:text-white" aria-label={paused ? 'Reprendre le défilement' : 'Mettre en pause'} aria-pressed={paused}>
                {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
              </button>
            )}
          </div>
          <div className="ml-auto flex gap-2">
            <Button asChild size="sm"><Link to="/matchs"><CalendarDays />Calendrier</Link></Button>
            <Button asChild size="sm" variant="outline"><Link to="/classement"><ListOrdered />Classement</Link></Button>
          </div>
        </div>
      </div>
      <OrganizedBy size="sm" className="mt-3 md:hidden" />
      {film && video && <FilmModal v={video} onClose={closeFilm} />}
    </section>
  )
}
