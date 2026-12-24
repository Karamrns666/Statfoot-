// Inscriptions Challenge Cup : total estimé, contrôle du formulaire, et SERVEUR complet sur une base simulée en mémoire
// (le public ne peut que créer ; prix recalculés ; anti-spam ; accès admin).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler from '../../api/_lib/registrations.js'
import { publicRow } from '../../api/_lib/publicFields.js'
import { clientWhatsapp, cupConfig, cupTel, cupWhatsapp, duplicatesOf, estimate, filterRegistrations, localPhone, normalizePhone, publicPlaces, signupMessage, summary, validateRegistration, type Registration } from './challengeCup'
import { sheetXml } from './xlsx'

const CASES = [
  ['competition', 1, 12, 9800, 1800, 11600], ['competition', 3, 36, 28420, 5400, 33820],
  ['club', 1, 12, 14800, 1800, 16600], ['club', 3, 36, 42920, 5400, 48320],
  ['pro', 1, 12, 20900, 1800, 22700], ['pro', 3, 36, 60610, 5400, 66010],
  ['sponsor', 1, 12, 50000, 1800, 51800], ['sponsor', 3, 36, 145000, 5400, 150400],
] as const
const FORM = { name: 'Test Contact', company: 'Entreprise Test', position: 'RH', email: 'test@entreprise.ma', phone: '06 12 34 56 78', pack: 'club', teams: '1', players: '12', message: '', consent: true, source: 'carte' }

describe('total estimé', () => {
  it.each(CASES)('%s × %i équipe(s), %i joueurs', (pack, teams, players, packs, insurance, total) => {
    expect(estimate(cupConfig(), pack, teams, players)).toMatchObject({ packs, insurance, total })
  })
  it('prix de l’admin utilisés ; valeur invalide → valeur de départ', () => {
    const c = cupConfig({ prices: { club: 15000, pro: 'x' }, discount: 10, insurance: 100 })
    expect(estimate(c, 'club', 2, 10)).toMatchObject({ packs: 28500, insurance: 1000, total: 29500 })
    expect(c.prices.pro).toBe(20900)
  })
  it('compteur public : valeur manuelle par défaut, inscriptions confirmées seulement si l’option est activée', () => {
    expect(publicPlaces(cupConfig({ places_confirmed: 5 }))).toEqual({ taken: 24, total: 32 })
    expect(publicPlaces(cupConfig({ places_confirmed: 5, places_auto: true }))).toEqual({ taken: 5, total: 32 })
  })
})

describe('formulaire', () => {
  it('téléphones marocains acceptés', () => {
    for (const p of ['0612345678', '06 12 34 56 78', '+212612345678', '+212 6 12 34 56 78', '00212612345678', '+212 (0)6 12-34-56-78']) expect(normalizePhone(p), p).toBe('+212612345678')
    expect(normalizePhone('0712345678')).toBe('+212712345678')
    for (const p of ['', '612345678', '0112345678', '06123456', '+33612345678', '06123456789']) expect(normalizePhone(p), p).toBeNull()
    expect(localPhone('+212612345678')).toBe('06 12 34 56 78')
  })
  it('champs obligatoires', () => {
    expect(Object.keys(validateRegistration({}).errors!).sort()).toEqual(['company', 'consent', 'email', 'name', 'pack', 'phone'])
    expect(validateRegistration({ ...FORM, teams: '0' }).errors).toHaveProperty('teams')
    expect(validateRegistration(FORM).value).toMatchObject({ phone: '+212612345678', teams: 1, players: 12 })
  })
  it('liens vers le +212 6 60 63 11 27', () => {
    expect(cupTel).toBe('tel:+212660631127')
    expect(cupWhatsapp()).toBe('https://wa.me/212660631127')
    expect(decodeURIComponent(cupWhatsapp(signupMessage('BMCI', 'pro')).split('?text=')[1])).toBe("Bonjour, je viens d'inscrire l'équipe BMCI à la Challenge Cup 2027, pack CC Pro")
    expect(clientWhatsapp('+212612345678')).toBe('https://wa.me/212612345678')
  })
})

describe('admin', () => {
  const R = (id: string, o: Partial<Registration>) => ({ id, created_date: '2026-12-24T10:00:00Z', company: id, name: 'Nom', phone: `+21261234567${id.length}`, pack: 'club', teams: 1, players: 0, status: 'new', estimate: estimate(cupConfig(), o.pack ?? 'club', o.teams ?? 1, o.players ?? 0), ...o }) as Registration
  const all = [R('a', { company: 'Société Générale Maroc', phone: '+212611111111', status: 'confirmed', teams: 3, players: 30 }), R('b', { company: 'societe generale', phone: '+212622222222', pack: 'pro' }), R('c', { company: 'Autre', phone: '+212611111111', created_date: '2026-12-25T10:00:00Z' })]
  it('doublons : même téléphone ou même entreprise', () => {
    expect(duplicatesOf(all[0], all).map((d) => [d.reg.id, d.phone, d.company])).toEqual([['b', false, true], ['c', true, false]])
    expect(duplicatesOf(all[1], all)).toHaveLength(1)
  })
  it('compteurs, filtres, recherche sans accents, tri', () => {
    expect(summary(all)).toMatchObject({ teams: 3, revenue: 42920, insurance: 4500, by: { confirmed: 1, new: 2 } })
    expect(filterRegistrations(all, { status: '', pack: '', q: 'generale', asc: true }).map((r) => r.id)).toEqual(['a', 'b'])
    expect(filterRegistrations(all, { status: 'new', pack: '', q: '', asc: false }).map((r) => r.id)).toEqual(['c', 'b'])
  })
  it('Excel : textes protégés (téléphone, formule)', () => {
    const x = sheetXml(['A'], [['+212 6'], ['=1+1'], [12]])
    expect(x).toContain('t="inlineStr" s="0"><is><t xml:space="preserve">=1+1</t>')
    expect(x).toContain('<v>12</v>')
  })
})

