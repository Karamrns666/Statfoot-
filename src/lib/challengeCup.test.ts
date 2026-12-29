// Inscriptions Challenge Cup : total estimé, contrôle du formulaire, et SERVEUR complet sur une base simulée en mémoire
// (le public crée, puis change SEULEMENT son pack avec son lien ; prix recalculés ; anti-spam ; accès admin).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler from '../../api/_lib/registrations.js'
import { publicRow } from '../../api/_lib/publicFields.js'
import { estimate } from '../../api/_lib/cupEstimate.js'
import { cupOffer, packRates } from '../../api/_lib/cupPacks.js'
import { cupConfig, cupTel, cupWhatsapp, normalizePhone, publicPlaces, validateRegistration } from './challengeCup'
import { NO_PACK, clientWhatsapp, duplicatesOf, filterRegistrations, localPhone, signupMessage, summary, type Registration } from './registrations'
import { sheetXml } from './xlsx'

const CASES = [
  ['competition', 1, 12, 9800, 1800, 11600], ['competition', 3, 36, 28420, 5400, 33820],
  ['club', 1, 12, 14800, 1800, 16600], ['club', 3, 36, 42920, 5400, 48320],
  ['pro', 1, 12, 20900, 1800, 22700], ['pro', 3, 36, 60610, 5400, 66010],
  ['sponsor', 1, 12, 50000, 1800, 51800], ['sponsor', 3, 36, 145000, 5400, 150400],
] as const
const FORM = { name: 'Test Contact', company: 'Entreprise Test', position: 'RH', email: 'test@entreprise.ma', phone: '06 12 34 56 78', teams: '1', players: '12', message: '', consent: true, source: 'carte' }

describe('total estimé', () => {
  it.each(CASES)('%s × %i équipe(s), %i joueurs', (pack, teams, players, packs, insurance, total) => {
    expect(estimate(packRates(cupOffer(), pack), teams, players)).toMatchObject({ packs, insurance, total })
  })
  it('prix de l’admin utilisés ; valeur invalide → valeur de départ', () => {
    const c = cupOffer({ prices: { club: 15000, pro: 'x' }, discount: 10, insurance: 100, features: { club: ['Un ballon', ' '], pro: [] } })
    expect(estimate(packRates(c, 'club'), 2, 10)).toMatchObject({ packs: 28500, insurance: 1000, total: 29500 })
    expect(c.packs.map((p) => p.price)).toEqual([9800, 15000, 20900, 50000])
    expect(c.packs[1].features).toEqual(['Un ballon'])
    expect(c.packs[2].features).toHaveLength(2)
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
    expect(Object.keys(validateRegistration({}).errors!).sort()).toEqual(['company', 'consent', 'email', 'name', 'phone'])
    expect(validateRegistration({ ...FORM, teams: '0' }).errors).toHaveProperty('teams')
    expect(validateRegistration(FORM).value).toMatchObject({ phone: '+212612345678', teams: 1, players: 12 })
  })
  it('liens vers le +212 6 60 63 11 27', () => {
    expect(cupTel).toBe('tel:+212660631127')
    expect(cupWhatsapp()).toBe('https://wa.me/212660631127')
    expect(decodeURIComponent(cupWhatsapp(signupMessage('BMCI', 'CC Pro')).split('?text=')[1])).toBe("Bonjour, je viens d'inscrire l'équipe BMCI à la Challenge Cup 2027, pack CC Pro")
    expect(clientWhatsapp('+212612345678')).toBe('https://wa.me/212612345678')
  })
})

