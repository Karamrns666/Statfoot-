// /api/data?part=current|history — données PUBLIQUES de la ligue, en deux parties mises en cache par le réseau Vercel :
//  • current : saison active (compétitions, équipes, matchs, actions, compositions, joueurs inscrits) + réglages ;
//    c'est tout ce qu'il faut pour afficher les pages de la saison → premier affichage rapide ;
//  • history : saisons précédentes (historique, ancienneté, IPG 2025), chargée juste après, en parallèle.
// Lecture avec la clé publique (anon) : la sécurité Supabase (RLS) exclut ce qui est privé, et chaque ligne passe en
// plus par la liste des champs privés (e-mails, signatures, verrous…). Erreurs sans détail technique.
import { publicRow } from './_lib/publicFields.js'

const HIST = new Set(['Competition', 'Match', 'Team', 'Group', 'Division'])
const BY_MATCH = new Set(['MatchEvent', 'Lineup', 'MatchTeamStats', 'MotmVote', 'LiveState'])

/** répartit les lignes entre saison active et historique */
export function splitSeasons(rows) {
  const active = rows.find((r) => r.entity === 'Season' && r.data?.is_active)?.id
  if (!active) return { current: rows, history: [] }
  const oldMatches = new Set(rows.filter((r) => r.entity === 'Match' && r.data?.season_id && r.data.season_id !== active).map((r) => r.id))
  const isOld = (r) => {
    const d = r.data ?? {}
    if (HIST.has(r.entity)) return !!d.season_id && d.season_id !== active
    if (BY_MATCH.has(r.entity)) return oldMatches.has(d.match_id)
    if (r.entity === 'Player') return Array.isArray(d.season_ids) && d.season_ids.length > 0 && !d.season_ids.includes(active)
    return false
  }
  const current = [], history = []
  for (const r of rows) (isOld(r) ? history : current).push(r)
  return { current, history }
}

export default async function handler(req, res) {
  const part = String(req.query?.part || '')
  if (part !== 'current' && part !== 'history') { res.status(404).json({ error: 'introuvable' }); return }
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const anon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
  if (!url || !anon) { res.status(503).json({ error: 'données indisponibles' }); return }
  const q = (offset) => `${url}/rest/v1/entity_rows?select=entity,id,data,updated_at&deleted=is.false&order=updated_at.asc,entity.asc,id.asc&limit=1000&offset=${offset}`
  const get = async (offset) => {
    const r = await fetch(q(offset), { headers: { apikey: anon, Authorization: `Bearer ${anon}` } })
    if (!r.ok) throw new Error(`Supabase ${r.status}`)
    return r.json()
  }
  try {
    const rows = []
    for (let offset = 0, more = true; more; offset += 4000) {
      const pages = await Promise.all([0, 1, 2, 3].map((k) => get(offset + k * 1000)))
      for (const p of pages) { for (const r of p) { const x = publicRow(r); if (x) rows.push(x) } if (p.length < 1000) { more = false; break } }
    }
    const out = splitSeasons(rows)[part]
    // historique : change rarement → cache plus long
    res.setHeader('Cache-Control', part === 'history' ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600' : 'public, max-age=0, s-maxage=10, stale-while-revalidate=60')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.status(200).send(JSON.stringify(out))
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store')
    console.error('data', part, e)
    res.status(502).json({ error: 'données indisponibles' })
  }
}
