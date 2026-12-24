// Identifie l'admin qui appelle une fonction serveur : jeton Supabase vérifié auprès de Supabase, double
// authentification exigée si elle est activée sur le compte, profil admin actif. Sinon : null.
import { sb } from './supabaseAdmin.js'

export async function adminCaller(cfg, req) {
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
