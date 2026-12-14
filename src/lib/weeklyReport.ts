// Rapport de la semaine (page Équipe type) : Top 10 buteurs, passeurs et gardiens d'UNE journée d'UNE compétition.
// Départages par la NOTE DE MATCH telle qu'elle est calculée pour chaque match (v1 figée pour les anciens matchs).
// Ne comptent pas : buts contre son camp (type à part), tirs au but (période PENS), buts sur tapis vert (forfait :
// aucun but ni passe lus sur ces matchs) et Match des capitaines (données séparées, jamais lues ici).
import { isPlayed } from './standings'
import type { PlayerMatchLine } from './badges'
import type { Match, MatchEvent, Player } from '@/types/entities'

export interface ReportRow {
  player_id: string; team_id: string; opponent_id: string; match_id: string
  /** score officiel du match, vu de l'équipe du joueur */
  gf: number; ga: number; forfeit: boolean
  goals: number; assists: number; saves: number; conceded: number; clean_sheet: boolean
  rating: number; rank: number
}
export interface WeeklyReport { scorers: ReportRow[]; assisters: ReportRow[]; keepers: ReportRow[] }

/** Matchs joués d'une journée d'une compétition */
export const reportMatches = (matches: Match[], competitionId: string, round: number) =>
  matches.filter((m) => m.competition_id === competitionId && m.round === round && m.status !== 'cancelled' && isPlayed(m))

/** Journées jouées d'une compétition (croissant) */
export const reportRounds = (matches: Match[], competitionId: string) =>
  [...new Set(matches.filter((m) => m.competition_id === competitionId && m.status !== 'cancelled' && isPlayed(m) && m.round != null).map((m) => m.round!))].sort((a, b) => a - b)

export function weeklyReport(data: { matches: Match[]; events: MatchEvent[]; players: Pick<Player, 'id' | 'first_name' | 'last_name'>[] }, logs: Map<string, PlayerMatchLine[]>, competitionId: string, round: number, n = 10): WeeklyReport {
  const ms = reportMatches(data.matches, competitionId, round)
  const byId = new Map(ms.map((m) => [m.id, m]))
  const name = new Map(data.players.map((p) => [p.id, `${p.last_name} ${p.first_name}`.trim()]))
  // buts et passes : événements « but » hors tirs au but, hors matchs sur tapis vert
  const goals = new Map<string, number>(), assists = new Map<string, number>()
  const key = (pid: string, mid: string) => `${pid}|${mid}`
  for (const e of data.events) {
    const m = byId.get(e.match_id)
    if (!m || m.forfeit_team_id || e.type !== 'goal' || e.period === 'PENS') continue
    if (e.player_id) goals.set(key(e.player_id, m.id), (goals.get(key(e.player_id, m.id)) ?? 0) + 1)
    if (e.related_player_id && e.related_player_id !== e.player_id) assists.set(key(e.related_player_id, m.id), (assists.get(key(e.related_player_id, m.id)) ?? 0) + 1)
  }
  const rows: (Omit<ReportRow, 'rank'> & { keeper: boolean; name: string })[] = []
  for (const [pid, lines] of logs) {
    for (const l of lines) {
      const m = byId.get(l.match.id)
      if (!m || !name.has(pid)) continue
      const home = l.team_id === m.home_team_id
      rows.push({
        player_id: pid, team_id: l.team_id, opponent_id: l.opponent_id, match_id: m.id,
        gf: (home ? m.home_score : m.away_score) ?? 0, ga: (home ? m.away_score : m.home_score) ?? 0, forfeit: !!m.forfeit_team_id,
        goals: goals.get(key(pid, m.id)) ?? 0, assists: assists.get(key(pid, m.id)) ?? 0,
        saves: l.saves, conceded: l.conceded, clean_sheet: l.clean_sheet, keeper: l.keeper, rating: l.rating, name: name.get(pid)!,
      })
    }
  }
  const alpha = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'fr')
  const top = (list: typeof rows): ReportRow[] => list.slice(0, n).map((r, i) => ({ player_id: r.player_id, team_id: r.team_id, opponent_id: r.opponent_id, match_id: r.match_id, gf: r.gf, ga: r.ga, forfeit: r.forfeit, goals: r.goals, assists: r.assists, saves: r.saves, conceded: r.conceded, clean_sheet: r.clean_sheet, rating: r.rating, rank: i + 1 }))
  return {
    // buts, puis note de match, puis passes, puis nom
    scorers: top(rows.filter((r) => r.goals > 0).sort((a, b) => b.goals - a.goals || b.rating - a.rating || b.assists - a.assists || alpha(a, b))),
    // passes, puis note de match, puis buts, puis nom
    assisters: top(rows.filter((r) => r.assists > 0).sort((a, b) => b.assists - a.assists || b.rating - a.rating || b.goals - a.goals || alpha(a, b))),
    // gardiens (ont joué dans les buts) : note de match, puis arrêts, puis moins de buts encaissés, puis nom
    keepers: top(rows.filter((r) => r.keeper).sort((a, b) => b.rating - a.rating || b.saves - a.saves || a.conceded - b.conceded || alpha(a, b))),
  }
}

/** « 8,1 » */
export const fmtNote = (r: number) => r.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
