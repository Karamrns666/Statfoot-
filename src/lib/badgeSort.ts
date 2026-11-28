// Tri des joueurs par badges (page Joueurs, vue cartes).
//  • « Badges : progression » : 1) nombre de badges débloqués (chaque palier compte), 2) % moyen de progression vers
//    les badges pas encore obtenus (badges secrets exclus), 3) rareté : badge le plus rare, puis nombre de badges de
//    chaque rareté (Légendaire > Épique > Rare > Commun), 4) ordre alphabétique.
//  • « Badges : rareté » : rareté seule (même comparaison), puis nombre de badges, puis ordre alphabétique.
import type { BadgeState } from './badges'
import { RARITY_ORDER, type Rarity } from './badgeCatalog'

export interface BadgeSortKey { unlocked: number; progress: number; rarity: number[]; name: string }

export function badgeSortKey(badges: BadgeState[], rarityOf: (id: string) => Rarity, name: string): BadgeSortKey {
  const got = badges.filter((b) => b.unlocked)
  const open = badges.filter((b) => !b.unlocked && !b.def.secret)
  const progress = open.length ? open.reduce((s, b) => s + b.pct, 0) / open.length : 0
  // nombre de badges par rareté, de la plus rare à la plus courante : [légendaires, épiques, rares, communs]
  const rarity = RARITY_ORDER.map((r) => got.filter((b) => rarityOf(b.def.id) === r).length)
  return { unlocked: got.length, progress, rarity, name }
}

const byRarity = (a: BadgeSortKey, b: BadgeSortKey) => { for (let i = 0; i < a.rarity.length; i++) if (a.rarity[i] !== b.rarity[i]) return b.rarity[i] - a.rarity[i]; return 0 }
const byName = (a: BadgeSortKey, b: BadgeSortKey) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })

export const compareBadgeProgress = (a: BadgeSortKey, b: BadgeSortKey) =>
  b.unlocked - a.unlocked || b.progress - a.progress || byRarity(a, b) || byName(a, b)
export const compareBadgeRarity = (a: BadgeSortKey, b: BadgeSortKey) =>
  byRarity(a, b) || b.unlocked - a.unlocked || byName(a, b)
