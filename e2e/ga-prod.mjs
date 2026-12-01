// Vérification GA4 sur le site EN LIGNE (vrai gtag.js, debug_mode via ?ga_debug=1 → visible dans DebugView) :
// requêtes vers Google avant / après le choix, page_view par page, événements, rien sur /admin.
import fs from 'node:fs'
import { chromium } from '@playwright/test'
const B = 'https://www.ardentia-foot.com', OUT = 'load-out/ga'; fs.mkdirSync(OUT, { recursive: true })
const b = await chromium.launch(); const lines = []
const watch = (page) => { const hits = []; page.on('request', (r) => { const u = r.url(); if (/googletagmanager\.com|google-analytics\.com|GTM-/.test(u)) { const q = new URL(u).searchParams; const body = r.postData() || ''; const evs = [q.get('en'), ...body.split('\n').map((l) => new URLSearchParams(l).get('en'))].filter(Boolean); hits.push({ url: u.replace(/\?.*/, ''), en: evs, dl: q.get('dl'), dt: q.get('dt'), ep: [...q.keys()].filter((k) => /^ep\.|^epn\./.test(k)).map((k) => `${k}=${q.get(k)}`).join('&'), gcs: q.get('gcs') }) } }); return hits }
// 1. refus
{
  const ctx = await b.newContext(); const page = await ctx.newPage(); const hits = watch(page)
  await page.goto(B + '/?ga_debug=1', { waitUntil: 'networkidle' }); await page.waitForTimeout(4000)
  lines.push(`AVANT CHOIX : ${hits.length} requête(s) Google · bandeau visible : ${await page.getByRole('dialog', { name: 'Mesure d’audience' }).isVisible()}`)
  await page.getByRole('button', { name: 'Refuser' }).click(); await page.goto(B + '/joueurs'); await page.waitForTimeout(4000)
  lines.push(`APRÈS « REFUSER » + 1 page : ${hits.length} requête(s) Google · cookies _ga : ${(await ctx.cookies()).filter((c) => c.name.startsWith('_ga')).length}`)
  await ctx.close()
}
// 2. accord
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); const hits = watch(page)
  await page.goto(B + '/?ga_debug=1', { waitUntil: 'networkidle' }); await page.waitForTimeout(2000)
  await page.getByRole('button', { name: 'Accepter' }).click(); await page.waitForTimeout(8000)
  await page.getByRole('link', { name: 'Classement' }).first().click(); await page.waitForTimeout(3000)
  await page.getByRole('link', { name: 'Joueurs' }).first().click(); await page.waitForTimeout(3000)
  await page.locator('main a[href^="/joueurs/"]').first().click().catch(() => null); await page.waitForTimeout(3000)
  await page.goto(B + '/matchs'); await page.waitForTimeout(3000)
  await page.locator('main a[href^="/matchs/"]').first().click().catch(() => null); await page.waitForTimeout(3000)
  await page.goto(B + '/reglement'); await page.waitForTimeout(3000)
  const n = hits.length
  await page.goto(B + '/admin/login'); await page.waitForTimeout(4000)
  lines.push(`APRÈS « ACCEPTER » : ${n} requête(s) Google · cookies _ga : ${(await ctx.cookies()).filter((c) => c.name.startsWith('_ga')).length} · GTM-MR7DSJHF chargé : ${hits.some((h) => /GTM-/.test(h.url)) ? 'OUI' : 'non'}`)
  for (const h of hits.slice(0, n)) if (!h.en.length) lines.push(`  (requête) ${h.url}`)
  for (const h of hits.slice(0, n)) if (h.en.length) lines.push(`  ${h.en.join('+')} · ${h.dl ? new URL(h.dl).pathname + new URL(h.dl).search : ''} · « ${h.dt ?? ''} » ${h.ep ? '· ' + h.ep : ''} · consentement ${h.gcs ?? ''}`)
  const pv = hits.slice(0, n).flatMap((h) => h.en.filter((e) => e === 'page_view').map(() => new URL(h.dl).pathname))
  lines.push(`page_view : ${pv.join(', ')} (doublons : ${pv.length - new Set(pv).size})`)
  lines.push(`/admin/login : ${hits.length - n} requête(s) Google`)
  await ctx.close()
}
await b.close(); fs.writeFileSync(`${OUT}/verification.txt`, lines.join('\n')); console.log(lines.join('\n'))
