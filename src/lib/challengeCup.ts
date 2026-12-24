// Challenge Cup 2027 : textes des packs, coordonnées de la page d'inscription et messages WhatsApp.
// Prix, total et contrôle du formulaire : règles communes au site et au serveur (api/_lib/challengeCup.js).
import { PACK_NAMES, type PackId, type LostReason, type RegistrationStatus, type RegistrationSource, type Estimate } from '../../api/_lib/challengeCup.js'
import { mapsHref, telHref } from '@/config/league'
export * from '../../api/_lib/challengeCup.js'

export const CUP_PATH = '/challenge-cup-2027/inscription'
export const CUP_BROCHURE = '/brochures/challenge-cup-2027.pdf'
export const CUP_LOGO = '/brand/challenge-cup-logo.webp'

/** Coordonnées propres à la page d'inscription et à l'admin Inscriptions (le reste du site garde les siennes) */
export const CUP_CONTACT = {
  phone: '+212 6 60 63 11 27', email: 'contact@ardentia.ma', address: '39, Av. Lalla Yacout, 1er étage, Apt n°1, Casablanca',
}
export const cupTel = telHref(CUP_CONTACT.phone)
export const cupMap = mapsHref(CUP_CONTACT.address)
export const cupWhatsapp = (text?: string) => `https://wa.me/212660631127${text ? `?text=${encodeURIComponent(text)}` : ''}`
export const signupMessage = (company: string, pack: PackId) => `Bonjour, je viens d'inscrire l'équipe ${company} à la Challenge Cup 2027, pack ${PACK_NAMES[pack]}`

export interface Pack { id: PackId; rank: string; name: string; perTeam: boolean; color: string; includes?: string; features: string[] }
/** Couleurs reprises de la brochure */
export const PACKS: Pack[] = [
  { id: 'competition', rank: 'Pack 1', name: PACK_NAMES.competition, perTeam: true, color: '#F7941D', features: [
    'Participation au tournoi et à la cérémonie de clôture', 'Assistance médicale : infirmier et kit de premiers secours', 'Brassard de capitaine et bouteilles d’eau', 'Arbitre professionnel à chaque match', 'Statistiques des équipes et des joueurs', 'Photos et vidéos', 'Visibilité sur les réseaux sociaux'] },
  { id: 'club', rank: 'Pack 2', name: PACK_NAMES.club, perTeam: true, color: '#1DB38C', includes: 'Tout le Pack Compétition, plus :', features: [
    '12 tenues officielles personnalisées aux couleurs de l’entreprise (t-shirt, short, chaussettes, tenue de gardien incluse)', 'Conception graphique des tenues', 'Une paire de gants de gardien'] },
  { id: 'pro', rank: 'Pack 3', name: PACK_NAMES.pro, perTeam: true, color: '#3C9BE8', includes: 'Tout le Pack Club, plus :', features: [
    'Pack supporters personnalisé : 2 drapeaux XL et 20 mini-drapeaux', 'Pack de communication : 3 visuels personnalisés pour la communication interne et 1 Reel vidéo de présentation de l’équipe'] },
  { id: 'sponsor', rank: 'Pack 4', name: PACK_NAMES.sponsor, perTeam: false, color: '#E3BB4B', includes: 'Tout le Pack Pro, plus :', features: [
    'Statut de Sponsor Officiel pendant tout le tournoi', 'Visibilité sur nos supports digitaux, médiatiques et événementiels', 'Capsule vidéo dédiée', 'Branding des trophées MVP et des supports officiels', 'Activations commerciales auprès de notre communauté', 'Visibilité privilégiée au briefing et à la cérémonie de clôture', 'Mise en relation avec les entreprises participantes'] },
]

/** « 9 800 DH » (centimes affichés seulement s'il y en a) */
export const fmtDH = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} DH`

// --- admin --------------------------------------------------------------------------------------------------------
export interface RegistrationLog { at: string; by: string; action: 'created' | 'status' | 'pack' | 'phone' | 'notes'; from?: string; to?: string; status?: RegistrationStatus; lost_reason?: LostReason }
export interface Registration {
  id: string; created_date: string; updated_date: string; event: string; event_date: string
  name: string; company: string; position: string; email: string; phone: string; pack: PackId; teams: number; players: number | null; message: string; source: RegistrationSource
  estimate: Estimate; status: RegistrationStatus; lost_reason?: LostReason; notes: string; history: RegistrationLog[]
}
export const STATUS_META: Record<RegistrationStatus, { label: string; plural: string; dot: string; on: string }> = {
  new: { label: 'Nouveau', plural: 'Nouveaux', dot: '#FFFFFF', on: 'bg-white text-night-950' },
  confirmed: { label: 'Confirmé', plural: 'Confirmés', dot: '#22c55e', on: 'bg-[#22c55e] text-night-950' },
  quote: { label: 'Devis demandé', plural: 'Devis demandés', dot: '#60a5fa', on: 'bg-[#60a5fa] text-night-950' },
  to_contact: { label: 'À contacter', plural: 'À contacter', dot: '#fb923c', on: 'bg-[#fb923c] text-night-950' },
  lost: { label: 'Perdu', plural: 'Perdus', dot: '#94a3b8', on: 'bg-[#94a3b8] text-night-950' },
}
export const LOST_LABEL: Record<LostReason, string> = { price: 'Prix', date: 'Date', no_answer: 'Pas de réponse', other: 'Autre' }
export const SOURCE_LABEL: Record<RegistrationSource, string> = { carte: 'Bouton de la carte', menu: 'Menu', direct: 'Lien direct' }

/** « +212612345678 » → « 06 12 34 56 78 » */
export const localPhone = (p: string) => p.replace(/^\+212/, '0').replace(/(\d{2})(?=\d)/g, '$1 ').trim()
export const clientWhatsapp = (p: string) => `https://wa.me/${p.replace(/\D/g, '')}`

const companyKey = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(sarl|sa|s\.a|groupe|group|maroc|morocco)\b/g, '').replace(/[^a-z0-9]/g, '') || s.trim().toLowerCase()
/** Inscriptions qui ont le même téléphone ou la même entreprise (signalées, jamais supprimées) */
export function duplicatesOf(r: Registration, all: Registration[]) {
  return all.filter((x) => x.id !== r.id).map((x) => ({ reg: x, phone: x.phone === r.phone, company: companyKey(x.company) === companyKey(r.company) })).filter((d) => d.phone || d.company)
}
export function summary(all: Registration[]) {
  const by = { new: 0, confirmed: 0, quote: 0, to_contact: 0, lost: 0 } as Record<RegistrationStatus, number>
  let teams = 0, revenue = 0, insurance = 0
  for (const r of all) { by[r.status]++; if (r.status === 'confirmed') { teams += r.teams; revenue += r.estimate.packs; insurance += r.estimate.insurance } }
  return { by, teams, revenue, insurance }
}
export interface RegFilters { status: string; pack: string; q: string; asc: boolean }
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function filterRegistrations(all: Registration[], f: RegFilters) {
  const q = fold(f.q.trim())
  return all.filter((r) => (!f.status || r.status === f.status) && (!f.pack || r.pack === f.pack) && (!q || fold(`${r.company} ${r.name}`).includes(q)))
    .sort((a, b) => (f.asc ? 1 : -1) * a.created_date.localeCompare(b.created_date))
}
