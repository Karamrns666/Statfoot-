// Barème XP v2 (MASTER / CHALLENGER) et Gant d'or au taux d'arrêt.
import { describe, expect, it } from 'vitest'
import { computePlayerXP, gloveUnranked, matchXPLines, opponentMultiplier, race, saveRate, xpConfig, xpScaleOf, type PlayerXP, type XPData } from './xp'
import type { Competition, Lineup, Match, MatchEvent, Player, XPRule } from '@/types/entities'

const PRE = { id: 'pre', season_id: 's', name: 'Pré-saison', phase: 'league_phase', team_ids: ['A', 'B'] } as Competition
const MASTER = { id: 'master', season_id: 's', name: 'MASTER', phase: 'gold', team_ids: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'], calendar: { seed: 1, start: '2027-01-04', offset_weeks: 0, created_at: '', matches: 55 } } as Competition
const players: Player[] = [
  { id: 'K1', first_name: 'Gardien', last_name: 'Un', team_id: 'A', position: 'GK', season_ids: ['s'] },
  { id: 'K2', first_name: 'Gardien', last_name: 'Deux', team_id: 'A', position: 'GK', season_ids: ['s'] },
  { id: 'S', first_name: 'Buteur', last_name: 'A', team_id: 'A', position: 'FIELD', season_ids: ['s'] },
] as Player[]

let n = 0
function build(specs: { comp: Competition; opp: string; rank: number; score: [number, number]; evs: Partial<MatchEvent>[]; gk?: string; validated?: boolean; xp_scale?: 'v1' | 'v2' }[], rules: XPRule[] = []) {
  const matches: Match[] = [], events: MatchEvent[] = [], lineups: Lineup[] = []
  for (const s of specs) {
    const id = `m${++n}`
    matches.push({ id, season_id: 's', competition_id: s.comp.id, round: 1, stage: s.comp.phase === 'league_phase' ? 'league_phase' : 'league', status: 'finished', home_team_id: 'A', away_team_id: s.opp, home_score: s.score[0], away_score: s.score[1], validated: s.validated ?? true, xp_scale: s.xp_scale, opponent_rank_snapshot: { home_rank: 1, away_rank: s.rank } } as Match)
    s.evs.forEach((e, i) => events.push({ id: `${id}_${i}`, match_id: id, team_id: 'A', ...e, ...(e.team_id === 'OPP' ? { team_id: s.opp } : {}) } as MatchEvent))
    lineups.push({ id: `${id}_lu`, match_id: id, team_id: 'A', starter_ids: [s.gk ?? 'K1', 'S'], goalkeeper_id: s.gk ?? 'K1' } as Lineup)
  }
  const data: XPData = { seasons: [], competitions: [PRE, MASTER], teams: [], players, matches, events, lineups, xpRules: rules, suspensions: [], monthlyAwards: [], settings: {} }
  return data
}
const saves = (k: string, nb: number) => Array.from({ length: nb }, () => ({ type: 'save' as const, player_id: k }))
const against = (nb: number, minute = 10) => Array.from({ length: nb }, () => ({ type: 'goal' as const, team_id: 'OPP', minute, period: '1H' as const }))
const linesOf = (d: XPData, pid: string) => matchXPLines(d, d.matches[0], xpConfig(d.xpRules, 's')).filter((l) => l.player_id === pid)

describe('multiplicateur selon le rang de l’adversaire', () => {
  const v2 = xpConfig([], 's', 'v2'), v1 = xpConfig([], 's')
  it('barème v2 : ×3, ×2, ×1,5, ×1', () => {
    expect([3, 4, 6, 7, 8, 9, 11].map((r) => opponentMultiplier(r, v2))).toEqual([3, 2, 2, 1.5, 1.5, 1, 1])
    expect([1, 2].map((r) => opponentMultiplier(r, v2))).toEqual([3, 3])
    expect(opponentMultiplier(5, v2)).toBe(2)
    expect(opponentMultiplier(10, v2)).toBe(1)
    expect(opponentMultiplier(null, v2)).toBe(1)
  })
  it('barème v1 inchangé : ×2, ×1,5, ×1', () => {
    expect([3, 4, 6, 7, 8, 9, 11].map((r) => opponentMultiplier(r, v1))).toEqual([2, 1.5, 1.5, 1, 1, 1, 1])
  })
  it('les valeurs v2 réglées dans l’admin ne touchent pas le v1', () => {
    const rules = [{ id: 'r', season_id: 's', key: 'mult_7_8', value: 1.25, scale: 'v2' }, { id: 'r2', season_id: 's', key: 'mult_top3', value: 2.5, scale: 'v2' }] as XPRule[]
    expect(opponentMultiplier(7, xpConfig(rules, 's', 'v2'))).toBe(1.25)
    expect(opponentMultiplier(2, xpConfig(rules, 's', 'v2'))).toBe(2.5)
    expect(opponentMultiplier(2, xpConfig(rules, 's'))).toBe(2)
  })
})

describe('version du barème par match', () => {
  it('pré-saison : toujours v1, même rouverte ou marquée v2 ; MASTER : v2', () => {
    const d = build([{ comp: PRE, opp: 'B', rank: 2, score: [1, 0], evs: [] }, { comp: PRE, opp: 'B', rank: 2, score: [1, 0], evs: [], validated: false, xp_scale: 'v2' }, { comp: MASTER, opp: 'B', rank: 2, score: [1, 0], evs: [] }])
    expect(d.matches.map((m) => xpScaleOf(m, d.competitions))).toEqual(['v1', 'v1', 'v2'])
  })
  it('ancienne cup sans calendrier du générateur : v1 (saisons passées inchangées)', () => {
    const gold = { id: 'g', season_id: 'old', phase: 'gold' } as Competition
    expect(xpScaleOf({ competition_id: 'g', season_id: 'old', stage: 'league_phase' } as Match, [gold])).toBe('v1')
  })
  it('buteur : barème v1 en pré-saison, v2 en MASTER', () => {
    const pre = build([{ comp: PRE, opp: 'B', rank: 2, score: [1, 0], evs: [{ type: 'goal', player_id: 'S' }] }])
    expect(linesOf(pre, 'S').find((l) => l.key === 'goal')!.points).toBe(100)
    for (const [rank, pts] of [[2, 150], [5, 100], [7, 75], [10, 50]] as const) {
      const d = build([{ comp: MASTER, opp: 'C', rank, score: [1, 0], evs: [{ type: 'goal', player_id: 'S' }] }])
      expect(linesOf(d, 'S').find((l) => l.key === 'goal')!.points).toBe(pts)
    }
  })
})

describe('XP du gardien au taux d’arrêt (v2)', () => {
  it('8 arrêts, 2 buts encaissés contre le 7e : 80 % × 100 × 1,5 = 120 XP ; plus de lignes arrêt / but encaissé', () => {
    const d = build([{ comp: MASTER, opp: 'G', rank: 7, score: [3, 2], evs: [...saves('K1', 8), ...against(2)] }])
    const ls = linesOf(d, 'K1')
    expect(ls.find((l) => l.key === 'gk_save_rate')!.points).toBe(120)
    expect(ls.some((l) => l.key === 'save' || l.key === 'goal_conceded_gk')).toBe(false)
  })
  it('importance de la compétition appliquée', () => {
    const d = build([{ comp: MASTER, opp: 'G', rank: 7, score: [3, 2], evs: [...saves('K1', 8), ...against(2)] }], [{ id: 'i', season_id: 's', key: 'importance_gold', value: 2 } as XPRule])
    expect(linesOf(d, 'K1').find((l) => l.key === 'gk_save_rate')!.points).toBe(240)
  })
  it('penalty arrêté compté comme arrêt (et bonus gardé)', () => {
    const d = build([{ comp: MASTER, opp: 'J', rank: 10, score: [1, 1], evs: [...saves('K1', 2), { type: 'penalty_saved', player_id: 'K1' }, ...against(1)] }])
    const ls = linesOf(d, 'K1')
    expect(ls.find((l) => l.key === 'gk_save_rate')!.points).toBe(75)
    expect(ls.find((l) => l.key === 'penalty_saved')!.points).toBe(30)
  })
  it('aucun tir cadré subi : pas d’XP taux d’arrêt, clean sheet gardé', () => {
    const d = build([{ comp: MASTER, opp: 'B', rank: 2, score: [1, 0], evs: [] }])
    const ls = linesOf(d, 'K1')
    expect(ls.some((l) => l.key === 'gk_save_rate')).toBe(false)
    expect(ls.find((l) => l.key === 'clean_sheet_gk')!.points).toBe(50)
  })
  it('changement de gardien : chacun son taux', () => {
    const d = build([{ comp: MASTER, opp: 'K', rank: 11, score: [2, 2], evs: [...saves('K1', 3), ...against(1, 5), { type: 'gk_change', player_id: 'K2', minute: 20, period: '1H' }, ...saves('K2', 1), ...against(1, 30)] }])
    expect(linesOf(d, 'K1').find((l) => l.key === 'gk_save_rate')!.points).toBe(75)
    expect(linesOf(d, 'K2').find((l) => l.key === 'gk_save_rate')!.points).toBe(50)
  })
  it('pré-saison : arrêt +5 et but encaissé −10 (ancien barème)', () => {
    const d = build([{ comp: PRE, opp: 'B', rank: 7, score: [3, 2], evs: [...saves('K1', 8), ...against(2)] }])
    const ls = linesOf(d, 'K1')
    expect(ls.find((l) => l.key === 'save')!.points).toBe(40)
    expect(ls.find((l) => l.key === 'goal_conceded_gk')!.points).toBe(-20)
    expect(ls.some((l) => l.key === 'gk_save_rate')).toBe(false)
  })
  it('cumul sur plusieurs matchs (pré-saison v1 + MASTER v2)', () => {
    const d = build([
      { comp: PRE, opp: 'B', rank: 2, score: [0, 1], evs: [...saves('K1', 4), ...against(1)] },
      { comp: MASTER, opp: 'G', rank: 7, score: [3, 2], evs: [...saves('K1', 8), ...against(2)] },
      { comp: MASTER, opp: 'B', rank: 2, score: [1, 1], evs: [...saves('K1', 3), ...against(1)] },
    ])
    const x = computePlayerXP(d, { seasonId: 's' }).get('K1')!
    // pré-saison : défaite −50, 4 arrêts +20, 1 encaissé −10 ; MASTER : victoire +50, 120 ; nul, 75 % × 100 × 3 = 225
    expect(x.xp).toBe(-50 + 20 - 10 + 50 + 120 + 225)
    expect(x.gk_matches).toBe(3)
    expect(x.save_rate).toBeCloseTo(15 / 19)
  })
})

describe('Gant d’or au taux d’arrêt', () => {
  const px = (id: string, _last: string, gk_matches: number, stops: number, conceded: number, cs = 0): PlayerXP => ({ player_id: id, team_id: 'A', position: 'GK', xp: 0, matches: gk_matches, minutes: 0, wins: 0, draws: 0, losses: 0, goals: 0, assists: 0, own_goals: 0, yellow: 0, red: 0, gk_matches, clean_sheets: cs, saves: stops, penalties_saved: 0, shootout_saved: 0, conceded, stops, save_rate: saveRate(stops, conceded), shot: { shots: 0, on_target: 0, goals: 0, matches: 0 }, lines: [], byMatch: [] })
  const data = (ids: [string, string][]) => ({ players: ids.map(([id, last]) => ({ id, first_name: 'X', last_name: last }) as Player), xpRules: [] as XPRule[] })
  it('minimum 3 matchs : les autres sont listés à part', () => {
    const list = [px('a', 'A', 4, 41, 8), px('b', 'B', 2, 18, 7), px('c', 'C', 3, 10, 10)]
    const d = data([['a', 'A'], ['b', 'B'], ['c', 'C']])
    expect(race(d, list, 'golden_glove', 's').map((r) => r.item.player_id)).toEqual(['a', 'c'])
    expect(gloveUnranked(d, list, 's').map((s) => s.player_id)).toEqual(['b'])
  })
  it('départages : taux, puis arrêts, puis buts encaissés par match, puis clean sheets, puis nom', () => {
    const list = [
      px('few', 'Zed', 3, 8, 2),       // 80 %, 8 arrêts
      px('many', 'Yann', 3, 16, 4),    // 80 %, 16 arrêts → devant
      px('perm', 'Xavier', 4, 16, 4),  // 80 %, 16 arrêts, 1 BC/match → devant « many » (1,33)
      px('cs', 'Albert', 4, 8, 2, 1),  // 80 %, 8 arrêts, 0,5 BC/match
      px('cs2', 'Bruno', 4, 8, 2, 2),  // idem, 2 clean sheets → devant « cs »
      px('n1', 'Alpha', 3, 4, 1),      // 80 %, 4 arrêts, 0,33 BC/match, 0 CS
      px('n2', 'Beta', 3, 4, 1),       // identique → même rang, ordre alphabétique
      px('top', 'Omega', 3, 9, 1),     // 90 % → 1er
    ]
    const d = data(list.map((s) => [s.player_id, s.player_id === 'top' ? 'Omega' : s.player_id] as [string, string]))
    d.players = list.map((s, i) => ({ id: s.player_id, first_name: 'X', last_name: ['Zed', 'Yann', 'Xavier', 'Albert', 'Bruno', 'Alpha', 'Beta', 'Omega'][i] }) as Player)
    const r = race(d, list, 'golden_glove', 's')
    expect(r.map((x) => x.item.player_id)).toEqual(['top', 'perm', 'many', 'cs2', 'cs', 'few', 'n1', 'n2'])
    expect(r[6].rank).toBe(r[7].rank)
  })
})
