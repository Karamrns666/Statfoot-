// Chargement de l'accueil en tapant « ardentia-foot.com » (sans www) : redirections, TTFB, FCP, LCP, requêtes,
// poids, moment où le classement et les résultats sont visibles ; ordinateur et téléphone 4G, cache vide et plein.
// Usage : node e2e/load-measure.mjs <libellé>  → load-out/<libellé>/
import fs from 'node:fs'
import { chromium, devices } from '@playwright/test'
const label = process.argv[2] || 'mesure', OUT = `load-out/${label}`; fs.mkdirSync(OUT, { recursive: true })
const START = 'http://ardentia-foot.com/'
const lines = []
const b = await chromium.launch()
// 1. redirections (sans navigateur)
for (const u of ['http://ardentia-foot.com/', 'https://ardentia-foot.com/', 'http://www.ardentia-foot.com/', 'https://www.ardentia-foot.com/']) {
  let url = u, hops = []
  for (let i = 0; i < 5; i++) {
    const t = Date.now(); const r = await fetch(url, { redirect: 'manual' }).catch((e) => ({ status: 'ERR ' + e.message, headers: new Map() }))
    hops.push(`${url} → ${r.status} (${Date.now() - t} ms)`)
    const loc = r.headers.get?.('location'); if (!loc || !(r.status >= 300 && r.status < 400)) { if (i === 0 || true) hops.push(`hsts: ${r.headers.get?.('strict-transport-security') ?? '—'}`); break }
    url = new URL(loc, url).href
  }
  lines.push('REDIRECTIONS ' + hops.join(' | '))
}
const profiles = { ordinateur: { viewport: { width: 1440, height: 900 } }, 'mobile-4g': { ...devices['Pixel 5'] } }
for (const [pname, prof] of Object.entries(profiles)) {
  const ctx = await b.newContext({ ...prof, ...(pname === 'mobile-4g' ? { recordVideo: { dir: `${OUT}/video-${pname}`, size: { width: 393, height: 851 } } } : {}) })
  for (const run of ['cache-vide', 'cache-plein']) {
    const page = await ctx.newPage()
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Network.enable')
    if (pname === 'mobile-4g') { await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 9 * 1024 * 1024 / 8, uploadThroughput: 1.5 * 1024 * 1024 / 8 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }) }
    const res = new Map(); let t0 = 0
    cdp.on('Network.requestWillBeSent', (e) => { if (!t0) t0 = e.timestamp; res.set(e.requestId, { url: e.request.url, start: e.timestamp, type: e.type }) })
    cdp.on('Network.responseReceived', (e) => { const r = res.get(e.requestId); if (r) { r.status = e.response.status; r.type = e.type; r.cached = e.response.fromDiskCache || e.response.fromServiceWorker } })
    cdp.on('Network.loadingFinished', (e) => { const r = res.get(e.requestId); if (r) { r.bytes = e.encodedDataLength; r.end = e.timestamp } })
    await page.addInitScript(() => {
      window.__lcp = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true })
      window.__seen = {}; const t = setInterval(() => { const tx = document.body?.innerText || ''; if (!window.__seen.classement && document.querySelector('table tbody tr td')) window.__seen.classement = performance.now(); if (!window.__seen.resultats && /\d\s*[-–]\s*\d/.test(document.querySelector('main')?.innerText || '') ) window.__seen.resultats = performance.now(); if (window.__seen.classement && window.__seen.resultats) clearInterval(t) }, 50)
    })
    const t = Date.now()
    await page.goto(START, { waitUntil: 'load', timeout: 120_000 }).catch(() => null)
    await page.waitForTimeout(pname === 'mobile-4g' ? 15000 : 8000)
    const m = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { redirect: Math.round(n.redirectEnd - n.redirectStart), ttfb: Math.round(n.responseStart), fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0), lcp: Math.round(window.__lcp), classement: Math.round(window.__seen.classement ?? -1), resultats: Math.round(window.__seen.resultats ?? -1), url: location.href } })
    const all = [...res.values()]
    const kb = (f) => Math.round(all.filter(f).reduce((s, r) => s + (r.bytes ?? 0), 0) / 1024)
    const supa = all.filter((r) => /supabase\.co\/rest/.test(r.url))
    lines.push(`${pname} ${run} : nav→${m.url} · redirection ${m.redirect} ms (mesurée depuis http sans www : ${Math.round(((all[0]?.start ?? 0) - t0) * 1000)}) · TTFB ${m.ttfb} ms · FCP ${m.fcp} ms · LCP ${m.lcp} ms · classement visible ${m.classement} ms · résultats visibles ${m.resultats} ms · ${all.length} requêtes · ${kb(() => true)} Ko · JS ${all.filter((r) => r.type === 'Script').length} fichiers / ${kb((r) => r.type === 'Script')} Ko · données ${kb((r) => r.type === 'Fetch' || r.type === 'XHR')} Ko · requêtes Supabase REST ${supa.length}${supa.some((r) => /admin_profiles/.test(r.url)) ? ' (dont admin_profiles !)' : ''}`)
    const slow = all.filter((r) => r.end && (r.type === 'Fetch' || r.type === 'XHR')).map((r) => `   ${Math.round((r.start - t0) * 1000)}→${Math.round((r.end - t0) * 1000)} ms ${Math.round((r.bytes ?? 0) / 1024)} Ko ${r.url.replace(/^https:\/\/[^/]+/, '').slice(0, 120)}`)
    lines.push(...slow.slice(0, 25))
    if (run === 'cache-vide') { const first = all.filter((r) => /cutout|photo-/.test(r.url)).sort((a, c) => a.start - c.start)[0]; lines.push(`   première photo de joueur demandée à ${first ? Math.round((first.start - t0) * 1000) + ' ms' : '—'}`) }
    await page.close()
  }
  await ctx.close()
}
await b.close()
fs.writeFileSync(`${OUT}/mesures.txt`, lines.join('\n') + '\n'); console.log(lines.join('\n'))
