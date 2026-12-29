// Inscriptions Challenge Cup 2027 : règles complètes, sans dépendre du stockage. Le serveur (registrations.js) les branche
// sur la base ; la démonstration et les tests sur le navigateur.
//  · Étape 1, public : CRÉER une inscription, sans pack. La réponse donne un jeton personnel (256 bits, 30 jours) ; la
//    base n'en garde que l'empreinte.
//  · Étape 2, avec ce jeton : lire SON prénom, SON entreprise et l'offre ; choisir ou changer SON pack, rien d'autre ;
//    obtenir un lien de brochure de quelques minutes.
//  · Admin connecté : liste, modification, suppression, prix et contenu des packs.
//  · Prix et total toujours recalculés ici ; ceux du navigateur sont ignorés.
import { EVENT_DATE, EVENT_LABEL, LOST_REASONS, STATUSES, cupConfig, normalizePhone, validateRegistration } from './challengeCup.js'
import { estimate } from './cupEstimate.js'
import { PACK_IDS, PACK_NAMES, cupOffer, packRates } from './cupPacks.js'

export const LINK_DAYS = 30
const DAY = 864e5, PER_MINUTE = 5, PER_HOUR = 5, LINK_PER_MINUTE = 40
const NOTIFY = 'contact@ardentia.ma'
const PAGE = '/challenge-cup-2027/inscription'
const ID = /^insc_[A-Za-z0-9]{8,48}$/
const packLabel = (pack, teams) => (pack ? `${PACK_NAMES[pack]} × ${teams}` : 'non choisi')
const strip = (d) => { const { net: _n, nonce: _o, token_hash: _t, ...rest } = d; void _n; void _o; void _t; return rest }
const firstName = (n) => String(n).trim().split(/\s+/)[0].slice(0, 40)
const dh = (n) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} DH`
const oneLine = (s) => String(s).replace(/\s+/g, ' ')
const ok = (body) => ({ status: 200, body })
const no = (status, error, more) => ({ status, body: { error, ...more } })

export function cupCore(repo, env) {
  const offer = async () => cupOffer(await repo.offer())
  const over = (key, max) => {
    const now = env.now(), recent = (env.hits.get(key) || []).filter((t) => now - t < 60_000)
    if (recent.length >= max) return true
    env.hits.set(key, [...recent, now]); return false
  }
  /** Ce que voit le visiteur après son envoi : ni e-mail, ni téléphone, ni statut, ni notes */
  const view = async (r) => ({ first_name: firstName(r.name), company: r.company, teams: r.teams, players: r.players, pack: r.pack ?? null, estimate: r.estimate ?? null, expires: r.token_exp, offer: await offer() })
  const mailText = (r) => [
    `Entreprise : ${r.company}`, `Contact : ${r.name}${r.position ? ` (${r.position})` : ''}`, `Téléphone : ${r.phone}`, `E-mail : ${r.email}`, '',
    `Pack : ${r.pack ? PACK_NAMES[r.pack] : 'non choisi'}`, `Équipes : ${r.teams}`, `Joueurs prévus : ${r.players ?? 'non précisé'}`,
    ...(r.estimate ? [`Total estimé HT : ${dh(r.estimate.total)} (packs ${dh(r.estimate.packs)}, assurance ${dh(r.estimate.insurance)})`] : []), '',
    `Message : ${r.message || 'aucun'}`, '', `Fiche : ${env.site}/admin/inscriptions`,
  ].join('\n')
  const mailTeam = (r, subject) => env.mail({ to: [NOTIFY], reply_to: r.email, subject: `${subject} : ${oneLine(r.company)}`, text: mailText(r) })
  const mailVisitor = (r, token) => env.mail({
    to: [r.email], reply_to: NOTIFY, subject: `Votre inscription à la ${EVENT_LABEL}`,
    text: [
      `Bonjour ${firstName(r.name).replace(/[^\p{L}'’-]/gu, '')},`, '',
      `Votre demande d'inscription à la ${EVENT_LABEL} est enregistrée. L'équipe Ardentia vous répond sous 24 à 48 heures.`, '',
      'Choisir ou changer votre pack :', `${env.site}${PAGE}#k=${token}`, '',
      'Télécharger la brochure :', `${env.site}${PAGE}#k=${token}&b=1`, '',
      `Ces liens sont personnels et valables ${LINK_DAYS} jours. Ne les transférez pas : ils permettent de changer votre pack.`, '',
      'Une question ? Téléphone et WhatsApp : +212 6 60 63 11 27', '', 'Ardentia', '39, Av. Lalla Yacout, 1er étage, Apt n°1, Casablanca',
    ].join('\n'),
  })

  async function create(b, ip) {
    if (b.website) return ok({ ok: true }) // champ piège rempli : robot (réponse neutre, rien n'est enregistré)
    if (over(`c|${ip}`, PER_MINUTE)) return no(429, 'Trop d’envois. Réessayez dans une minute.')
    const v = validateRegistration(b)
    if (v.errors) return no(400, 'Vérifiez les champs signalés.', { errors: v.errors })
    if (cupConfig(await repo.settings()).closed) return no(409, 'Les inscriptions sont fermées. Écrivez-nous sur WhatsApp pour connaître les places restantes.')
    const now = env.now(), client = String(b.client_id || '')
    const id = `insc_${/^[A-Za-z0-9]{12,40}$/.test(client) ? client : env.nonce().replace(/[^A-Za-z0-9]/g, '').slice(0, 24).padEnd(12, '0')}`
    // double clic ou renvoi du même formulaire : une seule fiche, même lien
    const same = await repo.one(id)
    if (same) return same.nonce ? ok({ ok: true, token: await env.token(same.nonce, id), mailed: false, ...(await view(same)) }) : ok({ ok: true })
    const net = await env.net(ip)
    if (await repo.countFrom(net, new Date(now - 3600_000).toISOString()) >= PER_HOUR) return no(429, 'Trop d’envois depuis ce réseau. Réessayez plus tard ou écrivez-nous sur WhatsApp.')
    const at = new Date(now).toISOString(), nonce = env.nonce(), token = await env.token(nonce, id)
    const reg = {
      id, created_date: at, updated_date: at, event: EVENT_LABEL, event_date: EVENT_DATE, ...v.value, pack: null, estimate: null, status: 'new', notes: '',
      net, nonce, token_hash: await env.hash(token), token_exp: new Date(now + LINK_DAYS * DAY).toISOString(),
      history: [{ at, by: 'Formulaire du site', action: 'created', status: 'new' }],
    }
    await repo.insert(reg)
    const [, mailed] = await Promise.all([mailTeam(reg, `Inscription ${EVENT_LABEL}`), mailVisitor(reg, token)])
    return ok({ ok: true, token, mailed, ...(await view(reg)) })
  }

  /** L'inscription du jeton, et elle seule */
  async function mine(b, ip) {
    if (over(`k|${ip}`, LINK_PER_MINUTE)) return { stop: no(429, 'Trop de demandes. Réessayez dans une minute.') }
    const token = String(b.token || '')
    const r = /^[A-Za-z0-9_-]{32,100}$/.test(token) ? await repo.byHash(await env.hash(token)) : null
    if (!r) return { stop: no(404, 'Ce lien n’est pas valable. Écrivez-nous sur WhatsApp et nous le corrigeons ensemble.') }
    if (!(Date.parse(r.token_exp) > env.now())) return { stop: no(410, `Ce lien a expiré : il était valable ${LINK_DAYS} jours. Écrivez-nous sur WhatsApp pour choisir votre pack.`) }
    return { r }
  }
  async function choose(b, ip) {
    const { r, stop } = await mine(b, ip)
    if (stop) return stop
    if (!PACK_IDS.includes(b.pack)) return no(400, 'Choisissez un pack.')
    if (b.pack === r.pack) return ok(await view(r))
    const at = new Date(env.now()).toISOString()
    const next = {
      ...r, pack: b.pack, estimate: estimate(packRates(await offer(), b.pack), r.teams, r.players), pack_at: at, updated_date: at,
      history: [...(r.history || []), { at, by: 'Visiteur (lien personnel)', action: 'pack', from: packLabel(r.pack, r.teams), to: packLabel(b.pack, r.teams) }].slice(-200),
    }
    await repo.save(next)
    await mailTeam(next, r.pack ? 'Pack changé' : 'Pack choisi')
    return ok(await view(next))
  }
  async function brochure(b, ip) {
    const { r, stop } = await mine(b, ip)
    if (stop) return stop
    const url = await env.brochure()
    if (!r.brochure_at) {
      const at = new Date(env.now()).toISOString()
      await repo.save({ ...r, brochure_at: at, updated_date: at, history: [...(r.history || []), { at, by: 'Visiteur (lien personnel)', action: 'brochure' }].slice(-200) })
    }
    return ok({ url })
  }

  async function update(me, b) {
    const cur = ID.test(String(b.id || '')) ? await repo.one(b.id) : null
    if (!cur) return no(404, 'Inscription introuvable.')
    const p = b.patch || {}, at = new Date(env.now()).toISOString(), by = me.full_name || me.email
    const next = { ...cur }, log = []
    if (p.status !== undefined) {
      if (!STATUSES.includes(p.status)) return no(400, 'Statut inconnu.')
      const reason = p.status === 'lost' && LOST_REASONS.includes(p.lost_reason) ? p.lost_reason : undefined
      if (p.status !== cur.status || reason !== cur.lost_reason) log.push({ at, by, action: 'status', from: cur.status, status: p.status, ...(reason ? { lost_reason: reason } : {}) })
      next.status = p.status
      if (reason) next.lost_reason = reason; else delete next.lost_reason
    }
    if (p.pack !== undefined || p.teams !== undefined || p.players !== undefined) {
      const was = cur.pack ?? null, pack = p.pack ?? was, teams = Number(p.teams ?? cur.teams), players = p.players === undefined ? cur.players : (p.players === '' || p.players === null ? null : Number(p.players))
      if (!(pack === null || PACK_IDS.includes(pack)) || !(Number.isInteger(teams) && teams >= 1 && teams <= 20) || !(players === null || (Number.isInteger(players) && players >= 0 && players <= 500))) return no(400, 'Pack, nombre d’équipes ou de joueurs invalide.')
      if (pack !== was || teams !== cur.teams || players !== cur.players) {
        // pack inchangé : tarif du jour du choix ; nouveau pack : tarif actuel
        const e = cur.estimate
        next.estimate = !pack ? null : estimate(pack === was && e ? { unit: e.unit, discount: e.discount_rate, insurance: e.insurance_rate } : packRates(await offer(), pack), teams, players)
        if (pack !== was) next.pack_at = at
        log.push(pack ? { at, by, action: 'pack', from: packLabel(was, cur.teams), to: packLabel(pack, teams) } : { at, by, action: 'teams', from: String(cur.teams), to: String(teams) })
        Object.assign(next, { pack, teams, players })
      }
    }
    if (p.phone !== undefined) {
      const phone = normalizePhone(p.phone)
      if (!phone) return no(400, 'Numéro de téléphone invalide.')
      if (phone !== cur.phone) { next.phone = phone; log.push({ at, by, action: 'phone' }) }
    }
    if (p.notes !== undefined && String(p.notes) !== (cur.notes ?? '')) { next.notes = String(p.notes).slice(0, 5000); log.push({ at, by, action: 'notes' }) }
    if (!log.length) return ok({ registration: strip(cur) })
    Object.assign(next, { updated_date: at, history: [...(cur.history || []), ...log].slice(-200) })
    await repo.save(next)
    await repo.audit(me, 'registration_update', cur.id, { changements: log.map((l) => l.action), statut: next.status })
    return ok({ registration: strip(next) })
  }

  /** ctx : { ip, admin() → profil de l'admin connecté ou null } */
  return async function run(b, ctx) {
    if (b.action === 'create') return create(b, ctx.ip)
    if (b.action === 'open') { const { r, stop } = await mine(b, ctx.ip); return stop ?? ok(await view(r)) }
    if (b.action === 'choose') return choose(b, ctx.ip)
    if (b.action === 'brochure') return brochure(b, ctx.ip)
    const me = await ctx.admin()
    if (!me || !['super_admin', 'admin'].includes(me.role)) return no(403, 'Réservé aux administrateurs connectés.')
    switch (b.action) {
      case 'count': return ok({ new: await repo.countNew() })
      case 'list': return ok({ registrations: (await repo.list()).map(strip), mail: env.mailReady, offer: await offer() })
      case 'update': return update(me, b)
      case 'offer': {
        const o = b.offer || {}, clean = cupOffer({ insurance: o.insurance, discount: o.discount, prices: Object.fromEntries((o.packs || []).map((p) => [p.id, p.price])), features: Object.fromEntries((o.packs || []).map((p) => [p.id, p.features])) })
        await repo.saveOffer({ insurance: clean.insurance, discount: clean.discount, prices: Object.fromEntries(clean.packs.map((p) => [p.id, p.price])), features: Object.fromEntries(clean.packs.map((p) => [p.id, p.features])) })
        await repo.audit(me, 'registration_offer', 'cup_offer', { prix: clean.packs.map((p) => p.price), assurance: clean.insurance, remise: clean.discount })
        return ok({ offer: clean })
      }
      case 'delete': {
        const cur = ID.test(String(b.id || '')) ? await repo.one(b.id) : null
        if (!cur) return no(404, 'Inscription introuvable.')
        await repo.remove(cur.id)
        await repo.audit(me, 'registration_delete', cur.id)
        return ok({ ok: true })
      }
      default: return no(400, 'Action inconnue.')
    }
  }
}
