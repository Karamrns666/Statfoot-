// Copies allégées des images (WebP / AVIF, à la bonne taille) produites à la volée par Vercel (/_vercel/image) à partir
// des ORIGINAUX, qui ne sont jamais modifiés : le stockage garde les fichiers d'origine, les PNG téléchargés aussi.
// Hors du site en ligne (développement, tests), l'original est servi tel quel.
export const IMG_SIZES = [96, 192, 320, 480, 768, 1080] as const
const onVercel = () => typeof location !== 'undefined' && /(^|\.)ardentia-foot\.com$/.test(location.hostname)
const optimizable = (url?: string) => !!url && (/^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//.test(url) || /^\/(?!_vercel)[^?]+\.(png|jpe?g|webp)$/i.test(url))

/** URL d'une copie de largeur `w` (arrondie à la taille prévue au-dessus), ou l'original */
export function sized(url: string | undefined, w: number, q: 75 | 85 = 75): string | undefined {
  if (!url || !onVercel() || !optimizable(url)) return url
  const size = IMG_SIZES.find((s) => s >= w) ?? IMG_SIZES[IMG_SIZES.length - 1]
  return `/_vercel/image?url=${encodeURIComponent(url)}&w=${size}&q=${q}`
}
/** srcset complet (pour <img sizes>) */
export function srcSet(url: string | undefined, max = 1080): string | undefined {
  if (!url || !onVercel() || !optimizable(url)) return undefined
  return IMG_SIZES.filter((s) => s <= max).map((s) => `${sized(url, s)} ${s}w`).join(', ')
}
/** URL d'origine d'une copie allégée (export PNG : toujours l'original) */
export function originalOf(url: string): string {
  if (!url.includes('/_vercel/image?')) return url
  try { return new URL(url, location.origin).searchParams.get('url') ?? url } catch { return url }
}
