// /api/accidents — DÉCLARATIONS D'ACCIDENT / BLESSURE (données sensibles : santé, CIN). Loi 09-08.
//  · Stockage : lignes « __private » (jamais lisibles par le public) dont le contenu est CHIFFRÉ (AES-256-GCM) avec une
//    clé connue du seul serveur : un admin connecté qui relit la base ne voit qu'un texte chiffré.
//  · Pièces jointes : bucket PRIVÉ « accidents », consultées par des liens signés valables 10 minutes.
//  · Accès (vérifié ICI, côté serveur) :
//      create, upload            → tout admin actif (l'opérateur du match centre déclare en fin de match)
//      tout le reste             → super-admins et « Responsables accidents » (liste gérée par les super-admins)
//  · Journal d'audit : chaque consultation, modification, préparation d'e-mail et envoi (sans aucune donnée médicale).
//  · Envoi d'e-mail : seulement sur clic de l'admin, si RESEND_API_KEY et ACCIDENT_MAIL_FROM sont configurées.
//  · Conservation : déclarations clôturées supprimées (avec leurs pièces) après la durée réglée (mois).
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
import { audit, config, sb } from './_lib/supabaseAdmin.js'

const BUCKET = 'accidents'
const FILE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf' }
const STATUSES = ['new', 'email_ready', 'sent', 'follow_up', 'closed']
const SETTINGS_ID = 'Accident:settings'
const DEFAULT_SETTINGS = { insurer_email: '', ardentia_email: '', retention_months: 60, managers: [] }

async function caller(cfg, req) {
  const jwt = (req.headers.authorization || '').replace(/^Bearer /, '')
  if (!jwt) return null
  const r = await fetch(`${cfg.url}/auth/v1/user`, { headers: { apikey: cfg.key, Authorization: `Bearer ${jwt}` } })
  if (!r.ok) return null
  const user = await r.json()
  const aal = (() => { try { return JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()).aal } catch { return '' } })()
  if ((user.factors || []).some((f) => f.status === 'verified') && aal !== 'aal2') return null
  const [p] = await sb(cfg, `/rest/v1/admin_profiles?id=eq.${user.id}&select=id,email,full_name,role,status`)
  return p && p.status === 'active' ? p : null
}

