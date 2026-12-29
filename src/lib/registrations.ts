// Inscriptions Challenge Cup, après l'envoi du formulaire : types et calculs de l'étape 2 et de Admin → Inscriptions.
// Les noms, contenus et prix des packs viennent du serveur (jamais écrits dans un fichier du site).
import type { LostReason, RegistrationSource, RegistrationStatus } from '../../api/_lib/challengeCup.js'
import type { CupOffer, CupPack, PackId } from '../../api/_lib/cupPacks.js'
import type { Estimate } from '../../api/_lib/cupEstimate.js'
export type { CupOffer, CupPack, PackId, Estimate }

/** Réponse du serveur au visiteur qui vient d'envoyer son inscription (ou qui revient avec son lien personnel) */
export interface SignupView { first_name: string; company: string; teams: number; players: number | null; pack: PackId | null; estimate: Estimate | null; expires: string; offer: CupOffer }
export interface SignupResult extends Partial<SignupView> { token?: string; mailed?: boolean }

export const signupMessage = (company: string, pack: string) => `Bonjour, je viens d'inscrire l'équipe ${company} à la Challenge Cup 2027, pack ${pack}`
export const packName = (offer: CupOffer | undefined, id: PackId | null | undefined) => (id ? offer?.packs.find((p) => p.id === id)?.name ?? id : 'Non choisi')

/** « 1 000 DH » (centimes affichés seulement s'il y en a) */
export const fmtDH = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} DH`

// --- admin --------------------------------------------------------------------------------------------------------
export interface RegistrationLog { at: string; by: string; action: 'created' | 'status' | 'pack' | 'teams' | 'brochure' | 'phone' | 'notes'; from?: string; to?: string; status?: RegistrationStatus; lost_reason?: LostReason }
export interface Registration {
  id: string; created_date: string; updated_date: string; event: string; event_date: string
  name: string; company: string; position: string; email: string; phone: string; pack: PackId | null; pack_at?: string; brochure_at?: string; teams: number; players: number | null; message: string; source: RegistrationSource
  estimate: Estimate | null; status: RegistrationStatus; lost_reason?: LostReason; notes: string; history: RegistrationLog[]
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
  for (const r of all) { by[r.status]++; if (r.status === 'confirmed') { teams += r.teams; revenue += r.estimate?.packs ?? 0; insurance += r.estimate?.insurance ?? 0 } }
  return { by, teams, revenue, insurance }
}
/** filtre « Pack non choisi » */
export const NO_PACK = 'none'
export interface RegFilters { status: string; pack: string; q: string; asc: boolean }
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function filterRegistrations(all: Registration[], f: RegFilters) {
  const q = fold(f.q.trim())
  return all.filter((r) => (!f.status || r.status === f.status) && (!f.pack || (f.pack === NO_PACK ? !r.pack : r.pack === f.pack)) && (!q || fold(`${r.company} ${r.name}`).includes(q)))
    .sort((a, b) => (f.asc ? 1 : -1) * a.created_date.localeCompare(b.created_date))
}
