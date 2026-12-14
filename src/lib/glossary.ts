// Glossaire des statistiques : SOURCE UNIQUE des définitions affichées dans les infobulles « i » et sur la page
// /glossaire. Les chiffres viennent des constantes du code (barème XP, note de match, points, niveaux d'équipe)
// pour ne jamais diverger de ce que le site calcule réellement.
import { XP_DEFAULTS, XP_V2_DEFAULTS as V2 } from './xp'
import { REGLEMENT } from './reglement'
import { RATING_EXAMPLE, SHOT_RULES, V2_FROM } from './ratingRules'

export type GlossaryId =
  | 'xp' | 'ipg' | 'ipg_brut' | 'buts_passes' | 'contribution' | 'victoires' | 'gagnants' | 'adversite' | 'penalite_cartons'
  | 'note' | 'points' | 'diff' | 'force' | 'clean_sheet' | 'badges' | 'rarete' | 'niveaux' | 'recrue'

export interface GlossaryEntry {
  id: GlossaryId
  term: string
  /** une phrase, affichée dans l'infobulle */
  short: string
  /** formule exacte (page glossaire) */
  formula?: string
  /** exemple chiffré (page glossaire) */
  example?: string
  /** précision sur la source ou la limite de la donnée */
  note?: string
  group: 'Joueurs' | 'IPG (saison 2025)' | 'Équipes et classements' | 'Badges'
}

const n = (x: number) => String(x).replace('.', ',')
const X = XP_DEFAULTS
const P = REGLEMENT.points

