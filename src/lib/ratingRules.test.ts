import { describe, expect, it } from 'vitest'
import { generateLeagueData } from '@/api/seed/generate'
import type { LeagueData } from './stats'
import { allPlayerLogs, matchRating } from './badges'
import { RATING_EXAMPLE, ratingVersion, shotLabel, shotPoints, V2_FROM } from './ratingRules'
import { teamOfWeek } from './rewards'

describe('note de match v2 : tirs', () => {
  it('barème des tirs', () => {
    expect(shotPoints(null)).toBe(0) // tirs non saisis
    expect(shotPoints({ shots: 0, on_target: 0, goals: 0 })).toBe(0) // 0 tir
    expect(shotPoints({ shots: 4, on_target: 3, goals: 1 })).toBe(0.6) // 2 cadrés non marqués + précision 75 %
    expect(shotPoints({ shots: 2, on_target: 2, goals: 0 })).toBe(0.3) // moins de 3 tirs : pas de bonus de précision
    expect(shotPoints({ shots: 5, on_target: 1, goals: 0 })).toBe(0.1) // 0,15 − 0,05 (4e non cadré)
    expect(shotPoints({ shots: 12, on_target: 11, goals: 0 })).toBe(0.8) // plafond haut
    expect(shotPoints({ shots: 12, on_target: 0, goals: 0 })).toBe(-0.3) // plafond bas
  })
  it('libellés : tirs, « 0 tir », « tirs non saisis »', () => {
    expect(shotLabel({ shots: 4, on_target: 3, goals: 1 })).toBe('Tirs : 4 (3 cadrés) → +0,6')
    expect(shotLabel({ shots: 0, on_target: 0, goals: 0 })).toBe('0 tir')
    expect(shotLabel(null)).toBe('tirs non saisis')
  })
  it('version selon la date du match', () => {
    const d = new Date(V2_FROM); d.setDate(d.getDate() - 1)
    expect(ratingVersion({ date: d.toISOString().slice(0, 10) })).toBe(1)
    expect(ratingVersion({ date: `${V2_FROM}T20:00:00` })).toBe(2)
    expect(ratingVersion({ date: null })).toBe(1)
  })
  it('exemple chiffré cohérent avec le calcul', () => {
    expect(RATING_EXAMPLE.v1).toBe(matchRating({ goals: 1, assists: 0, result: 'W', motm: false, yellow: 0, red: 0, keeper: false, saves: 0, conceded: 0, clean_sheet: false }))
    expect(RATING_EXAMPLE.v2).toBe(matchRating({ goals: 1, assists: 0, result: 'W', motm: false, yellow: 0, red: 0, keeper: false, saves: 0, conceded: 0, clean_sheet: false, shot_points: 0.6 }))
    expect(RATING_EXAMPLE.v2).toBeGreaterThan(RATING_EXAMPLE.v1)
  })
})

describe('matchs passés figés en note v1', () => {
  const db = generateLeagueData(new Date('2026-11-04T19:00:00'))
  const L: LeagueData = { seasons: db.Season, competitions: db.Competition, teams: db.Team, players: db.Player, matches: db.Match, events: db.MatchEvent, lineups: db.Lineup, xpRules: db.XPRule, suspensions: db.Suspension, monthlyAwards: db.MonthlyAward, settings: db.Settings[0] }
  const v1 = (l: Parameters<typeof matchRating>[0]) => matchRating({ ...l, shot_points: 0 })
  it('toutes les notes des matchs antérieurs = formule v1 (tirs ignorés)', () => {
    let n = 0
    for (const [, lines] of allPlayerLogs(L, 'season_2025')) for (const l of lines) {
      if (ratingVersion(l.match) !== 1) continue
      expect(l.rating_version).toBe(1); expect(l.shot_points).toBe(0); expect(l.rating).toBe(v1(l)); n++
    }
    expect(n).toBeGreaterThan(100)
  })
  it('équipe type et joueur de la journée inchangés sur les journées passées', () => {
    const logs = allPlayerLogs(L, 'season_2025')
    const frozen = new Map([...logs].map(([k, ls]) => [k, ls.map((l) => ({ ...l, rating: v1(l), shot_points: 0 }))]))
    for (const round of [1, 2, 3]) {
      const a = teamOfWeek(L, 'season_2025', round, { logs }), b = teamOfWeek(L, 'season_2025', round, { logs: frozen })
      expect(a.slots.map((s) => s.player_id)).toEqual(b.slots.map((s) => s.player_id))
      expect(a.player_of_round?.player_id).toEqual(b.player_of_round?.player_id)
    }
  })
  it('un match à partir de V2_FROM prend les tirs en compte (joueurs de champ)', () => {
    const m = L.matches.find((x) => x.home_score != null && x.season_id === 'season_2025')!
    const evs = L.events.filter((e) => e.match_id === m.id && e.type === 'goal' && e.player_id)
    const shooter = evs[0]?.player_id
    if (!shooter) return
    const team = evs[0].team_id
    const extra = [1, 2, 3].map((i) => ({ id: `t_sh${i}`, match_id: m.id, team_id: team, type: 'shot_on_target' as const, player_id: shooter, minute: 10 + i, period: '1H' as const }))
    const L2 = { ...L, matches: L.matches.map((x) => (x.id === m.id ? { ...x, date: `${V2_FROM}T20:00:00` } : x)), events: [...L.events, ...(extra as never[])] }
    const line = allPlayerLogs(L2, m.season_id, shooter).get(shooter)!.find((l) => l.match.id === m.id)!
    expect(line.rating_version).toBe(2)
    if (!line.keeper) { expect(line.shot_points).toBeGreaterThan(0); expect(line.rating).toBeGreaterThanOrEqual(v1(line)) }
  })
})
