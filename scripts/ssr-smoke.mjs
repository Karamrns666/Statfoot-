// CI : rendu serveur de l'accueil avec les VRAIES données publiques (/api/data du site en ligne) → dist/ssr-accueil.html
// (même assemblage que /api/home). Affiche la durée du rendu, la taille et les blocs présents.
import fs from 'node:fs'
import { inject } from '../api/home.js'
const B = 'https://www.ardentia-foot.com'
const part = async (p) => { const r = await fetch(`${B}/api/data?part=${p}`); return r.ok ? r.json() : [] }
const t0 = Date.now()
const rows = [...await part('current'), ...await part('history')]
const t1 = Date.now()
const { renderHome } = await import('../dist-ssr/entry-server.js')
const out = await renderHome(rows)
const t2 = Date.now()
const out2 = await renderHome(rows)
const t3 = Date.now()
const html = inject(fs.readFileSync('dist/index.html', 'utf8'), out.html, out.preload)
fs.writeFileSync('dist/ssr-accueil.html', html)
const has = (re) => (re.test(out.html) ? 'oui' : 'NON')
console.log(`lignes ${rows.length} (lecture ${t1 - t0} ms) · rendu 1er ${t2 - t1} ms, suivant ${t3 - t2} ms · HTML accueil ${Math.round(out.html.length / 1024)} Ko, page ${Math.round(html.length / 1024)} Ko (${Math.round(Buffer.byteLength(html) / 1024)} Ko) · billboard ${has(/bb-stadium/)} · classement ${has(/<table/)} · photos préchargées ${out.preload.length}`)
if (!/bb-stadium/.test(out.html) || out2.html.length < 1000) process.exit(1)
