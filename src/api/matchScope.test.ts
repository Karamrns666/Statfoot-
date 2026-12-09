// Le match centre ne charge plus toute la base : ce test vérifie que, pour chaque match testé, les calculs faits avec
// le sous-ensemble chargé (selectMatchScope) sont IDENTIQUES à ceux faits avec la base complète : classement de la
// compétition, rang adverse, lignes XP du match, notes des joueurs du match, homme du match suggéré.
import { describe, expect, it } from 'vitest'
import { generateLeagueData } from './seed/generate'
import { selectMatchScope } from './matchScope'
import { leagueFromDb } from '@/lib/leagueData'
import { competitionStandings, matchXPLines, teamRankBefore, xpConfig } from '@/lib/stats'
import { playerMatchLog } from '@/lib/badges'
import { suggestMotm } from '@/lib/visuals/model'
import { scoreFromEvents } from '@/lib/matchEngine'
import { ENTITY_NAMES, type EntityMap, type EntityName, type Match, type Settings } from '@/types/entities'

type DB = { [N in EntityName]: EntityMap[N][] }
const full = generateLeagueData(new Date('2026-12-09T12:00:00Z')) as DB
const rows = ENTITY_NAMES.flatMap((n) => (full[n] as { id: string }[]).map((d) => ({ entity: n, id: d.id, data: d as unknown as Record<string, unknown> })))
const toDb = (list: typeof rows): DB => Object.fromEntries(ENTITY_NAMES.map((n) => [n, list.filter((r) => r.entity === n).map((r) => r.data)])) as unknown as DB
const settings = (db: DB) => db.Settings[0] ?? ({ id: 'settings' } as Settings)

// matchs joués avec des événements, rouverts (comme pendant la saisie : rang adverse recalculé, pas figé)
const played = full.Match.filter((m) => m.status === 'finished' && full.MatchEvent.some((e) => e.match_id === m.id)).slice(0, 40)
const open = (m: Match): Match => ({ ...m, validated: false, opponent_rank_snapshot: undefined })

describe('match centre : sous-ensemble chargé = mêmes calculs que la base complète', () => {
  it('des matchs à tester existent', () => expect(played.length).toBeGreaterThan(5))
  for (const m0 of played) {
    it(`match ${m0.number ?? m0.id}`, () => {
      const m = open(m0)
      const all = rows.map((r) => (r.entity === 'Match' && r.id === m.id ? { ...r, data: m as unknown as Record<string, unknown> } : r))
      const dbFull = toDb(all), dbScope = toDb(selectMatchScope(all, m.id) as typeof rows)
      expect(dbScope.MatchEvent.length).toBeLessThan(dbFull.MatchEvent.length)
      const A = leagueFromDb(dbFull, settings(dbFull)), B = leagueFromDb(dbScope, settings(dbScope))
      const evs = dbFull.MatchEvent.filter((e) => e.match_id === m.id)
      const score = scoreFromEvents(m, evs)
      const cfgA = xpConfig(A.xpRules, m.season_id), cfgB = xpConfig(B.xpRules, m.season_id)
      expect(competitionStandings(B, m.competition_id)).toEqual(competitionStandings(A, m.competition_id))
      expect(teamRankBefore(B, m, m.home_team_id)).toEqual(teamRankBefore(A, m, m.home_team_id))
      expect(teamRankBefore(B, m, m.away_team_id)).toEqual(teamRankBefore(A, m, m.away_team_id))
      expect(matchXPLines(B, m, cfgB, { score })).toEqual(matchXPLines(A, m, cfgA, { score }))
      expect(suggestMotm(B, { ...m, home_score: score.home, away_score: score.away })).toEqual(suggestMotm(A, { ...m, home_score: score.home, away_score: score.away }))
      const players = new Set(evs.map((e) => e.player_id).filter(Boolean) as string[])
      for (const pid of players) {
        const line = (L: typeof A) => playerMatchLog(L, pid, m.season_id).find((l) => (l as { match?: Match }).match?.id === m.id || (l as { match_id?: string }).match_id === m.id)
        expect(line(B)).toEqual(line(A))
      }
    })
  }
})
