// Vote du conseil de discipline : calcul pondéré, et SERVEUR complet sur une base simulée (lien, votants autorisés, double
// vote, expiration, confidentialité, application de chaque type de sanction).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler from '../../api/_lib/councilServer.js'
import { publicRow } from '../../api/_lib/publicFields.js'
import { DEFAULT_COUNCIL, councilConfig, councilConfigErrors, missingText, privateDataIn, sameName, tally, votingSide, type CouncilSession, type CouncilWeights, type VoteGroup } from '../../api/_lib/councilVote.js'
import { computeDiscipline, remainingText, suspendedFor } from './reglement'
import type { Match, Suspension } from '@/types/entities'

const S = DEFAULT_COUNCIL.sanctions, W = DEFAULT_COUNCIL.weights
const votes = (o: Partial<Record<VoteGroup, string[]>>) => (Object.entries(o) as [VoteGroup, string[]][]).flatMap(([group, l]) => l.map((sanction_id) => ({ group, sanction_id })))
const run = (o: Partial<Record<VoteGroup, string[]>>, weights: CouncilWeights = W) => tally({ sanctions: S, weights, votes: votes(o) })
const score = (r: ReturnType<typeof tally>, id: string) => r.rows.find((x) => x.id === id)!
const rep = (id: string, n: number) => Array<string>(n).fill(id)

describe('calcul pondéré 50 / 25 / 25', () => {
  it('1 arbitre = 50 % ; 6 capitaines sur 8 = 18,75 %', () => {
    const r = run({ referees: ['m3'], ardentia: ['m2'], captains: [...rep('m2', 6), ...rep('avertissement', 2)] })
    expect(score(r, 'm3')).toMatchObject({ referees: 50, ardentia: 0, captains: 0, total: 50 })
    expect(score(r, 'm2')).toMatchObject({ referees: 0, ardentia: 25, captains: 18.75, total: 43.75 })
    expect(score(r, 'avertissement').total).toBe(6.25)
    expect(r).toMatchObject({ winner: 'm3', tie: null, missing: [], counts: { referees: 1, ardentia: 1, captains: 8 } })
    expect(r.rows.reduce((a, x) => a + x.total, 0)).toBeCloseTo(100, 9)
  })
  it('2 arbitres = 25 % chacun', () => {
    const r = run({ referees: ['m1', 'm3'], ardentia: ['m3'], captains: rep('m2', 4) })
    expect([score(r, 'm1').total, score(r, 'm2').total, score(r, 'm3').total]).toEqual([25, 25, 50])
    expect(r.winner).toBe('m3')
  })
  it('arbitre absent : Ardentia 50 %, capitaines 50 %, et c’est signalé', () => {
    const r = run({ ardentia: ['m2'], captains: [...rep('m1', 3), 'm2'] })
    expect(r.effective).toEqual({ referees: 0, ardentia: 50, captains: 50 })
    expect([score(r, 'm1').total, score(r, 'm2').total]).toEqual([37.5, 62.5])
    expect(r).toMatchObject({ winner: 'm2', missing: ['referees'] })
    expect(missingText(r, W)).toBe('Aucun vote reçu : Arbitres (50 %). Poids réparti entre les autres groupes : Ardentia 50 %, Capitaines 50 %.')
  })
  it('capitaines absents : arbitres 66,67 %, Ardentia 33,33 % ; un seul groupe : 100 %', () => {
    const r = run({ referees: ['m1'], ardentia: ['m2'] })
    expect(score(r, 'm1').total).toBeCloseTo(200 / 3, 9)
    expect(score(run({ captains: ['m1', 'm2', 'm2'] }), 'm2').total).toBeCloseTo(200 / 3, 9)
  })
  it('égalité : la sanction choisie par l’arbitre l’emporte', () => {
    const r = run({ referees: ['m1'], ardentia: ['m4'], captains: ['m4', 'm4'] })
    expect([score(r, 'm1').total, score(r, 'm4').total]).toEqual([50, 50])
    expect(r).toMatchObject({ winner: 'm1', tie: { ids: ['m1', 'm4'], by: 'referees' } })
  })
  it('égalité, arbitres en désaccord ou absents : la sanction choisie par Ardentia l’emporte', () => {
    expect(run({ referees: ['m1', 'm3'], ardentia: ['m3'], captains: ['m1'] })).toMatchObject({ winner: 'm3', tie: { by: 'ardentia' } })
    expect(run({ ardentia: ['m5'], captains: ['m1'] })).toMatchObject({ winner: 'm5', tie: { by: 'ardentia' } })
  })
  it('égalité que personne ne départage : la plus légère ; tiers exacts malgré les arrondis', () => {
    expect(run({ captains: ['m3', 'm1', 'm2'] })).toMatchObject({ winner: 'm1', tie: { by: 'lightest', ids: ['m1', 'm2', 'm3'] } })
  })
  it('aucun vote : pas de gagnant ; vote annulé : pas compté', () => {
    expect(run({}).winner).toBeNull()
    const v = [...votes({ captains: ['m1'] }), { group: 'captains' as const, sanction_id: 'm5', cancelled: { at: '', by: '', reason: 'x' } }]
    expect(tally({ sanctions: S, weights: W, votes: v })).toMatchObject({ winner: 'm1', counts: { captains: 1 } })
  })
})

