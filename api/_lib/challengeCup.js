// Challenge Cup 2027 : packs, calcul du total estimé et contrôle du formulaire.
// SOURCE UNIQUE utilisée par la page publique (affichage en direct), l'admin et le SERVEUR (qui recalcule toujours :
// ni le prix ni le total envoyés par le navigateur ne sont repris). Les montants viennent des réglages de l'admin
// (Settings.challenge_cup, publics) ; les valeurs ci-dessous ne servent que tant que rien n'a été réglé.
export const PACK_IDS = ['competition', 'club', 'pro', 'sponsor']
export const DEFAULT_CUP = {
  prices: { competition: 9800, club: 14800, pro: 20900, sponsor: 50000 },
  insurance: 150, discount: 5,
  places_reserved: 24, places_total: 32, places_auto: false, places_confirmed: 0,
  closed: false, card_hidden: false,
}
export const EVENT_LABEL = 'Challenge Cup 2027'
export const EVENT_DATE = '29 mars 2027'
export const SOURCES = ['carte', 'menu', 'direct']
export const STATUSES = ['new', 'confirmed', 'quote', 'to_contact', 'lost']
export const LOST_REASONS = ['price', 'date', 'no_answer', 'other']
export const PACK_NAMES = { competition: 'CC Compétition', club: 'CC Club', pro: 'CC Pro', sponsor: 'Sponsor Officiel' }

const num = (v, d, max = 1e7) => (v !== '' && v != null && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= max ? Number(v) : d)
/** Réglages complets (valeurs manquantes ou invalides remplacées par les valeurs de départ) */
export function cupConfig(saved) {
  const s = saved && typeof saved === 'object' ? saved : {}
  return {
    prices: Object.fromEntries(PACK_IDS.map((k) => [k, num(s.prices?.[k], DEFAULT_CUP.prices[k])])),
    insurance: num(s.insurance, DEFAULT_CUP.insurance), discount: num(s.discount, DEFAULT_CUP.discount, 100),
    places_reserved: num(s.places_reserved, DEFAULT_CUP.places_reserved, 999), places_total: num(s.places_total, DEFAULT_CUP.places_total, 999),
    places_auto: s.places_auto === true, places_confirmed: num(s.places_confirmed, 0, 9999),
    closed: s.closed === true, card_hidden: s.card_hidden === true,
  }
}
/** Places affichées au public : valeur saisie par l'admin, ou équipes confirmées si l'option est activée */
export const publicPlaces = (cfg) => ({ taken: Math.min(cfg.places_auto ? cfg.places_confirmed : cfg.places_reserved, cfg.places_total), total: cfg.places_total })

/** Total estimé HT : 1re équipe au prix du pack, puis remise sur chaque équipe à partir de la 2e ; assurance à part. */
export function estimate(cfg, pack, teams, players) {
  const unit = cfg.prices[pack] ?? 0
  const n = Math.max(1, Math.floor(Number(teams) || 1)), p = Math.max(0, Math.floor(Number(players) || 0))
  const discount = Math.round(unit * (n - 1) * cfg.discount) / 100
  const packs = unit * n - discount
  const insurance = cfg.insurance * p
  return { unit, teams: n, players: p, discount_rate: cfg.discount, discount, packs, insurance_rate: cfg.insurance, insurance, total: packs + insurance }
}

/** Téléphone marocain (06…, 07…, 05…, +212…, 00212…) → « +2126XXXXXXXX », ou null */
export function normalizePhone(raw) {
  const s = String(raw ?? '').replace(/[\s.\-()/]/g, '')
  const m = /^(?:(?:\+|00)212(?:0)?|0)([5-7]\d{8})$/.exec(s)
  return m ? `+212${m[1]}` : null
}
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}$/
const txt = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ').trim().slice(0, n) // eslint-disable-line no-control-regex
const int = (v) => (v === '' || v == null ? null : /^\d{1,4}$/.test(String(v).trim()) ? Number(v) : NaN)

/** Contrôle du formulaire (mêmes règles dans la page et sur le serveur) → { value } ou { errors: { champ: message } } */
export function validateRegistration(b) {
  const errors = {}
  const value = {
    name: txt(b?.name, 100), company: txt(b?.company, 120), position: txt(b?.position, 100), email: txt(b?.email, 160).toLowerCase(),
    phone: normalizePhone(b?.phone), pack: String(b?.pack ?? ''), teams: int(b?.teams ?? 1) ?? 1, players: int(b?.players), message: txt(b?.message, 2000),
    source: SOURCES.includes(b?.source) ? b.source : 'direct',
  }
  if (value.name.length < 2) errors.name = 'Indiquez votre nom et prénom.'
  if (value.company.length < 2) errors.company = 'Indiquez le nom de votre entreprise.'
  if (!EMAIL.test(value.email)) errors.email = 'Adresse e-mail incomplète (exemple : nom@entreprise.ma).'
  if (!value.phone) errors.phone = 'Numéro marocain attendu : 06…, 07… ou +212….'
  if (!PACK_IDS.includes(value.pack)) errors.pack = 'Choisissez un pack.'
  if (!(value.teams >= 1 && value.teams <= 20)) errors.teams = 'Entre 1 et 20 équipes.'
  if (value.players != null && !(value.players >= 0 && value.players <= 500)) errors.players = 'Entre 0 et 500 joueurs.'
  if (b?.consent !== true) errors.consent = 'Cochez cette case pour envoyer votre inscription.'
  return Object.keys(errors).length ? { errors } : { value }
}
