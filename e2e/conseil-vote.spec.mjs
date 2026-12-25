// Vote du conseil de discipline (copie de test, données dans le navigateur) : un joueur MASTER et un joueur CHALLENGER,
// lien de vote sur téléphone, double vote, arbitre non autorisé, lien fermé, résultats, chaque type de sanction, PV, suppression.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium (téléphone et ordinateur)')
test.setTimeout(240_000)
const DIR = 'test-results/captures-conseil'
const DAY = 86_400_000

/** Championnat de test : 5 équipes MASTER, 5 CHALLENGER, capitaines, 3 arbitres, 4 dossiers */
const seedCouncil = (page) => page.evaluate((DAY) => {
  const P = 'statfoot:v1:', get = (n) => JSON.parse(localStorage.getItem(P + n) || '[]'), add = (n, rows) => localStorage.setItem(P + n, JSON.stringify([...get(n).filter((x) => !rows.some((r) => r.id === x.id)), ...rows]))
  const season = 'season_2026', teams = get('Team').filter((t) => t.id.startsWith('t26_')).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 10)
  const master = teams.slice(0, 5), challenger = teams.slice(5)
  const FIRST = ['Yassine', 'Karim', 'Omar', 'Mehdi', 'Anas', 'Rachid', 'Samir', 'Hicham', 'Nabil', 'Adil']
  const docs = Object.fromEntries(['id_card', 'medical', 'license'].map((k) => [k, { status: 'valid' }]))
  add('Player', teams.flatMap((t, i) => [
    { id: `tc_${i}`, team_id: t.id, first_name: FIRST[i], last_name: 'Capitaine-Test', is_captain: true, position: 'MID', season_ids: [season], status: 'active', documents: docs },
    { id: `tj_${i}`, team_id: t.id, first_name: FIRST[(i + 3) % 10], last_name: 'Joueur-Test', position: 'DEF', season_ids: [season], status: 'active', documents: docs },
  ]))
  add('Team', teams.map((t, i) => ({ ...t, captain_player_id: `tc_${i}` })))
  add('Competition', [{ id: 'tm', season_id: season, name: 'MASTER', phase: 'gold', format: 'league', status: 'active', order: 2, team_ids: master.map((t) => t.id) }, { id: 'tc', season_id: season, name: 'CHALLENGER', phase: 'silver', format: 'league', status: 'active', order: 3, team_ids: challenger.map((t) => t.id) }])
  add('Referee', [{ id: 'ra', first_name: 'Hassan', last_name: 'Arbitre-Un', active: true }, { id: 'rb', first_name: 'Driss', last_name: 'Arbitre-Deux', active: true }, { id: 'rc', first_name: 'Said', last_name: 'Arbitre-Trois', active: true }])
  const day = (n) => new Date(Date.now() + n * DAY).toISOString()
  const g = (id, comp, h, a, n, round) => ({ id, season_id: season, competition_id: comp, round, home_team_id: h.id, away_team_id: a.id, date: day(n), status: n < 0 ? 'finished' : 'scheduled', published: true, ...(n < 0 ? { home_score: 3, away_score: 2, referee_id: 'ra', referee_name: 'Hassan Arbitre-Un', notes: 'Le joueur a quitté le terrain après 2 minutes.' } : {}) })
  add('Match', [g('gm0', 'tm', master[0], master[1], -4, 1), g('gc0', 'tc', challenger[0], challenger[1], -3, 1), ...[7, 14, 21].flatMap((n, i) => [g(`gm${i + 1}`, 'tm', master[0], master[i + 2] ?? master[1], n, i + 2), g(`gc${i + 1}`, 'tc', challenger[1], challenger[i + 2], n, i + 2)])])
  const c = (id, i, match) => ({ id, season_id: season, player_id: `tj_${i}`, team_id: teams[i].id, match_id: match, incident: 'Carton rouge direct à la 31e minute : tacle par derrière sans jouer le ballon.', proposed_matches: 1, status: 'open', created_date: day(-1) })
  add('DisciplineCase', [c('dm', 0, 'gm0'), c('dc', 5, 'gc0'), c('dv', 1, 'gm0'), c('ds', 6, 'gc0')])
  return { master: master.map((t) => t.name), challenger: challenger.map((t) => t.name), players: ['dm', 'dc', 'dv', 'ds'].map((_, k) => `${FIRST[([0, 5, 1, 6][k] + 3) % 10]} Joueur-Test`), first: FIRST }
}, DAY)

