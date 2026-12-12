// /api/vote — vote du public pour le But du mois (parmi les buts nommés par l'admin).
//   GET  ?award=<id>  → jeton de vote signé (+ résultat une fois le vote clos)
//   POST { award, event_id, token, hp } → un vote par personne
// Anti-robots : jeton signé par le serveur, à utiliser entre 3 s et 2 h après l'affichage ; champ piège (hp) ;
// 10 envois par minute et par adresse. Un vote par personne : empreinte (adresse + navigateur + appareil) hachée avec
// une clé secrète du serveur, jamais renvoyée ni affichée ; aucune donnée personnelle stockée en clair ; 30 voix au
// plus par réseau.
// Votes rangés en lignes privées (lecture réservée aux admins) ; seul le total par but est public, une fois clos.
import crypto from 'node:crypto'
import { config, sb } from './_lib/supabaseAdmin.js'

const hits = new Map()
const MIN_MS = 3000, MAX_MS = 2 * 3600_000
const sign = (key, s) => crypto.createHmac('sha256', key).update(s).digest('base64url').slice(0, 32)

async function award(cfg, id) {
  const [row] = await sb(cfg, `/rest/v1/entity_rows?select=data&entity=eq.MonthlyAward&id=eq.${encodeURIComponent(id)}&deleted=is.false`)
  return row?.data ?? null
}
const isOpen = (a, now = Date.now()) => !!a?.vote?.open_at && !!a.vote.close_at && now >= Date.parse(a.vote.open_at) && now < Date.parse(a.vote.close_at)

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  let cfg
  try { cfg = config() } catch { return res.status(503).json({ error: 'Vote indisponible' }) }
  const q = req.query || {}
  if (req.method === 'GET') {
    const id = String(q.award || '')
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return res.status(400).json({ error: 'paramètres invalides' })
    const a = await award(cfg, id).catch(() => null)
    if (!a) return res.status(404).json({ error: 'introuvable' })
    const at = Date.now()
    const out = { open: isOpen(a), close_at: a.vote?.close_at ?? null, token: `${at}.${sign(cfg.key, `${id}|${at}`)}` }
    if (a.vote?.close_at && Date.now() >= Date.parse(a.vote.close_at)) {
      const rows = await sb(cfg, `/rest/v1/entity_rows?select=data&entity=eq.__private&data->>ref_entity=eq.MonthlyVote&data->>ref_id=eq.${encodeURIComponent(id)}`).catch(() => [])
      const counts = {}
      for (const r of rows) counts[r.data.event_id] = (counts[r.data.event_id] || 0) + 1
      out.results = counts
    }
    return res.status(200).json(out)
  }
  if (req.method !== 'POST') return res.status(405).end()
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'ip'
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 60_000)
  if (list.length >= 10) return res.status(429).json({ error: 'Trop d’essais, réessayez dans une minute.' })
  hits.set(ip, [...list, now])
  let b = {}
  try { b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}) } catch { return res.status(400).end() }
  const id = String(b.award || ''), ev = String(b.event_id || ''), token = String(b.token || ''), device = String(b.device || '').slice(0, 64)
  if (b.hp) return res.status(200).json({ ok: true }) // champ piège rempli : robot (réponse neutre)
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || !/^[A-Za-z0-9_-]{1,80}$/.test(ev)) return res.status(400).json({ error: 'paramètres invalides' })
  const [ts, sig] = token.split('.')
  const age = now - Number(ts)
  if (!sig || sig !== sign(cfg.key, `${id}|${ts}`) || !(age >= MIN_MS && age <= MAX_MS)) return res.status(400).json({ error: 'Vote refusé : rechargez la page et réessayez.' })
  const a = await award(cfg, id).catch(() => null)
  if (!a || !isOpen(a)) return res.status(409).json({ error: 'Le vote n’est pas ouvert.' })
  if (!(a.nominees || []).includes(ev)) return res.status(400).json({ error: 'But non nommé.' })
  const voter = crypto.createHmac('sha256', cfg.key).update(`${id}|${ip}|${req.headers['user-agent'] || ''}|${device}`).digest('hex').slice(0, 32)
  const rowId = `vote_${id}_${voter}`
  const [existing] = await sb(cfg, `/rest/v1/entity_rows?select=id&entity=eq.__private&id=eq.${rowId}`).catch(() => [])
  if (existing) return res.status(200).json({ ok: true, already: true })
  // au plus 30 voix par réseau (adresse) et par vote : un bureau entier peut voter, pas un robot qui vide son stockage
  const net = crypto.createHmac('sha256', cfg.key).update(`net|${id}|${ip}`).digest('hex').slice(0, 16)
  const same = await sb(cfg, `/rest/v1/entity_rows?select=id&entity=eq.__private&data->>ref_id=eq.${encodeURIComponent(id)}&data->>net=eq.${net}&limit=31`).catch(() => [])
  if (same.length >= 30) return res.status(429).json({ error: 'Trop de votes depuis ce réseau.' })
  await sb(cfg, '/rest/v1/entity_rows?on_conflict=entity,id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: { entity: '__private', id: rowId, deleted: false, data: { id: rowId, ref_entity: 'MonthlyVote', ref_id: id, event_id: ev, net, at: new Date().toISOString() } } })
  return res.status(200).json({ ok: true })
}
