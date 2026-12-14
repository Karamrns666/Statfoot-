// Déclarations d'accident : e-mail généré (CIN présente / à compléter), assurance (Art. 2.10), confidentialité.
import { describe, expect, it } from 'vitest'
import { CIN_BLANK, accidentEmail, emptyDraft, insuranceAlert, mailtoLink, missingFields, type Accident } from './accidents'
import { seal, unseal } from '../../api/accidents.js'
import { publicRow } from '../../api/_lib/publicFields.js'
import { createHash } from 'node:crypto'
import type { Match } from '@/types/entities'

const match = { id: 'm1', season_id: 's', competition_id: 'c', date: '2027-01-10T19:30:00Z', round: 3, stage: 'league', home_team_id: 'A', away_team_id: 'B', home_score: 2, away_score: 1, pitch: 'Terrain 1', referee_name: 'Karim Arbitre' } as unknown as Match
const acc: Accident = {
  ...emptyDraft(match), id: 'acc_1', player_id: 'p1', team_id: 'A', moment: '2H', minute: 34, type: 'contact', body_parts: ['Genou'], body_other: 'gauche', circumstances: 'Choc avec un adversaire lors d’un duel.',
  severity: 'medium', nurse_care: true, nurse_details: 'glace et bandage', ambulance: true, ambulance_destination: 'clinic', ambulance_place: 'Clinique X', resumed: false,
  status: 'new', created_at: '2027-01-10T21:00:00Z', created_by: 'op@x.ma', created_by_name: 'Opérateur', history: [], sends: [], files: [{ name: 'certificat.pdf', type: 'application/pdf', at: '' }],
}
const ctx = (cin?: string) => ({
  accident: acc, player: { first_name: 'Youssef', last_name: 'Alami', team_id: 'A', cin }, team: { name: 'BMCI', company: 'BMCI', contact_email: 'rh@bmci.ma' },
  match, home: { name: 'BMCI' }, away: { name: 'Cobco' }, competition: { name: 'MASTER' }, venue: { name: 'Complexe Ardentia', address: 'Casablanca' },
  settings: { insurer_email: 'sinistres@atlantasanad.ma', ardentia_email: 'contact@ardentia.ma' }, declarant: 'Admin Test',
})

describe('e-mail de déclaration', () => {
  it('objet, destinataires et corps complets avec la CIN de la fiche', () => {
    const e = accidentEmail(ctx('BK123456'))
    expect(e.subject).toBe('Déclaration d\'accident – MBL – ALAMI Youssef – 10/01/2027')
    expect(e.to).toEqual(['sinistres@atlantasanad.ma', 'contact@ardentia.ma', 'rh@bmci.ma'])
    expect(e.cinMissing).toBe(false)
    for (const t of ['CIN : BK123456', 'Nom et prénom : ALAMI Youssef', 'Entreprise / équipe : BMCI', 'Lieu : Complexe Ardentia, Casablanca, terrain Terrain 1', 'Compétition : MASTER, journée 3', 'Match : BMCI – Cobco (2-1)',
      'Moment : 2e période, 34e minute', 'Type : Blessure lors d’un contact', 'Partie du corps touchée : Genou, gauche', 'Gravité estimée : Moyenne', 'Soins sur place par l\'infirmier : Oui (glace et bandage)',
      'Transport ambulancier : Oui – destination : clinique (Clinique X)', 'Le joueur a repris le match : Non', 'Témoins : Arbitre : Karim Arbitre', 'Déclaration établie par : Admin Test', 'Pièces jointes (1) : certificat.pdf'])
      expect(e.body).toContain(t)
    expect(e.body).toMatch(/Date et heure : dimanche 10 janvier 2027 à \d\d:30/)
  })
  it('sans CIN : « ( ____ ) » à compléter, puis CIN saisie à la main', () => {
    const e = accidentEmail(ctx())
    expect(e.cinMissing).toBe(true)
    expect(e.body).toContain(`CIN : ${CIN_BLANK}`)
    expect(accidentEmail({ ...ctx(), cin: 'AB987654' }).body).toContain('CIN : AB987654')
  })
  it('lien mailto prérempli', () => {
    const l = mailtoLink('a@x.ma, b@y.ma', 'Objet é', 'Ligne 1\nLigne 2')
    expect(l.startsWith('mailto:a%40x.ma,b%40y.ma?subject=Objet%20%C3%A9&body=Ligne%201%0ALigne%202')).toBe(true)
  })
  it('champs obligatoires du formulaire', () => {
    expect(missingFields(emptyDraft(match))).toEqual(['joueur', 'partie du corps', 'circonstances'])
    expect(emptyDraft(match).witnesses).toEqual(['Arbitre : Karim Arbitre'])
  })
})

describe('assurance (Art. 2.10)', () => {
  it('joueur inscrit dans les délais : pas d’alerte', () => {
    expect(insuranceAlert({ team_id: 'A', season_ids: ['s'], created_date: '2026-12-01T10:00:00Z' }, match)).toBeNull()
  })
  it('inscrit moins de 48 h avant le match : alerte (sans bloquer)', () => {
    expect(insuranceAlert({ team_id: 'A', season_ids: ['s'], created_date: '2027-01-09T10:00:00Z' }, match)).toMatch(/hors délai/)
  })
  it('non inscrit (autre saison ou autre équipe) : alerte', () => {
    expect(insuranceAlert({ team_id: 'A', season_ids: ['old'] }, match)).toMatch(/non inscrit/)
    expect(insuranceAlert({ team_id: 'Z', season_ids: ['s'] }, match)).toMatch(/non inscrit/)
    expect(insuranceAlert(undefined, match)).toMatch(/introuvable/)
  })
})

describe('confidentialité', () => {
  const key = createHash('sha256').update('test').digest()
  it('déclaration chiffrée : aucune donnée lisible dans la ligne enregistrée', () => {
    const s = seal(key, { ...acc, cin: 'BK123456' })
    for (const t of ['BK123456', 'Genou', 'Youssef', 'clinique', 'Choc']) expect(s.includes(t)).toBe(false)
    expect(unseal(key, s).circumstances).toBe(acc.circumstances)
    expect(() => unseal(createHash('sha256').update('autre').digest(), s)).toThrow()
  })
  it('lignes privées jamais publiées par l’API publique ; CIN et feuille de match retirées', () => {
    expect(publicRow({ entity: '__private', id: 'Accident:acc_1', data: { ref_entity: '__sealed', kind: 'Accident', enc: 'v1.x' } })).toBeNull()
    expect(publicRow({ entity: 'Player', id: 'p1', data: { id: 'p1', first_name: 'Y', cin: 'BK123456' } })!.data.cin).toBeUndefined()
    expect(publicRow({ entity: 'Match', id: 'm1', data: { id: 'm1', sheet: { accidents: { status: 'declared', count: 1 } } } })!.data.sheet).toBeUndefined()
  })
})
