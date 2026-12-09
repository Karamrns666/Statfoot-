// Après la compilation :
//  1. sur Vercel, la page du site devient dist/app.html, pour que l'adresse « / » soit servie par /api/home (accueil
//     pré-affiché) et non par le fichier statique. Ailleurs (tests), dist/index.html reste en place.
//  2. sur Vercel, les fichiers de code (/assets) des versions précédentes restent en ligne 7 jours : un onglet ouvert
//     avant une mise en ligne (match centre au bord du terrain, écran TV) continue de charger ses morceaux de code au
//     lieu d'échouer (« Importing a module script failed »). Liste tenue dans dist/assets-manifest.json.
import fs from 'node:fs'
import path from 'node:path'

fs.copyFileSync('dist/index.html', 'dist/app.html')
if (process.env.VERCEL) fs.rmSync('dist/index.html')
console.log('post-build : dist/app.html' + (process.env.VERCEL ? ' (index.html retiré : « / » servi par /api/home)' : ''))

const SITE = process.env.KEEP_ASSETS_FROM ?? (process.env.VERCEL_ENV === 'production' ? 'https://www.ardentia-foot.com' : '')
const KEEP_MS = 7 * 86400_000, MAX_FILE = 5 * 1024 * 1024
const now = Date.now()
const own = fs.readdirSync('dist/assets')
/** manifest : { files: { [nom]: { live: true } | { until: date (ms) } } } — « live » = fichier de la version en ligne */
const manifest = { at: new Date(now).toISOString(), files: Object.fromEntries(own.map((f) => [f, { live: true }])) }
if (SITE) {
  let kept = 0, bytes = 0
  try {
    const prev = await fetch(`${SITE}/assets-manifest.json`, { signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    const files = prev?.files ?? {}
    // première fois (pas encore de liste) : les fichiers de la version en ligne, retrouvés depuis sa page
    if (!prev) {
      const html = await fetch(`${SITE}/app.html`).then((r) => r.text()).catch(() => '')
      const todo = [...html.matchAll(/\/assets\/([\w.-]+\.(?:js|css))/g)].map((m) => m[1])
      const seen = new Set()
      while (todo.length && seen.size < 600) {
        const f = todo.shift(); if (seen.has(f)) continue; seen.add(f); files[f] = { live: true }
        if (!f.endsWith('.js')) continue
        const js = await fetch(`${SITE}/assets/${f}`).then((r) => (r.ok ? r.text() : '')).catch(() => '')
        for (const m of js.matchAll(/["'`(/](?:\.\/|assets\/)?([\w-]+-[\w-]{8}\.(?:js|css))["'`)]/g)) if (!seen.has(m[1])) todo.push(m[1])
      }
    }
    for (const [f, info] of Object.entries(files)) {
      if (manifest.files[f]) continue // identique dans la nouvelle version
      const until = info.live ? now : Number(info.until ?? 0)
      if (now - until > KEEP_MS || !/\.(js|mjs|css)$/.test(f)) continue
      const r = await fetch(`${SITE}/assets/${f}`).catch(() => null)
      if (!r?.ok) continue
      const buf = Buffer.from(await r.arrayBuffer())
      if (buf.length > MAX_FILE) continue
      fs.writeFileSync(path.join('dist/assets', f), buf)
      manifest.files[f] = { until }
      kept++; bytes += buf.length
    }
  } catch (e) { console.log('post-build : anciens fichiers non repris (' + e.message + ')') }
  console.log(`post-build : ${kept} fichiers de versions précédentes gardés (${Math.round(bytes / 1024)} Ko)`)
}
fs.writeFileSync('dist/assets-manifest.json', JSON.stringify(manifest))
