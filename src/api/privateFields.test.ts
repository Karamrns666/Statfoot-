import { describe, expect, it } from 'vitest'
import { hasPrivate, keepPrivate, mergePrivate, splitPrivate } from './privateFields'
import { publicRow } from '../../api/_lib/publicFields.js'

describe('données privées', () => {
  it('sépare les champs privés d’un joueur', () => {
    const { pub, priv } = splitPrivate('Player', { id: 'p1', first_name: 'A', birth_date: '1990-01-01', documents: { id_card: { status: 'ok' } }, employment_verified: true })
    expect(pub).toEqual({ id: 'p1', first_name: 'A' })
    expect(priv).toEqual({ birth_date: '1990-01-01', documents: { id_card: { status: 'ok' } }, employment_verified: true })
    expect(hasPrivate('Player', pub)).toBe(false)
  })
  it('contacts d’équipe privés, autres entités inchangées', () => {
    expect(splitPrivate('Team', { id: 't', name: 'X', contact_phone: '06' }).pub).toEqual({ id: 't', name: 'X' })
    expect(splitPrivate('Venue', { id: 'v', name: 'X' }).priv).toBeNull()
    expect(splitPrivate('Match', { id: 'm', home_score: 2 }).pub).toEqual({ id: 'm', home_score: 2 })
  })
  it('une mise à jour publique ne fait pas perdre les champs privés à l’admin', () => {
    expect(keepPrivate('Player', { id: 'p1', first_name: 'B' }, { id: 'p1', first_name: 'A', birth_date: 'x' })).toEqual({ id: 'p1', first_name: 'B', birth_date: 'x' })
  })
})

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
describe('fuite de données : champs des admins / opérateurs jamais publics', () => {
  const rows: [string, Record<string, unknown>][] = [
    ['MatchEvent', { id: 'e', type: 'goal', operator: 'op@x.ma', created_by: 'a@x.ma', revisions: [{ by: 'a@x.ma' }], minute: 3 }],
    ['Lineup', { id: 'l', validated_by: 'a@x.ma', created_by: 'a@x.ma', waivers: [{ by: 'a@x.ma', player_id: 'p' }], starter_ids: ['p'] }],
    ['LiveState', { id: 's', lock_user_name: 'a@x.ma', lock_user_id: 'u', lock_heartbeat_at: 't', created_by: 'a@x.ma', status: 'live' }],
    ['Match', { id: 'm', validated_by: 'a@x.ma', sheet: { filled_by: 'a@x.ma', manager_signature: 'data:image/png;base64,AAA', referee_signature: 'data:', notes: 'interne' }, home_score: 2 }],
    ['Draw', { id: 'd', seed: 123, created_by: 'a@x.ma', performed_by: 'a@x.ma', pairs: [] }],
    ['MotmVote', { id: 'v', voter_key: 'k', created_by: 'a@x.ma', player_id: 'p' }],
    ['Team', { id: 't', name: 'X', link: { previous_id: 'o', approved_by: 'a@x.ma', approved_at: 't' }, contact_email: 'c@x.ma' }],
    ['Competition', { id: 'c', preseason: { drawn_by: 'a@x.ma', drawn_at: 't', rounds: 3 } }],
    ['XPRule', { id: 'r', key: 'goal', value: 50, created_by: 'a@x.ma' }],
  ]
  it('partie publique sans e-mail, signature, verrou, graine ni identifiant de votant ; reste intact', () => {
    for (const [ent, data] of rows) {
      const { pub, priv } = splitPrivate(ent, data)
      const txt = JSON.stringify(pub)
      expect(txt, ent).not.toMatch(EMAIL)
      expect(txt, ent).not.toMatch(/signature|voter_key|lock_user|"seed"|revisions|waivers|"sheet"/)
      // l'admin retrouve exactement la fiche d'origine
      expect(mergePrivate(pub, priv), ent).toEqual(data)
      expect(hasPrivate(ent, pub), ent).toBe(false)
    }
    expect(splitPrivate('Team', rows[6][1]).pub).toEqual({ id: 't', name: 'X', link: { previous_id: 'o', approved_at: 't' } })
    expect(splitPrivate('Competition', rows[7][1]).pub).toEqual({ id: 'c', preseason: { drawn_at: 't', rounds: 3 } })
  })
  it('API publique : même nettoyage (défense en profondeur), entités privées retirées, contact public gardé', () => {
    for (const [ent, data] of rows) expect(JSON.stringify(publicRow({ entity: ent, id: 'x', data })), ent).not.toMatch(EMAIL)
    expect(publicRow({ entity: '__private', id: 'x', data: {} })).toBeNull()
    expect(publicRow({ entity: 'AuditLog', id: 'x', data: {} })).toBeNull()
    expect(publicRow({ entity: 'Settings', id: 's', data: { contact_email: 'contact@ardentia.ma', x: 'y@z.ma' } })!.data).toEqual({ contact_email: 'contact@ardentia.ma' })
    // un texte qui contient une adresse (règlement) n'est pas tronqué
    expect(publicRow({ entity: 'Rulebook', id: 'r', data: { content: 'Écrire à contact@ardentia.ma pour…' } })!.data.content).toContain('contact@')
  })
})
