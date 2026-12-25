// Mesure d'audience Google Analytics 4 (gtag.js, PAS Google Tag Manager), conforme à la loi 09-08 :
//  • site en ligne uniquement (www.ardentia-foot.com, build de production) ; rien en local ni en prévisualisation ;
//  • Consent Mode v2 : tout est « denied » par défaut ; gtag.js n'est chargé QU'APRÈS « Accepter », et seulement quand
//    le navigateur est inactif (aucun effet sur le premier affichage) ; « Refuser » : rien n'est chargé ni envoyé ;
//  • jamais sur l'administration (/admin…) ni sur la saisie des matchs : script non chargé, et envois coupés si le
//    visiteur y arrive après coup (drapeau officiel ga-disable-<ID>) ;
//  • page_view envoyées à la main à chaque changement de page (send_page_view: false → pas de doublon) ;
//  • aucune donnée personnelle : adresses sans paramètres, IDs internes jamais envoyés, paramètres limités.
const ENV_ID: string = import.meta.env.VITE_GA_MEASUREMENT_ID ?? ''
const PROD_HOST = 'www.ardentia-foot.com'
/** tests automatiques uniquement : identifiant factice posé par le test (le script Google y est intercepté) */
const testId = () => (typeof window !== 'undefined' ? (window as { __mblAnalyticsTest?: string }).__mblAnalyticsTest ?? '' : '')
const gaId = () => testId() || ENV_ID
const KEY = 'statfoot:consentement'
const SIX_MONTHS = 183 * 24 * 3600 * 1000

type Choice = 'granted' | 'denied'
type W = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void } & Record<string, unknown>
const w = () => window as unknown as W

/** jamais mesuré : administration, et lien de vote du conseil (l'adresse contient un jeton secret) */
export const isAdminPath = (p: string) => /^\/(admin|conseil)(\/|$)/.test(p)
/** Mesure possible sur ce site (ID présent, site en ligne) */
export const analyticsAvailable = () => typeof window !== 'undefined' && (!!testId() || (!!ENV_ID && location.hostname === PROD_HOST))

// ---- consentement (mémorisé 6 mois) ----
export function readConsent(): Choice | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { v: Choice; at: number } | null
    return v && Date.now() - v.at < SIX_MONTHS ? v.v : null
  } catch { return null }
}
const listeners = new Set<() => void>()
export const onConsentUi = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
/** « Gérer les cookies » : réaffiche le bandeau */
export const openConsent = () => listeners.forEach((f) => f())

export function setConsent(v: Choice) {
  try { localStorage.setItem(KEY, JSON.stringify({ v, at: Date.now() })) } catch { /* choix gardé pour cette visite */ }
  current = v
  if (!analyticsAvailable()) return
  if (v === 'granted') { gtag('consent', 'update', { analytics_storage: 'granted' }); start() }
  else {
    // refus après un accord : plus rien n'est envoyé (et cookies _ga supprimés)
    if (started) { gtag('consent', 'update', { analytics_storage: 'denied' }); w()[`ga-disable-${gaId()}`] = true }
    for (const c of document.cookie.split(';').map((x) => x.trim().split('=')[0]).filter((n) => /^_ga/.test(n)))
      for (const d of ['', `; domain=.${location.hostname.replace(/^www\./, '')}`]) document.cookie = `${c}=; Max-Age=0; path=/${d}`
  }
}
let current: Choice | null = null

// ---- gtag ----
// gtag.js ne lit que des objets « arguments » (un tableau poussé dans dataLayer est ignoré)
function gtag(..._a: unknown[]) { const x = w(); x.dataLayer = x.dataLayer || []; x.dataLayer.push(arguments) } // eslint-disable-line prefer-rest-params, @typescript-eslint/no-unused-vars
let initialized = false, started = false, pending: string | null = null
const debug = () => { try { if (/[?&]ga_debug=1\b/.test(location.search)) sessionStorage.setItem('statfoot:ga-debug', '1'); return sessionStorage.getItem('statfoot:ga-debug') === '1' } catch { return false } }

/** Au démarrage du site : mode de consentement par défaut (refus), puis chargement si déjà accepté */
export function initAnalytics() {
  if (initialized || !analyticsAvailable()) return
  initialized = true
  const x = w()
  x.dataLayer = x.dataLayer || []
  x.gtag = function () { x.dataLayer!.push(arguments) } // eslint-disable-line prefer-rest-params
  gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' })
  gtag('set', { ads_data_redaction: true, url_passthrough: false, allow_google_signals: false, allow_ad_personalization_signals: false })
  current = readConsent()
  if (current === 'granted') { gtag('consent', 'update', { analytics_storage: 'granted' }); start() }
}

function start() {
  if (started || isAdminPath(location.pathname)) return
  started = true
  const x = w()
  x[`ga-disable-${gaId()}`] = false
  gtag('js', new Date())
  gtag('config', gaId(), { send_page_view: false, anonymize_ip: true, ...(debug() ? { debug_mode: true } : {}) })
  if (pending) { sendPageView(pending); pending = null } else sendPageView(location.pathname)
  // chargement de gtag.js différé : après l'affichage, quand le navigateur est inactif
  const load = () => {
    const s = document.createElement('script')
    s.async = true
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId())}`
    document.head.appendChild(s)
  }
  const idle = () => ((window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500)))(load, { timeout: 5000 })
  if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true })
}

let lastPath = ''
function sendPageView(path: string) {
  if (path === lastPath) return // une seule page_view par page vue
  lastPath = path
  // adresse SANS paramètres ni ancre (une recherche ou un lien de connexion n'est jamais envoyé)
  gtag('event', 'page_view', { page_location: `${location.origin}${path}`, page_path: path, page_title: document.title })
}

/** À chaque changement de page (après la mise à jour du titre) */
export function trackPage(path: string) {
  if (!analyticsAvailable()) return
  const x = w()
  if (isAdminPath(path)) { x[`ga-disable-${gaId()}`] = true; lastPath = path; return }
  if (current !== 'granted') return
  if (!started) { pending = path; start(); return }
  x[`ga-disable-${gaId()}`] = false
  sendPageView(path)
}

/** Événement : seulement des paramètres sans donnée personnelle (noms de compétition, d'équipe, types) */
export function track(name: string, params: Record<string, string | number | undefined> = {}) {
  if (!analyticsAvailable() || current !== 'granted' || !started || isAdminPath(location.pathname)) return
  const clean: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') clean[k] = typeof v === 'string' ? v.slice(0, 100) : v
  gtag('event', name, clean)
}
