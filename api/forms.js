// /api/forms — formulaires publics, regroupés dans une seule fonction (nombre de fonctions limité par l'hébergeur).
// Adresses inchangées pour le site (réécritures de vercel.json) :
//   /api/vote         → vote du But du mois      (_lib/voteHandler.js)
//   /api/inscription  → inscriptions Challenge Cup (_lib/registrations.js)
//   /api/conseil      → vote du conseil de discipline (_lib/councilServer.js)
import conseil from './_lib/councilServer.js'
import inscription from './_lib/registrations.js'
import vote from './_lib/voteHandler.js'

export default function handler(req, res) {
  const f = String((req.query || {}).form || '')
  if (f === 'vote') return vote(req, res)
  if (f === 'inscription') return inscription(req, res)
  if (f === 'conseil') return conseil(req, res)
  return res.status(404).json({ error: 'introuvable' })
}
