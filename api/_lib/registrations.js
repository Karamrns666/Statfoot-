// /api/inscription — INSCRIPTIONS À LA CHALLENGE CUP 2027 (données personnelles : nom, e-mail, téléphone).
//  · Le public peut SEULEMENT CRÉER une inscription ; la réponse ne contient que le total recalculé.
//  · Lire, modifier, supprimer : super-admins et admins connectés (jeton vérifié ici ; l'opérateur de saisie est refusé).
//  · Stockage : lignes « __private », que la base refuse au public (règle « lecture » de Supabase) et que l'API publique
//    exclut aussi (publicFields.js).
//  · Prix et total recalculés ICI avec les réglages de l'admin ; ceux du navigateur sont ignorés.
//  · Anti-spam : champ piège, 5 envois par minute (mémoire) et 5 par heure (base) et par adresse IP. L'adresse IP n'est
//    gardée que hachée avec une clé secrète.
//  · Notification par e-mail si RESEND_API_KEY et MAIL_FROM (ou ACCIDENT_MAIL_FROM) sont configurées ; un échec d'envoi
//    n'empêche jamais l'inscription.
import crypto from 'node:crypto'
import { adminCaller } from './adminCaller.js'
import { EVENT_DATE, EVENT_LABEL, LOST_REASONS, PACK_IDS, PACK_NAMES, STATUSES, cupConfig, estimate, normalizePhone, validateRegistration } from './challengeCup.js'
import { audit, config, sb } from './supabaseAdmin.js'

const NOTIFY = 'contact@ardentia.ma'
const PER_MINUTE = 5, PER_HOUR = 5
const hits = new Map()
const BASE = '/rest/v1/entity_rows?entity=eq.__private&data->>ref_entity=eq.Registration&deleted=is.false'