// --- chiffrement -------------------------------------------------------------------------------------------
const keyOf = (cfg) => createHmac('sha256', process.env.ACCIDENTS_KEY || cfg.key).update('mbl-accidents-v1').digest()
export function seal(key, obj) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()])
  return `v1.${iv.toString('base64')}.${c.getAuthTag().toString('base64')}.${enc.toString('base64')}`
}
export function unseal(key, s) {
  const [v, iv, tag, enc] = String(s).split('.')
  if (v !== 'v1') throw new Error('format inconnu')
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'))
  d.setAuthTag(Buffer.from(tag, 'base64'))
  return JSON.parse(Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8'))
}

// --- lignes ------------------------------------------------------------------------------------------------
const rowId = (id) => `Accident:${id}`
async function readRows(cfg, key) {
  const rows = await sb(cfg, `/rest/v1/entity_rows?select=id,data,deleted&entity=eq.__private&data->>ref_entity=eq.__sealed&data->>kind=eq.Accident&deleted=is.false&limit=5000`)
  const out = []
  for (const r of rows) { try { out.push(unseal(key, r.data.enc)) } catch { /* ligne illisible : ignorée */ } }
  return out
}
async function readOne(cfg, key, id) {
  const [r] = await sb(cfg, `/rest/v1/entity_rows?select=data&entity=eq.__private&id=eq.${encodeURIComponent(rowId(id))}&deleted=is.false`)
  return r ? unseal(key, r.data.enc) : null
}
async function writeOne(cfg, key, acc) {
  const id = rowId(acc.id)
  // seules des métadonnées neutres restent en clair (pour le filtrage côté serveur)
  const data = { id, ref_entity: '__sealed', ref_id: acc.id, kind: 'Accident', created_at: acc.created_at, enc: seal(key, acc) }
  await sb(cfg, '/rest/v1/entity_rows?on_conflict=entity,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { entity: '__private', id, data, deleted: false } })
}
async function removeOne(cfg, acc) {
  for (const f of acc.files || []) await sb(cfg, `/storage/v1/object/${BUCKET}/${f.path}`, { method: 'DELETE' }).catch(() => null)
  await sb(cfg, `/rest/v1/entity_rows?entity=eq.__private&id=eq.${encodeURIComponent(rowId(acc.id))}`, { method: 'DELETE' })
}
async function readSettings(cfg, key) {
  const [r] = await sb(cfg, `/rest/v1/entity_rows?select=data&entity=eq.__private&id=eq.${SETTINGS_ID}`)
  try { return { ...DEFAULT_SETTINGS, ...(r ? unseal(key, r.data.enc) : {}) } } catch { return { ...DEFAULT_SETTINGS } }
}
async function writeSettings(cfg, key, s) {
  const data = { id: SETTINGS_ID, ref_entity: '__sealed', ref_id: 'settings', kind: 'AccidentSettings', enc: seal(key, s) }
  await sb(cfg, '/rest/v1/entity_rows?on_conflict=entity,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { entity: '__private', id: SETTINGS_ID, data, deleted: false } })
}
async function ensureBucket(cfg) {
  try { await sb(cfg, '/storage/v1/bucket', { method: 'POST', body: { id: BUCKET, name: BUCKET, public: false, file_size_limit: 10 * 1024 * 1024, allowed_mime_types: Object.keys(FILE_TYPES) } }) }
  catch (e) { if (!(e.status === 409 || e.status === 400 || /exist/i.test(e.message))) throw e }
}
const signed = async (cfg, path) => {
  const s = await sb(cfg, `/storage/v1/object/sign/${BUCKET}/${path}`, { method: 'POST', body: { expiresIn: 600 } })
  return `${cfg.url}/storage/v1${s.signedURL || s.signedUrl}`
}

// champs acceptés à la déclaration (aucun autre n'est enregistré)
const FIELDS = ['match_id', 'season_id', 'competition_id', 'player_id', 'team_id', 'moment', 'minute', 'type', 'type_other', 'body_parts', 'body_other', 'circumstances', 'severity', 'nurse_care', 'nurse_details', 'ambulance', 'ambulance_destination', 'ambulance_place', 'resumed', 'witnesses', 'witness_other', 'client_id']
const clean = (o) => Object.fromEntries(FIELDS.filter((k) => o[k] !== undefined).map((k) => [k, typeof o[k] === 'string' ? o[k].slice(0, 4000) : o[k]]))

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST uniquement' })
  res.setHeader('Cache-Control', 'no-store')
  let cfg
  try { cfg = config() } catch (e) { return res.status(500).json({ error: e.message }) }
  const me = await caller(cfg, req).catch(() => null)
  if (!me) return res.status(403).json({ error: 'Connexion admin requise.' })
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
  const key = keyOf(cfg)
  const now = new Date().toISOString()
  const log = (action, id, details) => audit(cfg, { email: me.email, action, entity: 'Accident', entity_id: id, label: `Déclaration d'accident ${id ?? ''}`.trim(), details })
  try {
    const settings = await readSettings(cfg, key)
    const manager = me.role === 'super_admin' || (settings.managers || []).map((x) => String(x).toLowerCase()).includes(String(me.email).toLowerCase())
    const mailReady = !!(process.env.RESEND_API_KEY && process.env.ACCIDENT_MAIL_FROM)
    switch (body.action) {
      case 'whoami':
        return res.json({ manager, super_admin: me.role === 'super_admin', mail: mailReady })
      case 'create': {
        const a = clean(body.accident || {})
        if (!a.match_id || !a.player_id) return res.status(400).json({ error: 'Match et joueur obligatoires.' })
        // renvoi d'une déclaration gardée hors ligne : pas de doublon
        if (a.client_id) {
          const dup = (await readRows(cfg, key)).find((x) => x.client_id === a.client_id)
          if (dup) return res.json({ id: dup.id, duplicate: true })
        }
        const id = `acc_${Date.now().toString(36)}${randomBytes(4).toString('hex')}`
        const acc = { ...a, id, files: [], status: 'new', created_at: now, created_by: me.email, created_by_name: me.full_name || me.email, history: [{ at: now, by: me.email, status: 'new' }], sends: [] }
        await writeOne(cfg, key, acc)
        await log('accident_create', id, { match_id: a.match_id })
        return res.json({ id })
      }
      case 'upload': {
        // pièce jointe : URL d'envoi signée (bucket privé) ; le chemin est rattaché à la déclaration
        const ext = FILE_TYPES[body.type]
        if (!ext) return res.status(400).json({ error: 'Type de fichier non accepté (photo ou PDF).' })
        const acc = await readOne(cfg, key, body.id)
        if (!acc) return res.status(404).json({ error: 'Déclaration introuvable.' })
        if (!manager && acc.created_by !== me.email) return res.status(403).json({ error: 'Accès réservé.' })
        await ensureBucket(cfg)
        const path = `${acc.id}/${Date.now().toString(36)}${randomBytes(3).toString('hex')}.${ext}`
        const s = await sb(cfg, `/storage/v1/object/upload/sign/${BUCKET}/${path}`, { method: 'POST', body: {} })
        acc.files = [...(acc.files || []), { path, name: String(body.name || `piece.${ext}`).slice(0, 120), type: body.type, at: now, by: me.email }]
        await writeOne(cfg, key, acc)
        await log('accident_upload', acc.id, { fichier: ext })
        return res.json({ upload_url: `${cfg.url}/storage/v1${s.url}` })
      }
    }
    if (!manager) return res.status(403).json({ error: 'Réservé aux super-admins et aux responsables accidents.' })
    switch (body.action) {
      case 'count': {
        // badge du menu : nouvelles déclarations (aucune donnée renvoyée)
        const all = await readRows(cfg, key)
        return res.json({ new: all.filter((a) => a.status === 'new').length })
      }
      case 'list': {
        let all = await readRows(cfg, key)
        // durée de conservation : déclarations clôturées plus anciennes que la durée réglée → supprimées
        const limit = Number(settings.retention_months) > 0 ? Date.now() - Number(settings.retention_months) * 30.44 * 86400000 : 0
        const old = all.filter((a) => a.status === 'closed' && limit && Date.parse(a.created_at) < limit)
        for (const a of old) { await removeOne(cfg, a); await log('accident_purge', a.id, { conservation_mois: settings.retention_months }) }
        all = all.filter((a) => !old.includes(a))
        await log('accident_list', null, { nombre: all.length })
        return res.json({ accidents: all.map((a) => ({ ...a, files: (a.files || []).map((f) => ({ name: f.name, type: f.type, at: f.at })) })), settings: { ...settings, managers: me.role === 'super_admin' ? settings.managers : undefined }, mail: mailReady })
      }
      case 'get': {
        const acc = await readOne(cfg, key, body.id)
        if (!acc) return res.status(404).json({ error: 'Déclaration introuvable.' })
        const files = await Promise.all((acc.files || []).map(async (f) => ({ name: f.name, type: f.type, at: f.at, url: await signed(cfg, f.path).catch(() => null) })))
        await log('accident_view', acc.id)
        return res.json({ accident: { ...acc, files } })
      }
      case 'update': {
        const acc = await readOne(cfg, key, body.id)
        if (!acc) return res.status(404).json({ error: 'Déclaration introuvable.' })
        const patch = body.patch || {}
        const next = { ...acc, ...clean(patch) }
        if (typeof patch.email === 'object' && patch.email) next.email = { to: String(patch.email.to || '').slice(0, 1000), subject: String(patch.email.subject || '').slice(0, 300), body: String(patch.email.body || '').slice(0, 20000), cin: patch.email.cin ? String(patch.email.cin).slice(0, 20) : undefined, edited_at: now, edited_by: me.email }
        if (patch.status && STATUSES.includes(patch.status) && patch.status !== acc.status) { next.status = patch.status; next.history = [...(acc.history || []), { at: now, by: me.email, status: patch.status }] }
        next.updated_at = now; next.updated_by = me.email
        await writeOne(cfg, key, next)
        await log(patch.status ? 'accident_status' : 'accident_edit', acc.id, patch.status ? { statut: patch.status } : { champs: Object.keys(patch).filter((k) => k !== 'email').concat(patch.email ? ['e-mail'] : []) })
        return res.json({ accident: next })
      }
      case 'log_send': {
        // copie / ouverture dans la messagerie : tracé dans l'historique des envois
        const acc = await readOne(cfg, key, body.id)
        if (!acc) return res.status(404).json({ error: 'Déclaration introuvable.' })
        const how = ['copy', 'mailto', 'pdf'].includes(body.how) ? body.how : 'copy'
        acc.sends = [...(acc.sends || []), { at: now, by: me.email, how, to: String(body.to || '').slice(0, 1000) }]
        await writeOne(cfg, key, acc)
        await log('accident_email_' + how, acc.id)
        return res.json({ accident: acc })
      }
      case 'send': {
        if (!mailReady) return res.status(400).json({ error: 'L’envoi d’e-mails n’est pas configuré sur le serveur.' })
        if (body.confirm !== true) return res.status(400).json({ error: 'Confirmation requise.' })
        const acc = await readOne(cfg, key, body.id)
        if (!acc) return res.status(404).json({ error: 'Déclaration introuvable.' })
        const to = String(body.to || '').split(/[,;\s]+/).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0, 10)
        if (!to.length) return res.status(400).json({ error: 'Aucun destinataire valide.' })
        const attachments = []
        for (const f of acc.files || []) {
          const r = await fetch(`${cfg.url}/storage/v1/object/${BUCKET}/${f.path}`, { headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` } })
          if (r.ok) attachments.push({ filename: f.name, content: Buffer.from(await r.arrayBuffer()).toString('base64') })
        }
        const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: process.env.ACCIDENT_MAIL_FROM, to, reply_to: me.email, subject: String(body.subject || '').slice(0, 300), text: String(body.body || '').slice(0, 20000), attachments }) })
        if (!r.ok) return res.status(502).json({ error: `Envoi refusé par le service d’e-mail (${r.status}).` })
        acc.sends = [...(acc.sends || []), { at: now, by: me.email, how: 'site', to: to.join(', ') }]
        if (['new', 'email_ready'].includes(acc.status)) { acc.status = 'sent'; acc.history = [...(acc.history || []), { at: now, by: me.email, status: 'sent' }] }
        await writeOne(cfg, key, acc)
        await log('accident_email_send', acc.id, { destinataires: to.length, pieces: attachments.length })
        return res.json({ accident: acc })
      }
      case 'settings': {
        const s = body.settings || {}
        const next = { ...settings, insurer_email: String(s.insurer_email ?? settings.insurer_email).slice(0, 200), ardentia_email: String(s.ardentia_email ?? settings.ardentia_email).slice(0, 200), retention_months: Math.max(0, Math.min(240, Number(s.retention_months ?? settings.retention_months) || 0)) }
        // la liste des responsables accidents ne peut être changée que par un super-admin
        if (Array.isArray(s.managers)) {
          if (me.role !== 'super_admin') return res.status(403).json({ error: 'Seul un super-admin désigne les responsables accidents.' })
          next.managers = s.managers.map((x) => String(x).trim().toLowerCase()).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0, 20)
        }
        await writeSettings(cfg, key, next)
        await log('accident_settings', null, { conservation_mois: next.retention_months, responsables: (next.managers || []).length })
        return res.json({ settings: { ...next, managers: me.role === 'super_admin' ? next.managers : undefined } })
      }
      case 'delete': {
        if (me.role !== 'super_admin') return res.status(403).json({ error: 'Réservé aux super-admins.' })
        const acc = await readOne(cfg, key, body.id)
        if (acc) { await removeOne(cfg, acc); await log('accident_delete', acc.id) }
        return res.json({ ok: true })
      }
      default:
        return res.status(400).json({ error: 'Action inconnue.' })
    }
  } catch (e) {
    return res.status(e.status && e.status < 500 ? e.status : 500).json({ error: e.message })
  }
}
