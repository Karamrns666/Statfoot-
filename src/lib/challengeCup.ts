// Challenge Cup 2027 : partie publique (adresse de la page, coordonnées, compteur de places).
// Chargé par tous les visiteurs : l'offre (packs, prix, brochure) n'est JAMAIS ici ; elle vient du serveur après l'envoi.
import { mapsHref, telHref } from '@/config/league'
export * from '../../api/_lib/challengeCup.js'

export const CUP_PATH = '/challenge-cup-2027/inscription'
export const CUP_LOGO = '/brand/challenge-cup-logo.webp'

/** Coordonnées propres à la page d'inscription et à l'admin Inscriptions (le reste du site garde les siennes) */
export const CUP_CONTACT = {
  phone: '+212 6 60 63 11 27', email: 'contact@ardentia.ma', address: '39, Av. Lalla Yacout, 1er étage, Apt n°1, Casablanca',
}
export const cupTel = telHref(CUP_CONTACT.phone)
export const cupMap = mapsHref(CUP_CONTACT.address)
export const cupWhatsapp = (text?: string) => `https://wa.me/212660631127${text ? `?text=${encodeURIComponent(text)}` : ''}`
