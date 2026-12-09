// Ce que le match centre charge pour un match (au lieu de toute la base) — critères partagés par le chargement
// (cloudSync.loadMatchScope, requêtes à la base) et par le test qui vérifie que classements, XP, notes et homme du
// match calculés avec ce sous-ensemble sont identiques à ceux calculés avec la base complète.
//  · le match : sa fiche et toutes ses lignes (événements, compositions, chrono, stats, votes, feuille, évaluation) ;
//  · le contexte : saisons, compétitions, divisions, groupes, terrains, équipes, réglages, règles XP, suspensions,
//    ajustements de classement, clubs, arbitres, affaires de discipline ;
//  · les matchs de la saison du match (classement, rang adverse pour l'XP, tableau final) ;
//  · les joueurs des deux équipes et ceux cités par le match ;
//  · les cartons de tous les matchs (critères de départage du classement).
export const SCOPE_CONTEXT = ['Season', 'Competition', 'Division', 'Group', 'Venue', 'Team', 'Settings', 'XPRule', 'Suspension', 'StandingAdjustment', 'Club', 'Referee', 'DisciplineCase', '__meta']
export const SCOPE_CARDS = ['yellow_card', 'red_card', 'second_yellow']

type Row = { entity: string; id: string; data: Record<string, unknown>; deleted?: boolean }
/** Joueurs cités par les lignes du match (événements, compositions) */
export function citedPlayers(own: Row[]) {
  const out = new Set<string>()
  for (const r of own) {
    const d = r.data as { player_id?: string; related_player_id?: string; present_ids?: string[]; starter_ids?: string[] }
    for (const p of [d.player_id, d.related_player_id, ...(d.present_ids ?? []), ...(d.starter_ids ?? [])]) if (p) out.add(p)
  }
  return out
}

/** Sous-ensemble de lignes chargé par le match centre (version « en mémoire » des requêtes de cloudSync) */
export function selectMatchScope(rows: Row[], matchId: string): Row[] {
  const live = rows.filter((r) => !r.deleted)
  const own = live.filter((r) => r.id === matchId || r.data?.match_id === matchId || r.data?.ref_id === matchId)
  const match = own.find((r) => r.entity === 'Match' && r.id === matchId)?.data as { season_id?: string; home_team_id?: string; away_team_id?: string } | undefined
  const teams = new Set([match?.home_team_id, match?.away_team_id].filter(Boolean))
  const cited = citedPlayers(own)
  return live.filter((r) => own.includes(r)
    || SCOPE_CONTEXT.includes(r.entity)
    || (r.entity === 'Match' && r.data?.season_id === match?.season_id)
    || (r.entity === 'Player' && (teams.has(r.data?.team_id as string) || cited.has(r.id)))
    || (r.entity === 'MatchEvent' && SCOPE_CARDS.includes(r.data?.type as string)))
}
