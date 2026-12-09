// Mesure de consommation du match centre (10 minutes) sur le banc local (e2e/mock/server.mjs) :
//   opérateur (admin connecté) sur /admin/match-center/<match> + un visiteur sur la page publique du match + un écran TV.
//   Phases : chargement (cache vide) · repos · saisie de 18 actions · repos · onglet caché · repos · rechargement (cache plein).
//   Octets comptés : en-têtes + corps de chaque requête HTTP (taille transférée, compressée) + trames websocket.
// Usage : node e2e/mock/measure.mjs --base http://192.0.2.2:4180 --device chromium|webkit --label avant --out conso-out [--minutes 10]
import fs from 'node:fs'
import { chromium, webkit, devices } from 'playwright'

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d }
const BASE = arg('base', 'http://mbl.localhost:4180')
// Node ne résout pas *.localhost : les points de contrôle du banc sont lus via localhost
const CTRL = BASE.replace(/\/\/[^/:]+/, '//localhost'), DEVICE = arg('device', 'chromium'), LABEL = arg('label', 'mesure')
const OUT = `${arg('out', 'conso-out')}/${LABEL}-${DEVICE}`; fs.mkdirSync(OUT, { recursive: true })
const K = (+arg('minutes', 10)) / 10 // échelle du scénario (10 min = 1)
const S = (s) => Math.round(s * 1000 * K)
const log = (...a) => { const l = `[${((Date.now() - T0) / 1000).toFixed(1)}s] ${a.join(' ')}`; console.log(l); fs.appendFileSync(`${OUT}/journal.txt`, l + '\n') }
let T0 = Date.now()

const stats = await (await fetch(`${CTRL}/__mock/stats`)).json()
const MATCH = stats.matchId
const engine = DEVICE === 'webkit' ? webkit : chromium
const dev = DEVICE === 'webkit' ? devices['iPhone 13'] : devices['Pixel 7']
const browser = await engine.launch()

// ---- comptage ---------------------------------------------------------------------------------------------------
function meter(name) {
  const m = { name, phase: 'chargement', by: {}, cat: {}, req: {}, ws: {}, list: [], hidden: { req: 0, ws: 0 }, posted: new Map(), seen: new Map() }
  m.add = (kind, bytes, info) => {
    const p = m.phase
    m.by[p] = (m.by[p] ?? 0) + bytes
    // catégories : données (base, /api, temps réel), code (/assets, polices), images (logos, photos, modèles, envois)
    const u = info?.url ?? ''
    const c = kind === 'ws' || /entity_rows|\/api\/|\/rest\/|\/auth\/|realtime|version\.json/.test(u) ? 'donnees' : /\/assets\/|\/fonts\//.test(u) ? 'code' : /\.(png|jpe?g|webp|svg|gif|avif)|\/storage\/|\/logos\/|\/templates\/|\/media\/|\/brand\//.test(u) ? 'images' : /\/admin|\/matchs|\/tv/.test(u) ? 'page' : 'autre'
    m.cat[p] ??= {}; m.cat[p][c] = (m.cat[p][c] ?? 0) + bytes
    if (kind === 'http') m.req[p] = (m.req[p] ?? 0) + 1; else m.ws[p] = (m.ws[p] ?? 0) + 1
    if (p === 'onglet caché' && info?.out !== false) m.hidden[kind === 'http' ? 'req' : 'ws']++
    if (kind === 'http') m.list.push({ t: Date.now() - T0, p, bytes, ...info })
  }
  return m
}
async function track(page, m) {
  page.on('requestfinished', async (req) => {
    try {
      const s = await req.sizes()
      const r = await req.response()
      m.add('http', s.requestHeadersSize + s.requestBodySize + s.responseHeadersSize + Math.max(0, s.responseBodySize), { url: req.url().replace(BASE, '').replace(/^http:\/\/localhost:\d+/, 'supabase').slice(0, 160), method: req.method(), status: r?.status(), type: req.resourceType() })
    } catch { /* page fermée */ }
  })
  page.on('requestfailed', (req) => m.add('http', 300, { url: req.url().slice(0, 160), method: req.method(), failed: true }))
  page.on('websocket', (ws) => {
    m.add('ws', 600, { url: ws.url() }) // poignée de main
    ws.on('framesent', (f) => m.add('ws', (typeof f.payload === 'string' ? Buffer.byteLength(f.payload) : f.payload.length) + 8, { out: true }))
    ws.on('framereceived', (f) => m.add('ws', (typeof f.payload === 'string' ? Buffer.byteLength(f.payload) : f.payload.length) + 4, { out: false }))
  })
}
async function throttle(ctx, page) {
  if (DEVICE !== 'chromium') return
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  // 4G : 150 ms de latence, 9 Mb/s descendant, 1,5 Mb/s montant
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 9 * 1024 * 1024 / 8, uploadThroughput: 1.5 * 1024 * 1024 / 8 })
}