describe('réglages et votants', () => {
  it('poids : total de 100 % obligatoire ; réglages invalides → valeurs de départ', () => {
    expect(councilConfigErrors({ ...DEFAULT_COUNCIL, weights: { referees: 50, ardentia: 25, captains: 20 } })[0]).toMatch(/100 %.*95/)
    expect(councilConfig({ weights: { referees: 1, ardentia: 1, captains: 1 } }).weights).toEqual(W)
    expect(councilConfig({ weights: { referees: 40, ardentia: 30, captains: 30 } }).weights.referees).toBe(40)
    expect(S.map((s) => s.label)).toEqual(['Avertissement verbal', '1 match de suspension', '2 matchs de suspension', '3 matchs de suspension', '4 matchs de suspension', '5 matchs de suspension', 'Suspension jusqu’à la fin de la compétition en cours', 'Exclusion pour toute la saison'])
  })
  const comps = [{ season_id: 's', phase: 'gold', team_ids: ['a', 'b'] }, { season_id: 's', phase: 'silver', team_ids: ['c', 'd'] }, { season_id: 's', phase: 'league_phase', team_ids: ['a', 'b', 'c', 'd'] }]
  it('MASTER → capitaines CHALLENGER, et inversement ; pré-saison → les autres équipes', () => {
    expect(votingSide('a', comps, 's')).toEqual({ division: 'master', voters: 'challenger', teams: ['c', 'd'] })
    expect(votingSide('d', comps, 's')).toEqual({ division: 'challenger', voters: 'master', teams: ['a', 'b'] })
    expect(votingSide('a', comps.slice(2), 's')).toEqual({ division: null, voters: null, teams: ['b', 'c', 'd'] })
    expect(votingSide('z', comps, 's').error).toBeTruthy()
  })
  it('nom du capitaine sans accents ni ordre ; données personnelles détectées', () => {
    expect(sameName('Éric El Amrani', 'el amrani  ERIC')).toBe(true)
    expect(sameName('Eric Amrani', 'Karim Amrani')).toBe(false)
    expect(['a@b.ma', 'tel 06 12 34 56 78', '+212 612345678', 'CIN BK123456', 'rouge à la 12e minute, score 3-2'].map(privateDataIn)).toEqual(['une adresse e-mail', 'un numéro de téléphone', 'un numéro de téléphone', 'un numéro de CIN', ''])
  })
})

