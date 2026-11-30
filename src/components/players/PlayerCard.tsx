// Carte joueur à collectionner façon « Ultimate Team » : photo détourée en grand posée sur la carte,
// note (XP ou IPG), rôle, logo du club, nom et stats principales. La couleur suit le badge d'ancienneté
// du club (Platinum nacré · Gold · Silver) ; en haut à droite, jusqu'à 3 badges de performance, du plus
// rare au plus courant. Verso blanc, retournement 3D au clic (ou Entrée / Espace).
import { useBakedPhoto } from '@/hooks/useBakedPhoto'
import { InfoTip } from '@/components/league/InfoTip'
import type { GlossaryId } from '@/lib/glossary'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { RotateCw } from 'lucide-react'
import type { Position, Team } from '@/types/entities'
import { TeamLogo } from '@/components/league/Identity'
import { cn } from '@/lib/utils'
import { RankDelta } from '@/components/league/Bits'
import { BadgeEmblem } from '@/components/badges/BadgeEmblem'
import { useBadgeMeta, useSortByRarity } from '@/hooks/useBadgeMeta'
import { RARITY_LABEL } from '@/lib/badgeCatalog'
import type { BadgeState } from '@/lib/badges'
import { SENIORITY_STYLE, type SeniorityTier } from '@/lib/seniority'
import { TierRibbon, TierSurface } from '@/components/cards/TierSurface'
import { useCardShine } from '@/hooks/useCardShine'

export interface CardStat { label: string; value: ReactNode; hint?: string; /** bouton « i » relié au glossaire */ tip?: GlossaryId }

export interface PlayerCardProps {
  firstName: string
  lastName: string
  /** 6 contre 6 : seul le rôle de gardien est affiché (pas de postes) */
  position?: Position
  captain?: boolean
  team?: Team | null
  /** nom d'équipe affiché quand l'équipe n'existe pas dans la base (ex. classement IPG) */
  teamName?: string
  /** photo originale : secours recadré si pas de version détourée (ou choix « photo originale » dans l'admin) */
  photoUrl?: string
  /** photo détourée (PNG transparent) : affichée en grand, posée sur la carte */
  cutoutUrl?: string
  /** indice de performance (IPG), affiché en pastille s'il existe */
  /** IPG : nombre, ou « – » tant qu'il n'est pas calculé */
  ipg?: number | string
  rating: ReactNode
  ratingLabel: string
  rank?: number
  delta?: number | null
  badge?: ReactNode
  /** joueur dans sa 1re saison MBL : mention « RECRUE » en haut de la carte, à côté du niveau */
  rookie?: boolean
  front: CardStat[]
  backTitle: string
  back: CardStat[]
  backNote?: ReactNode
  href?: string
  /** couleur de la carte = ancienneté du club (Platinum / Gold / Silver) ; Silver par défaut */
  tier?: SeniorityTier | null
  /** badges débloqués, du plus rare au plus courant */
  medals?: BadgeState[]
  badgeTotal?: number
  className?: string
  /** recto seul, sans retournement (export PNG) */
  faceOnly?: boolean
}


export const medalTip = (b: BadgeState, rarity?: string) => `${b.def.name}${rarity ? ` · ${rarity}` : ''} — ${b.def.description}`
function MiniMedal({ b, big }: { b: BadgeState; big?: boolean }) {
  const meta = useBadgeMeta()(b.def.id)
  const tip = medalTip(b, RARITY_LABEL[meta.rarity])
  return (
    <span className={cn('relative inline-block shrink-0 drop-shadow-[0_2px_3px_rgb(0_0_0/.4)]', big ? 'w-[2.7em]' : 'w-[2.1em]')} title={tip}>
      <BadgeEmblem fluid simple pictogram={meta.pictogram} rarity={meta.rarity} title={tip} />
    </span>
  )
}

/**
 * Photo de la carte (style Ultimate Team) :
 *  - version détourée en GRAND (~60 % de la hauteur de la carte), posée sur le fond, tête qui mord sur le
 *    bandeau du haut, ombre portée sous le joueur ;
 *  - sinon photo originale recadrée proprement dans une fenêtre arrondie (secours) ;
 *  - sinon silhouette aux couleurs du club.
 */
/**
 * Photo du joueur dans la carte. Cadre fixe (dimensions réservées : rien ne saute au chargement), silhouette pendant
 * le chargement puis fondu d'apparition, image préparée dans un canvas (fondu + ombre dessinés dedans, voir
 * useBakedPhoto) : même rendu sur iPhone, Android, ordinateur et dans le PNG téléchargé.
 * Ordre des couches : la photo reste SOUS la note, l'IPG, les badges, le nom et les stats (z-0 contre z-10).
 */
