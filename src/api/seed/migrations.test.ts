import { describe, expect, it } from 'vitest'
import { applyLot1, applyReglementV4, applyDisciplineV8, applyReglementV9, applyRules6v6, migrate } from './migrations'
import { captainUpdates } from '@/lib/captain'
import { generateLeagueData } from './generate'
import type { Player, Team } from '@/types/entities'

describe('règles 6 contre 6', () => {
  it('données de la ligue : rôles GK / FIELD uniquement, aucun hors-jeu, aucun trophée par poste', () => {
    const db = generateLeagueData(new Date('2026-11-04T19:00:00'))
    expect(new Set(db.Player.map((p) => p.position))).toEqual(new Set(['GK', 'FIELD']))
    expect(JSON.stringify({ ...db, Page: [], Rulebook: [] })).not.toMatch(/offside|hors-jeu|best_defender|best_midfielder|best_forward|best_young|young_max_age/i)
    expect(db.Rulebook.find((r) => r.status === 'current')!.content).toMatch(/La règle du hors-jeu ne s'applique pas/)
  })
  it('migration des données déjà enregistrées', () => {
    const legacy = (position: string) => ({ id: position, first_name: 'a', last_name: 'b', team_id: 't', position }) as unknown as Player
    const out = applyRules6v6({
      Player: ['GK', 'DEF', 'MID', 'FWD', 'FIELD'].map(legacy),
      MatchEvent: [{ id: 'e1', match_id: 'm', team_id: 't', type: 'offside' as never }, { id: 'e2', match_id: 'm', team_id: 't', type: 'goal' }],
      MatchTeamStats: [{ id: 's', match_id: 'm', team_id: 't', offsides: 3, fouls: 2 } as never],
      Award: [{ id: 'a1', season_id: 's', category: 'best_defender' as never }, { id: 'a2', season_id: 's', category: 'ballon_or' }],
      TeamOfWeek: [{ id: 'w', season_id: 's', round: 1, formation: '2-2-1', slots: ['GK', 'DEF', 'DEF', 'MID', 'MID', 'FWD'].map((p, i) => ({ position: p as never, player_id: `p${i}` })) } as never],
    })
    expect(out.Player!.map((p) => p.position)).toEqual(['GK', 'FIELD', 'FIELD', 'FIELD', 'FIELD'])
    expect(out.MatchEvent!.map((e) => e.id)).toEqual(['e2'])
    expect(out.MatchTeamStats![0]).toEqual({ id: 's', match_id: 'm', team_id: 't', fouls: 2 })
    expect(out.Award!.map((a) => a.id)).toEqual(['a2'])
    expect(out.TeamOfWeek![0]).not.toHaveProperty('formation')
    expect(out.TeamOfWeek![0].slots.map((s) => s.position)).toEqual(['GK', 'FIELD', 'FIELD', 'FIELD', 'FIELD', 'FIELD'])
    expect(applyRules6v6({ Player: out.Player })).toEqual({})
    const page = applyRules6v6({ Page: [{ id: 'r', slug: 'reglement', title: 'R', content: '# R\n\n## 1. Format\n- Football à 6.\n' }] }).Page![0]
    expect(page.content).toBe('# R\n\n## 1. Format\n- **Pas de postes** : les seuls rôles sont **Gardien** et **Capitaine**.\n- **Pas de hors-jeu.**\n- Football à 6.\n')
  })
  it('lot 1 : « Meilleur jeune » retiré, un seul capitaine par équipe', () => {
    const P = (id: string, team_id: string, is_captain = false) => ({ id, first_name: id, last_name: id, team_id, position: 'FIELD', is_captain }) as Player
    const out = applyLot1({
      Award: [{ id: 'a', season_id: 's', category: 'best_young' as never }, { id: 'b', season_id: 's', category: 'ballon_or' }],
      Settings: [{ id: 'x', young_max_age: 23 } as never],
      Player: [P('a1', 'A', true), P('a2', 'A', true), P('b1', 'B'), P('b2', 'B')],
      Team: [{ id: 'A', name: 'A', short_name: 'A' }, { id: 'B', name: 'B', short_name: 'B', captain_player_id: 'b2' }],
      Page: [{ id: 'r', slug: 'reglement', title: 'R', content: 'Ballon d’or, Meilleur jeune, Meilleure défense.' }],
    })
    expect(out.Award!.map((a) => a.id)).toEqual(['b'])
    expect(out.Settings![0]).toEqual({ id: 'x' })
    expect(out.Player!.filter((p) => p.is_captain).map((p) => p.id)).toEqual(['a1', 'b2'])
    expect(out.Team!.map((t) => t.captain_player_id)).toEqual(['a1', 'b2'])
    expect(out.Page![0].content).toBe('Ballon d’or, Meilleure défense.')
    expect(migrate({ Award: out.Award, Settings: out.Settings, Player: out.Player, Team: out.Team }, 1)).toEqual({})
  })
  it('capitaine : désigner un joueur retire le brassard aux autres de son équipe', () => {
    const P = (id: string, team_id: string, is_captain = false) => ({ id, first_name: id, last_name: id, team_id, position: 'FIELD', is_captain }) as Player
    const teams: Team[] = [{ id: 'A', name: 'A', short_name: 'A', captain_player_id: 'a1' }, { id: 'B', name: 'B', short_name: 'B' }]
    const players = [P('a1', 'A', true), P('a2', 'A'), P('b1', 'B', true)]
    expect(captainUpdates(players, teams, 'a2', 'A', true)).toEqual({ players: [{ id: 'a1', is_captain: false }, { id: 'a2', is_captain: true }], teams: [{ id: 'A', captain_player_id: 'a2' }] })
    expect(captainUpdates(players, teams, 'a1', 'A', false)).toEqual({ players: [{ id: 'a1', is_captain: false }], teams: [{ id: 'A', captain_player_id: null }] })
  })
})

describe('règlement Ardentia v4', () => {
  it('données neuves : v4 en vigueur (saison 2026-2027), v3 dans l’historique, saison rattachée, mi-temps 20 min', () => {
    const db = generateLeagueData(new Date('2026-11-09T10:00:00'))
    expect(db.Rulebook.map((r) => [r.version, r.status])).toEqual([['v11', 'current'], ['v9', 'archived'], ['v4', 'archived'], ['v3', 'archived']])
    expect(db.Season.find((s) => s.id === 'season_2026')!.rulebook_version).toBe('v9')
    expect(db.Competition.filter((c) => c.season_id === 'season_2026').every((c) => c.half_duration_min === 20)).toBe(true)
    expect(db.Settings[0]).not.toHaveProperty('tiebreakers')
  })
  it('migration des données déjà enregistrées (idempotente)', () => {
    const out = applyReglementV4({
      Rulebook: [], Season: [{ id: 'season_2026', name: 'S', start_date: '2026-08-22' }],
      Competition: [{ id: 'c', season_id: 'season_2026', name: 'C', phase: 'league_phase', half_duration_min: 15 }],
      Match: [{ id: 'm', season_id: 'season_2026', competition_id: 'c', home_team_id: 'a', away_team_id: 'b', status: 'scheduled', half_duration_min: 15 }],
      Settings: [{ id: 'settings', points_win: 3, tiebreakers: ['points'] } as never],
    })
    expect(out.Rulebook!.map((r) => r.version)).toEqual(['v9', 'v4', 'v3'])
    expect(out.Season![0].rulebook_version).toBe('v9')
    expect(out.Competition![0].half_duration_min).toBe(20)
    expect(out.Match![0].half_duration_min).toBe(20)
    expect(out.Settings![0]).toEqual({ id: 'settings' })
    expect(applyReglementV4({ ...out })).toEqual({})
  })
})

describe('règlement v8 — discipline', () => {
  it('la saison 2026-2027 déjà rattachée à la v4 passe en v8 (idempotent) ; les autres saisons ne bougent pas', () => {
    const db = { Season: [{ id: 'season_2026', name: 'S', start_date: '2026-08-22', rulebook_version: 'v4' }, { id: 'season_2025', name: 'A', start_date: '2025-08-22', rulebook_version: 'v3' }] }
    const out = applyDisciplineV8(db)
    expect(out.Season!.map((x) => x.rulebook_version)).toEqual(['v8', 'v3'])
    expect(applyDisciplineV8({ ...db, ...out })).toEqual({})
  })
})

describe('règlement v9 publié', () => {
  it('données déjà enregistrées (v4 en vigueur) : v9 ajouté en tête et en vigueur, v4 et v3 archivés, saison rattachée à la v9 (idempotent)', () => {
    const db = { Rulebook: [{ id: 'rulebook_v4', version: 'v4', title: 'R', date: '2026-11-09', content: 'x', status: 'current' as const }, { id: 'rulebook_v3', version: 'v3', title: 'R', date: '2026-11-09', content: 'y', status: 'archived' as const }], Season: [{ id: 'season_2026', name: 'S', start_date: '2026-08-22', rulebook_version: 'v8' }] }
    const out = applyReglementV9(db)
    expect(out.Rulebook!.map((r) => [r.version, r.status])).toEqual([['v9', 'current'], ['v4', 'archived'], ['v3', 'archived']])
    expect(out.Rulebook![0].docx_url).toMatch(/v9\.docx$/)
    expect(out.Season![0].rulebook_version).toBe('v9')
    expect(applyReglementV9({ ...db, ...out })).toEqual({})
  })
})

describe('règlement v11 publié (affichage uniquement)', () => {
  it('v11 en vigueur sur /reglement, v9 archivée, règlement appliqué par la saison inchangé', async () => {
    const { applyReglementV11 } = await import('./migrations')
    const db = { Rulebook: [{ id: 'rulebook_v9', version: 'v9', title: 'R', date: '2026-11-11', content: 'x', status: 'current' as const }], Season: [{ id: 'season_2026', name: 'S', start_date: '2026-08-22', rulebook_version: 'v9' }] }
    const out = applyReglementV11(db as never)
    expect(out.Rulebook!.map((r) => [r.version, r.status])).toEqual([['v11', 'current'], ['v9', 'archived']])
    expect(out.Rulebook![0].content).toMatch(/2\.10 Assurance et assistance médicale/)
    expect(out).not.toHaveProperty('Season')
    expect(applyReglementV11({ ...db, Rulebook: out.Rulebook } as never)).toEqual({})
  })
})

describe('règlement v11 : intérimaires et stagiaires (Art. 2.3)', () => {
  it('paragraphe ajouté juste après « Statut de salarié », une seule fois, rien d’autre ne change', async () => {
    const { applyReglementV11Interim, INTERIM_PARAGRAPH } = await import('./migrations')
    const before = 'A\n\n**Statut de salarié :** les joueurs doivent être salariés.\n\n**Réserve pour joueur non salarié :** 3-0.\n'
    const db = { Rulebook: [{ id: 'rulebook_v11', version: 'v11', content: before }, { id: 'rulebook_v9', version: 'v9', content: before }] }
    const out = applyReglementV11Interim(db as never)
    const after = out.Rulebook![0].content!
    expect(after).toBe('A\n\n**Statut de salarié :** les joueurs doivent être salariés.\n\n' + INTERIM_PARAGRAPH + '\n\n**Réserve pour joueur non salarié :** 3-0.\n')
    expect(out.Rulebook![1]).toBe(db.Rulebook[1])
    expect(applyReglementV11Interim(out as never)).toEqual({})
  })
  it('Art. 19.4 et 19.6 (déc. 2026) : seuls ces deux articles changent, une seule fois', async () => {
    const { applyReglementV11Council } = await import('./migrations')
    const { buildRulebooks } = await import('./rulebook')
    const shipped = buildRulebooks().find((b) => b.version === 'v11')!.content!
    const old = shipped.replace(/Avant chaque vote, Ardentia fixe[^\n]*/, 'Avant chaque vote, les deux seules sanctions possibles sont fixées :\n\n- un avertissement ;\n\n- une suspension, dont le nombre de matchs est fixé avant le vote.')
      .replace(/## 19\.6[^\n]*\n\n[^\n]*/, "## 19.6 Vote anonyme\n\nTous les votes sont anonymes. Personne ne peut savoir ce qu'un membre a voté.")
    expect(old).not.toBe(shipped)
    const out = applyReglementV11Council({ Rulebook: [{ id: 'rulebook_v11', version: 'v11', content: old }] } as never)
    expect(out.Rulebook![0]).toMatchObject({ content: shipped, date: '2026-12-28' })
    expect(applyReglementV11Council(out as never)).toEqual({})
  })
  it('le texte livré de la v11 contient déjà le paragraphe au bon endroit', async () => {
    const { buildRulebooks } = await import('./rulebook')
    const c = buildRulebooks().find((b) => b.version === 'v11')!.content!
    const a = c.indexOf('**Statut de salarié :**'), b = c.indexOf('**Intérimaires et stagiaires :**'), r = c.indexOf('**Réserve pour joueur non salarié :**')
    expect(a).toBeGreaterThan(-1); expect(b).toBeGreaterThan(a); expect(r).toBeGreaterThan(b)
  })
})