// ---- serveur ------------------------------------------------------------------------------------------------------
type Row = { entity: string; id: string; deleted: boolean; data: Record<string, unknown> }
let db: Row[] = [], ipN = 0
const ROLES: Record<string, string> = { super: 'super_admin', admin: 'admin', operateur: 'operator' }
const json = (d: unknown, status = 200) => new Response(d === null ? '' : JSON.stringify(d), { status })
async function fakeFetch(input: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}) {
  const u = new URL(input), method = init.method ?? 'GET'
  if (u.pathname === '/auth/v1/user') { const t = init.headers!.Authorization.replace('Bearer ', ''); return ROLES[t] ? json({ id: t, factors: [] }) : json({ msg: 'jeton' }, 401) }
  if (u.pathname === '/rest/v1/admin_profiles') { const id = u.searchParams.get('id')!.slice(3); return json([{ id, email: `${id}@mbl.ma`, full_name: `Nom ${id}`, role: ROLES[id], status: 'active' }]) }
  const val = (r: Row, k: string) => (k === 'deleted' ? String(r.deleted) : k.startsWith('data->>') ? String(r.data[k.slice(7)]) : String(r[k as 'id']))
  const match = (r: Row) => [...u.searchParams].every(([k, v]) => {
    if (['select', 'limit', 'on_conflict'].includes(k)) return true
    if (k === 'or') return v.slice(1, -1).split(',').some((c) => { const i = c.indexOf('.eq.'); return val(r, c.slice(0, i)) === c.slice(i + 4) })
    return v.startsWith('eq.') ? val(r, k) === v.slice(3) : v.startsWith('is.') ? val(r, k) === v.slice(3) : v.startsWith('gte.') ? val(r, k) >= v.slice(4) : false
  })
  if (method === 'GET') return json(structuredClone(db.filter(match)))
  if (method === 'DELETE') { db = db.filter((r) => !match(r)); return json(null) }
  const body = JSON.parse(init.body!) as Row | Row[]
  for (const row of Array.isArray(body) ? body : [body]) {
    const i = db.findIndex((r) => r.entity === row.entity && r.id === row.id)
    if (i >= 0 && !/merge/.test(init.headers!.Prefer)) return json({ message: 'duplicate key' }, 409)
    if (i < 0) db.push(row); else db[i] = { ...db[i], ...row }
  }
  return json(null)
}
type Out = { status: number; body: { error?: string; state?: string; session: CouncilSession } & Record<string, unknown> }
async function call(body: Record<string, unknown>, o: { token?: string; ip?: string } = {}): Promise<Out> {
  const out = { status: 0, body: {} } as Out
  const res = { setHeader: () => res, status: (s: number) => { out.status = s; return res }, json: (d: never) => { out.body = d; return res } }
  await handler({ method: 'POST', headers: { 'x-forwarded-for': o.ip ?? `10.1.${ipN >> 8}.${++ipN & 255}`, ...(o.token ? { authorization: `Bearer ${o.token}` } : {}) }, body }, res)
  return out
}
const as = (body: Record<string, unknown>) => call(body, { token: 'super' })
const put = (entity: string, data: Record<string, unknown>) => db.push({ entity, id: String(data.id), deleted: false, data })
const entity = (e: string) => db.filter((r) => r.entity === e && !r.deleted).map((r) => r.data)
const T0 = Date.parse('2027-01-10T10:00:00Z'), H = 3_600_000
const TEAMS = ['m1', 'm2', 'm3', 'c1', 'c2', 'c3']
const OPEN = (case_id = 'k1') => ({ action: 'open', case_id, red_reason: 'Tacle par derrière.', council_reason: 'Récidive.', article: '11.6', sanction_ids: S.map((s) => s.id), golden: true, match_referee: true, ends_at: new Date(T0 + 48 * H).toISOString() })
const captain = (token: string, team: string, sanction_id = 'm2', extra = {}) => ({ action: 'vote', token, profile: 'captain', team_id: team, first_name: 'Cap', last_name: `Equipe ${team}`.replace(/\d/, (d) => 'abcd'[+d]), sanction_id, comment: '', ...extra })
const referee = (token: string, id: string, sanction_id = 'm2') => ({ action: 'vote', token, profile: 'referee', referee_id: id, sanction_id, comment: '' })

