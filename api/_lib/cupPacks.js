// Challenge Cup 2027 : packs et prix. SERVEUR SEULEMENT : jamais importé par une page du site (seule la démonstration
// sans base en ligne le charge). Le visiteur les reçoit après l'envoi de son inscription, l'admin après sa connexion.
// Prix et contenus modifiables dans Admin → Inscriptions ; ils sont rangés dans une ligne privée.
export const PACK_IDS = ['competition', 'club', 'pro', 'sponsor']
export const PACK_NAMES = { competition: 'CC Compétition', club: 'CC Club', pro: 'CC Pro', sponsor: 'Sponsor Officiel' }
const DEFAULTS = { prices: { competition: 9800, club: 14800, pro: 20900, sponsor: 50000 }, insurance: 150, discount: 5 }
/** Couleurs reprises de la brochure */
const PACKS = {
  competition: { rank: 'Pack 1', per_team: true, color: '#F7941D', features: [
    'Participation au tournoi et à la cérémonie de clôture', 'Assistance médicale : infirmier et kit de premiers secours', 'Brassard de capitaine et bouteilles d’eau', 'Arbitre professionnel à chaque match', 'Statistiques des équipes et des joueurs', 'Photos et vidéos', 'Visibilité sur les réseaux sociaux'] },
  club: { rank: 'Pack 2', per_team: true, color: '#1DB38C', includes: 'Tout le Pack Compétition, plus :', features: [
    '12 tenues officielles personnalisées aux couleurs de l’entreprise (t-shirt, short, chaussettes, tenue de gardien incluse)', 'Conception graphique des tenues', 'Une paire de gants de gardien'] },
  pro: { rank: 'Pack 3', per_team: true, color: '#3C9BE8', includes: 'Tout le Pack Club, plus :', features: [
    'Pack supporters personnalisé : 2 drapeaux XL et 20 mini-drapeaux', 'Pack de communication : 3 visuels personnalisés pour la communication interne et 1 Reel vidéo de présentation de l’équipe'] },
  sponsor: { rank: 'Pack 4', per_team: false, color: '#E3BB4B', includes: 'Tout le Pack Pro, plus :', features: [
    'Statut de Sponsor Officiel pendant tout le tournoi', 'Visibilité sur nos supports digitaux, médiatiques et événementiels', 'Capsule vidéo dédiée', 'Branding des trophées MVP et des supports officiels', 'Activations commerciales auprès de notre communauté', 'Visibilité privilégiée au briefing et à la cérémonie de clôture', 'Mise en relation avec les entreprises participantes'] },
}
const num = (v, d, max = 1e7) => (v !== '' && v != null && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= max ? Number(v) : d)
const lines = (v) => (Array.isArray(v) ? v.map((x) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)).filter(Boolean).slice(0, 15) : [])

/** Offre complète : valeurs de l'admin, ou valeurs de départ si elles manquent ou sont invalides */
export function cupOffer(saved) {
  const s = saved && typeof saved === 'object' ? saved : {}
  return {
    insurance: num(s.insurance, DEFAULTS.insurance), discount: num(s.discount, DEFAULTS.discount, 100),
    packs: PACK_IDS.map((id) => {
      const own = lines(s.features?.[id])
      return { id, name: PACK_NAMES[id], ...PACKS[id], price: num(s.prices?.[id], DEFAULTS.prices[id]), features: own.length ? own : PACKS[id].features }
    }),
  }
}
export const packRates = (offer, id) => ({ unit: offer.packs.find((p) => p.id === id)?.price ?? 0, discount: offer.discount, insurance: offer.insurance })
