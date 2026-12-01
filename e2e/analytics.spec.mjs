// Mesure d'audience GA4 + consentement (loi 09-08). Le script Google est intercepté (rien n'est envoyé à Google) :
// on contrôle les commandes gtag (window.dataLayer) et les requêtes. Identifiant factice posé par le test.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'Chromium ordinateur')
test.setTimeout(120_000)
const OUT = 'test-results/analytics'

async function setup(page, { consent } = {}) {
  const gtm = []
  await page.route('https://www.googletagmanager.com/**', (r) => { gtm.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.__gtagLoaded = true' }) })
  await page.route(/google-analytics\.com/, (r) => { gtm.push(r.request().url()); r.fulfill({ status: 204 }) })
  await page.addInitScript((c) => {
    window.__mblAnalyticsTest = 'G-TEST000'
    localStorage.setItem('statfoot:annonce-fermee', JSON.stringify({ id: 'ONE 2027 · 18 au 20 juin|https://one-entreprises.ma/', at: Date.now() + 864e5 }))
    if (c) localStorage.setItem('statfoot:consentement', JSON.stringify({ v: c, at: Date.now() }))
  }, consent ?? null)
  return gtm
}
const cmds = (page) => page.evaluate(() => (window.dataLayer || []).map((a) => Array.from(a)))
const events = async (page, name) => (await cmds(page)).filter((c) => c[0] === 'event' && (!name || c[1] === name))

test('rien avant le choix, rien après « Refuser »', async ({ page }) => {
  fs.mkdirSync(OUT, { recursive: true })
  const gtm = await setup(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/'); await page.waitForTimeout(3000)
  const banner = page.getByRole('dialog', { name: 'Mesure d’audience' })
  await expect(banner).toBeVisible()
  await page.screenshot({ path: `${OUT}/bandeau-1440.png` })
  const c0 = await cmds(page)
  expect(c0[0]).toEqual(['consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }])
  expect(c0.filter((c) => c[0] === 'event' || c[0] === 'config')).toEqual([])
  expect(gtm).toEqual([])
  // boutons de même importance
  const [a, r] = [await banner.getByRole('button', { name: 'Accepter' }).boundingBox(), await banner.getByRole('button', { name: 'Refuser' }).boundingBox()]
  expect(Math.round(a.width)).toBe(Math.round(r.width)); expect(Math.round(a.height)).toBe(Math.round(r.height))
  await banner.getByRole('button', { name: 'Refuser' }).click()
  await expect(banner).toBeHidden()
  await page.goto('/joueurs'); await page.waitForTimeout(2500)
  expect(await events(page)).toEqual([]); expect(gtm).toEqual([])
  await page.reload(); await page.waitForTimeout(1500)
  await expect(page.getByRole('dialog', { name: 'Mesure d’audience' })).toBeHidden() // choix mémorisé
  // « Gérer les cookies » rouvre le bandeau
  await page.getByRole('button', { name: 'Gérer les cookies' }).first().click()
  await expect(page.getByRole('dialog', { name: 'Mesure d’audience' })).toBeVisible()
})

test('après « Accepter » : une page_view par page, événements sans donnée personnelle, rien sur /admin', async ({ page }) => {
  fs.mkdirSync(OUT, { recursive: true })
  const gtm = await setup(page)
  await page.goto('/'); await page.waitForTimeout(2000)
  await page.getByRole('dialog', { name: 'Mesure d’audience' }).getByRole('button', { name: 'Accepter' }).click()
  await page.waitForTimeout(3000)
  const c = await cmds(page)
  expect(c.findIndex((x) => x[0] === 'consent' && x[1] === 'default')).toBeLessThan(c.findIndex((x) => x[0] === 'config'))
  expect(c).toContainEqual(['consent', 'update', { analytics_storage: 'granted' }])
  expect(c.find((x) => x[0] === 'config')[2]).toMatchObject({ send_page_view: false })
  expect(gtm.some((u) => u.includes('gtag/js?id=G-TEST000'))).toBe(true)
  expect(gtm.some((u) => /GTM-/.test(u))).toBe(false)
  // navigation interne : une page_view chacune, adresse sans paramètres
  await page.getByRole('link', { name: 'Joueurs' }).first().click(); await page.waitForTimeout(1500)
  await page.goto('/classement?utm=x&email=a@b.ma'); await page.waitForTimeout(2500)
  const pv = (await events(page, 'page_view')).map((e) => e[2].page_path)
  // la navigation par goto recharge la page : la page vue suivante est la seule de la nouvelle page
  expect(pv).toEqual(['/classement'])
  expect((await events(page, 'page_view'))[0][2].page_location).toMatch(/\/classement$/)
  await page.goBack(); await page.waitForTimeout(1500)
  // fiche match / équipe / joueur
  const ids = await page.evaluate(() => ({ m: JSON.parse(localStorage.getItem('statfoot:v1:Match'))[0].id }))
  await page.goto(`/matchs/${ids.m}`); await page.waitForTimeout(2500)
  const vm = await events(page, 'view_match'); expect(vm.length).toBe(1); expect(Object.keys(vm[0][2]).sort()).toEqual(expect.arrayContaining(['competition']))
  // équipe et joueur de la saison affichée (liens des pages de liste)
  await page.goto('/equipes'); await page.waitForTimeout(1500)
  const teamHref = await page.locator('main a[href^="/equipes/"]').first().getAttribute('href')
  await page.goto(teamHref); await page.waitForTimeout(2500)
  expect((await events(page, 'view_team')).length).toBe(1)
  // joueur de cette équipe (lien depuis l'effectif)
  // joueur de test dans une équipe de la saison (comme card-png.spec)
  await page.evaluate(() => { const K = 'statfoot:v1:', get = (n) => JSON.parse(localStorage.getItem(K + n) || '[]'); const t = get('Team').find((x) => x.season_id === 'season_2026'); const ps = get('Player'); ps.push({ id: 'ga_test', first_name: 'Test', last_name: 'Mesure', number: 9, team_id: t.id, season_ids: ['season_2026'], status: 'active', created_date: '2025-01-01T00:00:00Z', updated_date: '2025-01-01T00:00:00Z' }); localStorage.setItem(K + 'Player', JSON.stringify(ps)) })
  const playerHref = '/joueurs/ga_test'
  await page.goto(playerHref); await page.waitForTimeout(2500)
  const vp = await events(page, 'view_player'); expect(vp.length).toBe(1); expect(Object.keys(vp[0][2])).toEqual(['team'])
  // filtre
  await page.goto('/joueurs'); await page.waitForTimeout(2000)
  await page.getByRole('combobox').first().click(); await page.getByRole('option').nth(1).click(); await page.waitForTimeout(500)
  expect((await events(page, 'filter_used'))[0][2]).toMatchObject({ page_name: 'joueurs' })
  // aucune donnée personnelle dans tout ce qui a été mis en file pour Google
  const all = JSON.stringify(await cmds(page))
  expect(all).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/)
  // page publique → admin : plus aucun envoi, et le drapeau officiel de désactivation est posé
  const before = (await events(page)).length
  await page.goto('/admin/login'); await page.waitForTimeout(2500)
  expect((await events(page)).length).toBe(0)
  expect(await page.evaluate(() => window['ga-disable-G-TEST000'] === true || !window.dataLayer?.some((c) => c[0] === 'config'))).toBe(true)
  fs.writeFileSync(`${OUT}/commandes-gtag.json`, all)
  expect(before).toBeGreaterThan(0)
})

test('arrivée directe sur /admin avec consentement : script non chargé', async ({ page }) => {
  const gtm = await setup(page, { consent: 'granted' })
  await page.goto('/admin/login'); await page.waitForTimeout(3000)
  expect(gtm).toEqual([])
  expect(await events(page)).toEqual([])
})

test('téléphone : le bandeau ne recouvre pas l’annonce ONE 2027', async ({ page }) => {
  fs.mkdirSync(OUT, { recursive: true })
  await page.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, body: '' }))
  await page.addInitScript(() => { window.__mblAnalyticsTest = 'G-TEST000' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/'); await page.waitForTimeout(3000)
  const b = await page.getByRole('dialog', { name: 'Mesure d’audience' }).boundingBox()
  const a = await page.getByRole('complementary', { name: 'Annonce' }).boundingBox()
  expect(a.y + a.height).toBeLessThanOrEqual(b.y + 1)
  await page.screenshot({ path: `${OUT}/bandeau-390.png` })
})
