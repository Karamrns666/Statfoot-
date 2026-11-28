// Ancienne route (instantané complet) : remplacée par /api/data?part=current|history. Les pages encore en cache
// chez un visiteur retombent automatiquement sur la lecture normale si cette route ne répond pas.
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600')
  res.status(404).json({ error: 'introuvable' })
}
