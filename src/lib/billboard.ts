// Panneaux du billboard de l'accueil : liste, ordre par défaut et réglage admin (ordre + activation).
export const BILLBOARD_SLIDES: { key: string; label: string; help?: string }[] = [
  { key: 'brand', label: 'Logo MBL et nom de la ligue' },
  { key: 'video', label: 'Vidéo ONE 2027', help: 'affiche, teaser muet quand la slide est visible, film au clic' },
  { key: 'poster', label: 'Affiche de la saison' },
  { key: 'intro', label: 'Présentation de la saison' },
  { key: 'xp', label: 'Meilleur joueur (XP)', help: 'dès qu’un match est joué' },
  { key: 'scorer', label: 'Meilleur buteur', help: 'dès le premier but' },
  { key: 'assist', label: 'Meilleur passeur', help: 'dès la première passe décisive' },
  { key: 'keeper', label: 'Meilleur gardien', help: 'dès le premier arrêt' },
  { key: 'attack', label: 'Meilleure attaque', help: 'dès le premier but' },
  { key: 'defense', label: 'Meilleure défense', help: 'dès qu’un match est joué' },
  { key: 'motm', label: 'Homme du dernier match', help: 'dès qu’un homme du match est désigné' },
]
export type BillboardLayout = { key: string; enabled: boolean }[]

/** Réglage enregistré complété avec les panneaux ajoutés depuis (activés, à leur place par défaut) */
export function billboardLayout(saved?: BillboardLayout | null): BillboardLayout {
  const known = new Set(BILLBOARD_SLIDES.map((s) => s.key))
  const out = (saved ?? []).filter((x) => known.has(x.key))
  // panneau ajouté depuis le dernier réglage : inséré juste après le panneau qui le précède par défaut
  BILLBOARD_SLIDES.forEach((s, i) => {
    if (out.some((x) => x.key === s.key)) return
    const before = BILLBOARD_SLIDES.slice(0, i).map((x) => x.key).reverse().find((k) => out.some((x) => x.key === k))
    out.splice(before ? out.findIndex((x) => x.key === before) + 1 : 0, 0, { key: s.key, enabled: true })
  })
  return out
}

/** Slide vidéo ONE 2027 : fichiers fournis avec le site (remplaçables dans l'admin), textes de l'incrustation */
export const ONE_VIDEO_DEFAULT = {
  poster: '/media/one-2027/poster.webp', teaser: '/media/one-2027/teaser-720.mp4', film: '/media/one-2027/film-720.mp4',
  url: 'https://one-entreprises.ma/', badge: 'INSCRIPTIONS OUVERTES', title: 'ONE 2027',
  line: 'Olympiades Nationales des Entreprises · 18 au 20 juin 2027 · Lanoria Club, Mohammedia',
  filmLabel: 'Regarder le film · 1 min 10', siteLabel: 'Visiter le site ONE',
}
/** limites d'envoi dans l'admin */
export const VIDEO_LIMITS = { teaser: 3 * 1024 * 1024, film: 20 * 1024 * 1024, poster: 400 * 1024 }
export function oneVideo(s: { billboard_video_hidden?: boolean; billboard_video_poster?: string; billboard_video_teaser?: string; billboard_video_film?: string }) {
  if (s.billboard_video_hidden) return null
  return { ...ONE_VIDEO_DEFAULT, poster: s.billboard_video_poster || ONE_VIDEO_DEFAULT.poster, teaser: s.billboard_video_teaser || ONE_VIDEO_DEFAULT.teaser, film: s.billboard_video_film || ONE_VIDEO_DEFAULT.film }
}
