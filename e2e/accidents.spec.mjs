// Déclaration d'accident / blessure (mode local, copie de démonstration) :
//  fin de match → « Aucun accident » ; fin de match → 2 déclarations (joueur avec CIN, joueur sans CIN) →
//  page Accidents → e-mails générés (CIN présente / « ( ____ ) » à compléter) → copie, messagerie, envoi avec
//  confirmation → statuts. Puis contrôle : rien sur le site public. Captures téléphone et ordinateur.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium (téléphone et ordinateur)')
test.setTimeout(180_000)

const shot = async (page, info, name) => {
  fs.mkdirSync('test-results/captures-accidents', { recursive: true })
  await page.screenshot({ path: `test-results/captures-accidents/${info.project.name}-${name}.png`, fullPage: true })
}

test('fin de match : accidents et blessures, puis page Accidents', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => null)
  await page.goto('/')
  await page.waitForFunction(() => !!localStorage.getItem('statfoot:v1:Match'))
  const ids = await page.evaluate(() => {
    const K = 'statfoot:v1:'
    const get = (n) => JSON.parse(localStorage.getItem(K + n) || '[]')
    const set = (n, v) => localStorage.setItem(K + n, JSON.stringify(v))
    const players = get('Player')
    let lus = get('Lineup')
    const squad = (t) => players.filter((p) => p.team_id === t && p.status !== 'inactive')
    // deux matchs terminés dont les deux équipes ont au moins 3 joueurs ; compositions créées si absentes
    const ms = get('Match').filter((m) => m.status === 'finished' && squad(m.home_team_id).length >= 3 && squad(m.away_team_id).length >= 3)
    const [a, b] = ms
    for (const m of [a, b]) for (const t of [m.home_team_id, m.away_team_id]) {
      if (lus.some((l) => l.match_id === m.id && l.team_id === t && l.starter_ids?.length >= 3)) continue
      const ids = squad(t).slice(0, 7).map((p) => p.id)
      lus = lus.filter((l) => !(l.match_id === m.id && l.team_id === t))
      lus.push({ id: `e2e_lu_${m.id}_${t}`, match_id: m.id, team_id: t, starter_ids: ids, present_ids: ids, goalkeeper_id: ids[0], captain_id: ids[0] })
    }
    set('Lineup', lus)
    const all = get('Match').map((m) => ([a.id, b.id].includes(m.id) ? { ...m, sheet: { ...(m.sheet ?? {}), accidents: undefined }, referee_name: 'Arbitre Test' } : m))
    set('Match', all)
    const lu = lus.find((l) => l.match_id === b.id && l.team_id === b.home_team_id)
    const p1 = players.find((p) => p.id === lu.starter_ids[1]), p2 = players.find((p) => p.id === lu.starter_ids[2])
    set('Player', players.map((p) => (p.id === p1.id ? { ...p, cin: 'AA111111' } : p.id === p2.id ? { ...p, cin: undefined } : p)))
    localStorage.removeItem('statfoot:accidents-demo')
    return { a: a.id, b: b.id, p1: `${p1.first_name} ${p1.last_name}`, p2: `${p2.first_name} ${p2.last_name}`, p2id: p2.id }
  })

  await page.goto('/admin')
  await page.locator('#email').fill('superadmin@mbl.ma')
  await page.locator('#pw').fill('mbl2026')
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await page.waitForURL((u) => /\/admin/.test(u.pathname) && !/login/.test(u.pathname))
  await page.waitForLoadState('load')

  // 1. fin de match → « Aucun accident ni blessure »
  for (let i = 0; i < 3; i++) { try { await page.goto(`/admin/match-center/${ids.a}`); break } catch (e) { if (i === 2 || !/interrupted/.test(e.message)) throw e; await page.waitForTimeout(1000) } }
  await page.getByRole('button', { name: /Étape obligatoire : accidents et blessures/ }).click({ timeout: 30_000 })
  await expect(page.getByRole('heading', { name: 'Accidents et blessures' })).toBeVisible()
  await shot(page, info, '1-etape-fin-de-match')
  await page.getByRole('button', { name: 'Aucun accident ni blessure' }).click()
  await expect(page.getByText(/Aucun accident ni blessure : enregistré/).first()).toBeVisible()
  const sheetA = await page.evaluate((id) => JSON.parse(localStorage.getItem('statfoot:v1:Match')).find((m) => m.id === id).sheet.accidents, ids.a)
  expect(sheetA).toMatchObject({ status: 'none', count: 0 })

  // 2. fin de match → 2 déclarations
  await page.goto(`/admin/match-center/${ids.b}`)
  await page.getByRole('button', { name: /Étape obligatoire : accidents et blessures/ }).click({ timeout: 30_000 })
  const declare = async (name, part, text, full) => {
    await page.getByRole('button', { name: /Déclarer (un|un autre) accident/ }).click()
    const form = page.getByRole('form', { name: 'Déclaration d’accident' })
    await form.getByRole('button', { name }).first().click()
    await form.getByRole('radio', { name: '2e période' }).click()
    await form.getByLabel('Minute').fill('34')
    await form.getByRole('button', { name: part, exact: true }).click()
    await form.getByLabel('Circonstances').fill(text)
    if (full) {
      await form.getByRole('radiogroup', { name: 'Gravité' }).getByRole('radio', { name: 'Moyenne' }).click()
      await form.getByRole('radiogroup', { name: 'Soins sur place' }).getByRole('radio', { name: 'Oui' }).click()
      await form.getByLabel('Détails des soins').fill('Glace et bandage')
      await form.getByRole('radiogroup', { name: 'Transport ambulancier' }).getByRole('radio', { name: 'Oui' }).click()
      await form.getByRole('radiogroup', { name: 'Destination' }).getByRole('radio', { name: 'Clinique' }).click()
      await form.getByRole('radiogroup', { name: 'Reprise du match' }).getByRole('radio', { name: 'Non' }).click()
      await shot(page, info, '2-formulaire-declaration')
    }
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Déclaration enregistrée').first()).toBeVisible()
  }
  await declare(ids.p1, 'Genou', 'Choc avec un adversaire lors d’un duel aérien.', true)
  await expect(page.getByText('1 déclaration enregistrée pour ce match')).toBeVisible()
  await declare(ids.p2, 'Cheville', 'Torsion en réception après un saut.', false)
  await expect(page.getByText('2 déclarations enregistrées pour ce match')).toBeVisible()
  await shot(page, info, '3-deux-declarations')
  await page.getByRole('button', { name: 'Terminer' }).click()
  const sheetB = await page.evaluate((id) => JSON.parse(localStorage.getItem('statfoot:v1:Match')).find((m) => m.id === id).sheet.accidents, ids.b)
  expect(sheetB).toMatchObject({ status: 'declared', count: 2 })

  // 3. page Accidents : liste, badge, e-mails
  await page.goto('/admin/accidents')
  const items = page.getByRole('list', { name: 'Déclarations' }).getByRole('listitem')
  await expect(items).toHaveCount(2, { timeout: 20_000 })
  await page.getByRole('dialog').waitFor({ state: 'detached' }).catch(() => null)
  await page.getByRole('button', { name: 'Paramètres' }).click()
  await page.getByLabel('Adresse de l’assurance (AtlantaSanad)').fill('sinistres@atlantasanad.test')
  await page.getByLabel('Adresse Ardentia').fill('contact@ardentia.test')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await shot(page, info, '4-page-accidents')

  // joueur AVEC CIN
  await items.filter({ hasText: ids.p1 }).click()
  const body = page.getByLabel('Texte de l’e-mail')
  await expect(body).toHaveValue(/CIN : AA111111/)
  await expect(body).toHaveValue(/Déclaration d'accident|Nous vous déclarons/)
  await expect(page.getByLabel('Objet')).toHaveValue(new RegExp(`Déclaration d'accident – MBL – `))
  await expect(page.getByLabel('Destinataires')).toHaveValue(/sinistres@atlantasanad\.test, contact@ardentia\.test/)
  await expect(body).toHaveValue(/Transport ambulancier : Oui – destination : clinique/)
  await shot(page, info, '5-email-avec-cin')
  await page.getByRole('button', { name: 'Copier l’e-mail' }).click()
  await expect(page.getByText('E-mail copié').first()).toBeVisible()
  await page.getByRole('button', { name: 'Ouvrir dans ma messagerie' }).click()
  await page.getByRole('button', { name: 'Envoyer', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Envoyer l’e-mail de déclaration ?' })).toBeVisible()
  await page.getByRole('button', { name: 'Confirmer l’envoi' }).click()
  await expect(page.getByText('E-mail envoyé').first()).toBeVisible()
  await page.getByRole('button', { name: 'Suivi en cours' }).click()
  await page.getByRole('button', { name: 'Clôturé' }).click()
  await expect(page.getByText(/Clôturé · superadmin@mbl\.ma/)).toBeVisible()
  await expect(page.getByText(/E-mail copié · /)).toBeVisible()
  await expect(page.getByText(/Envoyé depuis le site · /)).toBeVisible()
  await page.getByRole('button', { name: 'Fermer', exact: true }).first().click()

  // joueur SANS CIN : ligne à compléter, saisie, enregistrement dans la fiche
  await items.filter({ hasText: ids.p2 }).click()
  await expect(page.getByTestId('cin-manquante')).toBeVisible()
  await expect(page.getByTestId('ligne-cin')).toContainText('CIN : ( _______________ )')
  await expect(page.getByLabel('Texte de l’e-mail')).toHaveValue(/CIN : \( _______________ \)/)
  await shot(page, info, '6-email-sans-cin')
  await page.getByLabel('Numéro de CIN').fill('BB222222')
  await expect(page.getByLabel('Texte de l’e-mail')).toHaveValue(/CIN : BB222222/)
  await page.getByRole('button', { name: 'Copier l’e-mail' }).click()
  await expect(page.getByText('E-mail copié').first()).toBeVisible()
  await expect.poll(() => page.evaluate((id) => JSON.parse(localStorage.getItem('statfoot:v1:Player')).find((p) => p.id === id).cin, ids.p2id), { timeout: 10_000 }).toBe('BB222222')
  await page.getByRole('button', { name: 'Fermer', exact: true }).first().click()
  await expect(items.filter({ hasText: ids.p1 })).toContainText('Clôturé')
  await expect(items.filter({ hasText: ids.p2 })).toContainText('E-mail prêt')

  // 4. site public : aucune trace d'accident ni de CIN
  for (const path of [`/matchs/${ids.b}`, '/joueurs', '/']) {
    await page.goto(path); await page.waitForLoadState('networkidle').catch(() => null)
    const txt = await page.locator('body').innerText()
    for (const t of ['AA111111', 'BB222222', 'Torsion en réception', 'duel aérien', 'Accidents et blessures']) expect(txt.includes(t), `${path} contient « ${t} »`).toBe(false)
  }
})
