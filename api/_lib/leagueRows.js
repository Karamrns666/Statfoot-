// Lecture des lignes PUBLIQUES de la ligue depuis Supabase (clé publique, RLS) — partagée par /api/data et /api/home.
// Garde une copie en mémoire quelques secondes (instance chaude) et lance les pages de 1 000 lignes en parallèle.
import { publicRow } from './publicFields.js'

const cfg = () => ({
  url: (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, ''),
  anon: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
})
export const configured = () => { const c = cfg(); return !!(c.url && c.anon) }

async function get(path) {
  const { url, anon } = cfg()
  const r = await fetch(`${url}/rest/v1/${path}`, { headers: { apikey: anon, Authorization: `Bearer ${anon}`, Prefer: 'count=none' } })
  if (!r.ok) throw new Error(`Supabase ${r.status}`)
  return r.json()
}

let mem = null // { at, rows }
let inflight = null
/** Toutes les lignes publiques non supprimées (copie mémoire de 8 s au plus) */
export async function allRows(maxAge = 8000) {
  if (mem && Date.now() - mem.at < maxAge) return mem.rows
  inflight ??= (async () => {
    const q = (o) => `entity_rows?select=entity,id,data,updated_at&deleted=is.false&order=updated_at.asc,entity.asc,id.asc&limit=1000&offset=${o}`
    const rows = []
    for (let offset = 0, more = true; more; offset += 8000) {
      const pages = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map((k) => get(q(offset + k * 1000))))
      for (const p of pages) { for (const r of p) { const x = publicRow(r); if (x) rows.push(x) } if (p.length < 1000) { more = false; break } }
    }
    mem = { at: Date.now(), rows }
    return rows
  })().finally(() => { inflight = null })
  return inflight
}

/** Lignes modifiées (ou supprimées) depuis `sinceIso`, supprimées comprises */
export async function recentRows(sinceIso) {
  const rows = await get(`entity_rows?select=entity,id,data,deleted,updated_at&updated_at=gt.${encodeURIComponent(sinceIso)}&order=updated_at.asc&limit=1000`)
  return rows.map((r) => (r.deleted ? (publicRow({ ...r, data: { id: r.id } })) : publicRow(r))).filter(Boolean)
}

/** Lignes publiques d'un match (fiche, événements, compositions, chrono, stats, votes) : toutes, ou seulement celles
 *  changées depuis `sinceIso` (supprimées comprises) */
export async function matchRows(id, sinceIso) {
  const or = encodeURIComponent(`id.eq.${id},data->>match_id.eq.${id}`)
  const rows = await get(`entity_rows?select=entity,id,data,deleted,updated_at&or=(${or})${sinceIso ? `&updated_at=gt.${encodeURIComponent(sinceIso)}` : '&deleted=is.false'}&order=updated_at.asc&limit=2000`)
  return rows.map((r) => (r.deleted ? publicRow({ ...r, data: { id: r.id } }) : publicRow(r))).filter(Boolean)
}