const SSR = !!(globalThis as { __mblSsr?: boolean }).__mblSsr
function CardPhoto({ cutout, photo, initials, color }: { cutout?: string; photo?: string; initials: string; color: string }) {
  const cut = useBakedPhoto(cutout, 'cutout')
  const arch = useBakedPhoto(cut.status === 'error' ? photo : undefined, 'arch')
  const shown = cut.status === 'ready' ? cut : arch.status === 'ready' ? arch : null
  const loading = (cutout && cut.status === 'loading') || (cut.status === 'error' && photo && arch.status === 'loading')
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden data-photo-state={loading ? 'loading' : shown ? 'ready' : 'none'} data-photo-src={cutout || photo || undefined}>
      {/* silhouette : affichée sans photo, et pendant le chargement */}
      <div className={cn('absolute bottom-0 right-[2%] flex h-[80%] w-[60%] items-end justify-center transition-opacity duration-300', shown || (SSR && cutout) ? 'opacity-0' : loading ? 'opacity-40' : 'opacity-100')}>
        <svg viewBox="0 0 100 110" className="h-full w-full" style={{ color }}>
          <defs><linearGradient id="sil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".75" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
          <circle cx="50" cy="34" r="19" fill="url(#sil)" /><path d="M10 110c2-30 18-46 40-46s38 16 40 46z" fill="url(#sil)" />
        </svg>
        {!loading && !SSR && <span className="absolute top-[22%] font-display text-[2.4em] font-black text-white/85">{initials}</span>}
      </div>
      {/* page pré-affichée par le serveur : photo d'origine affichée tout de suite, avec le même fondu et la même ombre
          (en CSS), remplacée par la version préparée dès que le site a démarré */}
      {SSR && cutout && <img src={cutout} alt="" draggable={false} fetchPriority="high" className="absolute bottom-0 right-[-6%] h-[100%] w-[78%] origin-bottom scale-[.9615] object-contain object-bottom" style={{ WebkitMaskImage: 'linear-gradient(#000 82%, transparent)', maskImage: 'linear-gradient(#000 82%, transparent)', filter: 'drop-shadow(0 4px 6px rgba(0,0,0,.45))' }} />}
      {shown && (shown === cut
        // détouré : même cadre pour tous (le détourage normalise déjà le buste à la même hauteur)
        ? <img src={shown.src} alt="" draggable={false} data-bake-original={cutout} data-bake-kind="cutout" className="card-photo-in absolute bottom-0 right-[-6%] h-[100%] w-[78%] object-contain object-bottom" />
        // photo simple : arche, tête en haut
        : <img src={shown.src} alt="" draggable={false} data-bake-original={photo} data-bake-kind="arch" className="card-photo-in absolute bottom-0 right-[5%] h-[90%] w-[60%] object-cover" />)}
    </div>
  )
}

export function PlayerCard(p: PlayerCardProps) {
  const [flipped, setFlipped] = useState(false)
  const toggle = () => setFlipped((f) => !f)
  const shine = useCardShine<HTMLDivElement>()
  if (p.faceOnly) return <div className={cn('pcard aspect-[63/92] w-full', p.className)}><div className="pcard-inner text-[clamp(8.5px,4.6cqw,40px)]"><CardFront p={p} /></div></div>
  return (
    <div
      className={cn('pcard group aspect-[63/92] w-full cursor-pointer select-none outline-none', p.className)}
      data-flipped={flipped}
      {...shine}
      role="button"
      tabIndex={0}
      aria-pressed={flipped}
      aria-label={`${p.firstName} ${p.lastName} — ${flipped ? 'afficher le recto' : 'retourner la carte'}`}
      onClick={toggle}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle() } }}
    >
      <div className="pcard-inner text-[clamp(8.5px,4.6cqw,13px)]">
        <CardFront p={p} />
        <CardBack p={p} hidden={!flipped} />
      </div>
    </div>
  )
}