// ---- serveur ------------------------------------------------------------------------------------------------------
type Row = { entity: string; id: string; deleted: boolean; data: Record<string, unknown> }
let db: Row[] = [], mails: { to: string[]; text: string }[] = [], ipN = 0
const ROLES: Record<string, string> = { super: 'super_admin', admin: 'admin', operateur: 'operator' }
const json = (d: unknown, status = 200) => new Response(d === null ? '' : JSON.stringify(d), { status })
/** Base simulée : même langage de requête que Supabase pour les filtres utilisés */
async function fakeFetch(input: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}) {
  const u = new URL(input), method = init.method ?? 'GET'
  if (u.host === 'api.resend.com') { mails.push(JSON.parse(init.body!)); return json({ id: 'x' }) }
  if (u.pathname === '/auth/v1/user') { const t = init.headers!.Authorization.replace('Bearer ', ''); return ROLES[t] ? json({ id: t, factors: [] }) : json({ msg: 'jeton' }, 401) }
  if (u.pathname === '/rest/v1/admin_profiles') { const id = u.searchParams.get('id')!.slice(3); return json([{ id, email: `${id}@mbl.ma`, full_name: `Nom ${id}`, role: ROLES[id], status: 'active' }]) }
  const match = (r: Row) => [...u.searchParams].every(([k, v]) => {
    if (['select', 'limit', 'on_conflict', 'order'].includes(k)) return true
    const val = k === 'deleted' ? String(r.deleted) : k.startsWith('data->>') ? String(r.data[k.slice(7)]) : String(r[k as 'id'])
    return v.startsWith('eq.') ? val === v.slice(3) : v.startsWith('is.') ? val === v.slice(3) : v.startsWith('gte.') ? val >= v.slice(4) : false
  })
  if (method === 'GET') return json(db.filter(match).slice(0, Number(u.searchParams.get('limit') ?? 9999)))
  if (method === 'DELETE') { db = db.filter((r) => !match(r)); return json(null) }
  const row = JSON.parse(init.body!) as Row, i = db.findIndex((r) => r.entity === row.entity && r.id === row.id)
  if (i < 0) db.push({ ...row, deleted: false }); else if (/merge/.test(init.headers!.Prefer)) db[i] = { ...db[i], ...row }
  return json(null)
}
async function call(body: Record<string, unknown>, o: { token?: string; ip?: string; method?: string } = {}) {
  const out = { status: 0, body: {} as Record<string, never> & { [k: string]: unknown } }
  const res = { setHeader: () => res, status: (s: number) => { out.status = s; return res }, json: (d: never) => { out.body = d; return res }, end: () => res }
  await handler({ method: o.method ?? 'POST', headers: { 'x-forwarded-for': o.ip ?? `10.0.0.${++ipN}`, ...(o.token ? { authorization: `Bearer ${o.token}` } : {}) }, body }, res)
  return out
}
const saved = () => db.filter((r) => r.data.kind === 'Registration')

