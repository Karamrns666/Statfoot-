// Consommation du match centre (banc local : faux Supabase + temps réel, e2e/mock/server.mjs, build de test dist-e2e) :
//  · un seul abonnement temps réel par match, pas de relecture toutes les 4 s, jamais toute la base ;
//  · aucune requête quand l'onglet est caché ; une saisie = quelques centaines d'octets ;
//  · la page publique du match reçoit la saisie en temps réel ;
//  · hors ligne : actions envoyées dans l'ordre au retour du réseau, sans doublon (même si une réponse se perd) ;
//  · nouvelle version pendant un match : message, jamais de rechargement imposé à l'opérateur.
import { test, expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import fs from 'node:fs'

const SITE = 4280, SUPA = 54321
const BASE = `http://mbl.localhost:${SITE}`, CTRL = `http://localhost:${SITE}`
let srv, MATCH
test.describe.configure({ mode: 'serial' })
test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || !isMobile, 'banc local : Chromium téléphone')
test.skip(() => !fs.existsSync('dist-e2e/index.html'), 'build de test absent')

const stats = async () => (await fetch(`${CTRL}/__mock/stats`)).json()
const rowsOf = async (entity) => (await fetch(`${CTRL}/__mock/rows?entity=${entity}&match=${MATCH}`)).json()
async function operator(browser) {
  const ctx = await browser.newContext({ baseURL: BASE })
  await ctx.addInitScript(() => {
    if (localStorage.getItem('statfoot:cloud-session')) return
    localStorage.setItem('statfoot:cloud-session', JSON.stringify({ access_token: 'tok-op', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: 'u-op', email: 'operateur@test.local' }, mfa: true }))
    localStorage.setItem('statfoot:cloud-profile', JSON.stringify({ id: 'u-op', email: 'operateur@test.local', full_name: 'Opérateur Test', role: 'super_admin', status: 'active', must_change_password: false }))
    localStorage.setItem('statfoot:consentement', JSON.stringify({ v: 'denied', at: Date.now() }))
  })
  const page = await ctx.newPage()
  const reqs = []
  page.on('request', (r) => reqs.push({ at: Date.now(), url: r.url(), method: r.method(), body: r.postData() ?? '' }))
  await page.goto(`/admin/match-center/${MATCH}`)
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => /Corner/.test(b.textContent ?? '') && !b.disabled), null, { timeout: 60_000 })
  return { ctx, page, reqs }
}
const hide = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') })
  document.dispatchEvent(new Event('visibilitychange'))
}, hidden)

test.beforeAll(async ({}, info) => {
  if (info.project.name !== 'chromium-mobile' || !fs.existsSync('dist-e2e/index.html')) return
  fs.mkdirSync('test-results', { recursive: true })
  const log = fs.openSync('test-results/banc-serveur.txt', 'w')
  srv = spawn('node', ['e2e/mock/server.mjs', '--dist', 'dist-e2e', '--api', 'api', '--site', String(SITE), '--supa', String(SUPA)], { cwd: process.cwd().replace(/\/e2e$/, ''), stdio: ['ignore', 'pipe', log] })
  await new Promise((ok, ko) => { srv.stdout.on('data', (d) => { fs.writeSync(log, String(d)); if (/banc prêt/.test(String(d))) ok() }); srv.on('exit', (c) => ko(new Error(`banc arrêté (${c})`))); setTimeout(ok, 15000) })
  MATCH = (await stats()).matchId
})
test.afterAll(() => srv?.kill())

test('match centre : un abonnement temps réel, pas de relecture toutes les 4 s, jamais toute la base', async ({ browser }) => {
  const { ctx, page, reqs } = await operator(browser)
  const t0 = Date.now()
  await page.waitForTimeout(15_000)
  const st = await stats()
  const joins = st.joins.filter((j) => j.topic === `realtime:match-${MATCH}`)
  expect(joins.length, 'un seul abonnement pour ce match').toBe(1)
  expect(st.topics.flat().filter((t) => t === `realtime:match-${MATCH}`).length).toBe(1)
  const rest = reqs.filter((r) => /entity_rows/.test(r.url))
  // toute la base : la requête sans filtre d'entité ni de match
  expect(rest.filter((r) => /deleted=is\.false/.test(r.url) && !/entity=|or=|data-/.test(decodeURIComponent(r.url))).length, 'aucun téléchargement de toute la base').toBe(0)
  // au plus la relecture unique faite à l'ouverture du canal temps réel ; plus rien ensuite (avant : une toutes les 4 s)
  expect(rest.filter((r) => r.at > t0 && r.method === 'GET').length, 'aucune relecture au repos').toBeLessThanOrEqual(1)
  await ctx.close()
})

