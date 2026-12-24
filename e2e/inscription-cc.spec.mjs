// Inscription Challenge Cup 2027 (copie de test, données dans le navigateur) : 4 packs × 1 et 3 équipes, confirmation et
// WhatsApp, page admin avec chaque statut, rien de lisible sur le site public, puis suppression des inscriptions de test.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium (téléphone et ordinateur)')
test.setTimeout(240_000)
const PACKS = [['CC Compétition', 9800, 28420], ['CC Club', 14800, 42920], ['CC Pro', 20900, 60610], ['Sponsor Officiel', 50000, 145000]]
const digits = (s) => s.replace(/[^\d]/g, '')

test('inscription, admin et confidentialité', async ({ page }, info) => {
  fs.mkdirSync('test-results/captures-inscription', { recursive: true })
  const shot = async (n, full = true) => { if (full) { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(250) } return page.screenshot({ path: `test-results/captures-inscription/${info.project.name}-${n}.png`, fullPage: full }) }
  const phone = info.project.name.includes('mobile')
  await page.addInitScript(() => { try { localStorage.setItem('statfoot:annonce-fermee', JSON.stringify({ id: 'ONE 2027 · 18 au 20 juin|https://one-entreprises.ma/', at: Date.now() + 864e5 })) } catch { /* */ } })
  await page.goto('/')
  await page.waitForFunction(() => !!localStorage.getItem('statfoot:v1:seeded'))

  // carte de l'accueil et bouton du menu
  const card = page.getByRole('region', { name: 'Challenge Cup 2027' })
  await expect(card).toContainText('24/32')
  await card.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await shot('1-carte-accueil', false)
  await expect(page.getByRole('link', { name: /Inscription\s*Challenge Cup 2027/ }).first()).toBeVisible()
  await card.getByRole('link', { name: 'Inscrire mon équipe' }).click()
  await expect(page).toHaveURL(/\/challenge-cup-2027\/inscription$/)
  await expect(page).toHaveTitle(/Inscription Challenge Cup 2027/)
  await page.waitForTimeout(500)
  await shot('2-page-vide')

  // contacts de la page
  await expect(page.getByRole('link', { name: 'Écrire sur WhatsApp' })).toHaveAttribute('href', 'https://wa.me/212660631127')
  await expect(page.getByRole('complementary').locator('a[href="tel:+212660631127"]')).toContainText('+212 6 60 63 11 27')
  await expect(page.getByLabel('Type d’événement')).toHaveValue('Challenge Cup 2027')
  await expect(page.getByLabel('Type d’événement')).not.toBeEditable()
  await expect(page.getByLabel('Date souhaitée')).toHaveValue('29 mars 2027')
  await expect(page.getByLabel('Date souhaitée')).not.toBeEditable()
  const pdf = await page.request.get('/brochures/challenge-cup-2027.pdf')
  expect(pdf.ok() && pdf.headers()['content-type'].includes('pdf')).toBe(true)

  // champs obligatoires
  await page.getByRole('button', { name: /Envoyer mon inscription/ }).click()
  await expect(page.getByText('Choisissez un pack.')).toBeVisible()
  await expect(page.getByText('Numéro marocain attendu')).toBeVisible()

  // 4 packs × 1 et 3 équipes
  let n = 0
  for (const [pack, one, three] of PACKS) for (const teams of [1, 3]) {
    n++
    const players = teams * 12
    await page.getByLabel('Nom et prénom').fill(`Contact Test ${n}`)
    await page.getByLabel('Entreprise', { exact: false }).first().fill(n === 8 ? 'Entreprise Test 1' : `Entreprise Test ${n}`)
    await page.getByLabel('Poste').fill('Responsable RH')
    await page.getByLabel('Email professionnel').fill(`test${n}@exemple.ma`)
    await page.getByLabel('Téléphone').first().fill(['06 12 34 56 7', '+212 7 12 34 56 7'][n % 2] + n)
    await page.getByLabel('Nombre d’équipes inscrites').fill(String(teams))
    await page.getByLabel('Nombre de joueurs prévus').fill(String(players))
    if (phone && n === 1) { await page.getByRole('button', { name: 'Voir le détail du pack CC Club' }).click(); await expect(page.getByText('Une paire de gants de gardien')).toBeVisible() }
    await page.getByRole('radio', { name: new RegExp(pack) }).check({ force: true })
    const total = (teams === 1 ? one : three) + players * 150
    expect(digits(await page.getByTestId('total').innerText())).toBe(String(total))
    await page.getByRole('checkbox', { name: /J’accepte d’être contacté/ }).check()
    if (n === 4) await shot('3-page-remplie')
    await page.getByRole('button', { name: /Envoyer mon inscription/ }).click()
    await expect(page.getByRole('heading', { name: 'Votre inscription est bien envoyée' })).toBeVisible()
    expect(digits(await page.getByTestId('total').innerText())).toBe(String(total))
    expect(page.url()).not.toMatch(/[?#]/)
    const wa = new URL(await page.getByRole('region', { name: 'Confirmation' }).getByRole('link', { name: 'Écrire sur WhatsApp' }).getAttribute('href'))
    expect(wa.host + wa.pathname).toBe('wa.me/212660631127')
    expect(wa.searchParams.get('text')).toBe(`Bonjour, je viens d'inscrire l'équipe ${n === 8 ? 'Entreprise Test 1' : `Entreprise Test ${n}`} à la Challenge Cup 2027, pack ${pack}`)
    if (n === 4) await shot('4-confirmation')
    await page.getByRole('button', { name: 'Inscrire une autre entreprise' }).click()
  }

  // site public : aucune donnée d'inscription
  for (const p of ['/', '/challenge-cup-2027/inscription', '/equipes']) {
    await page.goto(p); await page.waitForLoadState('load')
    expect(await page.locator('body').innerText()).not.toMatch(/Entreprise Test|Contact Test|exemple\.ma/)
  }

  // admin
  page.setDefaultTimeout(20_000)
  await page.goto('/admin')
  await page.locator('#email').fill('superadmin@mbl.ma')
  await page.locator('#pw').fill('mbl2026')
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await page.waitForURL((u) => /\/admin/.test(u.pathname) && !/login/.test(u.pathname))
  await page.waitForLoadState('load')
  for (let i = 0; i < 3; i++) { try { await page.goto('/admin/inscriptions'); break } catch (e) { if (i === 2 || !/interrupted/.test(e.message)) throw e; await page.waitForTimeout(1000) } }
  const items = page.getByRole('list', { name: 'Inscriptions' }).getByRole('listitem')
  await expect(items).toHaveCount(8, { timeout: 30_000 })
  await expect(items.filter({ hasText: 'Doublon ?' })).toHaveCount(2)
  const setStatus = async (name, status) => {
    await items.filter({ hasText: name }).first().getByRole('button').click()
    await page.getByRole('dialog').getByRole('region', { name: 'Statut' }).getByRole('button', { name: status }).click()
    await expect(page.getByRole('dialog').getByRole('region', { name: 'Statut' }).getByRole('button', { name: status })).toHaveAttribute('aria-pressed', 'true')
  }
  const close = () => page.keyboard.press('Escape')
  await setStatus('Entreprise Test 2', 'Confirmé'); await close()
  await setStatus('Entreprise Test 3', 'Devis demandé'); await close()
  await setStatus('Entreprise Test 5', 'À contacter'); await close()
  await setStatus('Entreprise Test 6', 'Perdu')
  await page.getByRole('dialog').getByLabel('Motif (facultatif)').selectOption('price')
  await expect(page.getByRole('dialog').getByText('Perdu (Prix)')).toBeVisible()
  await close()
  await setStatus('Entreprise Test 4', 'Confirmé')
  const d = page.getByRole('dialog')
  await expect(d.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', /^tel:\+212[67]\d{8}$/)
  await expect(d.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/212[67]\d{8}$/)
  await expect(d.getByRole('link', { name: 'E-mail' })).toHaveAttribute('href', /^mailto:test4@exemple\.ma/)
  await d.getByLabel('Pack', { exact: true }).selectOption('pro')
  await d.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(d.getByText('Pack : CC Club × 3 → CC Pro × 3')).toBeVisible()
  await d.getByLabel('Notes internes').fill('Rappeler lundi pour les tailles des tenues.')
  await d.getByRole('button', { name: 'Enregistrer les notes' }).click()
  await expect(d.getByText('Notes modifiées')).toBeVisible()
  await page.waitForTimeout(3800)
  await d.evaluate((el) => { el.scrollTop = 0 })
  await shot('6-fiche', false)
  await close()
  await page.waitForTimeout(400)
  await shot('5-admin-liste')
  await expect(page.getByText('24/32')).toBeVisible()
  await expect(page.getByText(/valeur saisie à la main · 6 équipes confirmées ici/)).toBeVisible()

  // filtres, recherche, export
  page.setDefaultTimeout(15_000)
  await page.getByLabel('Statut', { exact: true }).selectOption('confirmed'); await expect(items).toHaveCount(2)
  await page.getByLabel('Statut', { exact: true }).selectOption(''); await page.getByLabel('Pack', { exact: true }).selectOption('sponsor'); await expect(items).toHaveCount(2)
  await page.getByLabel('Pack', { exact: true }).selectOption(''); await page.getByLabel('Rechercher une entreprise ou un nom').fill('contact test 7'); await expect(items).toHaveCount(1)
  await page.getByLabel('Rechercher une entreprise ou un nom').fill('')
  const [x] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel' }).click()])
  await x.saveAs(`test-results/captures-inscription/${info.project.name}-export.xlsx`)

  // réglages : le chiffre public ne change que si l'admin l'enregistre
  await page.getByRole('button', { name: 'Prix et places' }).click()
  await page.getByRole('switch', { name: /Calculer automatiquement/ }).click()
  await expect(page.getByText('Le compteur public passera de 24/32 à 6/32.')).toBeVisible()
  await shot('7-prix-et-places', false)
  await page.getByRole('button', { name: 'Annuler' }).click()

  // suppression des inscriptions de test
  for (let i = 8; i > 0; i--) {
    await items.first().getByRole('button').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer', exact: true }).click()
    if (i > 1) await expect(items).toHaveCount(i - 1)
  }
  await expect(page.getByText('Aucune inscription pour le moment.')).toBeVisible()
})