describe('serveur /api/inscription', () => {
  beforeEach(() => { db = []; mails = []; vi.stubGlobal('fetch', fakeFetch); vi.stubEnv('SUPABASE_URL', 'https://base.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'cle-de-test') })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

  it.each(CASES)('inscription %s × %i : total recalculé, celui du navigateur ignoré', async (pack, teams, players, packs, insurance, total) => {
    const r = await call({ ...FORM, action: 'create', pack, teams, players, total: 1, estimate: { total: 1 }, prices: { [pack]: 1 }, status: 'confirmed', event: 'Autre', event_date: '1er janvier' })
    expect(r.status).toBe(200)
    expect(saved()[0]).toMatchObject({ entity: '__private', data: { pack, teams, players, status: 'new', event: 'Challenge Cup 2027', event_date: '29 mars 2027', phone: '+212612345678', estimate: { packs, insurance, total } } })
    expect(JSON.stringify(r.body)).not.toContain('Entreprise Test')
  })
  it('prix modifiés dans l’admin : appliqués par le serveur', async () => {
    db.push({ entity: 'Settings', id: 'settings', deleted: false, data: { challenge_cup: { prices: { club: 16000 } } } })
    await call({ ...FORM, action: 'create', players: 0 })
    expect(saved()[0].data.estimate).toMatchObject({ unit: 16000, total: 16000 })
  })
  it('un visiteur ne peut ni lire, ni compter, ni modifier, ni supprimer ; l’opérateur de saisie non plus', async () => {
    await call({ ...FORM, action: 'create' })
    const id = saved()[0].id
    for (const token of [undefined, 'faux', 'operateur']) for (const action of ['list', 'count', 'update', 'delete', 'autre']) {
      const r = await call({ action, id, patch: { status: 'lost' } }, { token })
      expect(r.status, `${token} ${action}`).toBe(403)
      expect(JSON.stringify(r.body)).not.toMatch(/Entreprise|test@|\+212/)
    }
    expect((await call({}, { method: 'GET' })).status).toBe(405)
    expect(saved()[0].data.status).toBe('new')
  })
  it('jamais dans l’API publique (/api/data)', async () => {
    await call({ ...FORM, action: 'create' })
    expect(publicRow(saved()[0])).toBeNull()
  })
  it('admin : liste, statuts, motif, pack, notes, historique, suppression', async () => {
    await call({ ...FORM, action: 'create' })
    const id = saved()[0].id, up = (patch: object) => call({ action: 'update', id, patch }, { token: 'admin' })
    const list = await call({ action: 'list' }, { token: 'super' })
    expect(list.body.registrations).toHaveLength(1)
    expect(JSON.stringify(list.body)).not.toContain('"net"')
    for (const status of ['confirmed', 'quote', 'to_contact']) expect((await up({ status })).body.registration).toMatchObject({ status })
    expect((await up({ status: 'lost', lost_reason: 'price' })).body.registration).toMatchObject({ status: 'lost', lost_reason: 'price' })
    expect((await up({ status: 'confirmed' })).body.registration).not.toHaveProperty('lost_reason')
    expect((await up({ pack: 'pro', teams: 3, players: 36 })).body.registration).toMatchObject({ pack: 'pro', estimate: { total: 66010 } })
    expect((await up({ notes: 'Rappeler lundi' })).body.registration).toMatchObject({ notes: 'Rappeler lundi' })
    expect((await up({ status: 'inconnu' })).status).toBe(400)
    const h = saved()[0].data.history as { by: string; action: string }[]
    expect(h.map((x) => x.action)).toEqual(['created', 'status', 'status', 'status', 'status', 'status', 'pack', 'notes'])
    expect(h[1].by).toBe('Nom admin')
    // le journal d'activité ne contient ni nom, ni téléphone, ni e-mail du client
    expect(JSON.stringify(db.filter((r) => r.entity === 'AuditLog'))).not.toMatch(/Entreprise Test|\+2126|test@entreprise/)
    expect((await call({ action: 'delete', id }, { token: 'admin' })).status).toBe(200)
    expect(saved()).toHaveLength(0)
  })
  it('pack inchangé : la fiche garde le tarif du jour de l’inscription', async () => {
    await call({ ...FORM, action: 'create', players: 0 })
    db.push({ entity: 'Settings', id: 'settings', deleted: false, data: { challenge_cup: { prices: { club: 20000 } } } })
    const r = await call({ action: 'update', id: saved()[0].id, patch: { teams: 2 } }, { token: 'admin' })
    expect(r.body.registration).toMatchObject({ estimate: { unit: 14800, total: 28860 } })
  })
  it('anti-spam : champ piège, renvoi du même formulaire, limite par adresse, inscriptions fermées', async () => {
    expect((await call({ ...FORM, action: 'create', website: 'http://spam' })).status).toBe(200)
    expect(saved()).toHaveLength(0)
    const client_id = 'a1b2c3d4e5f6a7b8'
    await call({ ...FORM, action: 'create', client_id }); await call({ ...FORM, action: 'create', client_id })
    expect(saved()).toHaveLength(1)
    const codes: number[] = []
    for (let i = 0; i < 6; i++) codes.push((await call({ ...FORM, action: 'create' }, { ip: '41.0.0.1' })).status)
    expect(codes).toEqual([200, 200, 200, 200, 200, 429])
    expect(JSON.stringify(saved())).not.toContain('41.0.0.1')
    expect((await call({ ...FORM, action: 'create', email: 'non' })).status).toBe(400)
    db.push({ entity: 'Settings', id: 'settings', deleted: false, data: { challenge_cup: { closed: true } } })
    expect((await call({ ...FORM, action: 'create' })).status).toBe(409)
  })
  it('e-mail à contact@ardentia.ma si l’envoi est configuré, sinon inscription gardée quand même', async () => {
    await call({ ...FORM, action: 'create' })
    expect(mails).toHaveLength(0)
    vi.stubEnv('RESEND_API_KEY', 'cle'); vi.stubEnv('MAIL_FROM', 'site@ardentia.ma')
    await call({ ...FORM, action: 'create' })
    expect(mails[0]).toMatchObject({ to: ['contact@ardentia.ma'] })
    expect(mails[0].text).toContain('Pack : CC Club')
    expect(saved()).toHaveLength(2)
  })
})
