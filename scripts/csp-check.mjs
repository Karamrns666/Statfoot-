// Vérifie que chaque script en ligne de dist/index.html est autorisé par son empreinte (sha256) dans la CSP de
// vercel.json. Sortie non nulle si une empreinte manque (le script serait bloqué par le navigateur).
import fs from 'node:fs'
import crypto from 'node:crypto'
const html = fs.readFileSync(process.argv[2] || 'dist/index.html', 'utf8')
const cfg = JSON.parse(fs.readFileSync('vercel.json', 'utf8'))
const csp = cfg.headers.flatMap((h) => h.headers).filter((h) => /^Content-Security-Policy/i.test(h.key)).map((h) => h.value).join(' ')
const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((t) => t.trim())
let bad = 0
for (const t of inline) {
  const h = `'sha256-${crypto.createHash('sha256').update(t, 'utf8').digest('base64')}'`
  const ok = csp.includes(h)
  if (!ok) bad++
  console.log(ok ? 'ok     ' : 'MANQUE ', h, t.trim().slice(0, 60).replace(/\s+/g, ' '))
}
console.log(`${inline.length} script(s) en ligne, ${bad} non autorisé(s)`)
process.exit(bad ? 1 : 0)
