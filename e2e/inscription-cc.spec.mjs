// Inscription Challenge Cup 2027 en 2 étapes (copie de test, données dans le navigateur) : formulaire sans pack ni prix ni
// brochure (page ET code chargé), puis brochure et pack après l'envoi, retour par le lien de l'e-mail, page admin, puis
// suppression des inscriptions de test.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium (téléphone et ordinateur)')
test.setTimeout(240_000)
const digits = (s) => s.replace(/[^\d]/g, '')
/** noms, prix, contenus des packs, adresse de la brochure */
const OFFER = /CC Comp|CC Club|CC Pro\b|Sponsor Officiel|\b(9[ .\u202f\u00a0]?800|14[ .\u202f\u00a0]?800|20[ .\u202f\u00a0]?900)\b|50[ .\u202f\u00a0]000|brochures\/|challenge.cup.2027[^"'`\s]{0,40}\.pdf|gants de gardien|Télécharger la brochure|frais d’assurance|% de remise/i

test('inscription en 2 étapes, admin et confidentialité', async ({ page }, info) => {
  fs.mkdirSync('test-results/captures-inscription', { recursive: true })
  const shot = async (n, full = true) => { if (full) { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300) } return page.screenshot({ path: `test-results/captures-inscription/${info.project.name}-${n}.png`, fullPage: full }) }
  const phone = info.project.name.includes('mobile')
  const noOverflow = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
  await page.addInitScript(() => { try { localStorage.setItem('statfoot:annonce-fermee', JSON.stringify({ id: 'ONE 2027 · 18 au 20 juin|https://one-entreprises.ma/', at: Date.now() + 864e5 })) } catch { /* */ } })
  // tout ce que le navigateur reçoit
  const loaded = []
  page.on('response', (r) => { if (/javascript|json|html|css|text/.test(r.headers()['content-type'] ?? '')) loaded.push(r.text().then((t) => ({ url: r.url(), t }), () => null)) })
  await page.goto('/')
  await page.waitForFunction(() => !!localStorage.getItem('statfoot:v1:seeded'))

  // carte de l'accueil : plus de brochure
  const card = page.getByRole('region', { name: 'Challenge Cup 2027' })
  await expect(card).toContainText('24/32')
  await expect(card).not.toContainText(/brochure/i)
  await card.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await shot('1-carte-accueil', false)
  await card.getByRole('link', { name: 'Inscrire mon équipe' }).click()
  await expect(page).toHaveURL(/\/challenge-cup-2027\/inscription$/)
  await page.waitForTimeout(500)
  await shot('2-avant-envoi')
  await noOverflow()

  // bouton d'inscription : à l'écran sans faire défiler, puis amène au formulaire et s'efface
  const cta = page.getByRole('link', { name: 'Inscrire mon équipe' })
  await expect(cta.last()).toBeInViewport({ ratio: 1 })
  await cta.last().click()
  await expect(page.getByRole('heading', { name: 'Inscrivez votre équipe' })).toBeInViewport()
  if (phone) await expect(cta).toHaveCount(1)
  // photos : toutes chargées, avec texte alternatif, moins de 1 Mo en tout
  const pics = page.locator('.mg-tile img')
  await expect(pics).toHaveCount(9)
  for (const p of await pics.all()) { await p.scrollIntoViewIfNeeded(); await expect.poll(() => p.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true); expect((await p.getAttribute('alt')).length).toBeGreaterThan(20) }
  const weight = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('/media/challenge-cup/')).reduce((n, r) => n + r.encodedBodySize, 0))
  expect(weight).toBeGreaterThan(50_000); expect(weight).toBeLessThan(1_000_000)
  await shot('2-avant-envoi')

  // contacts et détails du tournoi
  const aside = page.getByRole('complementary')
  await expect(aside.getByRole('link', { name: 'Écrire sur WhatsApp' })).toHaveAttribute('href', 'https://wa.me/212660631127')
  await expect(aside.locator('a[href="tel:+212660631127"]')).toContainText('+212 6 60 63 11 27')
  for (const t of ['Du 29 mars au 10 mai 2027', 'Atlantique Club, en bord d’océan à Casablanca', '32 équipes d’entreprises, en foot à 6', 'du lundi au jeudi, entre 20h et 23h', '3 matchs minimum', 'Arbitrage professionnel', 'Cérémonie des trophées', '24/32', 'Plus que 8 places disponibles']) await expect(page.locator('.top')).toContainText(t)
  await expect(page.getByLabel('Type d’événement')).not.toBeEditable()
  await expect(page.getByLabel('Date souhaitée')).toHaveValue('29 mars 2027')
  await expect(page.getByRole('radio')).toHaveCount(0)
  const SEND = page.getByRole('button', { name: 'Envoyer et accéder à la brochure' })

  // champs obligatoires
  await SEND.click()
  await expect(page.getByText('Numéro marocain attendu')).toBeVisible()
  await expect(page.getByText('Choisissez un pack.')).toHaveCount(0)

  const fill = async (n, teams, players, company = `Entreprise Test ${n}`) => {
    await page.getByLabel('Nom et prénom').fill(`Karim Contact-Test${n}`)
    await page.getByLabel('Entreprise', { exact: false }).first().fill(company)
    await page.getByLabel('Poste').fill('Responsable RH')
    await page.getByLabel('Email professionnel').fill(`test${n}@exemple.ma`)
    await page.getByLabel('Téléphone').first().fill(`06 12 34 56 7${n}`)
    await page.getByLabel('Nombre d’équipes inscrites').fill(String(teams))
    await page.getByLabel('Nombre de joueurs prévus').fill(String(players))
    await page.getByRole('checkbox', { name: /J’accepte d’être contacté/ }).check()
  }
  await fill(1, 3, 36)
  await shot('3-formulaire-rempli')

  // PREUVE : rien de l'offre avant l'envoi, ni dans la page, ni dans le code et les données chargés, ni dans le stockage
  const seen = (await Promise.all(loaded)).filter(Boolean)
  expect(seen.filter((x) => /\.js/.test(x.url)).length).toBeGreaterThan(3)
  expect(seen.some((x) => x.t.includes('Envoyer et accéder'))).toBe(true)
  const leaks = seen.filter((x) => OFFER.test(x.t)).map((x) => `${x.url} : ${x.t.match(OFFER)[0]}`)
  expect(leaks).toEqual([])
  expect(await page.content()).not.toMatch(OFFER)
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/CC Club|CC Pro\b|Sponsor Officiel|gants de gardien/)
  const old = await page.request.get('/brochures/challenge-cup-2027.pdf')
  expect((await old.body()).subarray(0, 5).toString()).not.toBe('%PDF-')
  fs.writeFileSync(`test-results/captures-inscription/${info.project.name}-preuve.txt`, `Avant l'envoi : ${seen.length} fichiers reçus par le navigateur, ${seen.reduce((n, x) => n + x.t.length, 0)} caractères lus, ${leaks.length} trace de pack, prix ou brochure.\n${seen.map((x) => new URL(x.url).pathname).sort().join('\n')}\n`)

  // 1re inscription : envoyée, brochure, AUCUN pack
  const TITLE = page.getByRole('heading', { name: 'Merci Karim, votre demande d’inscription est enregistrée.' })
  const download = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger la brochure' }).click()]); expect(d.suggestedFilename()).toBe('CHALLENGE_CUP_2027.pdf') }
  await SEND.click()
  await expect(TITLE).toBeVisible()
  expect(page.url()).not.toMatch(/[?#]/)
  await expect(page.getByRole('heading', { name: 'Choisissez votre pack' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Valider mon pack' })).toBeDisabled()
  await expect(page.getByText('*Hors frais d’assurance joueurs (150 DH / joueur).')).toBeVisible()
  await expect(page.getByText('5 % de remise sur chaque équipe supplémentaire, à partir de la 2e équipe.')).toBeVisible()
  if (phone) { await page.getByRole('button', { name: 'Voir le détail du pack CC Club' }).click(); await expect(page.getByText('Une paire de gants de gardien')).toBeVisible() }
  await page.waitForTimeout(300)
  await shot('4-apres-envoi')
  await noOverflow()
  await download()
  await page.reload() // la page actualisée garde la suite de l'inscription
  await expect(TITLE).toBeVisible()
  const again = () => page.getByRole('button', { name: 'Inscrire une autre entreprise' }).click()
  await again()
  await expect(SEND).toBeVisible()

  // 2 à 4 : pack choisi tout de suite, total, WhatsApp
  const total = async (n) => expect(digits(await page.getByTestId('total').innerText())).toBe(String(n))
  const choose = async (pack, sum) => {
    await page.getByRole('radio', { name: new RegExp(pack) }).check({ force: true }); await total(sum)
    if (pack === 'CC Club') await shot('5-pack-selectionne')
    await page.getByRole('button', { name: 'Valider mon pack' }).click()
    await expect(page.getByRole('heading', { name: 'Votre pack est enregistré' })).toBeVisible(); await total(sum)
  }
  for (const [n, pack, teams, sum] of [[2, 'CC Club', 3, 48320], [3, 'Sponsor Officiel', 1, 51800], [4, 'CC Compétition', 3, 33820]]) {
    await fill(n, teams, teams * 12, n === 4 ? 'Entreprise Test 1' : undefined)
    await SEND.click(); await expect(TITLE).toBeVisible()
    await choose(pack, sum)
    const wa = new URL(await page.getByRole('region', { name: 'Pack choisi' }).getByRole('link', { name: 'Écrire sur WhatsApp' }).getAttribute('href'))
    expect(wa.host + wa.pathname).toBe('wa.me/212660631127')
    expect(wa.searchParams.get('text')).toBe(`Bonjour, je viens d'inscrire l'équipe Entreprise Test ${n === 4 ? 1 : n} à la Challenge Cup 2027, pack ${pack}`)
    if (n === 2) { await expect(page.getByLabel('Lien personnel').last()).toHaveCSS('height', '50px'); await shot('6-pack-valide'); await noOverflow() }
    await again()
  }
  // 5 : ne choisit jamais de pack, ne prend pas la brochure
  await fill(5, 1, 12); await SEND.click(); await expect(TITLE).toBeVisible(); await again()

  // retour par le lien personnel de l'e-mail de la 1re inscription
  const mails = await page.evaluate(() => JSON.parse(localStorage.getItem('statfoot:inscriptions-demo-mails')))
  const links = (n) => [...mails.find((m) => m.to[0] === `test${n}@exemple.ma`).text.matchAll(/https?:\S+/g)].map((m) => new URL(m[0])).map((u) => u.pathname + u.hash)
  fs.writeFileSync(`test-results/captures-inscription/${info.project.name}-email.txt`, mails.find((m) => m.to[0] === 'test1@exemple.ma').text.replace(/#k=[A-Za-z0-9_-]+/g, '#k=…'))
  await page.goto('/'); await page.goto(links(1)[0])
  await expect(TITLE).toBeVisible()
  await expect(page).toHaveURL(/\/challenge-cup-2027\/inscription$/)
  await choose('CC Club', 48320)
  await page.getByRole('button', { name: 'Changer de pack' }).click() // changement de pack
  await choose('CC Pro', 66010)
  // lien « brochure » de l'e-mail : le téléchargement part tout seul
  await page.goto('/'); await Promise.all([page.waitForEvent('download'), page.goto(links(2)[1])])
  await expect(page.getByRole('heading', { name: 'Votre pack est enregistré' })).toBeVisible()
  // lien inventé
  await page.goto('/'); await page.goto(`/challenge-cup-2027/inscription#k=${'A'.repeat(43)}`)
  await expect(page.getByText('Ce lien n’est pas valable.')).toBeVisible()
  await page.getByRole('button', { name: 'Nouvelle inscription' }).click()
  await expect(SEND).toBeVisible()

  // site public : aucune donnée d'inscription
  for (const p of ['/', '/challenge-cup-2027/inscription', '/equipes']) {
    await page.goto(p); await page.waitForLoadState('load')
    expect(await page.locator('body').innerText()).not.toMatch(/Entreprise Test|Contact-Test|exemple\.ma/)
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
  await expect(items).toHaveCount(5, { timeout: 30_000 })
  await expect(items.filter({ hasText: 'Doublon ?' })).toHaveCount(2)
  const d = page.getByRole('dialog'), close = () => page.keyboard.press('Escape')
  const five = items.filter({ hasText: 'Entreprise Test 5' }), one = items.filter({ hasText: 'test' }).filter({ hasText: 'CC Pro' })
  await expect(five).toContainText('Pack : non choisi'); if (!phone) await expect(five).toContainText('Brochure téléchargée : non')
  if (!phone) await expect(one).toContainText(/Brochure téléchargée : oui \(\d\d\/\d\d\/\d{4}/)
  await page.waitForTimeout(400)
  await shot('7-admin-liste')
  await noOverflow()

  // fiche de la 1re inscription : pack choisi et changé par l'entreprise, brochure, historique
  await one.getByRole('button').click()
  await expect(d.getByText('Pack : non choisi → CC Club × 3')).toBeVisible()
  await expect(d.getByText('Pack : CC Club × 3 → CC Pro × 3')).toBeVisible()
  await expect(d.getByText(/^Oui \(/)).toBeVisible()
  await expect(d.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', 'tel:+212612345671')
  await expect(d.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/212612345671')
  await expect(d.getByRole('link', { name: 'E-mail' })).toHaveAttribute('href', /^mailto:test1@exemple\.ma/)
  await d.getByRole('region', { name: 'Statut' }).getByRole('button', { name: 'Confirmé' }).click()
  await expect(d.getByRole('region', { name: 'Statut' }).getByRole('button', { name: 'Confirmé' })).toHaveAttribute('aria-pressed', 'true')
  await d.getByLabel('Notes internes').fill('Rappeler lundi pour les tailles des tenues.')
  await d.getByRole('button', { name: 'Enregistrer les notes' }).click()
  await expect(d.getByText('Notes modifiées')).toBeVisible()
  await page.waitForTimeout(3800)
  await d.evaluate((el) => { el.scrollTop = 0 }); await shot('8-fiche', false)
  await d.evaluate((el) => { el.scrollTop = el.scrollHeight }); await shot('9-fiche-historique', false)
  await close()

  // filtre « Pack non choisi », puis pack choisi par l'admin
  const packFilter = page.getByLabel('Pack', { exact: true })
  await packFilter.selectOption('none'); await expect(items).toHaveCount(1)
  await shot('10-filtre-pack-non-choisi', false)
  await five.getByRole('button').click()
  await expect(d.getByText('Le total estimé apparaît dès qu’un pack est choisi')).toBeVisible()
  await d.getByLabel('Pack', { exact: true }).selectOption('club')
  await d.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(d.getByText('Pack : non choisi → CC Club × 1')).toBeVisible()
  await close(); await expect(items).toHaveCount(0)
  await packFilter.selectOption('club'); await expect(items).toHaveCount(2)
  await packFilter.selectOption('')
  await page.getByLabel('Rechercher une entreprise ou un nom').fill('contact-test3'); await expect(items).toHaveCount(1)
  await page.getByLabel('Rechercher une entreprise ou un nom').fill('')
  const [x] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel' }).click()])
  await x.saveAs(`test-results/captures-inscription/${info.project.name}-export.xlsx`)
  await expect(page.getByText('24/32')).toBeVisible()

  // réglages : prix modifié → vu par le visiteur ; chiffre public inchangé sans enregistrement
  await page.getByRole('button', { name: 'Packs, prix et places' }).click()
  await d.getByLabel('CC Club (DH HT)').fill('15000')
  await d.getByText('Contenu des packs').click()
  await d.getByLabel('CC Club, un élément par ligne').fill('Contenu modifié par l’admin')
  await shot('11-packs-et-prix', false)
  await d.getByRole('switch', { name: /Calculer automatiquement/ }).click()
  await expect(d.getByText('Le compteur public passera de 24/32 à 3/32.')).toBeVisible()
  await d.getByRole('switch', { name: /Calculer automatiquement/ }).click()
  await d.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(d).toHaveCount(0)
  await page.goto(links(5)[0])
  await expect(page.getByRole('heading', { name: 'Votre pack est enregistré' })).toBeVisible(); await total(16600) // tarif du jour du choix
  await page.getByRole('button', { name: 'Changer de pack' }).click()
  await expect(page.getByRole('region', { name: 'Choisissez votre pack' })).toContainText(/15.000 DH/)
  await expect(page.getByText('Contenu modifié par l’admin')).toBeAttached()

  // suppression des inscriptions de test
  await page.goto('/admin/inscriptions')
  await expect(items).toHaveCount(5, { timeout: 30_000 })
  for (let i = 5; i > 0; i--) {
    await items.first().getByRole('button').click()
    await d.getByRole('button', { name: 'Supprimer' }).click()
    await d.getByRole('button', { name: 'Supprimer', exact: true }).click()
    if (i > 1) await expect(items).toHaveCount(i - 1)
  }
  await expect(page.getByText('Aucune inscription pour le moment.')).toBeVisible()
})
