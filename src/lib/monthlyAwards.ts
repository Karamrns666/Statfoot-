// ============================================================================
//  RÉCOMPENSES DU MOIS — But du mois, Joueur du mois, Équipe du mois (fonctions PURES, testées)
//   • Séparées par championnat (MASTER / CHALLENGER) : seuls les matchs JOUÉS de la compétition, dans le mois
//     (heure du Maroc), comptent — la pré-saison et les matchs des capitaines n'en font jamais partie.
//   • But du mois : tous les buts du mois, « contre qui », score final, journée, minute, passeur ; les buts contre
//     son camp sont signalés et pas proposés par défaut.
//   • Joueur du mois : éligible avec au moins 2 matchs dans le mois ; classé par XP gagnés dans le mois, puis IPG du
//     mois, buts, passes, note moyenne.
//   • Équipe du mois : points gagnés dans le mois, puis différence de buts, puis buts marqués.
// ============================================================================
import { allPlayerLogs } from './badges'
import { computeSeasonIPG } from './ipgLive'
import { pointsConfig, isPlayed } from './standings'
import { wallDay } from './matchTime'
import { computePlayerXP, type XPData } from './xp'
import type { Match, MatchEvent, MonthlyAward } from '@/types/entities'

export const MIN_MATCHES_PLAYER_OF_MONTH = 2
export const monthOf = (m: Pick<Match, 'date'>) => wallDay(m.date).slice(0, 7)

/** Matchs joués d'une compétition dans un mois (YYYY-MM) */
export function monthMatches(data: Pick<XPData, 'matches'>, competitionId: string, month: string) {
  return data.matches.filter((m) => m.competition_id === competitionId && isPlayed(m) && monthOf(m) === month)
}
/** Mois où la compétition a des matchs joués, du plus ancien au plus récent */
export function competitionMonths(data: Pick<XPData, 'matches'>, competitionId: string) {
  return [...new Set(data.matches.filter((m) => m.competition_id === competitionId && isPlayed(m)).map(monthOf).filter(Boolean))].sort()
}

// ---------------------------------------------------------------------------
export interface GoalRow {
  event: MatchEvent; match: Match
  scorer_id?: string; team_id: string; opponent_id: string
  /** score final « équipe du buteur – adversaire » */
  final: { for: number; against: number }
  round: number | undefined; date?: string; minute?: number; added_minute?: number
  assist_id?: string; own_goal: boolean
}
export function goalsOfMonth(data: Pick<XPData, 'matches' | 'events'>, competitionId: string, month: string): GoalRow[] {
  const ms = new Map(monthMatches(data, competitionId, month).map((m) => [m.id, m]))
  const out: GoalRow[] = []
  for (const e of data.events) {
    if (e.type !== 'goal' && e.type !== 'own_goal') continue
    const m = ms.get(e.match_id); if (!m) continue
    const opp = e.team_id === m.home_team_id ? m.away_team_id : m.home_team_id
    const sc = { home: m.home_score ?? 0, away: m.away_score ?? 0 }
    const home = e.team_id === m.home_team_id
    out.push({
      event: e, match: m, scorer_id: e.player_id, team_id: e.team_id, opponent_id: opp,
      final: { for: home ? sc.home : sc.away, against: home ? sc.away : sc.home },
      round: m.round, date: m.date, minute: e.minute, added_minute: e.added_minute,
      assist_id: e.type === 'goal' ? e.related_player_id : undefined, own_goal: e.type === 'own_goal',
    })
  }
  return out.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.minute ?? 0) - (b.minute ?? 0))
}

