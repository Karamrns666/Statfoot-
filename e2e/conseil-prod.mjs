// Contrôle en ligne du vote du conseil, comme un visiteur. N'enregistre rien.
import fs from 'node:fs'
import { chromium, devices } from 'playwright'
const B = 'https://www.ardentia-foot.com', out = []
const log = (s) => { out.push(s); console.log(s) }
for (let i = 0; i < 30; i++) { const v = await (await fetch(`${B}/version.json?x=${Date.now()}`)).json(); if (v.id.startsWith('241217f9')) { log(`version en ligne : ${v.id} (${v.at})`); break } await new Promise((r) => setTimeout(r, 15000)) }
const post = async (b, h = {}) => { const r = await fetch(B + '/api/conseil', { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) }); const j = await r.json().catch(() => ({})); return `HTTP ${r.status} ${j.error ?? ''}${j.sessions || j.votes ? ' FUITE' : ''}` }
for (const a of ['list', 'open', 'close', 'ardentia', 'cancel', 'apply', 'delete']) log(`visiteur ${a} : ${await post({ action: a, case_id: 'x' })}`)
log(`faux jeton list : ${await post({ action: 'list' }, { Authorization: 'Bearer faux' })}`)
log(`lien inventé, lecture : ${await post({ action: 'dossier', token: 'x'.repeat(43) })}`)
log(`lien inventé, vote : ${await post({ action: 'vote', token: 'x'.repeat(43), profile: 'captain', team_id: 'x' })}`)
const pdf = await fetch(B + '/reglement/reglement-ardentia-v11.pdf'); log(`PDF règlement : HTTP ${pdf.status}, ${(await pdf.arrayBuffer()).byteLength} octets`)
const h = await fetch(B + '/conseil/vote/essai'); log(`page du lien : HTTP ${h.status}, robots ${h.headers.get('x-robots-tag')}, referrer ${h.headers.get('referrer-policy')}`)
log(`sitemap sans conseil : ${!(await (await fetch(B + '/sitemap.xml')).text()).includes('/conseil/')}`)
const br = await chromium.launch(); const p = await (await br.newContext(devices['Pixel 7'])).newPage(); const err = []
p.on('pageerror', (e) => err.push(e.message.slice(0, 150)))
await p.goto(`${B}/conseil/vote/${'x'.repeat(43)}`); await p.getByRole('heading', { name: 'Lien non valable' }).waitFor({ timeout: 40000 }); log('page : « Lien non valable » affiché')
await p.goto(`${B}/reglement`); await p.getByText('ARTICLE 19', { exact: false }).first().waitFor({ state: 'attached', timeout: 40000 })
const t = await p.locator('body').innerText()
log(`règlement affiché : 19.4 nouveau ${/Ardentia fixe la liste des sanctions/.test(t)}, 19.6 nouveau ${/Les votes ne sont pas publiés et/.test(t)}, ancien « Personne ne peut savoir » ${/Personne ne peut savoir/.test(t)}`)
log(`erreurs : ${JSON.stringify(err)}`)
await br.close(); fs.mkdirSync('load-out', { recursive: true }); fs.writeFileSync('load-out/conseil.txt', out.join('\n'))