export const GLOSSARY: GlossaryEntry[] = [
  {
    id: 'xp', term: 'XP', group: 'Joueurs',
    short: 'Points d’expérience : chaque action du joueur en match rapporte ou retire des points. Pré-saison : ancien barème. À partir de MASTER et CHALLENGER : nouveau barème.',
    formula: `Nouveau barème (MASTER, CHALLENGER) : but +${X.goal} × multiplicateur adversaire (×${n(V2.mult_top3!)} contre un 1er–3e, ×${n(V2.mult_4_6!)} contre un 4e–6e, ×${n(V2.mult_7_8!)} contre un 7e–8e, ×${n(V2.mult_9plus!)} contre un 9e et au-delà ; rang de l’adversaire dans sa compétition avant le match) · passe décisive +${X.assist} (même multiplicateur) · victoire +${X.win} · défaite ${X.loss} · homme du match +${X.motm} · jaune ${X.yellow} · deux jaunes ${X.double_yellow_total} au total · rouge direct ${X.red_direct} · par match de suspension ${X.per_suspension_match} · gardien : taux d’arrêt du match × ${X.gk_save_rate} × multiplicateur adversaire × importance, clean sheet +${X.clean_sheet_gk} × importance, penalty arrêté +${X.penalty_saved}, tir au but arrêté +${X.shootout_saved} · joueur du mois +${X.player_of_month}, équipe du mois +${X.team_of_month}, but du mois +${X.goal_of_month}. Ancien barème (pré-saison, inchangé) : multiplicateur ×${n(X.mult_top3)} / ×${n(X.mult_4_6)} / ×${n(X.mult_7plus)} (1er–3e, 4e–6e, 7e et +), gardien : arrêt +${X.save}, but encaissé ${X.goal_conceded_gk}.`,
    example: `Joueur, nouveau barème : 2 buts contre le 2e (2 × ${X.goal} × ${n(V2.mult_top3!)} = ${2 * X.goal * V2.mult_top3!}) + 1 passe contre le 2e (${X.assist} × ${n(V2.mult_top3!)} = ${X.assist * V2.mult_top3!}) + victoire (${X.win}) + 1 jaune (${X.yellow}) = ${2 * X.goal * V2.mult_top3! + X.assist * V2.mult_top3! + X.win + X.yellow} XP. Gardien, nouveau barème : 8 arrêts et 2 buts encaissés contre le 7e = 80 % × ${X.gk_save_rate} × ${n(V2.mult_7_8!)} = ${Math.round(0.8 * X.gk_save_rate * V2.mult_7_8!)} XP (× importance de la compétition), + victoire.`,
    note: 'Barème par défaut ; l’admin peut ajuster le nouveau barème dans l’espace admin. Le cumul d’un joueur = XP de pré-saison (ancien barème, figés) + XP de MASTER ou CHALLENGER (nouveau barème).',
  },
  {
    id: 'note', term: 'Note de match', group: 'Joueurs',
    short: 'Note sur 10 calculée à partir des actions du match (base 6,0).',
    formula: 'Total des actions : but +0,8 · passe +0,5 · victoire +0,4 / défaite −0,4 · homme du match +0,5 · jaune −0,4 · rouge −1,5 · gardien : arrêt +0,1, but encaissé −0,15, clean sheet +1,0. Si le total est positif : note = 6 + 4 × (1 − e^(−total / 3)), plafonnée à 9,9 ; sinon note = 6 + total, minimum 3,0.',
    example: `1 but + 1 passe + victoire : total 1,7 → 6 + 4 × (1 − e^(−0,57)) = 7,7. ${RATING_EXAMPLE.text}`,
    note: `Note v2, pour les matchs à partir du ${V2_FROM.split('-').reverse().join('/')} : les joueurs de champ gagnent aussi des points de tirs — tir cadré non marqué +${String(SHOT_RULES.onTargetNotScored).replace('.', ',')}, bonus de précision +${String(SHOT_RULES.precisionBonus).replace('.', ',')} (au moins ${SHOT_RULES.minShots} tirs dont ${Math.round(SHOT_RULES.minAccuracy * 100)} % cadrés), tir non cadré au-delà du ${SHOT_RULES.freeOffTarget}e −${String(-SHOT_RULES.offTargetBeyond).replace('.', ',')} ; total des tirs entre −${String(-SHOT_RULES.capMin).replace('.', ',')} et +${String(SHOT_RULES.capMax).replace('.', ',')}. Sans tirs saisis sur le match : « tirs non saisis » (0). Les matchs précédents gardent leur note v1 : hommes du match, équipes types et récompenses passés ne changent pas.`,
  },
  {
    id: 'ipg', term: 'IPG (Indice de Performance Globale)', group: 'IPG (saison 2025)',
    short: 'Indice sur 100 de la saison 2025 : le meilleur joueur vaut 100, les autres sont ramenés à cette échelle.',
    formula: 'IPG = IPG brut du joueur ÷ IPG brut le plus élevé × 100.',
    example: 'IPG brut 463,1 alors que le meilleur est à 568 → 463,1 ÷ 568 × 100 = 81,5.',
    note: 'Saison 2025 : classement fourni par la ligue (fichier IPG Top 25). Saison 2026/27 : calculé automatiquement avec la même formule sur les matchs validés, mis à jour à chaque validation (Joueurs → Top 25 IPG).',
  },
  {
    id: 'ipg_brut', term: 'IPG brut', group: 'IPG (saison 2025)',
    short: 'Total de points avant la mise sur 100 de l’IPG.',
    formula: 'IPG brut = 3 × buts + 2 × passes + 2 × contribution (%) + victoires (%) − pénalité cartons + 2 × score gagnant + adversité (%), avec score gagnant = 3 × buts gagnants + passes gagnantes.',
    example: '64 buts, 34 passes, contribution 57,6 %, victoires 72,2 %, pénalité 4, 13 buts et 11 passes gagnants (score 50), adversité 24,5 % : 192 + 68 + 115,2 + 72,2 − 4 + 100 + 24,5 = 567,9 ≈ 568.',
    note: 'Formule reconstituée à partir des colonnes du fichier 2025 de la ligue (elle retrouve l’IPG brut publié à ±2 points près) ; à confirmer par Ardentia.',
  },
  { id: 'buts_passes', term: 'Buts / passes', group: 'IPG (saison 2025)', short: 'Buts marqués et passes décisives du joueur sur la saison.' },
  {
    id: 'contribution', term: 'Contribution aux buts', group: 'IPG (saison 2025)',
    short: 'Part des buts de son équipe auxquels le joueur a participé (but ou passe décisive).',
    formula: 'Contribution = (buts + passes) ÷ buts marqués par l’équipe × 100.',
    example: '20 buts + 10 passes dans une équipe qui a marqué 60 buts → 50 %.',
  },
  {
    id: 'victoires', term: 'Victoires de l’équipe', group: 'IPG (saison 2025)',
    short: 'Pourcentage de matchs gagnés par l’équipe du joueur.',
    formula: 'Victoires = matchs gagnés ÷ matchs joués × 100.', example: '13 victoires en 18 matchs → 72,2 %.',
  },
  {
    id: 'gagnants', term: 'Buts / passes gagnants', group: 'IPG (saison 2025)',
    short: 'Buts et passes qui ont fait gagner ou arracher le nul à l’équipe (sans eux, le résultat aurait été moins bon).',
    formula: 'Score gagnant = 3 × buts gagnants + passes gagnantes (compté 2 fois dans l’IPG brut).',
    example: '13 buts gagnants et 11 passes gagnantes → 3 × 13 + 11 = 50.',
  },
  {
    id: 'adversite', term: 'Adversité', group: 'IPG (saison 2025)',
    short: 'Indicateur en % de la difficulté des matchs dans lesquels le joueur a été décisif.',
    note: '2025 : valeur du fichier de la ligue. 2026/27 : moyenne, sur les matchs où le joueur a marqué ou fait une passe décisive, du % de points obtenus par l’adversaire (points ÷ 3 × matchs) — méthode à confirmer par Ardentia.',
  },
  {
    id: 'penalite_cartons', term: 'Pénalité cartons', group: 'IPG (saison 2025)',
    short: 'Points retirés à l’IPG brut pour les cartons reçus.',
    note: '2025 : valeur du fichier de la ligue. 2026/27 : 1 point par carton jaune, 3 par carton rouge — barème à confirmer par Ardentia.',
  },
  {
    id: 'points', term: 'Points (classement)', group: 'Équipes et classements',
    short: `Victoire ${P.win} points, nul ${P.draw}, défaite ${P.loss} (art. ${P.art} du règlement).`,
    example: `4 victoires, 1 nul, 1 défaite → 4 × ${P.win} + ${P.draw} = ${4 * P.win + P.draw} points.`,
  },
  {
    id: 'diff', term: 'Diff. (différence de buts)', group: 'Équipes et classements',
    short: 'Buts marqués moins buts encaissés.', formula: 'Diff. = buts pour − buts contre.', example: '32 marqués, 20 encaissés → +12.',
  },
  {
    id: 'force', term: 'Force des adversaires', group: 'Équipes et classements',
    short: 'Pré-saison : total des points actuels des équipes déjà rencontrées. Plus il est élevé, plus le parcours a été difficile.',
    formula: 'Force = somme des points des adversaires affrontés.', example: 'Adversaires à 9, 6, 3 et 0 points → force 18.',
    note: 'Sert à départager en fin de pré-saison, après points, différence et buts marqués.',
  },
  {
    id: 'clean_sheet', term: 'Clean Sheet', group: 'Joueurs',
    short: 'Match terminé sans encaisser de but, pour le gardien qui a joué le match complet.',
    example: `Rapporte +${X.clean_sheet_gk} XP et +1,0 à la note du gardien.`,
  },
  {
    id: 'badges', term: 'Badges', group: 'Badges',
    short: 'Récompenses débloquées par les actions du joueur pendant la saison (pré-saison incluse, Match des capitaines exclu).',
    note: 'La liste complète, avec la condition exacte de chaque badge, est plus bas et sur la page Badges.',
  },
  {
    id: 'rarete', term: 'Rareté des badges', group: 'Badges',
    short: 'Commun (bronze), Rare (saphir), Épique (améthyste), Légendaire (or) : plus la condition est difficile, plus le badge est rare.',
  },
  {
    id: 'niveaux', term: 'Platinum / Gold / Silver', group: 'Équipes et classements',
    short: 'Niveau d’ancienneté de l’équipe dans la ligue : Silver 1 saison, Gold 2 saisons, Platinum 3 saisons ou plus.',
    note: 'Calculé à partir des saisons jouées ; Ardentia peut corriger le nombre de saisons d’un club (modification journalisée).',
  },
  {
    id: 'recrue', term: 'Recrue', group: 'Joueurs',
    short: 'Joueur dans sa première saison MBL, dans une équipe qui joue elle aussi sa première saison (ou marqué « Recrue » par l’admin).',
  },
]

export const GLOSSARY_BY_ID = new Map(GLOSSARY.map((g) => [g.id, g]))
export const glossary = (id: GlossaryId) => GLOSSARY_BY_ID.get(id)!