// ---- opérateur ----------------------------------------------------------------------------------------------------
const op = meter('opérateur')
const opCtx = await browser.newContext({ ...dev, locale: 'fr-FR', timezoneId: 'Africa/Casablanca' })
await opCtx.addInitScript(() => {
  if (localStorage.getItem('statfoot:cloud-session')) return
  localStorage.setItem('statfoot:cloud-session', JSON.stringify({ access_token: 'tok-op', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: 'u-op', email: 'operateur@test.local' }, mfa: true }))
  localStorage.setItem('statfoot:cloud-profile', JSON.stringify({ id: 'u-op', email: 'operateur@test.local', full_name: 'Opérateur Test', role: 'super_admin', status: 'active', must_change_password: false }))
  localStorage.setItem('statfoot:consentement', JSON.stringify({ v: 'denied', at: Date.now() }))
})
const opPage = await opCtx.newPage()
await throttle(opCtx, opPage)
await track(opPage, op)
opPage.on('request', (req) => {
  if (req.method() !== 'POST' || !/entity_rows/.test(req.url())) return
  try { for (const r of JSON.parse(req.postData() ?? '[]')) if (r.entity === 'MatchEvent' || r.entity === 'LiveState') op.posted.set(r.id + ':' + (r.data?.version ?? r.data?.type ?? ''), Date.now()) } catch { /* */ }
})
opPage.on('console', (msg) => { if (msg.type() === 'error') fs.appendFileSync(`${OUT}/console-operateur.txt`, msg.text().slice(0, 300) + '\n') })

T0 = Date.now()
const tLoad = Date.now()
await opPage.goto(`${BASE}/admin/match-center/${MATCH}`, { waitUntil: 'domcontentloaded', timeout: 120_000 })
const pad = opPage.locator('button:has-text("Corner")').first()
let ready = -1
try { await pad.waitFor({ state: 'visible', timeout: 90_000 }); await opPage.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => /Corner/.test(b.textContent ?? '') && !b.disabled), null, { timeout: 60_000 }); ready = Date.now() - tLoad } catch (e) { log('match centre non prêt', e.message.split('\n')[0]) }
log(`match centre utilisable en ${ready} ms`)
await opPage.screenshot({ path: `${OUT}/operateur-charge.png` })
const until = async (ms) => { const w = T0 + ms - Date.now(); if (w > 0) await opPage.waitForTimeout(w) }
await until(S(30))

// ---- visiteurs : page publique du match + écran TV -------------------------------------------------------------
const vis = meter('page publique'), tv = meter('mode TV')
const visCtx = await browser.newContext({ ...dev, locale: 'fr-FR', timezoneId: 'Africa/Casablanca' })
await visCtx.addInitScript(() => localStorage.setItem('statfoot:consentement', JSON.stringify({ v: 'denied', at: Date.now() })))
const visPage = await visCtx.newPage(); await throttle(visCtx, visPage); await track(visPage, vis)
const tvCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'fr-FR', timezoneId: 'Africa/Casablanca' })
const tvPage = await tvCtx.newPage(); await track(tvPage, tv)
for (const [m, page] of [[vis, visPage], [tv, tvPage]]) {
  page.on('response', async (res) => {
    if (!/\/api\/data|entity_rows/.test(res.url()) || res.request().method() !== 'GET') return
    try { const t = await res.text(); for (const [id, at] of op.posted) if (!m.seen.has(id) && t.includes(id.split(':')[0]) && t.includes(id.split(':')[1])) m.seen.set(id, Date.now() - at) } catch { /* */ }
  })
}
await visPage.goto(`${BASE}/matchs/${MATCH}`, { waitUntil: 'domcontentloaded' })
await tvPage.goto(`${BASE}/tv`, { waitUntil: 'domcontentloaded' })
const setPhase = (p) => { for (const m of [op, vis, tv]) m.phase = p; log('phase', p) }
await until(S(60))
setPhase('repos')
await until(S(180))

