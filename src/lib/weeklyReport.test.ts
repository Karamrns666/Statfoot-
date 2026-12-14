// Rapport de la semaine : classements et départages par la note de match.
import { describe, expect, it } from 'vitest'
import { reportRounds, weeklyReport } from './weeklyReport'
import type { PlayerMatchLine } from './badges'
import type { Match, MatchEvent } from '@/types/entities'

const M = (id: string, home: string, away: string, hs: number, as: number, extra: Partial<Match> = {}) => ({ id, season_id: 's', competition_id: 'c', round: 4, status: 'finished', validated: true, home_team_id: home, away_team_id: away, home_score: hs, away_score: as, ...extra }) as Match
const m1 = M('m1', 'A', 'B', 3, 1), m2 = M('m2', 'C', 'D', 2, 2), other = M('m3', 'A', 'C', 5, 0, { round: 3 }), forfeit = M('m4', 'E', 'F', 3, 0, { forfeit_team_id: 'F' }), otherComp = M('m5', 'A', 'B', 4, 0, { competition_id: 'x' })
const matches = [m1, m2, other, forfeit, otherComp]
let k = 0
const ev = (m: Match, team: string, type: MatchEvent['type'], player?: string, assist?: string, period: MatchEvent['period'] = '1H') => ({ id: `e${++k}`, match_id: m.id, team_id: team, type, player_id: player, related_player_id: assist, period }) as MatchEvent
const events: MatchEvent[] = [
  ev(m1, 'A', 'goal', 'a1', 'a2'), ev(m1, 'A', 'goal', 'a1', 'a3'), ev(m1, 'A', 'goal', 'a2'), ev(m1, 'B', 'goal', 'b1', 'b2'),
  ev(m2, 'C', 'goal', 'c1', 'c2'), ev(m2, 'C', 'goal', 'c2', 'c1'), ev(m2, 'D', 'goal', 'd1', 'd2'), ev(m2, 'D', 'goal', 'd2', 'd1'),
  ev(m2, 'D', 'own_goal', 'd3'), ev(m2, 'C', 'goal', 'c3', undefined, 'PENS'), // CSC et tir au but : ne comptent pas
  ev(other, 'A', 'goal', 'a1'), ev(otherComp, 'A', 'goal', 'a1'), ev(forfeit, 'E', 'goal', 'e1', 'e2'), // autre journée, autre compétition, tapis vert
]
const players = ['a1', 'a2', 'a3', 'ak', 'b1', 'b2', 'bk', 'c1', 'c2', 'c3', 'ck', 'd1', 'd2', 'd3', 'dk', 'dk2', 'e1', 'e2'].map((id) => ({ id, first_name: id.toUpperCase(), last_name: `Nom-${id}` }))
const line = (pid: string, m: Match, team: string, rating: number, gk?: { saves: number; conceded: number }): [string, PlayerMatchLine] =>
  [pid, { match: m, round: m.round!, team_id: team, opponent_id: team === m.home_team_id ? m.away_team_id : m.home_team_id, rating, keeper: !!gk, saves: gk?.saves ?? 0, conceded: gk?.conceded ?? 0, clean_sheet: !!gk && gk.conceded === 0 } as PlayerMatchLine]
const logs = new Map<string, PlayerMatchLine[]>()
for (const [pid, l] of [
  line('a1', m1, 'A', 8.4), line('a2', m1, 'A', 7.7), line('a3', m1, 'A', 6.9), line('ak', m1, 'A', 6.7, { saves: 5, conceded: 1 }),
  line('b1', m1, 'B', 6.4), line('b2', m1, 'B', 6.1), line('bk', m1, 'B', 5.6, { saves: 6, conceded: 3 }),
  line('c1', m2, 'C', 7.3), line('c2', m2, 'C', 7.3), line('c3', m2, 'C', 6.0), line('ck', m2, 'C', 6.5, { saves: 4, conceded: 2 }),
  line('d1', m2, 'D', 7.3), line('d2', m2, 'D', 7.0), line('d3', m2, 'D', 5.6), line('dk', m2, 'D', 6.5, { saves: 4, conceded: 1 }), line('dk2', m2, 'D', 6.5, { saves: 4, conceded: 1 }),
  line('a1', other, 'A', 9), line('e1', forfeit, 'E', 7),
]) logs.set(pid, [...(logs.get(pid) ?? []), l])
const R = weeklyReport({ matches, events, players }, logs, 'c', 4)

describe('Rapport de la semaine', () => {
  it('buteurs : buts, puis note de match, puis passes, puis nom ; CSC, tirs au but, tapis vert, autre journée exclus', () => {
    expect(R.scorers.map((r) => [r.player_id, r.goals])).toEqual([['a1', 2], ['a2', 1], ['c1', 1], ['c2', 1], ['d1', 1], ['d2', 1], ['b1', 1]])
    // c1, c2, d1 : 1 but et note 7,3 → départage par les passes (1 chacun) puis par le nom
    expect(R.scorers.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(R.scorers[0]).toMatchObject({ opponent_id: 'B', gf: 3, ga: 1, rating: 8.4 })
  })
  it('passeurs : passes, puis note de match, puis buts, puis nom', () => {
    expect(R.assisters.map((r) => r.player_id)).toEqual(['a2', 'c1', 'c2', 'd1', 'd2', 'a3', 'b2'])
  })
  it('gardiens : note de match, puis arrêts, puis moins de buts encaissés, puis nom', () => {
    expect(R.keepers.map((r) => r.player_id)).toEqual(['ak', 'dk', 'dk2', 'ck', 'bk'])
    expect(R.keepers[0]).toMatchObject({ saves: 5, conceded: 1, clean_sheet: false })
  })
  it('jamais plus de 10 lignes, jamais de « 0 but »', () => {
    const r = weeklyReport({ matches, events, players }, logs, 'c', 4, 3)
    expect(r.scorers).toHaveLength(3)
    expect(R.scorers.every((x) => x.goals > 0) && R.assisters.every((x) => x.assists > 0)).toBe(true)
  })
  it('journées jouées de la compétition', () => {
    expect(reportRounds(matches, 'c')).toEqual([3, 4])
  })
})