function seed() {
  db = []; vi.setSystemTime(T0)
  put('Season', { id: 's', name: 'Saison 2026-2027', end_date: '2027-06-30' })
  put('Competition', { id: 'gold', season_id: 's', phase: 'gold', name: 'MASTER', team_ids: ['m1', 'm2', 'm3'] })
  put('Competition', { id: 'silver', season_id: 's', phase: 'silver', name: 'CHALLENGER', team_ids: ['c1', 'c2', 'c3'] })
  for (const t of TEAMS) { put('Team', { id: t, name: `Équipe ${t}`, captain_player_id: `p_${t}`, contact_phone: '+212612345678' }); put('Player', { id: `p_${t}`, team_id: t, first_name: 'Cap', last_name: `Équipe ${t}`.replace(/\d/, (d) => 'abcd'[+d]), cin: 'BK123456', birth_date: '1990-01-01', email: 'x@y.ma' }) }
  put('Referee', { id: 'r_or', first_name: 'Omar', last_name: 'Sifflet', phone: '+212600000000' }); put('Referee', { id: 'r_match', first_name: 'Ali', last_name: 'Terrain', phone: '+212600000001' }); put('Referee', { id: 'r_autre', first_name: 'Hors', last_name: 'Dossier' })
  put('Settings', { id: 'settings', council: { ...DEFAULT_COUNCIL, golden_referee_id: 'r_or' } })
  const game = (id: string, comp: string, h: string, a: string, day: number, done = false) => put('Match', { id, season_id: 's', competition_id: comp, round: day, home_team_id: h, away_team_id: a, date: new Date(T0 + (done ? -day : day) * 24 * H).toISOString(), status: done ? 'finished' : 'scheduled', ...(done ? { home_score: 2, away_score: 1 } : {}), referee_id: 'r_match', notes: 'note interne' })
  game('g0', 'gold', 'm1', 'm2', 3, true); game('g1', 'gold', 'm1', 'm3', 2); game('g2', 'gold', 'm2', 'm1', 9); game('g3', 'gold', 'm3', 'm1', 16); game('gx', 'autre', 'm1', 'm2', 30)
  game('h0', 'silver', 'c1', 'c2', 3, true)
  put('DisciplineCase', { id: 'k1', season_id: 's', player_id: 'p_m1', team_id: 'm1', match_id: 'g0', incident: 'Rouge direct', proposed_matches: 1, status: 'open' })
  put('DisciplineCase', { id: 'k2', season_id: 's', player_id: 'p_c1', team_id: 'c1', match_id: 'h0', incident: 'Rouge direct', proposed_matches: 1, status: 'open' })
}
const open = async (o: Record<string, unknown> = {}) => { const r = await as({ ...OPEN(), ...o }); expect(r.body.error).toBeUndefined(); return r.body.session }

