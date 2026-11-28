// ============================================================================
//  Note de match — RÈGLES (source unique : calcul, glossaire, page Joueurs, fiche joueur).
//  v1 : actions (buts, passes, résultat, homme du match, cartons ; gardien : arrêts, buts encaissés, clean sheet).
//  v2 : v1 + tirs des joueurs de champ, pour les matchs joués à partir de V2_FROM. Les matchs antérieurs gardent
//       leur note v1 (figée) : hommes du match, équipes types et récompenses des journées passées ne changent pas.
// ============================================================================
export const RATING = {
  base: 6,
  goal: 0.8, assist: 0.5, win: 0.4, loss: -0.4, motm: 0.5, yellow: -0.4, red: -1.5,
  keeper: { save: 0.1, conceded: -0.15, cleanSheet: 1 },
  min: 3, max: 9.9,
}
/** v2 : tirs (joueurs de champ uniquement ; les tirs ne sont comptés que si le match a ses tirs saisis) */
export const SHOT_RULES = {
  /** par tir cadré NON marqué (le but est déjà récompensé) */
  onTargetNotScored: 0.15,
  /** bonus de précision : au moins `minShots` tirs et au moins `minAccuracy` cadrés */
  precisionBonus: 0.3, minShots: 3, minAccuracy: 0.6,
  /** par tir non cadré au-delà du `freeOffTarget`-ième */
  offTargetBeyond: -0.05, freeOffTarget: 3,
  /** total des tirs plafonné */
  capMax: 0.8, capMin: -0.3,
}
/** Date (jour du match, AAAA-MM-JJ) à partir de laquelle la note v2 s'applique */
export const V2_FROM = '2026-11-29'

export type RatingVersion = 1 | 2
export const ratingVersion = (m: { date?: string | null }): RatingVersion => ((m.date ?? '').slice(0, 10) >= V2_FROM ? 2 : 1)

export interface ShotLine { shots: number; on_target: number; goals: number }
const r2 = (n: number) => Math.round(n * 100) / 100
/** Points de tirs d'un joueur de champ (null : tirs non saisis sur ce match → 0, affiché « tirs non saisis ») */
export function shotPoints(s: ShotLine | null | undefined): number {
  if (!s) return 0
  const R = SHOT_RULES
  const missed = Math.max(0, s.on_target - s.goals)
  const off = Math.max(0, s.shots - s.on_target)
  let p = R.onTargetNotScored * missed + R.offTargetBeyond * Math.max(0, off - R.freeOffTarget)
  if (s.shots >= R.minShots && s.on_target / s.shots >= R.minAccuracy) p += R.precisionBonus
  return r2(Math.min(R.capMax, Math.max(R.capMin, p)))
}

const fr = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
const sg = (n: number) => (n > 0 ? `+${fr(n)}` : n < 0 ? `−${fr(-n)}` : '0')
/** « Tirs : 4 (3 cadrés) → +0,6 » · « 0 tir » · « tirs non saisis » */
export function shotLabel(s: ShotLine | null | undefined) {
  if (!s) return 'tirs non saisis'
  if (!s.shots) return '0 tir'
  return `Tirs : ${s.shots} (${s.on_target} cadré${s.on_target > 1 ? 's' : ''}) → ${sg(shotPoints(s))}`
}

/** Texte des règles (glossaire, explications) — généré depuis les constantes ci-dessus */
export const RATING_TEXT_V1 = `Note sur 10 calculée à partir des actions du match : but ${sg(RATING.goal)} ; passe décisive ${sg(RATING.assist)} ; victoire ${sg(RATING.win)}, défaite ${sg(RATING.loss)} ; homme du match ${sg(RATING.motm)} ; carton jaune ${sg(RATING.yellow)}, rouge ${sg(RATING.red)} ; gardien : arrêt ${sg(RATING.keeper.save)}, but encaissé ${sg(RATING.keeper.conceded)}, clean sheet ${sg(RATING.keeper.cleanSheet)}. Le total part de ${fr(RATING.base)} et se rapproche de 10 sans l’atteindre, pour départager les grosses performances.`
export const RATING_TEXT_V2 = `Note v2 (joueurs de champ, matchs à partir du ${V2_FROM.split('-').reverse().join('/')}) : en plus, tir cadré non marqué ${sg(SHOT_RULES.onTargetNotScored)} ; bonus de précision ${sg(SHOT_RULES.precisionBonus)} avec au moins ${SHOT_RULES.minShots} tirs dont ${Math.round(SHOT_RULES.minAccuracy * 100)} % cadrés ; tir non cadré au-delà du ${SHOT_RULES.freeOffTarget}e ${sg(SHOT_RULES.offTargetBeyond)} ; total des tirs entre ${sg(SHOT_RULES.capMin)} et ${sg(SHOT_RULES.capMax)}. Un match sans tirs saisis compte 0 (« tirs non saisis »), comme un joueur sans tir (« 0 tir »). Les matchs précédents gardent leur note v1.`
/** Exemple chiffré v2 : attaquant, 1 but, 4 tirs dont 3 cadrés, victoire */
export const RATING_EXAMPLE = (() => {
  const s = { shots: 4, on_target: 3, goals: 1 }
  const raw1 = RATING.goal + RATING.win, pts = shotPoints(s), raw2 = raw1 + pts
  const curve = (raw: number) => Math.round(Math.min(RATING.max, RATING.base + 4 * (1 - Math.exp(-raw / 3))) * 10) / 10
  return { s, pts, v1: curve(raw1), v2: curve(raw2), text: `Exemple : 1 but et une victoire = ${fr(raw1)} point → note v1 ${fr(curve(raw1))}. Avec 4 tirs dont 3 cadrés : 2 tirs cadrés non marqués (${sg(2 * SHOT_RULES.onTargetNotScored)}) + précision 75 % (${sg(SHOT_RULES.precisionBonus)}) = ${sg(pts)} → note v2 ${fr(curve(raw2))}.` }
})()
