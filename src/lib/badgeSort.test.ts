import { describe, expect, it } from 'vitest'
import { badgeSortKey, compareBadgeProgress, compareBadgeRarity } from './badgeSort'
import { BADGES, type BadgeState } from './badges'
import type { Rarity } from './badgeCatalog'

// badges fictifs : id → rareté
const R: Record<string, Rarity> = { c1: 'common', c2: 'common', r1: 'rare', e1: 'epic', l1: 'legendary' }
const st = (id: string, unlocked: boolean, pct = unlocked ? 100 : 0, secret = false): BadgeState => ({ def: { ...BADGES[0], id, secret }, value: 0, unlocked, pct })
const key = (name: string, bs: BadgeState[]) => badgeSortKey(bs, (id) => R[id] ?? 'common', name)
const order = (keys: ReturnType<typeof key>[], cmp: typeof compareBadgeProgress) => [...keys].sort(cmp).map((k) => k.name)

describe('tri des joueurs par badges', () => {
  const A = key('Alami', [st('c1', true), st('c2', true), st('r1', false, 50)]) // 2 badges, 50 %
  const B = key('Bennani', [st('c1', true), st('r1', true), st('e1', false, 10)]) // 2 badges (dont 1 rare), 10 %
  const C = key('Chraibi', [st('l1', true), st('c1', false, 90)]) // 1 badge légendaire
  const D = key('Daoudi', [st('c1', true), st('c2', true), st('r1', false, 50)]) // identique à Alami
  const E = key('El Idrissi', [st('c1', true), st('c2', true), st('r1', false, 50), st('l1', false, 100, true)]) // badge secret ignoré dans le %
  const Z = key('Zaki', [st('c1', false, 0)]) // aucun badge

  it('progression : nombre de badges, puis % de progression, puis rareté, puis alphabétique', () => {
    expect(order([Z, C, B, D, A, E], compareBadgeProgress)).toEqual(['Alami', 'Daoudi', 'El Idrissi', 'Bennani', 'Chraibi', 'Zaki'])
  })
  it('à égalité de nombre et de progression : le badge le plus rare passe devant', () => {
    const X = key('Xbadge', [st('c1', true), st('e1', true), st('r1', false, 40)])
    const Y = key('Ybadge', [st('c1', true), st('r1', true), st('e1', false, 40)])
    const W = key('Wbadge', [st('c1', true), st('c2', true), st('r1', false, 40)])
    expect(order([W, Y, X], compareBadgeProgress)).toEqual(['Xbadge', 'Ybadge', 'Wbadge'])
  })
  it('rareté seule : légendaire > épique > rare > commun, puis nombre, puis alphabétique', () => {
    expect(order([Z, A, B, C, D], compareBadgeRarity)).toEqual(['Chraibi', 'Bennani', 'Alami', 'Daoudi', 'Zaki'])
  })
  it('le % ne compte pas les badges secrets ni les badges déjà obtenus', () => {
    expect(E.progress).toBe(50)
    expect(A.rarity).toEqual([0, 0, 0, 2])
  })
})
