// VOTE DU CONSEIL DE DISCIPLINE — règles et déroulement (aucun accès direct à la base : tout passe par `repo`).
//  · même code pour le serveur (api/_lib/councilServer.js, base Supabase) et pour la démonstration / les tests
//    (src/api/councilApi.ts, navigateur) : ce qui est testé est ce qui tourne en ligne ;
//  · le lien public permet seulement de LIRE le dossier et d'ENVOYER un vote : jamais les autres votes ;
//  · votes et noms des votants : lignes « __private », lisibles seulement par un admin connecté ;
//  · poids et liste des sanctions sont figés dans chaque dossier à la création du lien.
export const GROUPS = ['referees', 'ardentia', 'captains']
export const GROUP_LABEL = { referees: 'Arbitres', ardentia: 'Ardentia', captains: 'Capitaines' }
export const SANCTION_KINDS = ['warning', 'matches', 'competition', 'season']
const m = (n) => ({ id: `m${n}`, label: `${n} match${n > 1 ? 's' : ''} de suspension`, kind: 'matches', matches: n })
export const DEFAULT_COUNCIL = {
  weights: { referees: 50, ardentia: 25, captains: 25 },
  hours: 48,
  golden_referee_id: '',
  sanctions: [
    { id: 'avertissement', label: 'Avertissement verbal', kind: 'warning', matches: 0 },
    m(1), m(2), m(3), m(4), m(5),
    { id: 'competition', label: 'Suspension jusqu’à la fin de la compétition en cours', kind: 'competition', matches: 0 },
    { id: 'saison', label: 'Exclusion pour toute la saison', kind: 'season', matches: 0 },
  ],
}
/** Articles du règlement proposés pour un dossier */
export const COUNCIL_ARTICLES = [
  { ref: '11.6', title: 'Cartons rouges : expulsions' },
  { ref: '16.1', title: 'Comportement envers l’arbitre' },
  { ref: '16.2', title: 'Comportement général' },
  { ref: '16.3', title: 'Substances interdites' },
  { ref: '16.4', title: 'Respect du matériel' },
  { ref: '2.5', title: 'Remplaçants et officiels d’équipe' },
  { ref: '18.1', title: 'Abandon d’un match' },
]
export const COMMENT_MAX = 300, TEXT_MAX = 1500

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const text = (v, max) => String(v ?? '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max)
const okId = (v) => /^[\w-]{1,80}$/.test(String(v ?? ''))
export const matchesLabel = (n) => `${n} match${n > 1 ? 's' : ''} de suspension`

/** Erreurs des réglages (liste vide = bons) */
export function councilConfigErrors(c) {
  const out = [], w = c?.weights ?? {}
  const ws = GROUPS.map((g) => Number(w[g]))
  if (ws.some((x) => !Number.isFinite(x) || x < 0 || x > 100)) out.push('Chaque poids doit être entre 0 et 100.')
  else if (Math.abs(ws.reduce((a, b) => a + b, 0) - 100) > 1e-9) out.push(`Le total des poids doit faire 100 % (actuellement ${ws.reduce((a, b) => a + b, 0)} %).`)
  if (!(Number(c?.hours) >= 1 && Number(c?.hours) <= 720)) out.push('La durée du vote doit être entre 1 et 720 heures.')
  const s = Array.isArray(c?.sanctions) ? c.sanctions : []
  if (s.length < 2) out.push('Il faut au moins 2 sanctions dans la liste.')
  if (s.some((x) => !str(x?.label, 80) || !okId(x?.id) || !SANCTION_KINDS.includes(x?.kind))) out.push('Chaque sanction doit avoir un nom et un type.')
  if (s.some((x) => x?.kind === 'matches' && !(Number.isInteger(Number(x.matches)) && Number(x.matches) >= 1 && Number(x.matches) <= 50))) out.push('Le nombre de matchs doit être entre 1 et 50.')
  if (new Set(s.map((x) => x?.id)).size !== s.length) out.push('Deux sanctions ont le même identifiant.')
  if (new Set(s.map((x) => str(x?.label, 80).toLowerCase())).size !== s.length) out.push('Deux sanctions ont le même nom.')
  return out
}
/** Réglages de l'admin, ou valeurs de départ s'ils sont absents ou invalides */
export function councilConfig(raw) {
  const c = { ...DEFAULT_COUNCIL, ...(raw && typeof raw === 'object' ? raw : {}) }
  const use = councilConfigErrors(c).length ? { ...DEFAULT_COUNCIL, golden_referee_id: c.golden_referee_id } : c
  return {
    weights: Object.fromEntries(GROUPS.map((g) => [g, Number(use.weights[g])])),
    hours: Number(use.hours),
    golden_referee_id: okId(use.golden_referee_id) ? String(use.golden_referee_id) : '',
    sanctions: use.sanctions.map((s) => ({ id: String(s.id), label: str(s.label, 80), kind: s.kind, matches: s.kind === 'matches' ? Number(s.matches) : 0 })),
  }
}

// ---- calcul -------------------------------------------------------------------------------------------------------
const EPS = 1e-9
/**
 * Score de chaque sanction (en %). Dans un groupe, chaque sanction reçoit sa part des votes reçus du groupe.
 * Groupe sans vote : son poids est réparti entre les autres au prorata de leurs poids.
 * Égalité : choix de l'arbitre ; arbitres en désaccord ou absents : choix d'Ardentia ; à défaut, la plus légère.
 */
export function tally({ sanctions, weights, votes }) {
  const valid = votes.filter((v) => !v.cancelled && GROUPS.includes(v.group) && sanctions.some((s) => s.id === v.sanction_id))
  const by = Object.fromEntries(GROUPS.map((g) => [g, valid.filter((v) => v.group === g)]))
  const present = GROUPS.filter((g) => by[g].length)
  const missing = GROUPS.filter((g) => !by[g].length && weights[g] > 0)
  const sum = present.reduce((a, g) => a + weights[g], 0)
  const effective = Object.fromEntries(GROUPS.map((g) => [g, !by[g].length ? 0 : sum > 0 ? (weights[g] / sum) * 100 : 100 / present.length]))
  const rows = sanctions.map((s) => {
    const parts = Object.fromEntries(GROUPS.map((g) => [g, by[g].length ? (by[g].filter((v) => v.sanction_id === s.id).length / by[g].length) * effective[g] : 0]))
    return { id: s.id, label: s.label, ...parts, total: parts.referees + parts.ardentia + parts.captains, count: valid.filter((v) => v.sanction_id === s.id).length }
  })
  const counts = Object.fromEntries(GROUPS.map((g) => [g, by[g].length]))
  if (!valid.length) return { rows, effective, counts, missing, winner: null, tie: null }
  const max = Math.max(...rows.map((r) => r.total))
  const top = rows.filter((r) => max - r.total < EPS).map((r) => r.id)
  if (top.length === 1) return { rows, effective, counts, missing, winner: top[0], tie: null }
  const refs = [...new Set(by.referees.map((v) => v.sanction_id))]
  const ard = by.ardentia[0]?.sanction_id
  if (refs.length === 1 && top.includes(refs[0])) return { rows, effective, counts, missing, winner: refs[0], tie: { ids: top, by: 'referees' } }
  if (ard && top.includes(ard)) return { rows, effective, counts, missing, winner: ard, tie: { ids: top, by: 'ardentia' } }
  return { rows, effective, counts, missing, winner: top[0], tie: { ids: top, by: 'lightest' } }
}
export const pct = (n) => `${(Math.round(n * 100) / 100).toString().replace('.', ',')} %`
export const TIE_LABEL = {
  referees: 'Égalité : la sanction choisie par l’arbitre l’emporte.',
  ardentia: 'Égalité, arbitres en désaccord ou absents : la sanction choisie par Ardentia l’emporte.',
  lightest: 'Égalité que ni l’arbitre ni Ardentia ne départagent : la sanction la plus légère l’emporte.',
}
export function missingText(result, weights) {
  if (!result.missing.length || !result.winner) return ''
  const g = result.missing.map((x) => `${GROUP_LABEL[x]} (${pct(weights[x])})`).join(' et ')
  const rest = GROUPS.filter((x) => result.effective[x] > 0).map((x) => `${GROUP_LABEL[x]} ${pct(result.effective[x])}`).join(', ')
  return `Aucun vote reçu : ${g}. Poids réparti entre les autres groupes : ${rest}.`
}

// ---- votants ------------------------------------------------------------------------------------------------------
/** Équipes qui votent : celles de L'AUTRE compétition. Pré-saison (pas encore de MASTER / CHALLENGER) : toutes les autres équipes. */
export function votingSide(teamId, comps, seasonId) {
  const of = (phase) => [...new Set(comps.filter((c) => c.season_id === seasonId && c.phase === phase).flatMap((c) => c.team_ids ?? []))]
  const master = of('gold'), challenger = of('silver')
  if (master.length || challenger.length) {
    if (master.includes(teamId)) return { division: 'master', voters: 'challenger', teams: challenger.filter((t) => !master.includes(t)) }
    if (challenger.includes(teamId)) return { division: 'challenger', voters: 'master', teams: master.filter((t) => !challenger.includes(t)) }
    return { error: 'L’équipe du joueur n’est ni en MASTER ni en CHALLENGER : impossible de savoir quels capitaines votent.' }
  }
  return { division: null, voters: null, teams: [...new Set(comps.filter((c) => c.season_id === seasonId).flatMap((c) => c.team_ids ?? []))].filter((t) => t !== teamId) }
}
const tokens = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\u0600-\u06ff]+/g, ' ').trim().split(' ').filter(Boolean).sort().join(' ')
/** Même personne : mêmes mots, sans tenir compte des accents, des majuscules ni de l'ordre nom / prénom */
export const sameName = (a, b) => !!tokens(a) && tokens(a) === tokens(b)
/** Donnée personnelle écrite par erreur dans un texte affiché sur la page publique */
export function privateDataIn(t) {
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(t)) return 'une adresse e-mail'
  if (/(?:\+|00)212[\s.-]?\(?0?\)?[\s.-]?[5-7](?:[\s.-]?\d){8}|\b0[5-7](?:[\s.-]?\d){8}\b/.test(t)) return 'un numéro de téléphone'
  if (/\b[A-Z]{1,2}\d{5,6}\b/.test(t)) return 'un numéro de CIN'
  return ''
}

