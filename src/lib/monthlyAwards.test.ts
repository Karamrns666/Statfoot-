import { describe, expect, it } from 'vitest'
import { competitionMonths, goalsOfMonth, monthOf, playerOfMonthRanking, tallyGoalVotes, teamOfMonthRanking, voteOpen } from './monthlyAwards'
import type { XPData } from './xp'
import { wallDay } from './matchTime'
import type { Match, MatchEvent, Player } from '@/types/entities'

const S = 's26'
const comps = [
  { id: 'master', season_id: S, name: 'MASTER', phase: 'gold' as const, team_ids: ['A', 'B', 'C'] },
  { id: 'pre', season_id: S, name: 'Pré-saison', phase: 'league_phase' as const, team_ids: ['A', 'B', 'C'] },
  { id: 'capt', season_id: S, name: 'Match des capitaines', phase: 'other' as const, team_ids: ['A', 'B'] },
]
const players: Player[] = ['A', 'B', 'C'].flatMap((t) => [1, 2].map((n) => ({ id: `${t}${n}`, team_id: t, first_name: t, last_name: String(n), position: 'FW', season_ids: [S] }) as unknown as Player))
let n = 0
const match = (comp: string, home: string, away: string, hs: number, as: number, date: string): Match => ({ id: `m${++n}`, season_id: S, competition_id: comp, round: n, stage: comp === 'master' ? 'league' : 'league_phase', home_team_id: home, away_team_id: away, home_score: hs, away_score: as, status: 'finished', published: true, validated: true, date } as Match)
const goal = (m: Match, team: string, player: string, minute: number, extra: Partial<MatchEvent> = {}): MatchEvent => ({ id: `e${++n}`, match_id: m.id, team_id: team, type: 'goal', player_id: player, minute, period: '1H', ...extra } as MatchEvent)

const m1 = match('master', 'A', 'B', 2, 1, '2027-01-08T20:00:00Z')
const m2 = match('master', 'B', 'C', 0, 3, '2027-01-15T20:00:00Z')
const m3 = match('master', 'C', 'A', 1, 1, '2027-01-22T20:00:00Z')
const m4 = match('master', 'A', 'C', 1, 0, '2027-02-05T20:00:00Z') // autre mois
const pre = match('pre', 'A', 'B', 9, 0, '2027-01-10T20:00:00Z') // pré-saison : ne compte pas
const capt = match('capt', 'A', 'B', 7, 0, '2027-01-11T20:00:00Z') // capitaines : ne compte pas
const late = match('master', 'B', 'A', 0, 1, '2027-02-01T00:30:00Z') // 1er février (heure du Maroc)
const events: MatchEvent[] = [
  goal(m1, 'A', 'A1', 10, { related_player_id: 'A2' }), goal(m1, 'A', 'A1', 30), goal(m1, 'B', 'B1', 40),
  goal(m2, 'C', 'C1', 5), goal(m2, 'C', 'C1', 15), { ...goal(m2, 'B', 'B2', 20), type: 'own_goal' },
  goal(m3, 'C', 'C2', 12), goal(m3, 'A', 'A2', 33),
  goal(m4, 'A', 'A1', 3), goal(pre, 'A', 'A1', 1), goal(capt, 'A', 'A1', 2), goal(late, 'A', 'A2', 44),
]
const data = { seasons: [{ id: S, name: '2026', is_active: true }], competitions: comps, teams: ['A', 'B', 'C'].map((id) => ({ id, name: `Équipe ${id}`, short_name: id })), players, matches: [m1, m2, m3, m4, pre, capt, late], events, lineups: [], xpRules: [], suspensions: [], monthlyAwards: [], settings: {} } as unknown as XPData

describe('récompenses du mois', () => {
  it('mois à l’heure du Maroc', () => {
    expect(monthOf(late)).toBe(wallDay(late.date).slice(0, 7))
    expect(monthOf(late)).toBe('2027-02')
    expect(competitionMonths(data, 'master')).toEqual(['2027-01', '2027-02'])
  })
  it('But du mois : tous les buts du mois de la compétition, contre qui, score final, passeur ; CSC signalés ; pré-saison et capitaines exclus', () => {
    const g = goalsOfMonth(data, 'master', '2027-01')
    expect(g).toHaveLength(8)
    expect(g.every((x) => x.match.competition_id === 'master')).toBe(true)
    const first = g.find((x) => x.minute === 10)!
    expect(first).toMatchObject({ scorer_id: 'A1', team_id: 'A', opponent_id: 'B', assist_id: 'A2', final: { for: 2, against: 1 }, own_goal: false })
    const og = g.find((x) => x.own_goal)!
    expect(og).toMatchObject({ team_id: 'B', opponent_id: 'C', final: { for: 0, against: 3 } })
    expect(g.filter((x) => !x.own_goal)).toHaveLength(7)
  })
  it('Joueur du mois : au moins 2 matchs dans le mois, classé par XP du mois ; les matchs hors championnat ne comptent pas', () => {
    const r = playerOfMonthRanking(data, S, 'master', '2027-01')
    expect(r.length).toBeGreaterThan(0)
    const eligible = r.filter((x) => x.eligible)
    expect(eligible.every((x) => x.matches >= 2)).toBe(true)
    // éligibles d'abord, puis XP décroissant
    const firstIneligible = r.findIndex((x) => !x.eligible)
    if (firstIneligible >= 0) expect(r.slice(firstIneligible).every((x) => !x.eligible)).toBe(true)
    for (let i = 1; i < eligible.length; i++) expect(eligible[i - 1].xp).toBeGreaterThanOrEqual(eligible[i].xp)
    const a1 = r.find((x) => x.player_id === 'A1')!
    expect(a1.goals).toBe(2) // ni la pré-saison (1), ni les capitaines (1), ni février
  })
  it('Équipe du mois : points du mois, puis différence de buts, puis buts marqués', () => {
    const t = teamOfMonthRanking(data, 'master', '2027-01')
    // C : 3-0 victoire + 1-1 nul = 4 pts (+3) ; A : 2-1 victoire + 1-1 = 4 pts (+1) ; B : 0 pt
    expect(t.map((x) => x.team_id)).toEqual(['C', 'A', 'B'])
    expect(t[0]).toMatchObject({ points: 4, won: 1, drawn: 1, lost: 0, gf: 4, ga: 1, diff: 3 })
    expect(t[2]).toMatchObject({ points: 0, lost: 2 })
  })
  it('vote : ouverture / fermeture et résultat', () => {
    const a = { vote: { open_at: '2027-02-01T00:00:00Z', close_at: '2027-02-05T00:00:00Z' } }
    expect(voteOpen(a, Date.parse('2027-02-02T00:00:00Z'))).toBe(true)
    expect(voteOpen(a, Date.parse('2027-02-06T00:00:00Z'))).toBe(false)
    expect(tallyGoalVotes([{ event_id: 'x' }, { event_id: 'y' }, { event_id: 'y' }, { event_id: 'z' }], ['x', 'y'])).toEqual([{ event_id: 'y', votes: 2, pct: 67 }, { event_id: 'x', votes: 1, pct: 33 }])
  })
})