test('conseil de discipline : lien de vote, résultats, sanction', async ({ page, browserName }, info) => {
  void browserName
  fs.mkdirSync(DIR, { recursive: true })
  const phone = info.project.name.includes('mobile')
  const shot = async (n, target) => { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300); return (target ?? page).screenshot({ path: `${DIR}/${info.project.name}-${n}.png`, ...(target ? {} : { fullPage: true }), style: 'header.sticky{position:static!important} .fixed.bottom-4{display:none!important}' }) }
  page.setDefaultTimeout(20_000)
  await page.goto('/')
  await page.waitForFunction(() => !!localStorage.getItem('statfoot:v1:seeded'))
  const T = await seedCouncil(page)
  /** téléphone : rien ne dépasse de l'écran (sinon les boutons deviennent impossibles à toucher) */
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.screen.width * (innerWidth <= 900 ? 1 : 100))).toBeLessThanOrEqual(1)
  const go = async (path) => { for (let i = 0; i < 3; i++) { try { await page.goto(path); return } catch (e) { if (i === 2 || !/interrupted/.test(e.message)) throw e; await page.waitForTimeout(1000) } } }
  await go('/admin')
  await page.locator('#email').fill('superadmin@mbl.ma')
  await page.locator('#pw').fill('mbl2026')
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await page.waitForURL((u) => /\/admin/.test(u.pathname) && !/login/.test(u.pathname))
  await page.waitForLoadState('load')
  const admin = async () => { await go('/admin/discipline'); await expect(page.getByRole('heading', { name: 'Conseil de discipline', level: 1 })).toBeVisible({ timeout: 30_000 }) }
  const card = (name) => page.getByRole('article', { name: `Dossier ${name}` })

  // paramètres : poids, sanctions, Sifflet d'or, exemple chiffré
  await admin()
  await page.getByRole('button', { name: 'Paramètres' }).click()
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Arbitre Sifflet d’or').selectOption({ label: 'Driss Arbitre-Deux' })
  await dlg.getByLabel('Arbitres (%)').fill('40')
  await expect(dlg.getByText('Le total des poids doit faire 100 % (actuellement 90 %).')).toBeVisible()
  await expect(dlg.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
  await dlg.getByLabel('Arbitres (%)').fill('50')
  await expect(dlg.getByRole('region', { name: 'Exemple chiffré' })).toContainText('43,75 %')
  await dlg.getByRole('region', { name: 'Exemple chiffré' }).scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${DIR}/${info.project.name}-1-parametres.png` })
  await dlg.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dlg).toBeHidden()

  // générer le lien : joueur MASTER
  const open = async (name, { why = 'Récidive : deuxième carton rouge de la saison, et insultes envers l’adversaire.', golden = true, only } = {}) => {
    await card(name).getByRole('button', { name: 'Générer le lien de vote' }).click()
    await dlg.getByLabel('Pourquoi le joueur passe au conseil').fill(why)
    if (!golden) await dlg.getByLabel(/^Sifflet d’or/).uncheck()
    if (only) for (const b of await dlg.getByRole('group', { name: /Sanctions proposées/ }).getByRole('checkbox').all()) { if (!only.includes(await b.evaluate((x) => x.parentElement.textContent))) await b.uncheck() }
  }
  const generate = async (name) => { await dlg.getByRole('button', { name: 'Générer le lien', exact: true }).click(); await expect(dlg).toBeHidden(); return (await card(name).getByLabel('Adresse du lien de vote').inputValue()).replace(/^https?:\/\/[^/]+/, '') }
  const [M, C, V, X] = T.players
  await open(M)
  await expect(dlg).toContainText('Le joueur a quitté le terrain après 2 minutes.')
  await expect(dlg.getByText(/seuls les capitaines CHALLENGER votent \(5\)/)).toBeVisible()
  await page.screenshot({ path: `${DIR}/${info.project.name}-2-generer.png` })
  const linkM = await generate(M)
  expect(linkM).toMatch(/^\/conseil\/vote\/[A-Za-z0-9_-]{40,}$/)
  const wa = new URL(await card(M).getByRole('link', { name: 'Partager sur WhatsApp' }).getAttribute('href'))
  expect(wa.host).toBe('wa.me'); expect(wa.searchParams.get('text')).toContain(linkM); expect(wa.searchParams.get('text')).toContain('les capitaines CHALLENGER')
  await open(C, { golden: false, only: ['Avertissement verbal', '1 match de suspension', '2 matchs de suspension', '3 matchs de suspension'] })
  const linkC = await generate(C)

  // page du lien
  const teams = () => page.getByRole('radiogroup', { name: 'Votre équipe' }).getByRole('radio')
  const listed = async () => (await page.getByRole('radiogroup', { name: 'Votre équipe' }).locator('label').allInnerTexts()).map((x) => x.trim().split('\n').at(-1)).sort()
  const pick = (name) => page.locator('label').filter({ has: page.getByRole('radio') }).filter({ has: page.getByText(name, { exact: true }) }).first().click()
  const vote = async (sanction) => {
    await pick(sanction)
    await page.getByRole('button', { name: 'Voter', exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText(`Vous votez : ${sanction}. Confirmer ?`)
  }
  const send = async () => { await page.getByRole('button', { name: 'Confirmer mon vote' }).click(); await expect(page.getByRole('heading', { name: 'Merci, votre vote a été enregistré.' })).toBeVisible() }
  const asCaptain = async (link, team, first, last = 'Capitaine-Test') => { await go(link); await pick('Capitaine'); await pick(team); await page.getByLabel('Prénom du capitaine').fill(first); await page.getByLabel('Nom du capitaine', { exact: true }).fill(last) }

  await go(linkM)
  await expect(page.getByText(M).first()).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  await expect(page.getByText('Récidive : deuxième carton rouge')).toBeVisible()
  await pick('Capitaine')
  await expect(teams()).toHaveCount(5)
  expect(await listed()).toEqual([...T.challenger].sort())
  await fits()
  await shot('3-lien-joueur-master')
  await page.getByRole('button', { name: 'Voter', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Choisissez votre équipe.')
  await asCaptain(linkM, T.challenger[0], 'rachid', 'CAPITAINE TEST')
  await page.getByLabel(/^Commentaire/).fill('Geste dangereux.')
  await vote('2 matchs de suspension')
  await page.screenshot({ path: `${DIR}/${info.project.name}-4-confirmer.png` })
  await send()
  await shot('5-merci')

  // double vote de la même équipe
  await asCaptain(linkM, T.challenger[0], 'Rachid')
  await expect(page.getByText('Votre équipe a déjà voté.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Voter', exact: true })).toBeDisabled()
  await shot('6-double-vote')

  for (const [i, s] of [[1, '2 matchs de suspension'], [2, '2 matchs de suspension'], [3, 'Avertissement verbal']]) { await asCaptain(linkM, T.challenger[i], i === 3 ? 'Inconnu' : T.first[5 + i], i === 3 ? 'Remplaçant' : undefined); await vote(s); await send() }

  // arbitres : seuls ceux du dossier sont dans la liste
  await go(linkM); await pick('Arbitre')
  const refs = page.getByRole('radiogroup', { name: 'Votre nom' })
  await expect(refs.getByRole('radio')).toHaveCount(2)
  await expect(refs).not.toContainText('Arbitre-Trois')
  await refs.locator('label').filter({ hasText: 'Driss Arbitre-Deux' }).click()
  await vote('3 matchs de suspension'); await send()

  // joueur CHALLENGER : seules les équipes MASTER, 4 sanctions, 1 arbitre
  await go(linkC); await pick('Capitaine')
  expect(await listed()).toEqual([...T.master].sort())
  await expect(page.getByRole('radiogroup', { name: 'Sanction' }).getByRole('radio')).toHaveCount(4)
  await shot('7-lien-joueur-challenger')
  await pick('Arbitre')
  await expect(refs.getByRole('radio')).toHaveCount(1)
  await expect(refs).toContainText('Hassan Arbitre-Un')

  // admin : vote Ardentia (modifié une fois), résultats, relance, annulation d'un vote à vérifier
  await admin()
  const ard = card(M).getByRole('region', { name: 'Vote Ardentia' })
  await ard.getByLabel('Sanction choisie par Ardentia').selectOption({ label: '1 match de suspension' })
  await ard.getByRole('button', { name: 'Enregistrer le vote Ardentia' }).click()
  await expect(ard).toContainText('Dernier vote : 1 match de suspension')
  await ard.getByLabel('Sanction choisie par Ardentia').selectOption({ label: '2 matchs de suspension' })
  await ard.getByRole('button', { name: 'Modifier le vote Ardentia' }).click()
  await expect(ard).toContainText('Dernier vote : 2 matchs de suspension')
  const res = card(M).getByRole('region', { name: 'Résultats du vote' })
  await expect(res).toContainText('4/5'); await expect(res).toContainText('1/2')
  await expect(res.getByRole('list', { name: 'Équipes qui n’ont pas voté' }).getByRole('listitem')).toHaveCount(1)
  await expect(res.getByRole('link', { name: /Relancer/ })).toHaveAttribute('href', /^https:\/\/wa\.me\//)
  await expect(res.getByText('À vérifier')).toBeVisible()
  // arbitre 50 % sur 3 matchs ; Ardentia 25 % + 3 capitaines sur 4 (18,75 %) sur 2 matchs
  await expect(res.locator('[data-winner]')).toContainText('3 matchs de suspension'); await expect(res.locator('[data-winner]')).toContainText('50 %')
  await expect(res).toContainText('43,75 %')
  await fits()
  await shot('8-resultats', card(M))
  await res.getByRole('button', { name: 'Annuler ce vote' }).click()
  await res.getByLabel('Motif de l’annulation').fill('Ce n’est pas le capitaine')
  await res.getByRole('button', { name: 'Annuler le vote' }).click()
  await expect(res).toContainText('Annulé par'); await expect(res).toContainText('3/5')
  // 3 capitaines sur 3 : 25 % + 25 % = 50 %, à égalité avec l'arbitre, qui l'emporte
  await expect(res).toContainText('Égalité : la sanction choisie par l’arbitre l’emporte.')

  // fermer, puis appliquer une AUTRE sanction : motif obligatoire
  const close = async (name) => { await card(name).getByRole('button', { name: 'Fermer le vote' }).click(); await card(name).getByRole('button', { name: 'Fermer', exact: true }).click(); await expect(card(name).getByText('Vote clos', { exact: true })).toBeVisible() }
  await close(M)
  const dec = (name) => card(name).getByRole('region', { name: 'Décision finale' })
  await dec(M).getByLabel('Sanction à appliquer').selectOption({ label: '2 matchs de suspension' })
  await expect(dec(M).getByRole('button', { name: 'Appliquer cette sanction' })).toBeDisabled()
  await dec(M).getByLabel(/^Motif/).fill('Excuses écrites du joueur')
  await shot('9-decision', card(M))
  await dec(M).getByRole('button', { name: 'Appliquer cette sanction' }).click(); await dec(M).getByRole('button', { name: 'Confirmer' }).click()
  await expect(card(M)).toHaveCount(0)

  // lien fermé
  await go(linkM)
  await expect(page.getByRole('heading', { name: 'Le vote est terminé' })).toBeVisible()
  await shot('10-lien-ferme')

  // avertissement verbal et exclusion pour la saison
  for (const [name, label] of [[V, 'Avertissement verbal'], [X, 'Exclusion pour toute la saison']]) {
    await admin(); await open(name); await generate(name)
    await card(name).getByLabel('Sanction choisie par Ardentia').selectOption({ label })
    await card(name).getByRole('button', { name: 'Enregistrer le vote Ardentia' }).click()
    await expect(card(name)).toContainText(`Dernier vote : ${label}`)
    await close(name)
    await expect(card(name)).toContainText('Aucun vote reçu : Arbitres (50 %) et Capitaines (25 %)')
    await dec(name).getByRole('button', { name: 'Appliquer la sanction retenue' }).click(); await dec(name).getByRole('button', { name: 'Confirmer' }).click()
    await expect(card(name)).toHaveCount(0)
  }
  const sus = await page.evaluate(() => JSON.parse(localStorage.getItem('statfoot:v1:Suspension')).filter((s) => s.kind === 'council').map((s) => [s.player_id, s.matches, s.until ?? null]))
  expect(sus).toEqual([['tj_0', 2, null], ['tj_6', 4, 'season']]) // 3 matchs de championnat + 1 de pré-saison ; l'avertissement ne suspend pas
  await expect(page.getByText('2 matchs restants')).toBeVisible()
  await expect(page.getByText('bloqué jusqu’à la fin de la saison')).toBeVisible()

  // procès-verbal
  const pvRow = page.getByRole('listitem').filter({ hasText: 'PV 2026-' }).filter({ hasText: M })
  await pvRow.getByRole('button', { name: 'Modifier' }).click()
  const pv = await dlg.getByLabel(/^Texte du PV/).inputValue()
  for (const x of ['Arbitres 50 %, Ardentia 25 %, Capitaines 25 %', '- 3 matchs de suspension : 50 %', '- 2 matchs de suspension : 50 %', 'SANCTION RETENUE : 2 MATCHS DE SUSPENSION', 'Motif de la décision d’Ardentia : Excuses écrites du joueur']) expect(pv).toContain(x)
  expect(pv).not.toContain('Capitaine-Test')
  await dlg.getByLabel(/^Texte du PV/).evaluate((x) => { x.style.height = `${x.scrollHeight + 8}px` })
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${DIR}/${info.project.name}-11-proces-verbal.png` })
  await dlg.getByRole('button', { name: 'Annuler' }).click()
  await fits()
  await shot('12-decisions-rendues')
  if (!phone) { const [f] = await Promise.all([page.waitForEvent('download'), pvRow.getByRole('button', { name: 'PDF' }).click()]); await f.saveAs(`${DIR}/proces-verbal.pdf`) }

  // joueur exclu : annoncé absent au prochain match de son équipe
  await go('/matchs/gc1')
  await page.getByRole('tab', { name: 'Compositions' }).click()
  await expect(page.getByText('Absents (suspendus) :').first()).toBeVisible({ timeout: 30_000 })

  // site public : aucun vote ni votant
  const pub = await page.request.get(linkM); expect(pub.ok()).toBe(true)
  await go('/discipline')
  await expect(page.locator('main')).not.toContainText('Capitaine-Test')
  await expect(page.locator('main')).toContainText('jusqu’à la fin de la saison')

  // suppression des dossiers de test
  await admin()
  for (const name of [M, V, X]) {
    const row = page.getByRole('listitem').filter({ hasText: name }).filter({ has: page.getByRole('button', { name: 'Voir le vote' }) })
    await row.getByRole('button', { name: 'Voir le vote' }).click()
    await page.getByRole('button', { name: 'Supprimer ce dossier' }).click(); await page.getByRole('button', { name: 'Supprimer', exact: true }).click()
    await expect(row).toHaveCount(0)
  }
  await card(C).getByRole('button', { name: 'Supprimer le dossier' }).click(); await card(C).getByRole('button', { name: 'Supprimer', exact: true }).click()
  await expect(card(C)).toHaveCount(0)
  expect(await page.evaluate(() => ({ demo: JSON.parse(localStorage.getItem('statfoot:conseil-demo')), sus: JSON.parse(localStorage.getItem('statfoot:v1:Suspension')).filter((s) => s.kind === 'council').length, pv: JSON.parse(localStorage.getItem('statfoot:v1:ProcesVerbal')).length }))).toEqual({ demo: { sessions: [], votes: [] }, sus: 0, pv: 0 })
})