describe('serveur /api/conseil', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.stubGlobal('fetch', fakeFetch); vi.stubEnv('SUPABASE_URL', 'https://base.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'cle-de-test'); seed() })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

  it('joueur MASTER : seules les équipes CHALLENGER votent ; joueur CHALLENGER : seules les équipes MASTER', async () => {
    const s = await open()
    const page = (await call({ action: 'dossier', token: s.token })).body as unknown as { teams: { id: string }[]; voters: string; referees: unknown[]; file: { competition: string } }
    expect(page.teams.map((t) => t.id)).toEqual(['c1', 'c2', 'c3'])
    expect(page).toMatchObject({ voters: 'CHALLENGER', file: { competition: 'MASTER' }, referees: [{ id: 'r_or', roles: ['golden'] }, { id: 'r_match', roles: ['match'] }] })
    const s2 = await open({ case_id: 'k2' })
    const p2 = (await call({ action: 'dossier', token: s2.token })).body as unknown as typeof page
    expect(p2.teams.map((t) => t.id)).toEqual(['m1', 'm2', 'm3'])
    expect(p2.voters).toBe('MASTER')
    expect((await call(captain(s.token, 'm2'))).body.error).toBe('Cette équipe ne vote pas pour ce dossier.')
    expect((await call(captain(s.token, 'm1'))).status).toBe(403)
    expect(s.votes).toHaveLength(0)
  })
  it('page du lien : aucune donnée privée, aucun vote, aucun jeton stocké en clair', async () => {
    const s = await open()
    await call(captain(s.token, 'c1', 'm5', { comment: 'commentaire secret' }))
    const txt = JSON.stringify((await call({ action: 'dossier', token: s.token })).body)
    for (const x of ['BK123456', '1990-01-01', '@', '+212', 'note interne', 'secret', 'votes', 'Équipe cb', 'weights']) expect(txt, x).not.toContain(x)
    expect(s.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(JSON.stringify(db)).not.toContain(s.token)
    expect((await as({ action: 'list' })).body.sessions).toMatchObject([{ token: s.token, votes: [{ team_id: 'c1' }] }])
    for (const r of db.filter((x) => /Council/.test(String(x.data.kind)))) { expect(r.entity).toBe('__private'); expect(publicRow(r)).toBeNull() }
    expect(JSON.stringify((await as({ action: 'list' })).body)).not.toMatch(/"net"|token_hash|nonce/)
  })
  it('texte avec une donnée personnelle, moins de 2 sanctions, aucun arbitre : refusé', async () => {
    expect((await as({ ...OPEN(), red_reason: 'Appeler le 06 12 34 56 78' })).body.error).toMatch(/numéro de téléphone/)
    expect((await as({ ...OPEN(), sanction_ids: ['m1'] })).body.error).toMatch(/au moins 2/)
    expect((await as({ ...OPEN(), golden: false, match_referee: false })).body.error).toMatch(/au moins un arbitre/)
    expect((await as({ ...OPEN(), ends_at: new Date(T0 - 1).toISOString() })).body.error).toMatch(/futur/)
  })
  it('un seul vote par équipe et par arbitre, même en cas d’envois simultanés', async () => {
    const s = await open()
    const r = await Promise.all([call(captain(s.token, 'c1')), call(captain(s.token, 'c1', 'm5'))])
    expect(r.map((x) => x.status).sort()).toEqual([200, 409])
    expect((await call(captain(s.token, 'c1', 'm5'))).body).toMatchObject({ error: 'Votre équipe a déjà voté.', state: 'voted' })
    expect((await call({ action: 'check', token: s.token, profile: 'captain', team_id: 'c1' })).body).toEqual({ voted: true, message: 'Votre équipe a déjà voté.' })
    expect((await call(referee(s.token, 'r_or'))).status).toBe(200)
    expect((await call(referee(s.token, 'r_or', 'm5'))).status).toBe(409)
  })
  it('arbitre non autorisé : absent de la liste et refusé ; sanction hors liste refusée', async () => {
    const s = await open({ golden: false, sanction_ids: ['avertissement', 'm1', 'm2', 'm3'] })
    expect(s.referees.map((r) => r.id)).toEqual(['r_match'])
    for (const id of ['r_or', 'r_autre']) expect((await call(referee(s.token, id))).body.error).toBe('Cet arbitre n’est pas autorisé à voter pour ce dossier.')
    expect((await call(referee(s.token, 'r_match', 'saison'))).status).toBe(400)
    expect((await call(referee(s.token, 'r_match', 'm3'))).status).toBe(200)
  })
  it('Sifflet d’or et arbitre du match identiques : une seule voix', async () => {
    db.find((r) => r.entity === 'Settings')!.data.council = { ...DEFAULT_COUNCIL, golden_referee_id: 'r_match' }
    expect((await open()).referees).toEqual([{ id: 'r_match', name: 'Ali Terrain', roles: ['golden', 'match'] }])
  })
  it('lien expiré, fermé, remplacé ou inventé : refusé', async () => {
    const a = await open(), b = await open()
    expect(a.token).not.toBe(b.token)
    expect((await call({ action: 'dossier', token: a.token })).body.state).toBe('invalid')
    expect((await call({ action: 'dossier', token: 'x'.repeat(43) })).status).toBe(404)
    vi.setSystemTime(T0 + 48 * H)
    expect((await call({ action: 'dossier', token: b.token })).body.state).toBe('closed')
    expect((await call(captain(b.token, 'c1'))).status).toBe(410)
    const c = await open({ case_id: 'k2', ends_at: new Date(T0 + 60 * H).toISOString() })
    await as({ action: 'close', case_id: 'k2' })
    expect((await call(captain(c.token, 'm1'))).status).toBe(410)
    expect((await as({ action: 'ardentia', case_id: 'k2', sanction_id: 'm1' })).status).toBe(409)
  })
  it('dossier figé dès le premier vote ; poids gardés si les réglages changent', async () => {
    const s = await open()
    await call(captain(s.token, 'c1'))
    expect((await as(OPEN())).status).toBe(409)
    db.find((r) => r.entity === 'Settings')!.data.council = { ...DEFAULT_COUNCIL, weights: { referees: 0, ardentia: 0, captains: 100 } }
    expect((await as({ action: 'close', case_id: 'k1' })).body.session.weights).toEqual(W)
  })
  it('nom différent du capitaine : accepté, « à vérifier », annulable avec un motif, puis l’équipe revote', async () => {
    const s = await open()
    await call(captain(s.token, 'c1', 'm5', { first_name: 'Autre', last_name: 'Personne' })); await call(captain(s.token, 'c2'))
    let v = ((await as({ action: 'list' })).body.sessions as CouncilSession[])[0].votes
    expect(v.map((x) => [x.team_id, !!x.verify])).toEqual([['c1', true], ['c2', false]])
    expect((await as({ action: 'cancel', case_id: 'k1', vote_id: v[1].id, reason: 'non' })).status).toBe(409)
    expect((await as({ action: 'cancel', case_id: 'k1', vote_id: v[0].id, reason: '' })).status).toBe(400)
    const r = (await as({ action: 'cancel', case_id: 'k1', vote_id: v[0].id, reason: 'Pas le capitaine' })).body.session
    expect(r.result.counts.captains).toBe(1)
    expect(r.history.at(-1)).toMatchObject({ action: 'vote_cancelled', reason: 'Pas le capitaine' })
    expect((await call(captain(s.token, 'c1'))).status).toBe(200)
    v = ((await as({ action: 'list' })).body.sessions as CouncilSession[])[0].votes
    expect(v).toHaveLength(3)
  })
  it('vote Ardentia : un seul, modifiable, chaque changement gardé', async () => {
    await open()
    await as({ action: 'ardentia', case_id: 'k1', sanction_id: 'm1', comment: '' })
    const s = (await call({ action: 'ardentia', case_id: 'k1', sanction_id: 'm3', comment: 'Récidive' }, { token: 'admin' })).body.session
    expect(s.votes).toMatchObject([{ group: 'ardentia', name: 'Nom admin', sanction_id: 'm3', changes: [{ name: 'Nom super', sanction_id: 'm1' }] }])
    expect(s.history.at(-1)).toMatchObject({ from: '1 match de suspension', to: '3 matchs de suspension' })
  })
  it('visiteur, faux jeton et opérateur : aucune lecture ni action admin', async () => {
    const s = await open()
    for (const token of [undefined, 'faux', 'operateur']) for (const action of ['list', 'open', 'close', 'ardentia', 'cancel', 'apply', 'delete']) {
      const r = await call({ ...OPEN(), action, sanction_id: 'm1' }, { token })
      expect(r.status, `${token} ${action}`).toBe(403)
      expect(JSON.stringify(r.body)).not.toContain(s.token)
    }
  })
  it('limite d’envois par adresse IP et champ piège', async () => {
    const s = await open()
    expect((await call(captain(s.token, 'c3', 'm1', { website: 'x' }), { ip: '9.9.9.9' })).status).toBe(200)
    expect(db.some((r) => r.data.kind === 'CouncilVote')).toBe(false)
    const r = []
    for (let i = 0; i < 12; i++) r.push((await call(captain(s.token, 'm1'), { ip: '9.9.9.8' })).status)
    expect(r.filter((x) => x === 429)).toHaveLength(2)
  })

  // ---- application de la sanction ----
  const matches = () => entity('Match') as unknown as Match[]
  const discipline = (now = new Date(T0 + 49 * H).toISOString()) => computeDiscipline('s', { matches: matches(), events: [], players: [{ id: 'p_m1', team_id: 'm1' }], suspensions: entity('Suspension') as unknown as Suspension[] }, { now }).players.get('p_m1')
  const blocked = (id: string) => suspendedFor(matches().find((m) => m.id === id)!, { matches: matches(), events: [], players: [{ id: 'p_m1', team_id: 'm1' }], suspensions: entity('Suspension') as unknown as Suspension[] }).has('p_m1')
  const play = (id: string) => Object.assign(db.find((r) => r.entity === 'Match' && r.id === id)!.data, { status: 'finished', home_score: 1, away_score: 0 })
  const decide = async (sanction: string) => {
    const s = await open()
    await call(referee(s.token, 'r_or', sanction)); await call(referee(s.token, 'r_match', sanction)); await as({ action: 'ardentia', case_id: 'k1', sanction_id: sanction })
    expect((await as({ action: 'apply', case_id: 'k1', sanction_id: sanction })).status).toBe(409) // vote encore ouvert
    await as({ action: 'close', case_id: 'k1' })
    const r = await as({ action: 'apply', case_id: 'k1', sanction_id: sanction })
    expect(r.status).toBe(200)
    return r.body.session
  }
  it('avertissement verbal : dans l’historique, aucune suspension', async () => {
    await decide('avertissement')
    expect(entity('Suspension')).toHaveLength(0)
    expect(entity('DisciplineCase').find((c) => c.id === 'k1')).toMatchObject({ status: 'decided', decision: 'warning', decision_label: 'Avertissement verbal', decision_matches: 0 })
    expect(blocked('g1')).toBe(false)
  })
  it('2 matchs : les 2 prochains matchs de l’équipe, avec le compteur des matchs restants', async () => {
    const s = await decide('m2')
    await as({ action: 'apply', case_id: 'k1', sanction_id: 'm2' }) // double clic
    expect(entity('Suspension')).toMatchObject([{ matches: 2, kind: 'council', player_id: 'p_m1' }])
    expect(s.applied).toMatchObject({ sanction_id: 'm2', by_vote: true })
    expect([remainingText(discipline()!), blocked('g1'), blocked('g2')]).toEqual(['2 matchs restants', true, true])
    play('g1'); expect(discipline()!.remaining).toBe(1)
    play('g2'); expect([discipline()!.remaining, blocked('g3')]).toEqual([0, false])
  })
  it('exclusion pour la saison : bloqué sur tous les matchs jusqu’à la fin de la saison', async () => {
    await decide('saison')
    expect(entity('Suspension')).toMatchObject([{ until: 'season', until_date: '2027-06-30', matches: 4 }])
    expect(['g1', 'g2', 'g3', 'gx'].map(blocked)).toEqual([true, true, true, true])
    expect(remainingText(discipline()!)).toBe('jusqu’à la fin de la saison')
    for (const g of ['g1', 'g2', 'g3', 'gx']) play(g)
    expect(discipline()!.remaining).toBe(1) // d'autres matchs peuvent encore être programmés avant la fin de la saison
    expect(discipline('2027-07-02T00:00:00Z')!.remaining).toBe(0)
  })
  it('fin de la compétition : bloqué dans cette compétition seulement', async () => {
    await decide('competition')
    expect(entity('Suspension')).toMatchObject([{ until: 'competition', scope_competition_id: 'gold', matches: 3 }])
    expect(['g1', 'g3', 'gx'].map(blocked)).toEqual([true, true, false])
    for (const g of ['g1', 'g2', 'g3']) play(g)
    expect(discipline()!.remaining).toBe(0)
  })
  it('autre sanction que celle du vote : motif obligatoire, inscrit dans le procès-verbal', async () => {
    const s = await open()
    await call(captain(s.token, 'c1', 'm2')); await call(captain(s.token, 'c2', 'm3')); await as({ action: 'ardentia', case_id: 'k1', sanction_id: 'm2' }); await as({ action: 'close', case_id: 'k1' })
    expect((await as({ action: 'apply', case_id: 'k1', sanction_id: 'm1' })).body.error).toMatch(/Motif obligatoire/)
    await as({ action: 'apply', case_id: 'k1', sanction_id: 'm1', reason: 'Excuses présentées' })
    const pv = String(entity('ProcesVerbal')[0].text)
    expect(pv).toContain('*Pondération* : Arbitres 50 %, Ardentia 25 %, Capitaines 25 %')
    expect(pv).toContain('Aucun vote reçu : Arbitres (50 %). Poids réparti entre les autres groupes : Ardentia 50 %, Capitaines 50 %.')
    expect(pv).toContain('- 2 matchs de suspension : 75 %')
    expect(pv).toContain('SANCTION RETENUE : 1 MATCH DE SUSPENSION')
    expect(pv).toContain('Le vote donnait : 2 matchs de suspension. Motif de la décision d’Ardentia : Excuses présentées')
    expect(pv).not.toMatch(/Équipe c|Nom super/)
  })
  it('suppression : votes, suspension et procès-verbal retirés ; dossier décidé réservé au super-admin', async () => {
    await decide('m2')
    expect((await call({ action: 'delete', case_id: 'k1' }, { token: 'admin' })).status).toBe(403)
    expect((await as({ action: 'delete', case_id: 'k1' })).status).toBe(200)
    expect(db.filter((r) => /Council/.test(String(r.data.kind)))).toHaveLength(0)
    expect([entity('Suspension').length, entity('ProcesVerbal').length, entity('DisciplineCase').map((c) => c.id)]).toEqual([0, 0, ['k2']])
  })
})