/** équipe du joueur (ou équipe minimale à partir du nom, logo généré aux initiales) pour la tuile TeamLogo */
function cardTeam(p: PlayerCardProps): Team | undefined {
  if (p.team) return p.team
  if (!p.teamName) return undefined
  return { id: '', name: p.teamName, short_name: p.teamName.replace(/[^A-Za-zÀ-ÿ ]/g, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase(), primary_color: '#6CB4CC', secondary_color: '#0B2E73' } as Team
}

function CardFront({ p }: { p: PlayerCardProps }) {
  const sortByRarity = useSortByRarity()
  const tier = p.tier ?? 'silver'
  const st = SENIORITY_STYLE[tier]
  const medals = sortByRarity(p.medals ?? []).slice(0, 3)
  const color = p.team?.primary_color ?? '#0B2E73'
  const ct = cardTeam(p)
  const teamLabel = p.team?.name ?? p.teamName ?? ''
  return (
    <TierSurface tier={tier} className="group-focus-visible:outline-2 group-focus-visible:outline-neon">
        <TierRibbon tier={tier} extra={p.rank != null && <span className="ml-[.2em] rounded-full px-[.5em] py-[.12em] tracking-normal" style={{ background: st.bar, color: st.barText }}>N°{p.rank}</span>}
          aside={p.rookie && <span className="rounded-full bg-[#0A8F4A] px-[.75em] py-[.3em] text-[.7em] font-black uppercase leading-none tracking-[.14em] text-white shadow-[0_0_0_1.5px_rgb(255_255_255/.85),0_1px_3px_rgb(0_0_0/.3)]">Recrue</span>} />
        {/* zone photo : le joueur détouré est posé sur le fond de la carte */}
        <div className="relative h-[61%] shrink-0">
          <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(58% 52% at 60% 60%, ${color}44, transparent 70%)` }} />
          <div className="pointer-events-none absolute right-[-6%] top-[14%] font-display text-[9em] font-black leading-none opacity-[.08]" aria-hidden>{(p.lastName[0] ?? '').toUpperCase()}</div>
          <CardPhoto cutout={p.cutoutUrl} photo={p.photoUrl} initials={(p.firstName.replace('.', '')[0] ?? '') + (p.lastName[0] ?? '')} color={color} />
          {/* colonne gauche : note, rôle, club, IPG */}
          <div className="absolute left-[7%] top-[13%] z-10 flex flex-col items-center leading-none">
            <div className={cn('font-display font-black leading-[.85]', String(p.rating).length > 3 ? 'text-[2.7em]' : 'text-[3.6em]')} style={{ textShadow: st.textShadow }}>{p.rating}</div>
            <div className="mt-[.25em] text-[.85em] font-extrabold tracking-wider" style={{ color: st.fgSoft }}>{p.ratingLabel}</div>
            {(p.position === 'GK' || p.captain) && <div className="mt-[.35em] font-display text-[1.35em] font-extrabold leading-none" title={[p.position === 'GK' && 'Gardien', p.captain && 'Capitaine'].filter(Boolean).join(' · ')}>{[p.position === 'GK' && 'GB', p.captain && 'C'].filter(Boolean).join(' · ')}</div>}
            <div className="my-[.45em] h-[2px] w-[2.2em] rounded-full bg-[#F05A22]" />
            {p.ipg != null && <div className="mt-[.45em] rounded-md px-[.4em] py-[.15em] text-center font-display text-[.95em] font-black leading-none" style={{ background: st.chip, color: st.chipText }} title={typeof p.ipg === 'number' ? 'Indice de performance globale' : 'Indice calculé après le premier match'}>{typeof p.ipg === 'number' ? Math.round(p.ipg) : p.ipg}<span className="block text-[.6em] font-extrabold tracking-wider">IPG</span></div>}
          </div>
          {/* coin haut droit : 3 meilleurs badges de performance (plus rare d'abord) */}
          {medals.length > 0 && (
            <div className="absolute right-[5.5%] top-[11%] z-10 flex flex-col items-center gap-[.25em]" aria-label={`Meilleurs badges : ${medals.map((b) => b.def.name).join(', ')}`}>
              {medals.map((b) => <MiniMedal key={b.def.id} b={b} big />)}
            </div>
          )}
        </div>
        <div className="relative z-10 -mt-[1.5em] px-[6%] text-center">
          <div className="truncate text-[.9em] font-bold" style={{ color: st.fgSoft }}>{p.firstName}</div>
          <div className="truncate font-display text-[2.15em] font-black uppercase leading-[.92]" style={{ textShadow: st.textShadow }}>{p.lastName}</div>
          <div className="mt-[.15em] flex justify-center text-[.9em] font-semibold" style={{ color: st.fgSoft }}>
            {/* nom de l'équipe centré ; la progression au classement est posée à droite sans décaler le nom */}
            <span className="relative min-w-0 max-w-[80%]"><span className="block truncate">{teamLabel}</span>{p.delta !== undefined && <span className="absolute left-full top-1/2 ml-1.5 -translate-y-1/2"><RankDelta delta={p.delta} /></span>}</span>
          </div>
        </div>
        {/* BANDEAU du logo de l'équipe (variante dédiée aux cartes) : ~76 % de la largeur, ~8,5 % de la hauteur de la
            carte (rapport 6,1 : 1, proportionnel à la carte), sous le nom de l'équipe, juste au-dessus des stats ;
            logo principal complet. Même rendu à l'écran et dans le PNG téléchargé (même composant). */}
        {ct && (
          <div className="relative z-10 flex min-h-[1.4em] flex-1 items-center justify-center py-[.3em]">
            {/* mini-cartes : le bandeau se tasse en hauteur (max-h-full) plutôt que de monter sur le nom */}
            <div className="aspect-[6.1/1] max-h-full w-[76%] shrink-0" data-card-banner><TeamLogo team={ct} variant="banner" /></div>
          </div>
        )}
        <div className="relative mt-auto grid grid-cols-4 divide-x divide-white/15 border-t-[.22em] border-[#F05A22]" style={{ background: st.bar, color: st.barText }}>
          {p.front.slice(0, 4).map((s) => (
            <div key={s.label} className="py-[.6em] text-center" title={s.hint}>
              <div className="font-display text-[1.85em] font-extrabold leading-none">{s.value}</div>
              <div className="mt-[.15em] text-[.75em] font-bold" style={{ color: st.barLabel }}>{s.label}</div>
            </div>
          ))}
        </div>
        {!p.faceOnly && <RotateCw className="absolute right-[5%] top-[2.6%] size-[1.1em] opacity-40 transition group-hover:opacity-80" aria-hidden />}
    </TierSurface>
  )
}

function CardBack({ p, hidden }: { p: PlayerCardProps; hidden?: boolean }) {
  const st = SENIORITY_STYLE[p.tier ?? 'silver']
  const medals = p.medals ?? []
  const ct = cardTeam(p)
  const teamLabel = p.team?.name ?? p.teamName ?? ''
  return (
    // verso caché : ni lu ni atteignable au clavier tant que la carte n'est pas retournée
    <div className="pcard-face pcard-back pcard-shape overflow-hidden rounded-b-2xl" style={{ background: st.frame, padding: 3 }} aria-hidden={hidden || undefined} inert={hidden || undefined}>
      <div className="pcard-shape flex h-full flex-col rounded-b-[13px] bg-white px-[8%] pb-[6%] pt-[12%] text-ink">
        <div className="flex items-center gap-[.6em]">
          {ct && <div className="relative size-[2.8em] shrink-0"><TeamLogo team={ct} fluid /></div>}
          <div className="min-w-0">
            <div className="truncate font-display text-[1.8em] font-black uppercase leading-none">{p.lastName}</div>
            <div className="truncate text-[.95em] text-ink/70">{p.firstName} · {teamLabel}</div>
          </div>
        </div>
        <div className="mt-[.8em] flex items-end justify-between gap-2 border-b-2 border-[#F05A22] pb-[.4em]">
          <span className="min-w-0 text-[.95em] font-bold leading-tight text-ink/70">{p.backTitle}</span>
          <span className="shrink-0 font-display text-[2.2em] font-black leading-none text-mbl">{p.rating}<span className="ml-0.5 text-[.4em] text-ink/75">{p.ratingLabel}</span></span>
        </div>
        <dl className="mt-[.2em] min-h-0 flex-1 divide-y divide-ink/10 overflow-hidden">
          {p.back.map((s) => (
            <div key={s.label} className="flex items-center justify-between gap-2 py-[.32em] text-[.98em] leading-tight" title={s.hint}>
              <dt className="flex min-w-0 items-center gap-[.35em] text-ink/70"><span className="truncate">{s.label}</span>{s.tip && !p.faceOnly && <InfoTip id={s.tip} label={s.label} />}</dt>
              <dd className="shrink-0 font-display text-[1.35em] font-extrabold leading-none">{s.value}</dd>
            </div>
          ))}
        </dl>
        {medals.length > 0 && (
          <div className="mt-[.4em] flex flex-wrap items-center gap-[.2em]" aria-label="Badges débloqués">
            {medals.slice(0, 8).map((b) => <MiniMedal key={b.def.id} b={b} />)}
            <span className="ml-auto text-[.9em] font-bold text-ink/70">{medals.length}{p.badgeTotal ? ` / ${p.badgeTotal}` : ''} badges</span>
          </div>
        )}
        {p.backNote && <p className="mt-[.3em] text-[.85em] leading-snug text-ink/70">{p.backNote}</p>}
        {p.href && (
          <Link to={p.href} onClick={(e) => e.stopPropagation()} className="mt-[.6em] flex min-h-6 items-center justify-center rounded-lg bg-[#0B2E73] py-[.65em] text-center text-[1em] font-bold text-white transition hover:bg-neon">
            Voir la fiche
          </Link>
        )}
      </div>
    </div>
  )
}