// ---- saisie ------------------------------------------------------------------------------------------------------
setPhase('saisie')
const ACTIONS = ['Corner', 'Faute', 'Touche', 'Coup franc', 'possession:0', 'Corner', 'Faute', 'possession:2', 'Touche', 'Coup franc', 'possession:0', 'Corner', 'Faute', 'possession:2', 'Touche', 'Coup franc', 'possession:1', 'Corner']
let done = 0
for (let i = 0; i < ACTIONS.length; i++) {
  await until(S(180) + i * S(240) / ACTIONS.length)
  const a = ACTIONS[i]
  try {
    if (a.startsWith('possession:')) await opPage.locator('section.grid button').nth(+a.split(':')[1]).click({ timeout: 5000 })
    else await opPage.locator(`button:has-text("${a}")`).nth(i % 2).click({ timeout: 5000 })
    done++
  } catch (e) { log('action impossible', a, e.message.split('\n')[0]) }
}
await until(S(420))
setPhase('repos')
await opPage.screenshot({ path: `${OUT}/operateur-apres-saisie.png` })
await visPage.screenshot({ path: `${OUT}/public-apres-saisie.png` })
await tvPage.screenshot({ path: `${OUT}/tv-apres-saisie.png` })
await until(S(480))

// ---- onglet caché (opérateur) ------------------------------------------------------------------------------------
op.phase = 'onglet caché'; log('phase onglet caché (opérateur)')
const visibility = (hidden) => opPage.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') })
  document.dispatchEvent(new Event('visibilitychange'))
}, hidden)
await visibility(true)
await until(S(540))
await visibility(false)
op.phase = 'retour'
await opPage.waitForTimeout(3000)
op.phase = 'repos'
await until(S(600))

// ---- stockage local ---------------------------------------------------------------------------------------------
const storage = await opPage.evaluate(async () => {
  let ls = 0, lsKeys = 0
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls += (k.length + (localStorage.getItem(k)?.length ?? 0)) * 2; lsKeys++ }
  const est = await navigator.storage?.estimate?.().catch(() => null)
  return { localStorage: ls, lsKeys, quotaUsage: est?.usage ?? null }
})

// ---- rechargement (cache plein) --------------------------------------------------------------------------------
setPhase('rechargement')
const tR = Date.now()
await opPage.reload({ waitUntil: 'domcontentloaded' })
let readyWarm = -1
try { await opPage.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => /Corner/.test(b.textContent ?? '') && !b.disabled), null, { timeout: 60_000 }); readyWarm = Date.now() - tR } catch { /* */ }
await opPage.waitForTimeout(S(30))
const mock = await (await fetch(`${CTRL}/__mock/stats`)).json()

