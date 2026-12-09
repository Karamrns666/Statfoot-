// /api/client-error — suivi des erreurs du site en production (équivalent léger de Sentry, sans compte externe).
// Rangées dans des lignes « ClientError » lisibles UNIQUEMENT par les admins (règle de sécurité côté base), jamais
// recopiées dans les navigateurs (ni visiteurs ni admins : lues à la demande dans Paramètres → Erreurs du site).
// Regroupées : une même erreur (type + message + 1re ligne de la pile) = une seule ligne avec un compteur.
// Limitées : 10 envois par minute et par adresse ; bruit des extensions et navigateurs intégrés ignoré.
import crypto from 'node:crypto'
import { config, sb } from './_lib/supabaseAdmin.js'

export const IGNORE = /window\.ethereum|ethereum|__firefox__|Java object is gone|webkit-masked-url|chrome-extension:|moz-extension:|safari-(web-)?extension:|ResizeObserver loop|Script error\.?$|Load failed|NetworkError|Failed to fetch|AbortError/i
const seen = new Map() // limitation simple par adresse IP (instance serverless)

/** Clé de regroupement d'une erreur */
export function errorGroup(kind, message, stack) {
  const msg = String(message ?? '').replace(/\d{3,}/g, 'N').replace(/https?:\/\/\S+/g, 'URL').slice(0, 300)
  const frame = String(stack ?? '').split('\n').find((l) => /\bat\b|@/.test(l))?.replace(/\?[^:)]*/g, '').replace(/:\d+:\d+/g, '').trim().slice(0, 200) ?? ''
  return 'err_' + crypto.createHash('sha1').update(`${kind}|${msg}|${frame}`).digest('hex').slice(0, 16)
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'ip'
  const now = Date.now(), hits = (seen.get(ip) || []).filter((t) => now - t < 60_000)
  if (hits.length >= 10) return res.status(429).end()
  seen.set(ip, [...hits, now])
  let cfg
  try { cfg = config() } catch { return res.status(204).end() }
  let b = {}
  try { b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}) } catch { return res.status(400).end() }
  const cut = (s, n) => String(s ?? '').slice(0, n)
  const message = cut(b.message, 500), stack = cut(b.stack, 3000), kind = cut(b.kind, 20)
  if (!message || IGNORE.test(message) || IGNORE.test(stack)) return res.status(204).end()
  const id = errorGroup(kind, message, stack)
  const at = new Date().toISOString()
  try {
    const [old] = await sb(cfg, `/rest/v1/entity_rows?select=data&entity=eq.ClientError&id=eq.${id}`)
    const prev = old?.data ?? {}
    const data = { id, created_date: prev.created_date ?? at, last_seen: at, count: (prev.count ?? 0) + 1, message, stack, kind, url: cut(b.url, 300), ua: cut(req.headers['user-agent'], 300), release: cut(b.release, 40) }
    await sb(cfg, '/rest/v1/entity_rows?on_conflict=entity,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { entity: 'ClientError', id, data, deleted: false } })
  } catch { /* jamais bloquant */ }
  return res.status(204).end()
}
