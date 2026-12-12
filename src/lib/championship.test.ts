import { describe, expect, it } from 'vitest'
import { championshipFormat, championshipMatches, checkPlan, longestStreak, pairMatrix, restingTeam, singleRoundRobin } from './championship'
import type { Match } from '@/types/entities'

const MASTER = ['bmci', 'cobco', 'awb', 'distra', 'cac', 'avr', 'marjane', 'wafasalaf', 'cam', 'michoc', 'taqeef']
const CHALLENGER = ['pbe', 'arrow', 'ald', 'mega', 'g3c', 'pharmaprom', 'avc', 'heure', 'ctr', 'jti']

describe('championnat aller simple', () => {
  it('format MASTER (11) et CHALLENGER (10)', () => {
    expect(championshipFormat(11)).toMatchObject({ rounds: 11, perRound: 5, perTeam: 10, total: 55, resting: true })
    expect(championshipFormat(10)).toMatchObject({ rounds: 9, perRound: 5, perTeam: 9, total: 45, resting: false })
  })
  for (const seed of [1, 7, 2026, 987654321]) {
    it(`MASTER, graine ${seed} : 11 journées de 5 matchs, une équipe au repos par journée (chacune une fois), chaque paire une fois`, () => {
      const p = singleRoundRobin(MASTER, seed)
      expect(checkPlan(p, MASTER)).toEqual([])
      expect(p.rounds).toHaveLength(11)
      expect(p.rounds.every((r) => r.fixtures.length === 5 && !!r.rest)).toBe(true)
      expect(new Set(p.rounds.map((r) => r.rest)).size).toBe(11)
      const m = pairMatrix(p, MASTER)
      for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) if (i !== j) { expect(m[i][j]).not.toBeNull(); expect(m[i][j]).toBe(m[j][i]) }
      for (const t of MASTER) {
        const games = p.rounds.flatMap((r) => r.fixtures).filter((f) => f.home === t || f.away === t)
        expect(games).toHaveLength(10)
        expect(games.filter((f) => f.home === t)).toHaveLength(5) // 5 à domicile, 5 à l'extérieur
        expect(longestStreak(p, t)).toBeLessThanOrEqual(2)
      }
    })
    it(`CHALLENGER, graine ${seed} : 9 journées de 5 matchs, personne au repos, 9 matchs par équipe`, () => {
      const p = singleRoundRobin(CHALLENGER, seed)
      expect(checkPlan(p, CHALLENGER)).toEqual([])
      expect(p.rounds).toHaveLength(9)
      expect(p.rounds.every((r) => r.fixtures.length === 5 && !r.rest)).toBe(true)
      for (const t of CHALLENGER) {
        const games = p.rounds.flatMap((r) => r.fixtures).filter((f) => f.home === t || f.away === t)
        expect(games).toHaveLength(9)
        expect(Math.abs(games.filter((f) => f.home === t).length * 2 - 9)).toBe(1) // 4/5 ou 5/4
        expect(longestStreak(p, t)).toBeLessThanOrEqual(2)
      }
    })
  }
  it('même graine = même calendrier (rejouable)', () => expect(singleRoundRobin(MASTER, 42)).toEqual(singleRoundRobin(MASTER, 42)))
  it('refuse une équipe en double', () => expect(() => singleRoundRobin(['a', 'b', 'a'], 1)).toThrow())
  it('les contrôles détectent un calendrier faux', () => {
    const p = singleRoundRobin(MASTER, 3)
    p.rounds[0].fixtures[0] = { ...p.rounds[0].fixtures[0], away: p.rounds[0].fixtures[1].home }
    expect(checkPlan(p, MASTER).length).toBeGreaterThan(0)
  })

  it('matchs créés : brouillon, étape Championnat, J1… dans la compétition, numéros MA-/CH-, semaines décalées', () => {
    const m = championshipMatches(singleRoundRobin(MASTER, 5), { id: 'master', season_id: 's', phase: 'gold', half_duration_min: 20 }, '2027-01-04')
    expect(m).toHaveLength(55)
    expect(m.every((x) => x.stage === 'league' && x.published === false && !x.date && !x.pitch && x.status === 'scheduled' && x.competition_id === 'master')).toBe(true)
    expect([...new Set(m.map((x) => x.round))]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    expect(m[0].number).toBe('MA-01'); expect(m.at(-1)!.number).toBe('MA-55')
    expect(m.find((x) => x.round === 1)!.planned_date).toBe('2027-01-04')
    expect(m.find((x) => x.round === 11)!.planned_date).toBe('2027-03-15')
    const c = championshipMatches(singleRoundRobin(CHALLENGER, 5), { id: 'chal', season_id: 's', phase: 'silver' }, '2027-01-04', 2)
    expect(c).toHaveLength(45)
    expect(c[0].number).toBe('CH-01')
    expect(c.find((x) => x.round === 1)!.planned_date).toBe('2027-01-18')
    // avec 2 semaines de décalage, les deux championnats finissent la même semaine
    expect(c.find((x) => x.round === 9)!.planned_date).toBe('2027-03-15')
  })

  it('équipe au repos d’une journée, d’après les matchs', () => {
    const p = singleRoundRobin(MASTER, 9)
    const ms = championshipMatches(p, { id: 'master', season_id: 's', phase: 'gold' }, '2027-01-04').map((x, i) => ({ ...x, id: `m${i}` })) as Match[]
    for (const r of p.rounds) expect(restingTeam({ id: 'master', team_ids: MASTER }, ms, r.round)).toBe(r.rest)
    expect(restingTeam({ id: 'chal', team_ids: CHALLENGER }, ms, 1)).toBeUndefined()
  })
})