// ---- textes -------------------------------------------------------------------------------------------------------
const TZ = 'Africa/Casablanca'
export const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }) : '')
export const fmtMoment = (iso) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '')
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`

/** Procès-verbal (format WhatsApp : *gras*) : résumé du vote, sans aucun nom de votant. */
export function councilVotePv({ session, result, sanction, reason, at, season }) {
  const f = session.file, w = session.weights
  const lines = [
    '*PROCÈS-VERBAL — CONSEIL DE DISCIPLINE*', `Ardentia Football · ${season}`, `Décision du ${fmtDay(at)}`, '',
    `*Joueur concerné* : ${f.player_name} (${f.team_name})${f.competition ? `, ${f.competition}` : ''}`,
    f.match ? `*Match* : ${f.match.home} – ${f.match.away}${f.match.score ? ` (${f.match.score})` : ''}, ${fmtDay(f.match.date)}` : '',
    `*Carton rouge* : ${f.red_reason}`, `*Passage au conseil* : ${f.council_reason}`, `*Article concerné* : Art. ${f.article.ref}, ${f.article.title}`, '',
    `*Vote* : du ${fmtMoment(session.opened_at)} au ${fmtMoment(session.closed_at || session.ends_at)}`,
    `*Participation* : ${plural(result.counts.captains, 'capitaine')} sur ${session.teams.length}, ${plural(result.counts.referees, 'arbitre')} sur ${session.referees.length}, Ardentia ${result.counts.ardentia ? 'a voté' : 'n’a pas voté'}`,
    `*Pondération* : Arbitres ${pct(w.referees)}, Ardentia ${pct(w.ardentia)}, Capitaines ${pct(w.captains)}`,
    missingText(result, w), '',
    '*Score de chaque sanction*',
    ...result.rows.map((r) => `- ${r.label} : ${pct(r.total)}`),
    result.tie ? TIE_LABEL[result.tie.by] : '', '',
    `*SANCTION RETENUE : ${sanction.label.toUpperCase()}*`,
    sanction.id !== result.winner ? `${result.winner ? `Le vote donnait : ${session.sanctions.find((s) => s.id === result.winner)?.label}.` : 'Aucun vote reçu.'} Motif de la décision d’Ardentia : ${reason}` : '',
    sanction.kind === 'matches' ? 'La suspension se purge sur les prochains matchs disputés par l’équipe. Le joueur ne peut pas figurer sur la feuille de match pendant ce temps.' : '',
    sanction.kind === 'competition' ? 'Le joueur ne peut plus figurer sur les feuilles de match jusqu’à la fin de la compétition en cours.' : '',
    sanction.kind === 'season' ? 'Le joueur ne peut plus figurer sur les feuilles de match jusqu’à la fin de la saison.' : '',
    sanction.kind === 'warning' ? 'Aucune suspension. L’avertissement est inscrit dans l’historique disciplinaire du joueur.' : '',
  ]
  return lines.filter((l, i, a) => l !== '' || (i > 0 && a[i - 1] !== '')).join('\n').trim()
}

// ---- déroulement --------------------------------------------------------------------------------------------------
class Refusal extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra } }
const no = (status, message, extra) => { throw new Refusal(status, message, extra) }
export const isClosed = (s, now = Date.now()) => !!s.closed_at || now >= Date.parse(s.ends_at)
const sessionId = (caseId) => `cv_${caseId}`
const MIN = 60_000

/**
 * repo : session(id), sessionByHash(h), sessions(), saveSession(s), votes(sid), addVote(v) → false si déjà présent, saveVote(v),
 *        removeVote(id), votesFrom(net, depuisISO), row(entité, id), rows(entité, saison), captain(équipe), teamMatches(saison, équipe),
 *        council() (réglages), commit(lignes) (tout ou rien), audit(...)
 * env  : hits (compteur d'envois partagé), nonce(), token(nonce, id), hash(jeton), net(ip), now()
 */
export function councilCore(repo, env) {
  const hits = env.hits ?? new Map()
  const limit = (k, max) => {
    const now = env.now(), r = (hits.get(k) ?? []).filter((t) => now - t < MIN)
    if (r.length >= max) no(429, 'Trop d’envois. Réessayez dans une minute.')
    if (hits.size > 5000) hits.clear()
    hits.set(k, [...r, now])
  }
  const byToken = async (token) => {
    const s = /^[A-Za-z0-9_-]{32,64}$/.test(String(token ?? '')) ? await repo.sessionByHash(await env.hash(String(token))) : null
    if (!s) no(404, 'Ce lien de vote n’existe pas ou n’est plus valable.', { state: 'invalid' })
    if (isClosed(s, env.now())) no(410, 'Le vote est terminé.', { state: 'closed' })
    return s
  }
  const byCase = async (id) => {
    const s = okId(id) ? await repo.session(sessionId(id)) : null
    return s ?? no(404, 'Aucun vote pour ce dossier.')
  }
  const publicView = (s) => ({
    file: s.file, sanctions: s.sanctions.map(({ id, label }) => ({ id, label })), voters: s.voters,
    teams: s.teams.map(({ id, name }) => ({ id, name })), referees: s.referees.map(({ id, name, roles }) => ({ id, name, roles })), ends_at: s.ends_at,
  })
  const adminView = async (s) => {
    const votes = (await repo.votes(s.id)).map(({ net: _n, ...v }) => { void _n; return v }).sort((a, b) => a.at.localeCompare(b.at))
    const { token_hash: _t, nonce, ...rest } = s; void _t
    return { ...rest, token: await env.token(nonce, s.id), closed: isClosed(s, env.now()), votes, result: tally({ sanctions: s.sanctions, weights: s.weights, votes }) }
  }
  const log = (s, me, action, extra) => ({ ...s, history: [...(s.history ?? []), { at: new Date(env.now()).toISOString(), by: me.full_name || me.email, action, ...extra }].slice(-300) })
  /** équipe ou arbitre autorisé pour ce dossier → clé unique du votant */
  const voter = (s, b) => {
    if (b.profile === 'captain') {
      const t = s.teams.find((x) => x.id === b.team_id)
      return t ? { group: 'captains', key: `t_${t.id}`, team_id: t.id, team_name: t.name } : no(403, 'Cette équipe ne vote pas pour ce dossier.')
    }
    if (b.profile === 'referee') {
      const r = s.referees.find((x) => x.id === b.referee_id)
      return r ? { group: 'referees', key: `r_${r.id}`, referee_id: r.id, name: r.name } : no(403, 'Cet arbitre n’est pas autorisé à voter pour ce dossier.')
    }
    return no(400, 'Choisissez votre profil : capitaine ou arbitre.')
  }
  const ALREADY = { captains: 'Votre équipe a déjà voté.', referees: 'Vous avez déjà voté.' }

  const PUBLIC = {
    async dossier(b, ctx) { limit(`l|${ctx.ip}`, 60); return publicView(await byToken(b.token)) },
    async check(b, ctx) {
      limit(`l|${ctx.ip}`, 60)
      const s = await byToken(b.token), v = voter(s, b)
      const voted = (await repo.votes(s.id)).some((x) => x.id === `${s.id}_${v.key}`)
      return { voted, ...(voted ? { message: ALREADY[v.group] } : {}) }
    },
    async vote(b, ctx) {
      if (b.website) return { ok: true } // champ piège : robot
      limit(`v|${ctx.ip}`, 10)
      const s = await byToken(b.token), v = voter(s, b)
      const sanction = s.sanctions.find((x) => x.id === b.sanction_id) ?? no(400, 'Choisissez une sanction de la liste.')
      if (String(b.comment ?? '').trim().length > COMMENT_MAX) no(400, `Commentaire trop long (${COMMENT_MAX} caractères au plus).`)
      let name = v.name, verify = false, expected
      if (v.group === 'captains') {
        const first = str(b.first_name, 60), last = str(b.last_name, 60)
        if (first.length < 2 || last.length < 2) no(400, 'Indiquez votre prénom et votre nom.')
        name = `${first} ${last}`
        expected = await repo.captain(v.team_id)
        verify = !expected || !sameName(expected, name)
      }
      const net = await env.net(ctx.ip), at = new Date(env.now()).toISOString()
      if ((await repo.votesFrom(net, new Date(env.now() - 60 * MIN).toISOString())) >= 30) no(429, 'Trop de votes depuis ce réseau. Réessayez plus tard.')
      const { key, group, ...who } = v
      const added = await repo.addVote({ id: `${s.id}_${key}`, session_id: s.id, case_id: s.case_id, group, ...who, name, sanction_id: sanction.id, comment: str(b.comment, COMMENT_MAX), at, ...(verify ? { verify: true, expected_name: expected ?? '' } : {}), net })
      if (!added) no(409, ALREADY[group], { state: 'voted' })
      return { ok: true }
    },
  }

  const ADMIN = {
    async list() { return { sessions: await Promise.all((await repo.sessions()).map(adminView)) } },
    async open(b, me) {
      if (!okId(b.case_id)) no(400, 'Dossier inconnu.')
      const c = await repo.row('DisciplineCase', b.case_id) ?? no(404, 'Dossier introuvable. S’il vient d’être créé, réessayez dans quelques secondes.')
      if (c.status === 'decided') no(409, 'La décision est déjà rendue pour ce dossier.')
      const id = sessionId(c.id), old = await repo.session(id)
      if (old && (await repo.votes(id)).length) no(409, 'Des votes ont déjà été reçus : le dossier ne peut plus être modifié.')
      const red = text(b.red_reason, TEXT_MAX), why = text(b.council_reason, TEXT_MAX)
      if (!red) no(400, 'Indiquez pourquoi le carton rouge a été donné.')
      if (!why) no(400, 'Indiquez pourquoi le joueur passe au conseil.')
      const leak = privateDataIn(red) || privateDataIn(why)
      if (leak) no(400, `Le texte contient ${leak}. Retirez-le : la page du vote est visible par toute personne qui a le lien.`)
      const article = COUNCIL_ARTICLES.find((a) => a.ref === b.article) ?? no(400, 'Choisissez l’article du règlement concerné.')
      const cfg = councilConfig(await repo.council())
      const picked = Array.isArray(b.sanction_ids) ? b.sanction_ids : []
      const sanctions = cfg.sanctions.filter((s) => picked.includes(s.id))
      if (sanctions.length < 2) no(400, 'Proposez au moins 2 sanctions.')
      const now = env.now(), end = Date.parse(b.ends_at)
      if (!(end > now + 5 * MIN)) no(400, 'La fin du vote doit être dans le futur.')
      if (end > now + 30 * 24 * 60 * MIN) no(400, 'La fin du vote doit être dans moins de 30 jours.')
      const [player, team, game, comps, season] = await Promise.all([repo.row('Player', c.player_id), repo.row('Team', c.team_id), c.match_id ? repo.row('Match', c.match_id) : null, repo.rows('Competition', c.season_id), repo.row('Season', c.season_id)])
      if (!player || !team) no(404, 'Joueur ou équipe introuvable.')
      const side = votingSide(team.id, comps, c.season_id)
      if (side.error) no(409, side.error)
      const teams = (await Promise.all(side.teams.map((t) => repo.row('Team', t)))).filter(Boolean).map((t) => ({ id: t.id, name: t.name })).sort((a, z) => a.name.localeCompare(z.name, 'fr'))
      if (!teams.length) no(409, 'Aucune équipe ne peut voter pour ce dossier : vérifiez les équipes de MASTER et de CHALLENGER.')
      const refs = new Map()
      const addRef = async (rid, role, missing) => {
        const r = okId(rid) ? await repo.row('Referee', rid) : null
        if (!r || r.active === false) no(400, missing)
        const x = refs.get(r.id) ?? { id: r.id, name: `${r.first_name} ${r.last_name}`.trim(), roles: [] }
        x.roles.push(role); refs.set(r.id, x)
      }
      if (b.golden) await addRef(cfg.golden_referee_id, 'golden', 'Aucun arbitre « Sifflet d’or » n’est désigné. Choisissez-le dans les paramètres du conseil.')
      if (b.match_referee) await addRef(game?.referee_id, 'match', 'L’arbitre de ce match n’est pas enregistré. Choisissez-le sur la feuille de match.')
      if (!refs.size) no(400, 'Cochez au moins un arbitre.')
      const [home, away] = game ? await Promise.all([repo.row('Team', game.home_team_id), repo.row('Team', game.away_team_id)]) : []
      const nonce = env.nonce(), at = new Date(now).toISOString()
      const division = side.division ? { master: 'MASTER', challenger: 'CHALLENGER' } : null
      let s = {
        id, case_id: c.id, season_id: c.season_id, season_name: season?.name ?? '', nonce, token_hash: await env.hash(await env.token(nonce, id)), opened_at: at, ends_at: new Date(end).toISOString(),
        weights: cfg.weights, sanctions, teams, referees: [...refs.values()], voters: division ? division[side.voters] : null,
        file: {
          player_id: player.id, player_name: `${player.first_name} ${player.last_name}`.trim(), team_id: team.id, team_name: team.name, competition: division ? division[side.division] : (comps.find((x) => x.id === game?.competition_id)?.name ?? 'Pré-saison'),
          match: game ? { home_id: game.home_team_id, away_id: game.away_team_id, home: home?.name ?? '', away: away?.name ?? '', date: game.date ?? '', round: game.round ?? null, score: typeof game.home_score === 'number' && typeof game.away_score === 'number' ? `${game.home_score} - ${game.away_score}` : '' } : null,
          red_reason: red, council_reason: why, article,
        },
        history: old?.history ?? [],
      }
      s = log(s, me, old ? 'regenerated' : 'opened')
      await repo.commit([{ private: s }, { entity: 'DisciplineCase', data: { ...c, incident: red, council_reason: why, vote_link: true, updated_date: at } }])
      await repo.audit(me, 'council_vote_open', c.id, { fin: s.ends_at, equipes: teams.length, arbitres: refs.size })
      return { session: await adminView(s) }
    },
    async close(b, me) {
      let s = await byCase(b.case_id)
      if (!isClosed(s, env.now())) { s = log({ ...s, closed_at: new Date(env.now()).toISOString() }, me, 'closed'); await repo.saveSession(s); await repo.audit(me, 'council_vote_close', s.case_id, {}) }
      return { session: await adminView(s) }
    },
    async ardentia(b, me) {
      let s = await byCase(b.case_id)
      if (isClosed(s, env.now())) no(409, 'Le vote est clos : le vote Ardentia ne peut plus changer.')
      const sanction = s.sanctions.find((x) => x.id === b.sanction_id) ?? no(400, 'Choisissez une sanction de la liste.')
      const comment = str(b.comment, COMMENT_MAX), at = new Date(env.now()).toISOString(), id = `${s.id}_ardentia`, name = me.full_name || me.email
      const cur = (await repo.votes(s.id)).find((v) => v.id === id)
      if (cur && cur.sanction_id === sanction.id && (cur.comment ?? '') === comment) return { session: await adminView(s) }
      await repo.saveVote({ id, session_id: s.id, case_id: s.case_id, group: 'ardentia', name, sanction_id: sanction.id, comment, at, changes: cur ? [...(cur.changes ?? []), { at: cur.at, name: cur.name, sanction_id: cur.sanction_id, comment: cur.comment }] : [] })
      s = log(s, me, cur ? 'ardentia_changed' : 'ardentia_voted', { ...(cur ? { from: s.sanctions.find((x) => x.id === cur.sanction_id)?.label } : {}), to: sanction.label })
      await repo.saveSession(s)
      return { session: await adminView(s) }
    },
    async cancel(b, me) {
      let s = await byCase(b.case_id)
      if (s.applied) no(409, 'La sanction est déjà appliquée.')
      const reason = str(b.reason, 300)
      if (reason.length < 3) no(400, 'Indiquez le motif de l’annulation.')
      const v = (await repo.votes(s.id)).find((x) => x.id === b.vote_id && !x.cancelled) ?? no(404, 'Vote introuvable.')
      if (!v.verify) no(409, 'Seul un vote marqué « À vérifier » peut être annulé.')
      const at = new Date(env.now()).toISOString()
      // le vote annulé est gardé à part : l'équipe peut voter de nouveau tant que le vote est ouvert
      await repo.saveVote({ ...v, id: `${v.id}_x${env.now().toString(36)}`, cancelled: { at, by: me.full_name || me.email, reason } })
      await repo.removeVote(v.id)
      s = log(s, me, 'vote_cancelled', { team: v.team_name, name: v.name, reason })
      await repo.saveSession(s)
      await repo.audit(me, 'council_vote_cancel', s.case_id, { equipe: v.team_name, motif: reason })
      return { session: await adminView(s) }
    },
    async apply(b, me) {
      let s = await byCase(b.case_id)
      if (s.applied) return { session: await adminView(s) } // double clic : une seule décision
      if (!isClosed(s, env.now())) no(409, 'Le vote est encore ouvert. Fermez-le avant d’appliquer la sanction.')
      const c = await repo.row('DisciplineCase', s.case_id) ?? no(404, 'Dossier introuvable.')
      const votes = await repo.votes(s.id), result = tally({ sanctions: s.sanctions, weights: s.weights, votes })
      const sanction = s.sanctions.find((x) => x.id === b.sanction_id) ?? no(400, 'Choisissez une sanction de la liste du dossier.')
      const reason = text(b.reason, 600)
      if (sanction.id !== result.winner && reason.length < 3) no(400, 'Motif obligatoire : la sanction choisie n’est pas celle du vote.')
      const at = new Date(env.now()).toISOString(), out = []
      let suspension
      if (sanction.kind !== 'warning') {
        const until = sanction.kind === 'matches' ? undefined : sanction.kind
        const game = c.match_id ? await repo.row('Match', c.match_id) : null
        const comps = until === 'competition' ? await repo.rows('Competition', c.season_id) : []
        const scope = until === 'competition' ? (game?.competition_id ?? comps.find((x) => ['gold', 'silver'].includes(x.phase) && x.team_ids?.includes(c.team_id))?.id ?? comps.find((x) => x.team_ids?.includes(c.team_id))?.id) : undefined
        if (until === 'competition' && !scope) no(409, 'Compétition en cours introuvable pour ce joueur.')
        const left = until ? (await repo.teamMatches(c.season_id, c.team_id)).filter((x) => !['finished', 'cancelled'].includes(x.status) && (!scope || x.competition_id === scope)).length : 0
        suspension = {
          id: `susp_${c.id}`, created_date: at, updated_date: at, kind: 'council', case_id: c.id, season_id: c.season_id, player_id: c.player_id, team_id: c.team_id, origin_match_id: c.match_id, origin_event_id: c.event_id, date: at,
          matches: until ? Math.max(1, left) : sanction.matches, ...(until ? { until, ...(scope ? { scope_competition_id: scope } : {}), ...(until === 'season' ? { until_date: (await repo.row('Season', c.season_id))?.end_date } : {}) } : {}),
          reason: 'Décision du conseil de discipline', label: sanction.label,
        }
        out.push({ entity: 'Suspension', data: suspension })
      }
      const pv = { id: `pv_${c.id}`, created_date: at, updated_date: at, season_id: c.season_id, kind: 'discipline', title: `${s.file.player_name} (${s.file.team_name}) — ${sanction.label}`, date: at.slice(0, 10), text: councilVotePv({ session: s, result, sanction, reason, at, season: s.season_name }), case_id: c.id, match_id: c.match_id, created_by: me.email }
      out.push({ entity: 'ProcesVerbal', data: pv })
      out.push({ entity: 'DisciplineCase', data: { ...c, status: 'decided', decision: sanction.kind === 'warning' ? 'warning' : 'suspension', decision_label: sanction.label, decision_until: suspension?.until, decision_matches: suspension?.matches ?? 0, decided_at: at, suspension_id: suspension?.id, pv_id: pv.id, updated_date: at } })
      s = log({ ...s, applied: { at, by: me.full_name || me.email, sanction_id: sanction.id, by_vote: sanction.id === result.winner, ...(sanction.id === result.winner ? {} : { reason }) } }, me, 'applied', { to: sanction.label, ...(sanction.id === result.winner ? {} : { reason }) })
      await repo.commit([...out, { private: s }])
      await repo.audit(me, 'council_decision', c.id, { decision: sanction.label, vote_suivi: sanction.id === result.winner })
      return { session: await adminView(s) }
    },
    async delete(b, me) {
      if (!okId(b.case_id)) no(400, 'Dossier inconnu.')
      const c = await repo.row('DisciplineCase', b.case_id), id = sessionId(b.case_id)
      if (c?.status === 'decided' && me.role !== 'super_admin') no(403, 'Seul un super-admin peut supprimer un dossier déjà décidé.')
      // la sanction et le procès-verbal d'abord, le dossier ensuite : jamais une suspension sans dossier
      const gone = []
      if (c?.suspension_id) { const x = await repo.row('Suspension', c.suspension_id); if (x) gone.push({ entity: 'Suspension', data: x, deleted: true }) }
      if (c?.pv_id) { const x = await repo.row('ProcesVerbal', c.pv_id); if (x) gone.push({ entity: 'ProcesVerbal', data: x, deleted: true }) }
      if (c) gone.push({ entity: 'DisciplineCase', data: c, deleted: true })
      if (gone.length) await repo.commit(gone)
      for (const v of await repo.votes(id)) await repo.removeVote(v.id)
      await repo.removeSession(id)
      await repo.audit(me, 'council_case_delete', b.case_id, {})
      return { ok: true }
    },
  }

  /** Point d'entrée unique : { action, … } → { status, body } */
  return async function run(b, ctx) {
    try {
      const a = String(b?.action ?? '')
      if (Object.hasOwn(PUBLIC, a)) return { status: 200, body: await PUBLIC[a](b, ctx) }
      const me = await ctx.admin()
      if (!me || !['super_admin', 'admin'].includes(me.role)) return { status: 403, body: { error: 'Réservé aux administrateurs connectés.' } }
      if (!Object.hasOwn(ADMIN, a)) return { status: 400, body: { error: 'Action inconnue.' } }
      return { status: 200, body: await ADMIN[a](b, me) }
    } catch (e) {
      if (e instanceof Refusal) return { status: e.status, body: { error: e.message, ...e.extra } }
      throw e
    }
  }
}