const strip = (d) => { const { ref_entity: _e, ref_id: _r, kind: _k, net: _n, ...rest } = d; void _e; void _r; void _k; void _n; return rest }
const toRow = (reg, net) => ({ entity: '__private', id: reg.id, deleted: false, data: { ...reg, net, ref_entity: 'Registration', ref_id: reg.id, kind: 'Registration' } })
async function cup(cfg) {
  const [r] = await sb(cfg, '/rest/v1/entity_rows?select=data&entity=eq.Settings&id=eq.settings')
  return cupConfig(r?.data?.challenge_cup)
}
async function readOne(cfg, id) {
  if (!/^insc_[A-Za-z0-9]{8,48}$/.test(String(id || ''))) return null
  const [r] = await sb(cfg, `${BASE}&id=eq.${id}&select=data`)
  return r?.data ?? null
}
const save = (cfg, data) => sb(cfg, '/rest/v1/entity_rows?on_conflict=entity,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { entity: '__private', id: data.id, deleted: false, data } })

const dh = (n) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} DH`
async function notify(reg) {
  const from = process.env.MAIL_FROM || process.env.ACCIDENT_MAIL_FROM
  if (!process.env.RESEND_API_KEY || !from) return false
  const e = reg.estimate
  const text = [
    `Nouvelle inscription : ${EVENT_LABEL}`, '',
    `Entreprise : ${reg.company}`, `Contact : ${reg.name}${reg.position ? ` (${reg.position})` : ''}`, `Téléphone : ${reg.phone}`, `E-mail : ${reg.email}`, '',
    `Pack : ${PACK_NAMES[reg.pack]}`, `Équipes : ${reg.teams}`, `Joueurs prévus : ${reg.players ?? 'non précisé'}`,
    `Total estimé HT : ${dh(e.total)} (packs ${dh(e.packs)}, assurance ${dh(e.insurance)})`, '',
    `Message : ${reg.message || 'aucun'}`, '', 'Fiche : https://www.ardentia-foot.com/admin/inscriptions',
  ].join('\n')
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(6000),
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [NOTIFY], reply_to: reg.email, subject: `Inscription ${EVENT_LABEL} : ${reg.company.replace(/\s+/g, ' ')} (${PACK_NAMES[reg.pack]})`, text }),
    })
    return r.ok
  } catch { return false }
}

async function create(cfg, req, res, b) {
  if (b.website) return res.status(200).json({ ok: true }) // champ piège rempli : robot (réponse neutre, rien n'est enregistré)
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'ip'
  const now = Date.now(), recent = (hits.get(ip) || []).filter((t) => now - t < 60_000)
  if (recent.length >= PER_MINUTE) return res.status(429).json({ error: 'Trop d’envois. Réessayez dans une minute.' })
  hits.set(ip, [...recent, now])
  const v = validateRegistration(b)
  if (v.errors) return res.status(400).json({ error: 'Vérifiez les champs signalés.', errors: v.errors })
  const conf = await cup(cfg)
  if (conf.closed) return res.status(409).json({ error: 'Les inscriptions sont fermées. Écrivez-nous sur WhatsApp pour connaître les places restantes.' })
  const est = estimate(conf, v.value.pack, v.value.teams, v.value.players)
  const client = String(b.client_id || '')
  const id = `insc_${/^[A-Za-z0-9]{12,40}$/.test(client) ? client : crypto.randomBytes(12).toString('hex')}`
  const [same] = await sb(cfg, `/rest/v1/entity_rows?select=id&entity=eq.__private&id=eq.${id}`)
  if (same) return res.status(200).json({ ok: true, estimate: est }) // double clic ou renvoi : une seule fiche
  const net = crypto.createHmac('sha256', cfg.key).update(`inscription|${ip}`).digest('hex').slice(0, 20)
  const since = new Date(now - 3600_000).toISOString()
  const last = await sb(cfg, `${BASE}&data->>net=eq.${net}&data->>created_date=gte.${encodeURIComponent(since)}&select=id&limit=${PER_HOUR}`)
  if (last.length >= PER_HOUR) return res.status(429).json({ error: 'Trop d’envois depuis ce réseau. Réessayez plus tard ou écrivez-nous sur WhatsApp.' })
  const at = new Date(now).toISOString()
  const reg = { id, created_date: at, updated_date: at, event: EVENT_LABEL, event_date: EVENT_DATE, ...v.value, estimate: est, status: 'new', notes: '', history: [{ at, by: 'Formulaire du site', action: 'created', status: 'new' }] }
  await sb(cfg, '/rest/v1/entity_rows?on_conflict=entity,id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: toRow(reg, net) })
  await notify(reg)
  return res.status(200).json({ ok: true, estimate: est })
}

async function update(cfg, me, b, res) {
  const cur = await readOne(cfg, b.id)
  if (!cur) return res.status(404).json({ error: 'Inscription introuvable.' })
  const p = b.patch || {}, at = new Date().toISOString(), by = me.full_name || me.email
  const next = { ...cur }, log = []
  if (p.status !== undefined) {
    if (!STATUSES.includes(p.status)) return res.status(400).json({ error: 'Statut inconnu.' })
    const reason = p.status === 'lost' && LOST_REASONS.includes(p.lost_reason) ? p.lost_reason : undefined
    if (p.status !== cur.status || reason !== cur.lost_reason) log.push({ at, by, action: 'status', from: cur.status, status: p.status, ...(reason ? { lost_reason: reason } : {}) })
    next.status = p.status
    if (reason) next.lost_reason = reason; else delete next.lost_reason
  }
  if (p.pack !== undefined || p.teams !== undefined || p.players !== undefined) {
    const pack = p.pack ?? cur.pack, teams = Number(p.teams ?? cur.teams), players = p.players === undefined ? cur.players : (p.players === '' || p.players === null ? null : Number(p.players))
    if (!PACK_IDS.includes(pack) || !(Number.isInteger(teams) && teams >= 1 && teams <= 20) || !(players === null || (Number.isInteger(players) && players >= 0 && players <= 500))) return res.status(400).json({ error: 'Pack, nombre d’équipes ou de joueurs invalide.' })
    if (pack !== cur.pack || teams !== cur.teams || players !== cur.players) {
      // pack inchangé : tarif du jour de l'inscription ; nouveau pack : tarif actuel de l'admin
      const e = cur.estimate, conf = pack === cur.pack ? { prices: { [pack]: e.unit }, discount: e.discount_rate, insurance: e.insurance_rate } : await cup(cfg)
      next.estimate = estimate(conf, pack, teams, players)
      log.push({ at, by, action: 'pack', from: `${PACK_NAMES[cur.pack]} × ${cur.teams}`, to: `${PACK_NAMES[pack]} × ${teams}` })
      Object.assign(next, { pack, teams, players })
    }
  }
  if (p.phone !== undefined) {
    const phone = normalizePhone(p.phone)
    if (!phone) return res.status(400).json({ error: 'Numéro de téléphone invalide.' })
    if (phone !== cur.phone) { next.phone = phone; log.push({ at, by, action: 'phone' }) }
  }
  if (p.notes !== undefined && String(p.notes) !== (cur.notes ?? '')) { next.notes = String(p.notes).slice(0, 5000); log.push({ at, by, action: 'notes' }) }
  if (!log.length) return res.status(200).json({ registration: strip(cur) })
  Object.assign(next, { updated_date: at, history: [...(cur.history || []), ...log].slice(-200) })
  await save(cfg, next)
  await audit(cfg, { email: me.email, action: 'registration_update', entity: 'Registration', entity_id: cur.id, label: EVENT_LABEL, details: { changements: log.map((l) => l.action), statut: next.status } })
  return res.status(200).json({ registration: strip(next) })
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST uniquement' })
  let cfg
  try { cfg = config() } catch { return res.status(503).json({ error: 'Inscription indisponible pour le moment.' }) }
  let b
  try { b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}) } catch { return res.status(400).json({ error: 'Envoi illisible.' }) }
  try {
    if (b.action === 'create') return await create(cfg, req, res, b)
    const me = await adminCaller(cfg, req).catch(() => null)
    if (!me || !['super_admin', 'admin'].includes(me.role)) return res.status(403).json({ error: 'Réservé aux administrateurs connectés.' })
    switch (b.action) {
      case 'count': {
        const rows = await sb(cfg, `${BASE}&data->>status=eq.new&select=id&limit=1000`)
        return res.status(200).json({ new: rows.length })
      }
      case 'list': {
        const rows = await sb(cfg, `${BASE}&select=data&limit=5000`)
        return res.status(200).json({ registrations: rows.map((r) => strip(r.data)), mail: !!(process.env.RESEND_API_KEY && (process.env.MAIL_FROM || process.env.ACCIDENT_MAIL_FROM)) })
      }
      case 'update': return await update(cfg, me, b, res)
      case 'delete': {
        const cur = await readOne(cfg, b.id)
        if (!cur) return res.status(404).json({ error: 'Inscription introuvable.' })
        await sb(cfg, `/rest/v1/entity_rows?entity=eq.__private&id=eq.${cur.id}`, { method: 'DELETE' })
        await audit(cfg, { email: me.email, action: 'registration_delete', entity: 'Registration', entity_id: cur.id, label: EVENT_LABEL })
        return res.status(200).json({ ok: true })
      }
      default: return res.status(400).json({ error: 'Action inconnue.' })
    }
  } catch {
    // détail technique jamais renvoyé au visiteur
    return res.status(500).json({ error: 'L’envoi n’a pas fonctionné. Réessayez ou écrivez-nous sur WhatsApp.' })
  }
}
