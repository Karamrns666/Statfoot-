// Contrôle en ligne de l'inscription Challenge Cup, comme un visiteur. N'enregistre aucune inscription.
import fs from 'node:fs'
import { chromium, devices } from 'playwright'
const B = 'https://www.ardentia-foot.com', out = []
const log = (s) => { out.push(s); console.log(s) }
const post = async (p, b, h = {}) => { const r = await fetch(B + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) }); const j = await r.json().catch(() => ({})); return `HTTP ${r.status} ${j.error ?? ''} ${j.errors ? 'champs refusés : ' + Object.keys(j.errors).join(', ') : ''} ${j.registrations ? 'FUITE' : ''}` }
for (const a of ['list', 'count', 'update', 'delete']) log(`visiteur ${a} : ${await post('/api/inscription', { action: a, id: 'x' })}`)
log(`faux jeton list : ${await post('/api/inscription', { action: 'list' }, { Authorization: 'Bearer faux' })}`)
log(`formulaire vide : ${await post('/api/inscription', { action: 'create' })}`)
log(`vote (route déplacée) : ${await post('/api/vote', {})}`)
log(`sitemap : ${(await (await fetch(B + '/sitemap.xml')).text()).includes('/challenge-cup-2027/inscription')}`)
const pdf = await fetch(B + '/brochures/challenge-cup-2027.pdf', { method: 'HEAD' }); log(`brochure : HTTP ${pdf.status} ${pdf.headers.get('content-type')}`)
fs.mkdirSync('load-out', { recursive: true })
const br = await chromium.launch()
for (const [n, o] of [['ordinateur', { viewport: { width: 1440, height: 900 } }], ['telephone', devices['Pixel 7']]]) {
  const p = await (await br.newContext(o)).newPage(); const err = []
  p.on('pageerror', (e) => err.push(e.message.slice(0, 150)))
  await p.goto(B + '/', { waitUntil: 'load' })
  const card = p.getByRole('link', { name: /Inscrire mon équipe/ }).first()
  await card.waitFor({ timeout: 30000 }); await card.click()
  await p.waitForURL('**/challenge-cup-2027/inscription*'); await p.getByRole('button', { name: /Envoyer mon inscription/ }).waitFor()
  log(`${n} : ${p.url()} | ${await p.title()} | ${await p.getByRole('link', { name: 'Écrire sur WhatsApp' }).first().getAttribute('href')} | ${(await p.locator('body').innerText()).match(/\d+\/32/)?.[0]} | débord ${await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)} | erreurs ${JSON.stringify(err)}`)
  await p.screenshot({ path: `load-out/cc-${n}.png` })
}
await br.close(); fs.writeFileSync('load-out/cc.txt', out.join('\n'))