test('onglet caché : aucune requête, connexion temps réel fermée ; au retour une seule relecture légère', async ({ browser }) => {
  const { ctx, page, reqs } = await operator(browser)
  await page.waitForTimeout(2000)
  await hide(page, true)
  const t0 = Date.now()
  await page.waitForTimeout(12_000)
  expect(reqs.filter((r) => r.at > t0).length, 'requêtes onglet caché').toBe(0)
  expect((await stats()).topics.flat().filter((t) => t === `realtime:match-${MATCH}`).length, 'connexion fermée').toBe(0)
  const t1 = Date.now()
  await hide(page, false)
  await page.waitForTimeout(5000)
  const back = reqs.filter((r) => r.at > t1 && /entity_rows/.test(r.url))
  expect(back.length).toBeLessThanOrEqual(2)
  await ctx.close()
})

test('saisie : quelques centaines d’octets envoyés, la page publique du match la reçoit en temps réel', async ({ browser }) => {
  const { ctx, page, reqs } = await operator(browser)
  const vctx = await browser.newContext({ baseURL: BASE })
  await vctx.addInitScript(() => localStorage.setItem('statfoot:consentement', JSON.stringify({ v: 'denied', at: Date.now() })))
  const vis = await vctx.newPage()
  const seen = []
  vis.on('response', async (r) => { if (/part=match/.test(r.url())) seen.push({ at: Date.now(), body: await r.text().catch(() => '') }) })
  await vis.goto(`/matchs/${MATCH}`)
  await vis.waitForTimeout(4000)
  const before = (await rowsOf('MatchEvent')).length
  const t0 = Date.now()
  await page.locator('button:has-text("Corner")').first().click()
  await expect.poll(async () => (await rowsOf('MatchEvent')).length, { timeout: 10_000 }).toBe(before + 1)
  const ev = (await rowsOf('MatchEvent')).sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
  const posts = reqs.filter((r) => r.at >= t0 && r.method === 'POST' && /entity_rows/.test(r.url))
  const bytes = posts.reduce((a, r) => a + r.body.length, 0)
  expect(bytes, 'octets envoyés pour une action').toBeLessThan(5000)
  await expect.poll(() => seen.some((s) => s.at > t0 && s.body.includes(ev.id)), { timeout: 10_000, message: 'reçue par la page publique' }).toBe(true)
  await vctx.close(); await ctx.close()
})

test('hors ligne : actions envoyées dans l’ordre au retour du réseau, sans doublon', async ({ browser }) => {
  const { ctx, page } = await operator(browser)
  const before = (await rowsOf('MatchEvent')).length
  await ctx.setOffline(true)
  for (const a of ['Faute', 'Touche', 'Coup franc']) { await page.locator(`button:has-text("${a}")`).first().click(); await page.waitForTimeout(400) }
  await expect(page.getByText(/action\(s\) en attente/)).toBeVisible()
  await fetch(`${CTRL}/__mock/flaky?n=1`, { method: 'POST' }) // la 1re réponse se perdra (enregistrée quand même)
  await ctx.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(async () => (await rowsOf('MatchEvent')).length, { timeout: 20_000 }).toBe(before + 3)
  await page.waitForTimeout(6000) // nouvel essai après la réponse perdue : réécrit les mêmes lignes
  const evs = (await rowsOf('MatchEvent')).filter((r) => !r.deleted)
  expect(evs.length, 'aucun doublon').toBe(before + 3)
  const mine = evs.filter((r) => ['foul', 'throw_in', 'free_kick'].includes(r.data.type)).sort((a, b) => a.data.client_ts.localeCompare(b.data.client_ts)).slice(-3)
  expect(mine.map((r) => r.data.type)).toEqual(['foul', 'throw_in', 'free_kick'])
  await expect(page.getByText('✓ synchronisé')).toBeVisible({ timeout: 15_000 })
  await ctx.close()
})

test('nouvelle version pendant un match : message, aucun rechargement imposé', async ({ browser }) => {
  const { ctx, page } = await operator(browser)
  await page.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'nouvelle-version' }) }))
  let reloaded = false
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) reloaded = true })
  await hide(page, true); await hide(page, false)
  await expect(page.getByText('Nouvelle version disponible')).toBeVisible({ timeout: 10_000 })
  await page.evaluate(() => window.dispatchEvent(Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload: new Error('Importing a module script failed.') })))
  await page.waitForTimeout(2000)
  expect(reloaded, 'pas de rechargement pendant la saisie').toBe(false)
  await expect(page.locator('button:has-text("Corner")').first()).toBeEnabled()
  await ctx.close()
})
