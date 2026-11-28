import { describe, expect, it } from 'vitest'
import { splitSeasons } from '../../api/data.js'

describe('/api/data : saison active d’abord, historique ensuite', () => {
  const rows = [
    { entity: 'Season', id: 's25', data: { id: 's25' } }, { entity: 'Season', id: 's26', data: { id: 's26', is_active: true } },
    { entity: 'Match', id: 'm25', data: { id: 'm25', season_id: 's25' } }, { entity: 'Match', id: 'm26', data: { id: 'm26', season_id: 's26' } },
    { entity: 'MatchEvent', id: 'e25', data: { id: 'e25', match_id: 'm25' } }, { entity: 'MatchEvent', id: 'e26', data: { id: 'e26', match_id: 'm26' } },
    { entity: 'Lineup', id: 'l25', data: { id: 'l25', match_id: 'm25' } },
    { entity: 'Team', id: 't25', data: { id: 't25', season_id: 's25' } }, { entity: 'Team', id: 't26', data: { id: 't26', season_id: 's26' } },
    { entity: 'Player', id: 'p_old', data: { id: 'p_old', season_ids: ['s25'] } }, { entity: 'Player', id: 'p_both', data: { id: 'p_both', season_ids: ['s25', 's26'] } },
    { entity: 'Player', id: 'p_none', data: { id: 'p_none' } }, { entity: 'Settings', id: 'x', data: { id: 'x' } },
  ]
  it('répartition', () => {
    const { current, history } = splitSeasons(rows)
    expect(history.map((r) => r.id).sort()).toEqual(['e25', 'l25', 'm25', 'p_old', 't25'])
    expect(current.length + history.length).toBe(rows.length)
    expect(current.map((r) => r.id)).toContain('p_both')
  })
  it('sans saison active : tout dans la 1re partie', () => {
    expect(splitSeasons(rows.filter((r) => r.id !== 's26')).history).toEqual([])
  })
})