// ---- rapport -------------------------------------------------------------------------------------------------------
const kb = (b) => Math.round((b ?? 0) / 102.4) / 10
const catOf = (m, ph, c) => m.cat[ph]?.[c] ?? 0
const idleData = (m) => (catOf(m, 'repos', 'donnees') /  ((S(180) - S(60)) + (S(480) - S(420)) + (S(600) - S(540) - 3000)) * 60_000)
const idleMin = (m) => ((m.by.repos ?? 0) / ((S(180) - S(60)) + (S(480) - S(420)) + (S(600) - S(540) - 3000)) * 60_000)
const perEvent = (op.by.saisie ?? 0) / Math.max(1, done) - idleMin(op) * (S(240) / 60_000) / Math.max(1, done)
const perEventData = Math.max(0, catOf(op, 'saisie', 'donnees') / Math.max(1, done) - idleData(op) * (S(240) / 60_000) / Math.max(1, done))
const cats = (m, ph) => Object.fromEntries(Object.entries(m.cat[ph] ?? {}).map(([k, v]) => [k, kb(v)]))
const summary = {
  label: LABEL, device: DEVICE, minutes: 10 * K, actions: done, ready_ms: ready, ready_warm_ms: readyWarm,
  operateur: { chargement_ko: kb(op.by.chargement), chargement_detail: cats(op, 'chargement'), rechargement_detail: cats(op, 'rechargement'), repos_donnees_ko_min: kb(idleData(op)), saisie_donnees_ko_par_action: kb(perEventData), requetes_chargement: op.req.chargement ?? 0, repos_ko_min: kb(idleMin(op)), saisie_ko_par_action: kb(perEvent), onglet_cache_requetes: op.hidden.req, onglet_cache_trames_ws: op.hidden.ws, onglet_cache_ko: kb(op.by['onglet caché']), retour_ko: kb(op.by.retour), rechargement_ko: kb(op.by.rechargement), total_ko: kb(Object.values(op.by).reduce((a, b) => a + b, 0)), requetes_total: Object.values(op.req).reduce((a, b) => a + b, 0), stockage: storage },
  public: { chargement_ko: kb(vis.by.chargement), repos_ko_min: kb(idleMin(vis)), repos_donnees_ko_min: kb(idleData(vis)), saisie_donnees_ko: kb(catOf(vis, 'saisie', 'donnees')), saisie_ko: kb(vis.by.saisie), total_ko: kb(Object.values(vis.by).reduce((a, b) => a + b, 0)), requetes: Object.values(vis.req).reduce((a, b) => a + b, 0), latence_ms: [...vis.seen.values()] },
  tv: { chargement_ko: kb(tv.by.chargement), repos_ko_min: kb(idleMin(tv)), repos_donnees_ko_min: kb(idleData(tv)), saisie_donnees_ko: kb(catOf(tv, 'saisie', 'donnees')), saisie_ko: kb(tv.by.saisie), total_ko: kb(Object.values(tv.by).reduce((a, b) => a + b, 0)), requetes: Object.values(tv.req).reduce((a, b) => a + b, 0), latence_ms: [...tv.seen.values()] },
  serveur: { requetes_supabase: mock.rest.length, abonnements: mock.joins.map((j) => j.topic), envois_images: mock.uploads.length, octets_images: mock.uploads.reduce((a, u) => a + u.bytes, 0), diffusions: mock.broadcasts + mock.restBroadcasts },
}
fs.writeFileSync(`${OUT}/resume.json`, JSON.stringify(summary, null, 2))
fs.writeFileSync(`${OUT}/requetes-operateur.txt`, op.list.map((r) => `${(r.t / 1000).toFixed(1)}s ${r.p} ${r.method} ${r.status ?? ''} ${kb(r.bytes)}Ko ${r.url}`).join('\n'))
fs.writeFileSync(`${OUT}/requetes-public.txt`, vis.list.map((r) => `${(r.t / 1000).toFixed(1)}s ${r.p} ${r.method} ${r.status ?? ''} ${kb(r.bytes)}Ko ${r.url}`).join('\n'))
fs.writeFileSync(`${OUT}/requetes-tv.txt`, tv.list.map((r) => `${(r.t / 1000).toFixed(1)}s ${r.p} ${r.method} ${r.status ?? ''} ${kb(r.bytes)}Ko ${r.url}`).join('\n'))
fs.writeFileSync(`${OUT}/par-phase.json`, JSON.stringify({ op: { by: op.by, req: op.req, ws: op.ws }, public: { by: vis.by, req: vis.req, ws: vis.ws }, tv: { by: tv.by, req: tv.req, ws: tv.ws } }, null, 2))
console.log(JSON.stringify(summary, null, 2))
await browser.close()
