// Données affichées (classement, derniers résultats, top XP) — pour comparer avant / après une mise en ligne.
import fs from 'node:fs'
import { chromium } from '@playwright/test'
const label = process.argv[2] || 'x', OUT = `load-out/${label}`; fs.mkdirSync(OUT, { recursive: true })
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
const out = []
await p.goto('https://www.ardentia-foot.com/classement', { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => null); await p.waitForTimeout(3000)
out.push('## classement', ...(await p.$$eval('main table tbody tr', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim()))))
await p.goto('https://www.ardentia-foot.com/matchs', { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => null); await p.waitForTimeout(3000)
out.push('## matchs (scores)', ...(await p.$$eval('main a[href^="/matchs/"]', (r) => r.slice(0, 40).map((x) => x.innerText.replace(/\s+/g, ' ').trim()))))
await p.goto('https://www.ardentia-foot.com/joueurs', { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => null); await p.waitForTimeout(3000)
out.push('## joueurs (XP)', ...(await p.$$eval('.pcard[role="button"]', (r) => r.slice(0, 30).map((x) => (x.getAttribute('aria-label') || '').split(' — ')[0] + ' ' + (x.querySelector('.num')?.textContent ?? '')))))
fs.writeFileSync(`${OUT}/donnees.txt`, out.join('\n')); await b.close(); console.log(out.length, 'lignes')
