// Barème XP v2 (MASTER / CHALLENGER) : seul le multiplicateur selon le rang de l'adversaire change.
import { describe, expect, it } from 'vitest'
import { computePlayerXP, matchXPLines, opponentMultiplier, xpConfig, xpScaleOf, type XPData } from './xp'
import type { Competition, Lineup, Match, MatchEvent, Player, XPRule } from '@/types/entities'

const PRE = { id: 'pre', season_id: 's', name: 'Pré-saison', phase: 'league_phase', team_ids: ['A', 'B'] } as Competition
const MASTER = { id: 'master', season_id: 's', name: 'MASTER', phase: 'gold', team_ids: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'], calendar: { seed: 1, start: '2027-01-04', offset_weeks: 0, created_at: '', matches: 55 } } as Competition
const players = [
  { id: 'K1', first_name: 'Gardien', last_name: 'Un', team_id: 'A', position: 'GK', season_ids: ['s'] },
  { id: 'S', first_name: 'Buteur', last_name: 'A', team_id: 'A', position: 'FIELD', season_ids: ['s'] },
] as Player[]

let n = 0
function build(specs: { comp: Competition; opp: string; rank: number; score: [number, number]; evs: Partial<MatchEvent>[]; validated?: boolean; xp_scale?: 'v1' | 'v2' }[], rules: XPRule[] = []) {
  const matches: Match[] = [], events: MatchEvent[] = [], lineups: Lineup[] = []
  for (const s of specs) {
    const id = `m${++n}`
    matches.push({ id, season_id: 's', competition_id: s.comp.id, round: 1, stage: s.comp.phase === 'league_phase' ? 'league_phase' : 'league', status: 'finished', home_team_id: 'A', away_team_id: s.opp, home_score: s.score[0], away_score: s.score[1], validated: s.validated ?? true, xp_scale: s.xp_scale, opponent_rank_snapshot: { home_rank: 1, away_rank: s.rank } } as Match)
    s.evs.forEach((e, i) => events.push({ id: `${id}_${i}`, match_id: id, team_id: 'A', ...e, ...(e.team_id === 'OPP' ? { team_id: s.opp } : {}) } as MatchEvent))
    lineups.push({ id: `${id}_lu`, match_id: id, team_id: 'A', starter_ids: ['K1', 'S'], goalkeeper_id: 'K1' } as Lineup)
  }
  const data: XPData = { seasons: [], competitions: [PRE, MASTER], teams: [], players, matches, events, lineups, xpRules: rules, suspensions: [], monthlyAwards: [], settings: {} }
  return data
}
const linesOf = (d: XPData, pid: string, i = 0) => matchXPLines(d, d.matches[i], xpConfig(d.xpRules, 's')).filter((l) => l.player_id === pid)
const keeperEvents = [...Array.from({ length: 8 }, () => ({ type: 'save' as const, player_id: 'K1' })), { type: 'penalty_saved' as const, player_id: 'K1' }, { type: 'goal' as const, team_id: 'OPP', minute: 10 }, { type: 'goal' as const, team_id: 'OPP', minute: 20 }]

describe('multiplicateur selon le rang de l’adversaire', () => {
  const v2 = xpConfig([], 's', 'v2'), v1 = xpConfig([], 's')
  it('barème v2 : rangs 3, 4, 6, 7, 8, 9, 11 → ×3, ×2, ×2, ×1,5, ×1,5, ×1, ×1', () => {
    expect([3, 4, 6, 7, 8, 9, 11].map((r) => opponentMultiplier(r, v2))).toEqual([3, 2, 2, 1.5, 1.5, 1, 1])
    expect([1, 2, 5, 10].map((r) => opponentMultiplier(r, v2))).toEqual([3, 3, 2, 1])
    expect(opponentMultiplier(null, v2)).toBe(1)
  })
  it('barème v1 inchangé : ×2, ×1,5, ×1', () => {
    expect([3, 4, 6, 7, 8, 9, 11].map((r) => opponentMultiplier(r, v1))).toEqual([2, 1.5, 1.5, 1, 1, 1, 1])
  })
  it('valeurs v2 réglées dans l’admin : sans effet sur le v1', () => {
    const rules = [{ id: 'r', season_id: 's', key: 'mult_7_8', value: 1.25, scale: 'v2' }, { id: 'r2', season_id: 's', key: 'mult_top3', value: 2.5, scale: 'v2' }] as XPRule[]
    expect(opponentMultiplier(7, xpConfig(rules, 's', 'v2'))).toBe(1.25)
    expect(opponentMultiplier(2, xpConfig(rules, 's', 'v2'))).toBe(2.5)
    expect(opponentMultiplier(2, xpConfig(rules, 's'))).toBe(2)
    expect(opponentMultiplier(7, xpConfig(rules, 's'))).toBe(1)
  })
})

describe('version du barème par match', () => {
  it('pré-saison : toujours v1, même rouverte ou marquée v2 ; MASTER : v2', () => {
    const d = build([{ comp: PRE, opp: 'B', rank: 2, score: [1, 0], evs: [] }, { comp: PRE, opp: 'B', rank: 2, score: [1, 0], evs: [], validated: false, xp_scale: 'v2' }, { comp: MASTER, opp: 'B', rank: 2, score: [1, 0], evs: [] }])
    expect(d.matches.map((m) => xpScaleOf(m, d.competitions))).toEqual(['v1', 'v1', 'v2'])
  })
  it('ancienne cup sans calendrier du générateur : v1 (saisons passées inchangées)', () => {
    expect(xpScaleOf({ competition_id: 'g', season_id: 'old', stage: 'league_phase' } as Match, [{ id: 'g', season_id: 'old', phase: 'gold' } as Competition])).toBe('v1')
  })
  it('buteur : ×2 en pré-saison contre le 2e ; en MASTER ×3, ×2, ×1,5, ×1 contre le 2e, 5e, 7e, 10e', () => {
    const pre = build([{ comp: PRE, opp: 'B', rank: 2, score: [1, 0], evs: [{ type: 'goal', player_id: 'S', related_player_id: undefined }] }])
    expect(linesOf(pre, 'S').find((l) => l.key === 'goal')!.points).toBe(100)
    for (const [rank, goal, assist] of [[2, 150, 60], [5, 100, 40], [7, 75, 30], [10, 50, 20]] as const) {
      const d = build([{ comp: MASTER, opp: 'C', rank, score: [1, 0], evs: [{ type: 'goal', player_id: 'S', related_player_id: 'K1' }] }])
      expect(linesOf(d, 'S').find((l) => l.key === 'goal')!.points).toBe(goal)
      expect(linesOf(d, 'K1').find((l) => l.key === 'assist')!.points).toBe(assist)
    }
  })
})

describe('gardiens : calcul identique en pré-saison et en MASTER', () => {
  it('clean sheet × importance, arrêt +5, penalty arrêté, but encaissé −10 : mêmes lignes quel que soit le barème', () => {
    const pick = (d: XPData) => linesOf(d, 'K1').filter((l) => ['save', 'penalty_saved', 'goal_conceded_gk', 'clean_sheet_gk'].includes(l.key)).map((l) => [l.key, l.points])
    const pre = build([{ comp: PRE, opp: 'B', rank: 2, score: [3, 2], evs: keeperEvents }])
    const mas = build([{ comp: MASTER, opp: 'B', rank: 2, score: [3, 2], evs: keeperEvents }])
    expect(pick(pre)).toEqual([['save', 40], ['penalty_saved', 30], ['goal_conceded_gk', -20]])
    expect(pick(mas)).toEqual(pick(pre))
    const cs = build([{ comp: MASTER, opp: 'G', rank: 7, score: [1, 0], evs: [] }], [{ id: 'i', season_id: 's', key: 'importance_gold', value: 2 } as XPRule])
    expect(linesOf(cs, 'K1').find((l) => l.key === 'clean_sheet_gk')!.points).toBe(100)
  })
  it('cumul : XP de pré-saison (v1) + XP de MASTER (v2)', () => {
    const d = build([
      { comp: PRE, opp: 'B', rank: 2, score: [1, 0], evs: [{ type: 'goal', player_id: 'S' }] },
      { comp: MASTER, opp: 'G', rank: 7, score: [1, 0], evs: [{ type: 'goal', player_id: 'S' }] },
    ])
    // pré-saison : 50 × 2 + victoire 50 ; MASTER : 50 × 1,5 + victoire 50
    expect(computePlayerXP(d, { seasonId: 's' }).get('S')!.xp).toBe(150 + 125)
    expect(computePlayerXP(d, { seasonId: 's', competitionIds: ['pre'] }).get('S')!.xp).toBe(150)
  })
})
