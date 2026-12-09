// /api/data?part=current|history|recent — données PUBLIQUES de la ligue, servies par le réseau Vercel (cache CDN) :
//  • current : saison active + réglages (tout ce qu'il faut pour les pages de la saison) ;
//  • history : saisons précédentes (historique, ancienneté), chargées en parallèle ;
//  • match   : un match (id) — ses lignes changées depuis `since` (suivi en direct : TV, page publique), ou toutes ;
//    `v` (repère envoyé par le temps réel) donne une adresse commune à tous les écrans pour le même changement ;
//  • recent  : changements des 3 dernières minutes (supprimés compris) — suivi en direct des visiteurs sans interroger
//    la base depuis le navigateur ; réponse partagée par tous (cache 3 s).
// Cache : réponse servie tout de suite depuis le CDN, rafraîchie en arrière-plan (stale-while-revalidate).
import { allRows, configured, matchRows, recentRows } from './_lib/leagueRows.js'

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
  if (!['current', 'history', 'recent', 'match'].includes(part)) { res.status(404).json({ error: 'introuvable' }); return }
  const id = String(req.query?.id || ''), since = String(req.query?.since || '')
  if (part === 'match' && (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || (since && !/^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:?\d\d)?$/.test(since)))) { res.status(400).json({ error: 'paramètres invalides' }); return }
  if (!configured()) { res.status(503).json({ error: 'données indisponibles' }); return }
  try {
    let out
    if (part === 'match') {
      out = await matchRows(id, since || null)
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=2, stale-while-revalidate=5')
    } else if (part === 'recent') {
      out = await recentRows(new Date(Date.now() - 180_000).toISOString())
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3, stale-while-revalidate=5')
    } else {
      out = splitSeasons(await allRows())[part]
      // toujours servie tout de suite (même ancienne de quelques minutes) puis rafraîchie en arrière-plan ;
      // les visiteurs reçoivent ensuite les changements par « recent »
      res.setHeader('Cache-Control', part === 'history' ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400' : 'public, max-age=0, s-maxage=15, stale-while-revalidate=86400')
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.status(200).send(JSON.stringify(out))
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store')
    console.error('data', part, e)
    res.status(502).json({ error: 'données indisponibles' })
  }
}
