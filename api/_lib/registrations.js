// /api/inscription — INSCRIPTIONS À LA CHALLENGE CUP 2027 (données personnelles : nom, e-mail, téléphone). Règles : cupCore.js.
//  · Stockage : lignes « __private », que la base refuse au public (règle « lecture » de Supabase) et que l'API publique
//    exclut aussi (publicFields.js). Prix et contenu des packs : même type de ligne.
//  · Jeton du lien personnel : dérivé d'une clé secrète du serveur ; la base ne garde que son empreinte.
//  · Adresse IP gardée seulement hachée avec la clé secrète (anti-spam).
//  · Brochure : fichier du serveur (jamais dans les fichiers publics), copié dans un espace privé de Supabase ; le visiteur
//    reçoit une adresse signée valable 5 minutes.
//  · E-mails si RESEND_API_KEY et MAIL_FROM (ou ACCIDENT_MAIL_FROM) sont configurées ; un échec n'empêche jamais l'inscription.
import crypto from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { adminCaller } from './adminCaller.js'
import { EVENT_LABEL } from './challengeCup.js'
import { cupCore } from './cupCore.js'
import { audit, config, sb } from './supabaseAdmin.js'

const T = '/rest/v1/entity_rows', q = encodeURIComponent
const REG = `${T}?entity=eq.__private&data->>ref_entity=eq.Registration&deleted=is.false`
const OFFER_ID = 'cup_offer'
const MERGE = { Prefer: 'resolution=merge-duplicates,return=minimal' }
const clean = (d) => { const { ref_entity: _e, ref_id: _r, kind: _k, ...rest } = d; void _e; void _r; void _k; return rest }
const row = (kind, id, d) => ({ entity: '__private', id, deleted: false, data: { ...d, ref_entity: kind, ref_id: id, kind } })

function supabaseRepo(cfg) {
  const get = (f) => sb(cfg, `${REG}&select=data${f}`).then((r) => r.map((x) => clean(x.data)))
  const upsert = (r, headers = MERGE) => sb(cfg, `${T}?on_conflict=entity,id`, { method: 'POST', headers, body: r })
  const settings = async () => (await sb(cfg, `${T}?select=data&entity=eq.Settings&id=eq.settings`))[0]?.data?.challenge_cup
  return {
    one: async (id) => (await get(`&id=eq.${q(id)}`))[0] ?? null,
    byHash: async (h) => (await get(`&data->>token_hash=eq.${q(h)}`))[0] ?? null,
    list: () => get('&limit=5000'),
    countNew: async () => (await sb(cfg, `${REG}&data->>status=eq.new&select=id&limit=1000`)).length,
    countFrom: async (net, since) => (await sb(cfg, `${REG}&data->>net=eq.${net}&data->>created_date=gte.${q(since)}&select=id&limit=50`)).length,
    insert: (r) => upsert(row('Registration', r.id, r), { Prefer: 'resolution=ignore-duplicates,return=minimal' }),
    save: (r) => upsert(row('Registration', r.id, r)),
    remove: (id) => sb(cfg, `${T}?entity=eq.__private&id=eq.${q(id)}`, { method: 'DELETE' }),
    settings,
    // anciens réglages (prix rangés avec le compteur) lus tant que l'admin n'a rien enregistré ici
    offer: async () => (await sb(cfg, `${T}?select=data&entity=eq.__private&id=eq.${OFFER_ID}&deleted=is.false`))[0]?.data ?? settings(),
    saveOffer: (o) => upsert(row('CupOffer', OFFER_ID, o)),
    audit: (me, action, id, details) => audit(cfg, { email: me.email, action, entity: 'Registration', entity_id: id, label: EVENT_LABEL, details }),
  }
}

const mailFrom = () => (process.env.RESEND_API_KEY ? process.env.MAIL_FROM || process.env.ACCIDENT_MAIL_FROM || '' : '')
async function mail(m) {
  const from = mailFrom()
  if (!from) return false
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(6000),
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, ...m }),
    })
    return r.ok
  } catch { return false }
}

// --- brochure --------------------------------------------------------------------------------------------------------
const BUCKET = 'brochures', FILE = new URL('../_files/challenge-cup-2027.pdf', import.meta.url), SECONDS = 300
let object = '' // nom du fichier dans l'espace privé : change avec son contenu, donc une nouvelle brochure est recopiée
async function brochure(cfg) {
  let pdf
  if (!object) { pdf = await readFile(FILE); object = `challenge-cup-2027-${crypto.createHash('sha256').update(pdf).digest('hex').slice(0, 16)}.pdf` }
  const sign = () => sb(cfg, `/storage/v1/object/sign/${BUCKET}/${object}`, { method: 'POST', body: { expiresIn: SECONDS } })
  let s = await sign().catch(() => null)
  if (!s?.signedURL) {
    await sb(cfg, '/storage/v1/bucket', { method: 'POST', body: { id: BUCKET, name: BUCKET, public: false, allowed_mime_types: ['application/pdf'] } }).catch(() => null) // existe déjà
    const r = await fetch(`${cfg.url}/storage/v1/object/${BUCKET}/${object}`, {
      method: 'POST', headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/pdf', 'x-upsert': 'true' }, body: pdf ?? await readFile(FILE),
    })
    if (!r.ok) throw new Error(`brochure ${r.status}`)
    s = await sign()
  }
  return `${cfg.url}/storage/v1${s.signedURL}&download=CHALLENGE_CUP_2027.pdf`
}

const hmac = (cfg, s) => crypto.createHmac('sha256', cfg.key).update(s)
const hits = new Map() // limite d'envois par adresse IP : gardée entre deux appels de la même fonction
const serverEnv = (cfg) => ({
  site: 'https://www.ardentia-foot.com', mailReady: !!mailFrom(), hits, mail,
  now: () => Date.now(),
  nonce: () => crypto.randomBytes(32).toString('base64url'),
  token: (nonce, id) => hmac(cfg, `inscription-lien|${id}|${nonce}`).digest('base64url'),
  hash: (t) => crypto.createHash('sha256').update(t).digest('hex'),
  net: (ip) => hmac(cfg, `inscription|${ip}`).digest('hex').slice(0, 20),
  brochure: () => brochure(cfg),
})

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST uniquement' })
  let cfg, b
  try { cfg = config() } catch { return res.status(503).json({ error: 'Inscription indisponible pour le moment.' }) }
  try { b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}) } catch { return res.status(400).json({ error: 'Envoi illisible.' }) }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'ip'
  try {
    const r = await cupCore(supabaseRepo(cfg), serverEnv(cfg))(b, { ip, admin: () => adminCaller(cfg, req).catch(() => null) })
    return res.status(r.status).json(r.body)
  } catch (e) {
    console.error('inscription', b.action, e?.message) // jamais de donnée personnelle ni de détail renvoyé au visiteur
    return res.status(500).json({ error: b.action === 'brochure' ? 'La brochure n’est pas disponible pour le moment. Réessayez dans un instant.' : 'L’envoi n’a pas fonctionné. Réessayez ou écrivez-nous sur WhatsApp.' })
  }
}