describe('admin', () => {
  const R = (id: string, o: Partial<Registration>) => ({ id, created_date: '2026-12-24T10:00:00Z', company: id, name: 'Nom', phone: `+21261234567${id.length}`, pack: 'club', teams: 1, players: 0, status: 'new', estimate: estimate(packRates(cupOffer(), o.pack ?? 'club'), o.teams ?? 1, o.players ?? 0), ...o }) as Registration
  const all = [R('a', { company: 'Société Générale Maroc', phone: '+212611111111', status: 'confirmed', teams: 3, players: 30 }), R('b', { company: 'societe generale', phone: '+212622222222', pack: 'pro' }), R('c', { company: 'Autre', phone: '+212611111111', created_date: '2026-12-25T10:00:00Z' })]
  it('doublons : même téléphone ou même entreprise', () => {
    expect(duplicatesOf(all[0], all).map((d) => [d.reg.id, d.phone, d.company])).toEqual([['b', false, true], ['c', true, false]])
    expect(duplicatesOf(all[1], all)).toHaveLength(1)
  })
  it('compteurs, filtres, recherche sans accents, tri', () => {
    expect(summary(all)).toMatchObject({ teams: 3, revenue: 42920, insurance: 4500, by: { confirmed: 1, new: 2 } })
    expect(filterRegistrations(all, { status: '', pack: '', q: 'generale', asc: true }).map((r) => r.id)).toEqual(['a', 'b'])
    const none = R('d', { pack: null, estimate: null, status: 'confirmed' })
    expect(summary([...all, none])).toMatchObject({ teams: 4, revenue: 42920 })
    expect(filterRegistrations([...all, none], { status: '', pack: NO_PACK, q: '', asc: true }).map((r) => r.id)).toEqual(['d'])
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
let db: Row[] = [], mails: { to: string[]; subject: string; text: string }[] = [], ipN = 0
const ROLES: Record<string, string> = { super: 'super_admin', admin: 'admin', operateur: 'operator' }
const json = (d: unknown, status = 200) => new Response(d === null ? '' : JSON.stringify(d), { status })
/** Base simulée : même langage de requête que Supabase pour les filtres utilisés */
async function fakeFetch(input: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}) {
  const u = new URL(input), method = init.method ?? 'GET'
  if (u.pathname.startsWith('/storage/')) return storage(u, init)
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
/** Espace privé des fichiers : signature refusée tant que le fichier n'y est pas */
let files = new Set<string>(), bucketPublic: unknown
function storage(u: URL, init: { body?: string }) {
  if (u.pathname === '/storage/v1/bucket') { bucketPublic = JSON.parse(init.body!).public; return json({}) }
  const signed = u.pathname.match(/\/object\/sign\/(.+)$/)
  if (signed) return files.has(signed[1]) ? json({ signedURL: `/object/sign/${signed[1]}?token=signature${JSON.parse(init.body!).expiresIn}` }) : json({ error: 'not_found' }, 400)
  files.add(u.pathname.replace('/storage/v1/object/', '')); return json({})
}
async function call(body: Record<string, unknown>, o: { token?: string; ip?: string; method?: string } = {}) {
  const out = { status: 0, body: {} as Record<string, never> & { [k: string]: unknown } }
  const res = { setHeader: () => res, status: (s: number) => { out.status = s; return res }, json: (d: never) => { out.body = d; return res }, end: () => res }
  await handler({ method: o.method ?? 'POST', headers: { 'x-forwarded-for': o.ip ?? `10.0.0.${++ipN}`, ...(o.token ? { authorization: `Bearer ${o.token}` } : {}) }, body }, res)
  return out
}
const saved = () => db.filter((r) => r.data.kind === 'Registration')

type Sent = { token: string; first_name: string; pack: string | null; estimate: { total: number } | null; offer: { packs: { price: number }[] } }
const send = async (o: Record<string, unknown> = {}) => (await call({ ...FORM, action: 'create', ...o })).body as unknown as Sent
const data = (i = 0) => saved()[i].data as Record<string, never> & { history: { by: string; action: string; from?: string; to?: string }[] }

describe('serveur /api/inscription', () => {
  beforeEach(() => { db = []; mails = []; files = new Set(); vi.stubGlobal('fetch', fakeFetch); vi.stubEnv('SUPABASE_URL', 'https://base.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'cle-de-test') })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers() })

  it('envoi du formulaire : fiche « pack non choisi », jeton jamais gardé en clair', async () => {
    const r = await send({ pack: 'club', estimate: { total: 1 }, status: 'confirmed', event: 'Autre', brochure_at: 'x' })
    expect(saved()[0]).toMatchObject({ entity: '__private', data: { pack: null, estimate: null, teams: 1, players: 12, status: 'new', event: 'Challenge Cup 2027', event_date: '29 mars 2027', phone: '+212612345678' } })
    expect(data()).not.toHaveProperty('brochure_at')
    expect(r).toMatchObject({ first_name: 'Test', pack: null, estimate: null })
    expect(r.offer.packs.map((p) => p.price)).toEqual([9800, 14800, 20900, 50000])
    expect(r.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(JSON.stringify(db)).not.toContain(r.token)
    // ni e-mail, ni téléphone, ni statut, ni notes dans ce que voit le visiteur
    expect(JSON.stringify(r)).not.toMatch(/test@|\+212|"status"|"notes"|"net"|nonce/)
  })
  it.each(CASES)('choix du pack %s × %i : total recalculé, celui du navigateur ignoré', async (pack, teams, players, packs, insurance, total) => {
    const { token } = await send({ teams, players })
    const r = await call({ action: 'choose', token, pack, teams: 1, players: 0, total: 1, estimate: { total: 1 }, prices: { [pack]: 1 } })
    expect(r.body).toMatchObject({ pack, estimate: { packs, insurance, total } })
    expect(data()).toMatchObject({ pack, teams, players, estimate: { packs, insurance, total } })
    expect(Date.parse(data().pack_at)).toBeGreaterThan(0)
  })
  it('le lien ne change QUE le pack de SA fiche', async () => {
    const a = await send(); await send({ company: 'Autre société' })
    const before = structuredClone([data(0), data(1)])
    // une seconde plus tard : sans cela, envoi et choix peuvent tomber dans la même milliseconde (updated_date identique)
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(Date.now() + 1000)
    await call({ action: 'choose', token: a.token, pack: 'pro', id: saved()[1].id, name: 'Pirate', company: 'Pirate', email: 'p@p.ma', phone: '0700000000', status: 'confirmed', notes: 'x', patch: { status: 'lost' } })
    const changed = Object.keys(data(0)).filter((k) => JSON.stringify(data(0)[k]) !== JSON.stringify(before[0][k])).sort()
    expect(changed).toEqual(['estimate', 'history', 'pack', 'pack_at', 'updated_date'])
    expect(data(1)).toEqual(before[1])
    // le jeton n'ouvre aucune action d'admin
    for (const action of ['list', 'count', 'update', 'delete', 'offer']) expect((await call({ action, token: a.token, id: saved()[0].id, patch: { status: 'lost' } })).status).toBe(403)
    expect((await call({ action: 'choose', token: a.token, pack: 'gratuit' })).status).toBe(400)
  })
  it('lien faux, deviné ou expiré : rien ne s’ouvre', async () => {
    const { token } = await send()
    for (const t of ['', 'x', 'A'.repeat(43), `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`, data().token_hash, data().nonce, saved()[0].id]) for (const action of ['open', 'choose', 'brochure']) expect((await call({ action, token: t, pack: 'club' })).status, t).toBe(404)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 29.9 * 864e5)
    expect((await call({ action: 'open', token })).status).toBe(200)
    vi.setSystemTime(Date.now() + 0.2 * 864e5)
    for (const action of ['open', 'choose', 'brochure']) expect((await call({ action, token, pack: 'club' })).status).toBe(410)
    expect(data().pack).toBeNull()
  })
  it('inscription sans pack, puis choix et changement avec le lien de l’e-mail', async () => {
    vi.stubEnv('RESEND_API_KEY', 'cle'); vi.stubEnv('MAIL_FROM', 'site@ardentia.ma')
    await send({ teams: 2, players: 0 })
    const mine = mails.find((m) => m.to[0] === 'test@entreprise.ma')!
    const [link, dl] = [...mine.text.matchAll(/https:\S+/g)].map((m) => m[0])
    expect(link).toMatch(/^https:\/\/www\.ardentia-foot\.com\/challenge-cup-2027\/inscription#k=/)
    expect(dl).toBe(`${link}&b=1`)
    expect(mails.find((m) => m.to[0] === 'contact@ardentia.ma')!.text).toContain('Pack : non choisi')
    const token = link.split('#k=')[1]
    expect((await call({ action: 'open', token })).body).toMatchObject({ company: 'Entreprise Test', pack: null })
    await call({ action: 'choose', token, pack: 'club' })
    const r = await call({ action: 'choose', token, pack: 'pro' })
    expect(r.body).toMatchObject({ pack: 'pro', estimate: { total: 40755 } })
    expect(data().history.filter((h) => h.action === 'pack').map((h) => [h.from, h.to])).toEqual([['non choisi', 'CC Club × 2'], ['CC Club × 2', 'CC Pro × 2']])
    expect(mails.filter((m) => m.to[0] === 'contact@ardentia.ma').map((m) => m.subject)).toEqual(['Inscription Challenge Cup 2027 : Entreprise Test', 'Pack choisi : Entreprise Test', 'Pack changé : Entreprise Test'])
  })
  it('brochure : lien signé de 5 minutes dans un espace privé, date gardée une fois', async () => {
    const { token } = await send()
    const url = String((await call({ action: 'brochure', token })).body.url)
    expect(url).toMatch(/^https:\/\/base\.test\/storage\/v1\/object\/sign\/brochures\/challenge-cup-2027-[0-9a-f]{16}\.pdf\?token=signature300&download=/)
    expect(bucketPublic).toBe(false)
    const first = data().brochure_at
    expect(first).toBeTruthy()
    await call({ action: 'brochure', token })
    expect(data().brochure_at).toBe(first)
    expect(data().history.filter((h) => h.action === 'brochure')).toHaveLength(1)
    expect((await call({ action: 'brochure' })).status).toBe(404)
  })
  it('prix et contenus modifiés dans l’admin : rangés en privé, appliqués par le serveur', async () => {
    const o = cupOffer(); o.packs[1].price = 16000; o.packs[1].features = ['Nouveau contenu']
    expect((await call({ action: 'offer', offer: o })).status).toBe(403)
    expect((await call({ action: 'offer', offer: o }, { token: 'admin' })).status).toBe(200)
    const kept = db.find((r) => r.id === 'cup_offer')!
    expect(kept.entity).toBe('__private'); expect(publicRow(kept)).toBeNull()
    const r = await send({ players: 0 })
    expect(r.offer.packs[1]).toMatchObject({ price: 16000, features: ['Nouveau contenu'] })
    expect((await call({ action: 'choose', token: r.token, pack: 'club' })).body).toMatchObject({ estimate: { unit: 16000, total: 16000 } })
  })
  it('un visiteur ne peut ni lire, ni compter, ni modifier, ni supprimer ; l’opérateur de saisie non plus', async () => {
    await send()
    const id = saved()[0].id
    for (const token of [undefined, 'faux', 'operateur']) for (const action of ['list', 'count', 'update', 'delete', 'offer', 'autre']) {
      const r = await call({ action, id, patch: { status: 'lost' } }, { token })
      expect(r.status, `${token} ${action}`).toBe(403)
      expect(JSON.stringify(r.body)).not.toMatch(/Entreprise|test@|\+212|9800/)
    }
    expect((await call({}, { method: 'GET' })).status).toBe(405)
    expect(data().status).toBe('new')
  })
  it('jamais dans l’API publique (/api/data)', async () => {
    await send()
    expect(publicRow(saved()[0])).toBeNull()
  })
  it('admin : liste, statuts, motif, pack, notes, historique, suppression', async () => {
    await send()
    const id = saved()[0].id, up = (patch: object) => call({ action: 'update', id, patch }, { token: 'admin' })
    const list = await call({ action: 'list' }, { token: 'super' })
    expect(list.body.registrations).toHaveLength(1)
    expect(JSON.stringify(list.body)).not.toMatch(/"net"|"nonce"|token_hash|ref_entity/)
    for (const status of ['confirmed', 'quote', 'to_contact']) expect((await up({ status })).body.registration).toMatchObject({ status })
    expect((await up({ status: 'lost', lost_reason: 'price' })).body.registration).toMatchObject({ status: 'lost', lost_reason: 'price' })
    expect((await up({ status: 'confirmed' })).body.registration).not.toHaveProperty('lost_reason')
    expect((await up({ teams: 2 })).body.registration).toMatchObject({ pack: null, teams: 2, estimate: null })
    expect((await up({ pack: 'pro', teams: 3, players: 36 })).body.registration).toMatchObject({ pack: 'pro', estimate: { total: 66010 } })
    expect((await up({ notes: 'Rappeler lundi' })).body.registration).toMatchObject({ notes: 'Rappeler lundi' })
    expect((await up({ status: 'inconnu' })).status).toBe(400)
    const h = data().history
    expect(h.map((x) => x.action)).toEqual(['created', 'status', 'status', 'status', 'status', 'status', 'teams', 'pack', 'notes'])
    expect(h[7]).toMatchObject({ from: 'non choisi', to: 'CC Pro × 3', by: 'Nom admin' })
    // le journal d'activité ne contient ni nom, ni téléphone, ni e-mail du client
    expect(JSON.stringify(db.filter((r) => r.entity === 'AuditLog'))).not.toMatch(/Entreprise Test|\+2126|test@entreprise/)
    expect((await call({ action: 'delete', id }, { token: 'admin' })).status).toBe(200)
    expect(saved()).toHaveLength(0)
  })
  it('pack inchangé : la fiche garde le tarif du jour du choix (et les fiches d’avant restent lisibles)', async () => {
    const old = { id: 'insc_ancienne1', created_date: '2026-12-26T10:00:00Z', company: 'Ancienne', name: 'A B', phone: '+212612345678', pack: 'club', teams: 1, players: null, status: 'new', notes: '', history: [], estimate: estimate(packRates(cupOffer(), 'club'), 1, 0), kind: 'Registration', ref_entity: 'Registration' }
    db.push({ entity: '__private', id: old.id, deleted: false, data: old })
    db.push({ entity: 'Settings', id: 'settings', deleted: false, data: { challenge_cup: { prices: { club: 20000 } } } })
    const r = await call({ action: 'update', id: old.id, patch: { teams: 2 } }, { token: 'admin' })
    expect(r.body.registration).toMatchObject({ estimate: { unit: 14800, total: 28860 } })
  })
  it('anti-spam : champ piège, renvoi du même formulaire, limite par adresse, inscriptions fermées', async () => {
    expect((await call({ ...FORM, action: 'create', website: 'http://spam' })).body).toEqual({ ok: true })
    expect(saved()).toHaveLength(0)
    const client_id = 'a1b2c3d4e5f6a7b8'
    const one = await send({ client_id }), two = await send({ client_id })
    expect(saved()).toHaveLength(1)
    expect(two.token).toBe(one.token)
    const codes: number[] = []
    for (let i = 0; i < 6; i++) codes.push((await call({ ...FORM, action: 'create' }, { ip: '41.0.0.1' })).status)
    expect(codes).toEqual([200, 200, 200, 200, 200, 429])
    expect(JSON.stringify(saved())).not.toContain('41.0.0.1')
    expect((await call({ ...FORM, action: 'create', email: 'non' })).status).toBe(400)
    let last = 0
    for (let i = 0; i < 41; i++) last = (await call({ action: 'open', token: 'A'.repeat(43) }, { ip: '41.0.0.2' })).status
    expect(last).toBe(429)
    db.push({ entity: 'Settings', id: 'settings', deleted: false, data: { challenge_cup: { closed: true } } })
    expect((await call({ ...FORM, action: 'create' })).status).toBe(409)
    expect((await call({ action: 'choose', token: one.token, pack: 'club' })).status).toBe(200)
  })
  it('envoi d’e-mails non configuré : inscription gardée quand même', async () => {
    await send()
    expect(mails).toHaveLength(0)
    expect(saved()).toHaveLength(1)
  })
})
