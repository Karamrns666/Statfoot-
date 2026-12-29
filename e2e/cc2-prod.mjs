import fs from 'node:fs'
import { chromium, devices } from '@playwright/test'
fs.mkdirSync('load-out/cc2', { recursive: true })
const W = 'https://www.ardentia-foot.com', P = W + '/challenge-cup-2027/inscription'
const OFFER = /CC Comp|CC Club|CC Pro\b|Sponsor Officiel|\b(9[ .\u202f\u00a0]?800|14[ .\u202f\u00a0]?800|20[ .\u202f\u00a0]?900)\b|50[ .\u202f\u00a0]000|brochures\/|challenge.cup.2027[^"'`\s]{0,40}\.pdf|gants de gardien|Télécharger la brochure|frais d’assurance/i
const b = await chromium.launch()
// attendre la nouvelle version : l'ancienne brochure publique disparaît
let live = false
for (let i = 0; i < 40 && !live; i++) { const r = await fetch(W + '/brochures/challenge-cup-2027.pdf?x=' + Date.now(), { method: 'HEAD' }); live = !(r.headers.get('content-type') ?? '').includes('pdf'); if (!live) await new Promise((x) => setTimeout(x, 10000)) }
console.log('nouvelle version en ligne :', live)
console.log('version', await (await fetch(W + '/version.json?' + Date.now())).text())
{ const r = await fetch(W + '/brochures/challenge-cup-2027.pdf'); console.log('ancienne adresse de la brochure :', r.status, r.headers.get('content-type')) }
{ const r = await fetch(W + '/api/_files/challenge-cup-2027.pdf'); console.log('fichier serveur :', r.status, r.headers.get('content-type')) }
for (const [n, d] of [['telephone', devices['Pixel 7']], ['ordinateur', { viewport: { width: 1440, height: 900 } }]]) {
  const c = await b.newContext(d), p = await c.newPage(), got = [], errs = []
  p.on('response', (r) => { if (/javascript|json|html|css|text/.test(r.headers()['content-type'] ?? '')) got.push(r.text().then((t) => ({ u: r.url(), t }), () => null)) })
  p.on('pageerror', (e) => errs.push(e.message)); p.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url().split('?')[0]) })
  await p.goto(P, { waitUntil: 'load' }); await p.getByRole('heading', { name: 'Inscrivez votre équipe' }).waitFor()
  await p.waitForTimeout(2500)
  const ph = p.locator('.mg-tile img'); let ok = 0
  for (const i of await ph.all()) { await i.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); ok += await i.evaluate((x) => (x.complete && x.naturalWidth > 0 ? 1 : 0)) }
  const all = (await Promise.all(got)).filter(Boolean)
  console.log(n, '| photos', ok, '/', await ph.count(), '| fichiers lus', all.length, '| traces pack/prix/brochure', all.filter((x) => OFFER.test(x.t)).map((x) => x.u.split('?')[0] + ' ' + x.t.match(OFFER)[0]), '| page', OFFER.test(await p.content()), '| débordement', await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), '| compteur', await p.locator('.cc-gauge-top').innerText().then((t) => t.replace(/\s+/g, ' ')), '| police', await p.evaluate(() => document.fonts.check('900 20px "Archivo Titre"')), '| erreurs', errs)
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(500); await p.screenshot({ path: `load-out/cc2/${n}.png`, fullPage: true })
  await c.close()
}
// lectures refusées, sans rien créer
const post = async (body) => { const r = await fetch(W + '/api/inscription', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.status + ' ' + (await r.text()).slice(0, 110) }
for (const a of ['open', 'choose', 'brochure']) console.log('lien inventé', a, await post({ action: a, token: 'A'.repeat(43), pack: 'club' }))
for (const a of ['list', 'update', 'delete', 'offer']) console.log('sans connexion', a, await post({ action: a }))
console.log('envoi vide', await post({ action: 'create' }))
{ const t = await (await fetch(W + '/api/data?part=current')).text(); console.log('api/data : inscriptions', /"Registration"|insc_|cup_offer|token_hash/.test(t)) }
for (const u of ['/', '/classement', '/joueurs', '/reglement']) console.log(u, (await fetch(W + u)).status)
await b.close()
