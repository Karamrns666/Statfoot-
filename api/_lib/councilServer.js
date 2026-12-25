// /api/conseil — vote du conseil de discipline (règles : councilVote.js). Votes et dossiers de vote : lignes « __private »,
// que la base refuse au public (règle « lecture » de Supabase) et que l'API publique exclut aussi (publicFields.js).
//  · jeton du lien : 256 bits, dérivé d'une clé secrète du serveur ; la base ne garde que son empreinte ;
//  · un vote par équipe et par arbitre : garanti par la clé primaire de la base (même en cas d'envois simultanés) ;
//  · adresse IP jamais gardée en clair (empreinte avec la clé secrète).
import crypto from 'node:crypto'
import { adminCaller } from './adminCaller.js'
import { councilCore } from './councilVote.js'
import { audit, config, sb } from './supabaseAdmin.js'

const T = '/rest/v1/entity_rows'
const q = encodeURIComponent
const KIND = { session: 'CouncilSession', vote: 'CouncilVote' }
const clean = (d) => { const { ref_entity: _e, ref_id: _r, kind: _k, ...rest } = d; void _e; void _r; void _k; return rest }
const priv = (kind, d) => ({ entity: '__private', id: d.id, deleted: false, data: { ...d, ref_entity: KIND[kind], ref_id: d.id, kind: KIND[kind] } })
const MERGE = { Prefer: 'resolution=merge-duplicates,return=minimal' }

function supabaseRepo(cfg) {
  const get = (f) => sb(cfg, `${T}?select=data&deleted=is.false&${f}`).then((r) => r.map((x) => x.data))
  const pget = (kind, f = '') => get(`entity=eq.__private&data->>ref_entity=eq.${KIND[kind]}${f}`).then((r) => r.map(clean))
  const upsert = (rows) => sb(cfg, `${T}?on_conflict=entity,id`, { method: 'POST', headers: MERGE, body: rows })
  const remove = (id) => sb(cfg, `${T}?entity=eq.__private&id=eq.${q(id)}`, { method: 'DELETE' })
  const cache = new Map()
  return {
    session: async (id) => (await pget('session', `&id=eq.${q(id)}`))[0] ?? null,
    sessionByHash: async (h) => (await pget('session', `&data->>token_hash=eq.${q(h)}`))[0] ?? null,
    sessions: () => pget('session', '&limit=2000'),
    saveSession: (s) => upsert([priv('session', s)]),
    removeSession: (id) => remove(id),
    votes: (sid) => pget('vote', `&data->>session_id=eq.${q(sid)}&limit=1000`),
    async addVote(v) {
      try { await sb(cfg, T, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: priv('vote', v) }); return true } catch (e) { if (e.status === 409) return false; throw e }
    },
    saveVote: (v) => upsert([priv('vote', v)]),
    removeVote: (id) => remove(id),
    votesFrom: async (net, since) => (await pget('vote', `&data->>net=eq.${net}&data->>at=gte.${q(since)}&limit=100`)).length,
    async row(entity, id) {
      if (!id) return null
      const k = `${entity}|${id}`
      if (!cache.has(k)) cache.set(k, get(`entity=eq.${entity}&id=eq.${q(id)}`).then((r) => r[0] ?? null))
      return cache.get(k)
    },
    rows: (entity, season) => get(`entity=eq.${entity}&data->>season_id=eq.${q(season)}`),
    teamMatches: (season, team) => get(`entity=eq.Match&data->>season_id=eq.${q(season)}&or=${q(`(data->>home_team_id.eq.${team},data->>away_team_id.eq.${team})`)}`),
    async captain(team) {
      const [t] = await get(`entity=eq.Team&id=eq.${q(team)}`)
      const [p] = t?.captain_player_id ? await get(`entity=eq.Player&id=eq.${q(t.captain_player_id)}`) : await get(`entity=eq.Player&data->>team_id=eq.${q(team)}&data->>is_captain=eq.true&limit=1`)
      return p ? `${p.first_name} ${p.last_name}`.trim() : null
    },
    council: async () => (await get('entity=eq.Settings&id=eq.settings'))[0]?.council,
    // une seule requête : tout est enregistré, ou rien
    commit: (rows) => upsert(rows.map((r) => (r.private ? priv('session', r.private) : { entity: r.entity, id: r.data.id, deleted: !!r.deleted, data: r.data }))),
    audit: (me, action, id, details) => audit(cfg, { email: me.email, action, entity: 'DisciplineCase', entity_id: id, label: 'Conseil de discipline', details }),
  }
}
const hmac = (cfg, s) => crypto.createHmac('sha256', cfg.key).update(s)
const serverEnv = (cfg) => ({
  now: () => Date.now(),
  nonce: () => crypto.randomBytes(32).toString('base64url'),
  token: (nonce, id) => hmac(cfg, `conseil|${id}|${nonce}`).digest('base64url'),
  hash: (t) => crypto.createHash('sha256').update(t).digest('hex'),
  net: (ip) => hmac(cfg, `conseil-ip|${ip}`).digest('hex').slice(0, 20),
})
// limite d'envois par adresse IP : gardée entre deux appels de la même fonction
const shared = new Map()

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST uniquement' })
  let cfg, b
  try { cfg = config() } catch { return res.status(503).json({ error: 'Vote indisponible pour le moment.' }) }
  try { b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}) } catch { return res.status(400).json({ error: 'Envoi illisible.' }) }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'ip'
  try {
    const run = councilCore(supabaseRepo(cfg), { ...serverEnv(cfg), hits: shared })
    const r = await run(b, { ip, admin: () => adminCaller(cfg, req).catch(() => null) })
    return res.status(r.status).json(r.body)
  } catch {
    // détail technique jamais renvoyé au visiteur
    return res.status(500).json({ error: 'L’enregistrement n’a pas fonctionné. Réessayez dans un instant.' })
  }
}
