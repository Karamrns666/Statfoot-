// Page d'accueil pré-affichée : le HTML du site (dist/app.html) avec, à la place de la coquille vide, l'accueil déjà
// rendu par le serveur à partir des données publiques. Servie par le CDN (rafraîchie en arrière-plan toutes les 20 s) :
// le visiteur voit l'accueil complet dès l'arrivée du HTML, avant le JavaScript. En cas de problème : la page normale.
import fs from 'node:fs'
import path from 'node:path'
import { allRows, configured } from './_lib/leagueRows.js'

const read = (f) => { try { return fs.readFileSync(path.join(process.cwd(), f), 'utf8') } catch { return null } }
let tpl = null
const template = () => (tpl ??= read('dist/app.html') ?? read('dist/index.html') ?? '')
let renderHome = null

const SHELL = /<div id="app-shell"[\s\S]*?<\/div>\s*(?=<div id="root">)/
const esc = (u) => u.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

export function inject(html, rendered, preload = []) {
  if (!rendered || !SHELL.test(html)) return html
  const links = preload.filter((u) => /^(https:\/\/[a-z0-9-]+\.supabase\.co\/|\/)/.test(u)).map((u) => `<link rel="preload" as="image" href="${esc(u)}" fetchpriority="high" />`).join('')
  return html
    .replace('</head>', `${links}</head>`)
    .replace(SHELL, () => `<div id="app-shell" data-ssr="1">${rendered}</div>\n    `)
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('délai')), ms))])

export default async function handler(req, res) {
  let html = template()
  try {
    if (configured() && html) {
      renderHome ??= (await import('../dist-ssr/entry-server.js')).renderHome
      const rows = await withTimeout(allRows(15000), 6000)
      const out = await withTimeout(renderHome(rows), 3000)
      html = inject(html, out.html, out.preload)
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=20, stale-while-revalidate=86400')
    } else res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=5')
  } catch (e) {
    console.error('home', e)
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=5')
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.status(200).send(html)
}