// ---------------------------------------------------------------------------
export interface PlayerOfMonthRow {
  player_id: string; team_id: string; matches: number; xp: number; ipg: number | null
  goals: number; assists: number; motm: number; rating: number; eligible: boolean
}
/** Propositions « Joueur du mois » (éligibles d'abord, puis par XP du mois, IPG, buts, passes, note moyenne) */
export function playerOfMonthRanking(data: XPData, seasonId: string, competitionId: string, month: string): PlayerOfMonthRow[] {
  const ms = monthMatches(data, competitionId, month)
  if (!ms.length) return []
  const sub: XPData = { ...data, matches: ms, suspensions: [], monthlyAwards: [] }
  const xp = computePlayerXP(sub, { seasonId, competitionId })
  const ipg = new Map(computeSeasonIPG(sub, { seasonId, competitionId }).rows.map((r) => [r.player_id, r.ipg]))
  const ids = new Set(ms.map((m) => m.id))
  const logs = allPlayerLogs(sub, seasonId)
  const rows: PlayerOfMonthRow[] = []
  for (const [pid, s] of xp) {
    if (!s.matches) continue
    const lines = (logs.get(pid) ?? []).filter((l) => ids.has(l.match.id))
    const rating = lines.length ? Math.round((lines.reduce((a, l) => a + l.rating, 0) / lines.length) * 10) / 10 : 0
    rows.push({ player_id: pid, team_id: s.team_id, matches: s.matches, xp: s.xp, ipg: ipg.get(pid) ?? null, goals: s.goals, assists: s.assists, motm: lines.filter((l) => l.motm).length, rating, eligible: s.matches >= MIN_MATCHES_PLAYER_OF_MONTH })
  }
  return rows.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.xp - a.xp || (b.ipg ?? -1e9) - (a.ipg ?? -1e9) || b.goals - a.goals || b.assists - a.assists || b.rating - a.rating || a.player_id.localeCompare(b.player_id))
}

// ---------------------------------------------------------------------------
export interface TeamOfMonthRow { team_id: string; played: number; won: number; drawn: number; lost: number; gf: number; ga: number; diff: number; points: number }
/** Propositions « Équipe du mois » : points du mois, puis différence de buts, puis buts marqués */
export function teamOfMonthRanking(data: Pick<XPData, 'matches' | 'events'>, competitionId: string, month: string): TeamOfMonthRow[] {
  const pts = pointsConfig()
  const rows = new Map<string, TeamOfMonthRow>()
  const row = (t: string) => { let r = rows.get(t); if (!r) { r = { team_id: t, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, diff: 0, points: 0 }; rows.set(t, r) } return r }
  for (const m of monthMatches(data, competitionId, month)) {
    const hs = m.home_score ?? 0, as = m.away_score ?? 0
    for (const [t, f, a] of [[m.home_team_id, hs, as], [m.away_team_id, as, hs]] as const) {
      const r = row(t); r.played++; r.gf += f; r.ga += a
      if (f > a) { r.won++; r.points += pts.win } else if (f === a) { r.drawn++; r.points += pts.draw } else { r.lost++; r.points += pts.loss }
    }
  }
  for (const r of rows.values()) r.diff = r.gf - r.ga
  return [...rows.values()].sort((a, b) => b.points - a.points || b.diff - a.diff || b.gf - a.gf || a.team_id.localeCompare(b.team_id))
}

// ---------------------------------------------------------------------------
/** Récompense d'un mois pour une compétition (nouvelles fiches) — les anciennes, sans compétition, restent valables */
export const awardOf = (list: MonthlyAward[], seasonId: string, competitionId: string, month: string, type: MonthlyAward['type']) =>
  list.find((a) => a.season_id === seasonId && a.competition_id === competitionId && a.month === month && a.type === type)
/** Vote du public ouvert à cet instant ? */
export const voteOpen = (a?: Pick<MonthlyAward, 'vote'>, now = Date.now()) => !!a?.vote?.open_at && !!a.vote.close_at && now >= Date.parse(a.vote.open_at) && now < Date.parse(a.vote.close_at)
/** Résultat d'un vote : nombre de voix par but nommé, du plus voté au moins voté */
export function tallyGoalVotes(votes: { event_id: string }[], nominees: string[]) {
  const n = new Map(nominees.map((id) => [id, 0]))
  for (const v of votes) if (n.has(v.event_id)) n.set(v.event_id, n.get(v.event_id)! + 1)
  const total = [...n.values()].reduce((a, b) => a + b, 0)
  return [...n.entries()].map(([event_id, votes]) => ({ event_id, votes, pct: total ? Math.round((votes / total) * 100) : 0 })).sort((a, b) => b.votes - a.votes)
}
export const monthLabel = (month: string) => {
  const s = new Date(`${month}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
