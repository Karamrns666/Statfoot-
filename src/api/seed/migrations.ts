// Migrations NON destructives des données déjà enregistrées dans le navigateur.
// Elles adaptent les anciennes données aux règles en vigueur sans effacer ce que l'admin a saisi.
import { buildOfficialJ1 } from './preseasonJ1'
import type { Award, BaseEntity, CaptainTeam, Club, Draw, Suspension, Competition, Lineup, Match, Page, Position, MatchEvent, MatchTeamStats, Player, Rulebook, Season, Settings, Team, TeamOfWeek } from '@/types/entities'
import { CURRENT_RULEBOOK, REGLEMENT, isDisputed } from '@/lib/reglement'
import { buildRulebooks, legacyRulebooks } from './rulebook'
import { DEFAULT_COMPETITION_NAMES, LEGACY_COMPETITION_NAMES } from '@/lib/competitionNames'
import { LEAGUE } from '@/config/league'
import { SEASON_2026_ID } from './season2026'
import { toRole } from '@/lib/format'
import { capStarters } from '@/lib/lineup'
import { defaultCaptainTeams } from '@/lib/captains'
import { LOGO_FILES, LOGO_REVISION, applyOfficialPlan, officialLogo, planIsEmpty, planOfficialTeams } from '@/lib/officialTeams'
import { store } from '../localStore'

/** copie sans la clé donnée */
function omit<T extends object>(o: T, key: string): T { const c = { ...o } as Record<string, unknown>; delete c[key]; return c as T }

const REMOVED_AWARDS = new Set(['best_defender', 'best_midfielder', 'best_forward'])

export interface Rules6Data {
  CaptainTeam?: CaptainTeam[]
  Suspension?: Suspension[]
  Draw?: Draw[]
  Player?: Player[]
  MatchEvent?: MatchEvent[]
  MatchTeamStats?: MatchTeamStats[]
  Award?: Award[]
  TeamOfWeek?: TeamOfWeek[]
  Lineup?: Lineup[]
  Page?: Page[]
  Team?: Team[]
  Settings?: Settings[]
  Rulebook?: Rulebook[]
  Season?: Season[]
  Competition?: Competition[]
  Match?: Match[]
  AuditLog?: BaseEntity[]
  Club?: Club[]
  LiveState?: BaseEntity[]
}

/**
 * Règle 6 contre 6 (5 joueurs de champ + 1 gardien) :
 * - pas de postes : un joueur est soit gardien (GK) soit joueur de champ (FIELD) ;
 * - pas de hors-jeu : événements et statistiques de hors-jeu supprimés ;
 * - trophées par poste (défenseur, milieu, attaquant) retirés ;
 * - équipe type : 1 gardien + 5 joueurs de champ, sans formation.
 * Renvoie uniquement les entités modifiées.
 */
export function applyRules6v6(db: Rules6Data): Rules6Data {
  const out: Rules6Data = {}
  if (db.Player?.some((p) => p.position !== 'GK' && p.position !== 'FIELD'))
    out.Player = db.Player.map((p) => (p.position === 'GK' || p.position === 'FIELD' ? p : { ...p, position: toRole(p.position) }))
  if (db.MatchEvent?.some((e) => (e.type as string) === 'offside'))
    out.MatchEvent = db.MatchEvent.filter((e) => (e.type as string) !== 'offside')
  if (db.MatchTeamStats?.some((s) => 'offsides' in s))
    out.MatchTeamStats = db.MatchTeamStats.map((s) => omit(s, 'offsides'))
  if (db.Award?.some((a) => REMOVED_AWARDS.has(a.category)))
    out.Award = db.Award.filter((a) => !REMOVED_AWARDS.has(a.category))
  if (db.TeamOfWeek?.some((t) => 'formation' in t || t.slots.some((s, i) => s.position !== (i === 0 ? 'GK' : 'FIELD'))))
    out.TeamOfWeek = db.TeamOfWeek.map((t) => {
      return { ...omit(t, 'formation'), slots: t.slots.slice(0, 6).map((s, i) => ({ ...s, position: (i === 0 ? 'GK' : 'FIELD') as Position })) }
    })
  if (db.Lineup?.some((l) => 'formation' in l))
    out.Lineup = db.Lineup.map((l) => omit(l, 'formation'))
  // règlement : ajoute les deux règles si le texte ne les mentionne pas encore (le reste du texte saisi est conservé)
  const rules = db.Page?.find((p) => p.slug === 'reglement')
  if (rules && !/hors-jeu/i.test(rules.content ?? '')) {
    const add = '- **Pas de postes** : les seuls rôles sont **Gardien** et **Capitaine**.\n- **Pas de hors-jeu.**\n'
    const c = rules.content ?? ''
    const at = c.indexOf('\n', c.indexOf('## 1.') + 1)
    const content = c.includes('## 1.') ? c.slice(0, at + 1) + add + c.slice(at + 1) : `${c}\n\n## Règles de jeu\n- 6 contre 6 (5 joueurs de champ + 1 gardien).\n${add}`
    out.Page = db.Page!.map((p) => (p === rules ? { ...p, content } : p))
  }
  return out
}

/**
 * Lot 1 — nettoyage :
 * - trophée « Meilleur jeune » retiré (et son réglage d'âge) ;
 * - un seul capitaine par équipe, fiche joueur et fiche équipe alignées ;
 * - 6 titulaires au maximum par composition (les autres deviennent remplaçants).
 */
export function applyLot1(db: Rules6Data): Rules6Data {
  const out: Rules6Data = {}
  if (db.Award?.some((a) => (a.category as string) === 'best_young'))
    out.Award = db.Award.filter((a) => (a.category as string) !== 'best_young')
  if (db.Settings?.some((x) => 'young_max_age' in x))
    out.Settings = db.Settings.map((x) => omit(x, 'young_max_age'))
  if (db.Player && db.Team) {
    const captain = new Map<string, string | null>()
    for (const t of db.Team) {
      const squad = db.Player.filter((p) => p.team_id === t.id)
      const c = squad.find((p) => p.id === t.captain_player_id) ?? squad.find((p) => p.is_captain)
      captain.set(t.id, c?.id ?? null)
    }
    if (db.Player.some((p) => !!p.is_captain !== (captain.get(p.team_id) === p.id)))
      out.Player = db.Player.map((p) => (!!p.is_captain === (captain.get(p.team_id) === p.id) ? p : { ...p, is_captain: captain.get(p.team_id) === p.id }))
    if (db.Team.some((t) => (t.captain_player_id ?? null) !== captain.get(t.id)))
      out.Team = db.Team.map((t) => { const c = captain.get(t.id); return (t.captain_player_id ?? null) === c ? t : c ? { ...t, captain_player_id: c } : omit(t, 'captain_player_id') })
  }
  if (db.Lineup && db.MatchEvent) {
    const evs = db.MatchEvent
    const next = db.Lineup.map((l) => capStarters(l, evs))
    if (next.some((l, i) => l !== db.Lineup![i])) out.Lineup = next
  }
  const rules = db.Page?.find((p) => p.slug === 'reglement')
  if (rules && /,? ?Meilleur jeune/.test(rules.content ?? ''))
    out.Page = db.Page!.map((p) => (p === rules ? { ...p, content: (p.content ?? '').replace(/,? ?Meilleur jeune/, '') } : p))
  return out
}

/**
 * Règlement officiel Ardentia v4 :
 * - texte intégral v4 (saison 2026-2027) + v3 dans l'historique des versions ;
 * - saison 2026-2027 rattachée à la v4 ;
 * - matchs non encore disputés et compétitions 2026-2027 : mi-temps de 20 min (Art. 5.1) ;
 * - points et ordre de départage ne sont plus des réglages (Art. 17.2, 17.3 dans lib/reglement.ts).
 */
export function applyReglementV4(db: Rules6Data): Rules6Data {
  const out: Rules6Data = {}
  const books = legacyRulebooks()
  const have = new Set((db.Rulebook ?? []).map((r) => r.version))
  if (db.Rulebook && books.some((b) => !have.has(b.version)))
    out.Rulebook = [...(db.Rulebook ?? []).map((r) => (r.status === 'current' ? { ...r, status: 'archived' as const } : r)), ...books.filter((b) => !have.has(b.version))]
  if (db.Season?.some((x) => x.id === SEASON_2026_ID && !x.rulebook_version))
    out.Season = db.Season.map((x) => (x.id === SEASON_2026_ID && !x.rulebook_version ? { ...x, rulebook_version: CURRENT_RULEBOOK } : x))
  const half = REGLEMENT.duration.halfMin
  if (db.Competition?.some((c) => c.season_id === SEASON_2026_ID && c.half_duration_min !== half))
    out.Competition = db.Competition.map((c) => (c.season_id === SEASON_2026_ID && c.half_duration_min !== half ? { ...c, half_duration_min: half } : c))
  if (db.Match?.some((m) => m.season_id === SEASON_2026_ID && !isDisputed(m) && m.status !== 'live' && m.half_duration_min !== half))
    out.Match = db.Match.map((m) => (m.season_id === SEASON_2026_ID && !isDisputed(m) && m.status !== 'live' && m.half_duration_min !== half ? { ...m, half_duration_min: half } : m))
  if (db.Settings?.some((x) => 'tiebreakers' in x || 'points_win' in x))
    out.Settings = db.Settings.map((x) => omit(omit(omit(omit(x, 'tiebreakers'), 'points_win'), 'points_draw'), 'points_loss'))
  return out
}

/**
 * Renommage des compétitions (Gold Cup → MASTER, Silver Cup → CHALLENGER) et nouvelle accroche :
 * seuls les anciens noms par défaut sont remplacés (un nom personnalisé par l'admin est conservé).
 */
export const OLD_TAGLINE = 'Le championnat de football inter-entreprises'
export function applyRenameCompetitions(db: Rules6Data & { Division?: { id: string; name: string }[] }): Rules6Data & { Division?: { id: string; name: string }[] } {
  const out: Rules6Data & { Division?: { id: string; name: string }[] } = {}
  const ren = (phase: 'gold' | 'silver', name?: string) => (name && LEGACY_COMPETITION_NAMES[phase].includes(name) ? DEFAULT_COMPETITION_NAMES[phase] : name)
  const fixComp = (c: Competition): Competition => {
    let x = c
    if ((c.phase === 'gold' || c.phase === 'silver') && ren(c.phase, c.name) !== c.name) x = { ...x, name: ren(c.phase, c.name)! }
    if (c.split && (ren('gold', c.split.gold_name) !== c.split.gold_name || ren('silver', c.split.silver_name) !== c.split.silver_name)) x = { ...x, split: { ...c.split, gold_name: ren('gold', c.split.gold_name), silver_name: ren('silver', c.split.silver_name) } }
    return x
  }
  if (db.Competition?.some((c) => fixComp(c) !== c)) out.Competition = db.Competition.map(fixComp)
  const fixDiv = (d: { id: string; name: string }) => (d.id === 'div_gold' && ren('gold', d.name) !== d.name ? { ...d, name: DEFAULT_COMPETITION_NAMES.gold } : d.id === 'div_silver' && ren('silver', d.name) !== d.name ? { ...d, name: DEFAULT_COMPETITION_NAMES.silver } : d)
  if (db.Division?.some((d) => fixDiv(d) !== d)) out.Division = db.Division.map(fixDiv)
  if (db.Settings?.some((x) => x.tagline === OLD_TAGLINE)) out.Settings = db.Settings.map((x) => (x.tagline === OLD_TAGLINE ? { ...x, tagline: LEAGUE.tagline } : x))
  return out
}

/**
 * Lot 3 — une équipe = une saison. Une fiche utilisée par des compétitions de plusieurs saisons (anciennes données :
 * les équipes revenues en 2026-2027 réutilisaient leur fiche 2025-2026) est dupliquée : la fiche d'origine garde la
 * saison la plus ancienne et son historique ; la copie reprend tout ce qui concerne la saison suivante (compétitions,
 * matchs, événements, compositions, effectifs, suspensions, tirages). Aucun lien n'est créé : l'admin l'approuve.
 */
export function applySplitSharedTeams(db: Rules6Data): Rules6Data {
  if (!db.Team || !db.Competition) return {}
  const order = [...(db.Season ?? [])].sort((a, b) => (a.start_date ?? '').localeCompare(b.start_date ?? '')).map((s) => s.id)
  const seasonsOf = new Map<string, string[]>()
  for (const c of db.Competition) for (const t of c.team_ids ?? []) { const l = seasonsOf.get(t) ?? []; if (!l.includes(c.season_id)) l.push(c.season_id); seasonsOf.set(t, l) }
  const ids = new Set(db.Team.map((t) => t.id))
  const map = new Map<string, Map<string, string>>() // saison → (ancienne id → nouvelle id)
  const clones: Team[] = []
  for (const t of db.Team) {
    const ss = (seasonsOf.get(t.id) ?? []).sort((a, b) => order.indexOf(a) - order.indexOf(b))
    if (ss.length < 2) continue
    for (const sid of ss.slice(1)) {
      const suffix = (db.Season ?? []).find((s) => s.id === sid)?.start_date?.slice(0, 4) ?? sid
      let nid = `t${suffix.slice(2)}_${(t.short_name || t.id).toLowerCase()}`
      if (ids.has(nid)) nid = `${t.id}_${suffix}`
      ids.add(nid)
      clones.push({ ...t, id: nid, season_id: sid, club_id: undefined, link: undefined, link_dismissed: undefined, captain_player_id: undefined })
      if (!map.has(sid)) map.set(sid, new Map())
      map.get(sid)!.set(t.id, nid)
    }
  }
  if (!clones.length) return {}
  const out: Rules6Data = {}
  const re = (sid: string | undefined, id: string) => (sid && map.get(sid)?.get(id)) || id
  const matchSeason = new Map((db.Match ?? []).map((m) => [m.id, m.season_id]))
  out.Team = [...db.Team.map((t) => (seasonsOf.get(t.id)?.length ?? 0) > 1 ? { ...t, season_id: [...seasonsOf.get(t.id)!].sort((a, b) => order.indexOf(a) - order.indexOf(b))[0] } : t), ...clones]
  out.Competition = db.Competition.map((c) => (map.has(c.season_id) ? { ...c, team_ids: c.team_ids?.map((x) => re(c.season_id, x)) } : c))
  if (db.Match) out.Match = db.Match.map((m) => (map.has(m.season_id) ? { ...m, home_team_id: re(m.season_id, m.home_team_id), away_team_id: re(m.season_id, m.away_team_id), forfeit_team_id: m.forfeit_team_id ? re(m.season_id, m.forfeit_team_id) : m.forfeit_team_id } : m))
  if (db.MatchEvent) out.MatchEvent = db.MatchEvent.map((e) => { const sid = matchSeason.get(e.match_id); return sid && map.has(sid) ? { ...e, team_id: re(sid, e.team_id) } : e })
  if (db.Lineup) out.Lineup = db.Lineup.map((l) => { const sid = matchSeason.get(l.match_id); return sid && map.has(sid) ? { ...l, team_id: re(sid, l.team_id) } : l })
  if (db.MatchTeamStats) out.MatchTeamStats = db.MatchTeamStats.map((x) => { const sid = matchSeason.get(x.match_id); return sid && map.has(sid) ? { ...x, team_id: re(sid, x.team_id) } : x })
  if (db.Suspension) out.Suspension = db.Suspension.map((x) => (x.team_id && map.has(x.season_id) ? { ...x, team_id: re(x.season_id, x.team_id) } : x))
  if (db.Draw) out.Draw = db.Draw.map((d) => { const sid = db.Competition!.find((c) => c.id === d.competition_id)?.season_id; return sid && map.has(sid) ? { ...d, pots: d.pots?.map((p) => ({ ...p, team_ids: p.team_ids.map((x) => re(sid, x)) })), groups: d.groups?.map((g) => ({ ...g, team_ids: g.team_ids.map((x) => re(sid, x)) })) } : d })
  // joueurs inscrits dans la saison suivante sous l'ancienne fiche → la fiche de cette saison
  if (db.Player) out.Player = db.Player.map((p) => { const sid = p.season_ids?.find((x) => map.get(x)?.has(p.team_id)); return sid && (p.season_ids?.length ?? 0) === 1 ? { ...p, team_id: re(sid, p.team_id) } : p })
  return out
}

/**
 * Lot 3 — saisons séparées : chaque équipe est rattachée à UNE saison (déduite des compétitions) et à son
 * propre club permanent. Aucun lien entre saisons n'est créé automatiquement : c'est l'admin qui les approuve.
 */
export function applyClubs(db: Rules6Data & { Club?: Club[] }): Rules6Data & { Club?: Club[] } {
  const out: Rules6Data & { Club?: Club[] } = {}
  if (!db.Team || !db.Club) return out // n'agit que sur une base complète (entité Club présente)
  const comps = db.Competition ?? []
  const clubs = new Map((db.Club ?? []).map((c) => [c.id, c]))
  let teamsChanged = false
  const teams = db.Team.map((t) => {
    const season_id = t.season_id ?? comps.find((c) => c.team_ids?.includes(t.id))?.season_id
    const club_id = t.club_id ?? `club_${t.id}`
    if (!clubs.has(club_id)) clubs.set(club_id, { id: club_id, name: t.name, logo_url: t.logo_url })
    if (season_id === t.season_id && club_id === t.club_id) return t
    teamsChanged = true
    return { ...t, season_id, club_id }
  })
  if (teamsChanged) out.Team = teams
  if (clubs.size !== (db.Club ?? []).length) out.Club = [...clubs.values()]
  return out
}

/** Étapes de migration, dans l'ordre. Le numéro atteint est mémorisé dans le navigateur. */
/** Match des capitaines : crée les équipes ORANGE et BLEUE (effectifs vides) si elles n'existent pas. */
export function applyCaptains(db: Rules6Data): Rules6Data {
  if (!db.CaptainTeam || db.CaptainTeam.length) return {}
  return { CaptainTeam: defaultCaptainTeams() }
}

/**
 * Liste officielle 2026-2027 (23 équipes) appliquée dans tous les navigateurs : création et renommage ;
 * une équipe hors liste n'est retirée automatiquement que si elle n'a NI joueur NI match joué (ex. « Simulation FC »).
 * Toute autre équipe hors liste reste en place : l'admin décide dans « Liste officielle » (sauvegarde + confirmation).
 */
export function applyOfficialTeams2026(db: Rules6Data & { Club?: Club[] }): Rules6Data & { Club?: Club[] } {
  if (!db.Team || !db.Club || !db.Competition || !db.Season?.some((s) => s.id === SEASON_2026_ID)) return {}
  const full = { Team: db.Team, Player: db.Player ?? [], Match: db.Match ?? [], MatchEvent: db.MatchEvent ?? [], Lineup: db.Lineup ?? [], MatchTeamStats: db.MatchTeamStats ?? [], Competition: db.Competition, Club: db.Club }
  const plan = planOfficialTeams(full, SEASON_2026_ID)
  plan.removed = plan.removed.filter((r) => !r.players.length && !r.matches.some((m) => m.status === 'finished'))
  // la phase de sélection 2026-2027 devient la « Pré-saison » (nom par défaut seulement)
  const renameComp = db.Competition.some((c) => c.id === 'comp_2026_selection' && c.name === 'Phase de sélection')
  if (planIsEmpty(plan) && !renameComp) return {}
  const out = (planIsEmpty(plan) ? {} : applyOfficialPlan(full, plan)) as Rules6Data & { Club?: Club[] }
  if (renameComp) out.Competition = (out.Competition ?? db.Competition).map((c) => (c.id === 'comp_2026_selection' && c.name === 'Phase de sélection' ? { ...c, name: 'Pré-saison' } : c))
  return out
}

/** Règlement v8 (2026-2027) : la saison passe au régime « conseil de discipline » (pas de cumul, pas de suspension automatique). */
export function applyDisciplineV8(db: Rules6Data): Rules6Data {
  const old = (v?: string) => !v || v === 'v4'
  if (!db.Season?.some((x) => x.id === SEASON_2026_ID && old(x.rulebook_version))) return {}
  return { Season: db.Season.map((x) => (x.id === SEASON_2026_ID && old(x.rulebook_version) ? { ...x, rulebook_version: 'v8' } : x)) }
}

/** Règlement v9 publié (v8 + fonctionnement de la plateforme) : ajouté à l'historique, rattaché à 2026-2027. */
export function applyReglementV9(db: Rules6Data): Rules6Data {
  const out: Rules6Data = {}
  const books = legacyRulebooks()
  const have = new Set((db.Rulebook ?? []).map((r) => r.version))
  if (db.Rulebook && books.some((b) => !have.has(b.version)))
    out.Rulebook = [...books.filter((b) => !have.has(b.version)), ...db.Rulebook.map((r) => (r.status === 'current' ? { ...r, status: 'archived' as const, changes: books.find((b) => b.version === r.version)?.changes ?? r.changes } : r))]
  if (db.Season?.some((x) => x.id === SEASON_2026_ID && (!x.rulebook_version || ['v4', 'v8'].includes(x.rulebook_version))))
    out.Season = db.Season.map((x) => (x.id === SEASON_2026_ID && (!x.rulebook_version || ['v4', 'v8'].includes(x.rulebook_version)) ? { ...x, rulebook_version: CURRENT_RULEBOOK } : x))
  return out
}

/**
 * « Simulation FC » (équipe de test des anciennes données 2026-2027) : retirée même si elle a des joueurs ou des matchs,
 * et la pré-saison ne garde que les 23 équipes officielles (un tirage non publié qui l'incluait est annulé).
 */
export function applyRemoveSimulation2026(db: Rules6Data & { Club?: Club[] }): Rules6Data & { Club?: Club[] } {
  if (!db.Team || !db.Club || !db.Competition || !db.Season?.some((s) => s.id === SEASON_2026_ID)) return {}
  const full = { Team: db.Team, Player: db.Player ?? [], Match: db.Match ?? [], MatchEvent: db.MatchEvent ?? [], Lineup: db.Lineup ?? [], MatchTeamStats: db.MatchTeamStats ?? [], Competition: db.Competition, Club: db.Club }
  const plan = planOfficialTeams(full, SEASON_2026_ID)
  const isSim = (t: Team) => t.id === 't26_sim' || /^simulation fc$/i.test(t.name.trim())
  plan.removed = plan.removed.filter((r) => isSim(r.team))
  plan.created = []
  const official = new Set(plan.kept.map((k) => k.team.id))
  const extra = db.Competition.some((c) => c.season_id === SEASON_2026_ID && c.phase === 'league_phase' && (c.team_ids ?? []).some((id) => !official.has(id)))
  if (!plan.removed.length && !extra) return {}
  const out = applyOfficialPlan(full, { ...plan, kept: plan.kept.map((k) => ({ ...k, rename: undefined, logo: false })) }) as Rules6Data & { Club?: Club[] }
  out.Competition = out.Competition!.map((c) => {
    const ps = c.preseason
    if (c.season_id !== SEASON_2026_ID || c.phase !== 'league_phase' || !ps?.draw_order || ps.published_rounds?.length) return c
    if (ps.draw_order.every((id) => official.has(id)) && ps.draw_order.length === official.size) return c
    const rest = { ...ps }
    for (const k of ['seed', 'draw_order', 'drawn_at', 'drawn_by', 'revealed', 'pending', 'rests'] as const) delete rest[k]
    return { ...c, preseason: rest }
  })
  return out
}

/**
 * Tirage OFFICIEL de la journée 1 (2026-2027) : remplace le tirage enregistré auparavant (aucun match joué), avec
 * sauvegarde JSON de l'ancien tirage dans le journal de l'admin. « TAQEEF (MIDEA) » s'affiche « Taqeef (Midea) ».
 */
export function applyOfficialJ1(db: Rules6Data): Rules6Data {
  const comp = db.Competition?.find((c) => c.id === 'comp_2026_selection' || (c.season_id === SEASON_2026_ID && c.phase === 'league_phase' && c.format === 'swiss'))
  if (!comp || !db.Match || !db.Team) return {}
  const out: Rules6Data = {}
  const mid = db.Team.find((t) => t.season_id === SEASON_2026_ID && t.short_name === 'MID')
  if (mid && mid.name !== 'Taqeef (Midea)') out.Team = db.Team.map((t) => (t.id === mid.id ? { ...t, name: 'Taqeef (Midea)', company: t.company ?? 'Taqeef (Midea)' } : t))
  let j1: ReturnType<typeof buildOfficialJ1>
  try { j1 = buildOfficialJ1(comp.id, comp.season_id, comp.team_ids ?? [], undefined, db.Team) } catch (e) { void e; return out }
  const old = db.Match.filter((m) => m.competition_id === comp.id && m.round === 1)
  const alreadyOfficial = old.length === j1.matches.length && j1.matches.every((o) => old.some((m) => m.number === o.number && m.home_team_id === o.home_team_id && m.away_team_id === o.away_team_id))
  if (alreadyOfficial && comp.preseason?.draw_source === 'manual') return out
  const ids = new Set(old.map((m) => m.id))
  const played = old.some((m) => m.status === 'finished' || m.status === 'live' || m.validated) || (db.MatchEvent ?? []).some((e) => ids.has(e.match_id))
  const now = new Date().toISOString()
  const entry = (action: string, details: Record<string, unknown>) => ({ id: `log_${action}_${Date.now().toString(36)}`, created_date: now, action, entity: 'Competition', entity_id: comp.id, entity_label: comp.name, author_email: 'systeme', author_name: 'Mise à jour du site', details } as BaseEntity)
  if (played) {
    out.AuditLog = [entry('preseason_official_draw_blocked', { message: 'Tirage officiel NON appliqué : des matchs de la journée 1 ont déjà été joués. À corriger à la main.' }), ...(db.AuditLog ?? [])]
    return out
  }
  const backup = { competition: comp.id, preseason: comp.preseason ?? null, matches: old }
  out.Match = [...db.Match.filter((m) => !ids.has(m.id) && !j1.matches.some((o) => o.id === m.id)), ...j1.matches.map((m) => ({ ...m, created_date: now }))]
  if (db.Lineup?.some((l) => ids.has(l.match_id))) out.Lineup = db.Lineup.filter((l) => !ids.has(l.match_id))
  const { pending: _p, seed: _s, ...keep } = comp.preseason ?? {}
  void _p; void _s
  out.Competition = db.Competition!.map((c) => (c.id === comp.id ? { ...c, status: 'active' as const, rounds: [...new Set([...(c.rounds ?? []), 1])].sort((a, b) => a - b), preseason: { ...keep, ...j1.preseason } } : c))
  out.AuditLog = [entry('preseason_official_draw', { message: 'Tirage J1 remplacé par le tirage officiel', anciens_matchs: old.length, nouveaux_matchs: j1.matches.length, repos: 'Canpack 2', sauvegarde_json: JSON.stringify(backup) }), ...(db.AuditLog ?? [])]
  return out
}

/**
 * Joueurs importés pour une saison mais rattachés à l'équipe d'une AUTRE saison (l'import CSV prenait la première
 * équipe portant le nom court, p. ex. ARW 2025 au lieu de ARW 2026) : ils sont replacés dans l'équipe de leur saison
 * portant le même nom court. Seuls les joueurs d'une seule saison sont concernés (pas les anciens multi-saisons).
 */
export function applyPlayersSeasonTeams(db: Rules6Data): Rules6Data {
  if (!db.Player || !db.Team) return {}
  const comps = db.Competition ?? []
  const seasonOf = (t: Team) => t.season_id ?? comps.find((c) => c.team_ids?.includes(t.id))?.season_id
  const teams = new Map(db.Team.map((t) => [t.id, t]))
  let n = 0
  const Player = db.Player.map((p) => {
    const t = teams.get(p.team_id)
    if (!t || p.season_ids?.length !== 1) return p
    const ps = p.season_ids[0], ts = seasonOf(t)
    if (!ts || ts === ps) return p
    const target = db.Team!.find((x) => x.short_name === t.short_name && x.id !== t.id && seasonOf(x) === ps)
    if (!target) return p
    n++
    return { ...p, team_id: target.id }
  })
  return n ? { Player } : {}
}

/** Saison 2025-2026 masquée sur le site public (décision de la ligue) ; les stats restent dans l'historique des joueurs. */
export function applyHideSeason2025(db: Rules6Data): Rules6Data {
  if (!db.Season?.some((s) => s.id === 'season_2025' && !s.hidden)) return {}
  return { Season: db.Season.map((s) => (s.id === 'season_2025' ? { ...s, hidden: true, is_active: false } : s)) }
}

/**
 * Logos officiels remplacés (Crédit Agricole, nov. 2026) : les équipes et clubs qui utilisent le fichier du dépôt
 * passent à la nouvelle URL (cache vidé). Un logo importé à la main par un admin n'est pas touché.
 */
export function applyLogoRevisions(db: Rules6Data & { Club?: Club[] }): Rules6Data & { Club?: Club[] } {
  const out: Rules6Data & { Club?: Club[] } = {}
  const fix = <T extends { logo_url?: string; company_logo_url?: string }>(x: T): T => {
    for (const short of Object.keys(LOGO_REVISION)) {
      const f = `/logos/${short.toLowerCase()}`, o = officialLogo({ short })
      const isOld = (u?: string) => !!u && (u === `${f}.png` || u === `${f}-full.png` || (u.startsWith(`${f}.png?`) || u.startsWith(`${f}-full.png?`)))
      if (isOld(x.logo_url) && x.logo_url !== o.logo_url) x = { ...x, logo_url: x.logo_url!.includes('-full') ? o.company_logo_url : o.logo_url }
      if ('company_logo_url' in x && isOld(x.company_logo_url) && x.company_logo_url !== o.company_logo_url) x = { ...x, company_logo_url: o.company_logo_url }
    }
    return x
  }
  if (db.Team) { const T = db.Team.map(fix); if (T.some((t, i) => t !== db.Team![i])) out.Team = T }
  if (db.Club) { const C = db.Club.map(fix); if (C.some((c, i) => c !== db.Club![i])) out.Club = C }
  return out
}

/**
 * Canpack 1 et Canpack 2 retirées de la saison 2026-2027 (nov. 2026) : équipes, clubs propres à cette saison, joueurs de
 * cette saison, matchs (PS-08) et leurs feuilles / événements. Le tirage de la J1 est conservé à l'identique, sauf :
 * PS-08 supprimé (numéro NON réutilisé) et l'adversaire de Canpack 1 (Wafasalaf) devient l'équipe au repos à la place de
 * Canpack 2. Pré-saison à 21 équipes : 4 journées de 10 matchs + rattrapage de 2 matchs = 42 matchs. Aucune autre saison
 * n'est touchée. Si un match concerné a déjà été joué, rien n'est fait (correction manuelle).
 */
export function applyRemoveCanpack2026(db: Rules6Data): Rules6Data {
  const season = SEASON_2026_ID
  const comps = db.Competition ?? []
  const seasonOf = (t: Team) => t.season_id ?? comps.find((c) => c.team_ids?.includes(t.id))?.season_id
  const gone = new Set((db.Team ?? []).filter((t) => seasonOf(t) === season && /^canpack\s*[12]$/i.test(t.name.trim())).map((t) => t.id))
  if (!gone.size) return {}
  const hits = (m: Match) => m.season_id === season && (gone.has(m.home_team_id) || gone.has(m.away_team_id))
  const removed = (db.Match ?? []).filter(hits)
  if (removed.some((m) => isDisputed(m))) return {}
  const out: Rules6Data = {}
  const mids = new Set(removed.map((m) => m.id))
  out.Team = db.Team!.filter((t) => !gone.has(t.id))
  const clubIds = new Set(db.Team!.filter((t) => gone.has(t.id)).map((t) => t.club_id).filter(Boolean) as string[])
  for (const t of out.Team) if (t.club_id) clubIds.delete(t.club_id) // club encore utilisé par une autre saison : conservé
  if (db.Club?.some((c) => clubIds.has(c.id))) out.Club = db.Club.filter((c) => !clubIds.has(c.id))
  if (db.Player?.some((p) => gone.has(p.team_id))) {
    out.Player = db.Player.flatMap((p) => {
      if (!gone.has(p.team_id)) return [p]
      const other = (p.season_ids ?? []).filter((x) => x !== season)
      return other.length ? [{ ...p, season_ids: other }] : []
    })
  }
  if (removed.length) {
    out.Match = db.Match!.filter((m) => !mids.has(m.id))
    if (db.MatchEvent?.some((e) => mids.has(e.match_id))) out.MatchEvent = db.MatchEvent.filter((e) => !mids.has(e.match_id))
    if (db.Lineup?.some((l) => mids.has(l.match_id))) out.Lineup = db.Lineup.filter((l) => !mids.has(l.match_id))
    if (db.MatchTeamStats?.some((x) => mids.has(x.match_id))) out.MatchTeamStats = db.MatchTeamStats.filter((x) => !mids.has(x.match_id))
  }
  // l'équipe privée d'adversaire à la J1 passe au repos (à la place de l'équipe retirée)
  const r1Orphans = removed.filter((m) => m.round === 1).flatMap((m) => [m.home_team_id, m.away_team_id]).filter((id) => !gone.has(id))
  out.Competition = comps.map((c) => {
    if (c.season_id !== season || !c.team_ids?.some((id) => gone.has(id))) return c
    const team_ids = c.team_ids.filter((id) => !gone.has(id))
    if (!c.preseason) return { ...c, team_ids }
    const ps = c.preseason
    const rests = { ...(ps.rests ?? {}) }
    for (const k of Object.keys(rests)) if (rests[k] && gone.has(rests[k]!)) delete rests[k]
    if (r1Orphans.length === 1) rests['1'] = r1Orphans[0]
    let order = (ps.draw_order ?? []).filter((id) => !gone.has(id))
    if (rests['1']) order = [...order.filter((id) => id !== rests['1']), rests['1']] // l'équipe au repos ferme l'ordre du tirage
    return { ...c, team_ids, preseason: { ...ps, rests, draw_order: order, revealed: ps.revealed != null ? order.length : ps.revealed, final_ranking: ps.final_ranking?.filter((id) => !gone.has(id)), config: { ...(ps.config ?? {}), masterSize: 11 } } }
  })
  if (db.Draw?.some((d) => d.season_id === season)) {
    out.Draw = db.Draw.map((d) => d.season_id !== season ? d : {
      ...d,
      pots: d.pots?.map((p) => ({ ...p, team_ids: p.team_ids.filter((id) => !gone.has(id)) })),
      groups: d.groups?.map((g) => ({ ...g, team_ids: g.team_ids.filter((id) => !gone.has(id)) })),
      fixtures: d.fixtures?.filter((f) => !gone.has((f as { home_team_id?: string }).home_team_id ?? '') && !gone.has((f as { away_team_id?: string }).away_team_id ?? '')),
      picks: d.picks?.filter((x) => !gone.has((x as { team_id?: string }).team_id ?? '')),
    })
  }
  const now = new Date().toISOString()
  out.AuditLog = [{ id: `log_remove_canpack_${Date.now().toString(36)}`, created_date: now, action: 'teams_removed', entity: 'Team', entity_label: 'Canpack 1, Canpack 2', author_email: 'systeme', author_name: 'Mise à jour du site', details: { message: 'Canpack 1 et Canpack 2 retirées de la saison 2026-2027 ; PS-08 supprimé ; Wafasalaf au repos à la J1', equipes: [...gone], matchs_supprimes: removed.map((m) => m.number ?? m.id), equipe_au_repos_j1: r1Orphans[0] } } as BaseEntity, ...(db.AuditLog ?? [])]
  return out
}

/**
 * Corrections de niveau demandées par Ardentia (nov. 2026) — la MBL en est à sa 4e saison mais le site n'a l'historique
 * que de 2025-2026 : nombre de saisons saisi à la main (Club.seasons_override), motif « correction manuelle Ardentia ».
 *  · Atelier Vert Casa (AVC) → 2 saisons = GOLD ; · CAC → 3 saisons = PLATINUM.
 */
export function applyTierCorrections2026(db: Rules6Data): Rules6Data {
  const want: Record<string, number> = { AVC: 2, CAC: 3 }
  const clubOf = (short: string) => db.Team?.find((t) => t.season_id === SEASON_2026_ID && t.short_name === short)?.club_id
  const changes = Object.entries(want).map(([short, n]) => ({ short, n, club: clubOf(short) })).filter((x) => x.club && db.Club?.find((c) => c.id === x.club)?.seasons_override !== x.n)
  if (!changes.length || !db.Club) return {}
  const now = new Date().toISOString()
  const Club = db.Club.map((c) => { const x = changes.find((y) => y.club === c.id); return x ? { ...c, seasons_override: x.n, seasons_override_reason: 'correction manuelle Ardentia', seasons_override_at: now } : c })
  const logs = changes.map((x) => ({ id: `log_tier_${x.short}_${Date.now().toString(36)}`, created_date: now, action: 'seniority_override', entity: 'Club', entity_id: x.club, entity_label: x.short, author_email: 'systeme', author_name: 'Mise à jour du site', details: { motif: 'correction manuelle Ardentia', avant: db.Club!.find((c) => c.id === x.club)?.seasons_override ?? 'calcul automatique', apres: x.n } } as BaseEntity))
  return { Club, AuditLog: [...logs, ...(db.AuditLog ?? [])] }
}

/** Nouvelle accroche (nov. 2026) : remplace l'ancienne accroche si elle n'a pas été personnalisée dans l'admin. */
export function applyTagline2026(db: Rules6Data): Rules6Data {
  const OLD_FR = ['Le premier championnat inter-entreprises au Maroc']
  const OLD_AR = ['الدوري الوطني للشركات المغربية']
  if (!db.Settings?.some((x) => OLD_FR.includes(x.tagline ?? '') || OLD_AR.includes(x.tagline_ar ?? ''))) return {}
  return { Settings: db.Settings.map((x) => ({ ...x, tagline: OLD_FR.includes(x.tagline ?? '') ? LEAGUE.tagline : x.tagline, tagline_ar: OLD_AR.includes(x.tagline_ar ?? '') ? LEAGUE.taglineAr : x.tagline_ar })) }
}

/**
 * Règlement (nov. 2026, validé par Ardentia) : joueurs obligatoirement salariés de l'entreprise (Art. 2.3) et
 * sanction d'une réserve confirmée pour joueur non salarié : défaite 3-0 (Art. 2.3 et 17.4).
 * Ajouts insérés dans le règlement en vigueur (le reste du texte, éventuellement modifié dans l'admin, est conservé).
 */
export const RULE_EMPLOYEE = 'Les joueurs doivent obligatoirement être salariés de l\'entreprise qu\'ils représentent. Ardentia peut demander un justificatif (attestation de travail ou document équivalent).'
export const RULE_RESERVE = 'Si une réserve est déposée contre une équipe qui a fait jouer un joueur non salarié de l\'entreprise et qu\'elle est confirmée par Ardentia, l\'équipe fautive perd le match sur le score de 3-0.'
export function patchRulebookEmployees(content: string): string {
  if (content.includes('obligatoirement être salariés')) return content
  const sec = (title: RegExp) => { const m = content.match(title); if (!m || m.index == null) return null; const start = m.index; const next = content.slice(start + m[0].length).search(/\n#{1,2} /); return { start, end: next < 0 ? content.length : start + m[0].length + next } }
  let out = content
  const a = sec(/^## 2\.3[^\n]*$/m)
  if (a) {
    const body = out.slice(a.start, a.end)
    const paras = body.split(/\n\n/)
    // après le 1er paragraphe de texte (index 1 : le titre est l'index 0), et la sanction à la fin de l'article
    paras.splice(2, 0, RULE_EMPLOYEE)
    const rebuilt = paras.join('\n\n').replace(/\s*$/, '') + `\n\n${RULE_RESERVE}\n`
    out = out.slice(0, a.start) + rebuilt + out.slice(a.end)
  }
  const b = (() => { const m = out.match(/^## 17\.4[^\n]*$/m); if (!m || m.index == null) return null; const next = out.slice(m.index + m[0].length).search(/\n#{1,2} /); return { start: m.index, end: next < 0 ? out.length : m.index + m[0].length + next } })()
  if (b) {
    const paras = out.slice(b.start, b.end).split(/\n\n/)
    paras.splice(2, 0, RULE_RESERVE)
    out = out.slice(0, b.start) + paras.join('\n\n') + out.slice(b.end)
  }
  return out
}
export function applyRulesEmployees2026(db: Rules6Data): Rules6Data {
  const cur = db.Rulebook?.find((r) => r.status === 'current')
  if (!cur || cur.content.includes('obligatoirement être salariés')) return {}
  const now = new Date().toISOString()
  const Rulebook = db.Rulebook!.map((r) => r.id === cur.id ? { ...r, content: patchRulebookEmployees(r.content), changes: [r.changes, 'Nov. 2026 : joueurs salariés de l’entreprise obligatoires (Art. 2.3) ; réserve confirmée pour joueur non salarié = défaite 3-0 (Art. 2.3 et 17.4).'].filter(Boolean).join('\n') } : r)
  const log = { id: `log_rules_salaries_${Date.now().toString(36)}`, created_date: now, action: 'rulebook_update', entity: 'Rulebook', entity_id: cur.id, entity_label: cur.version, author_email: 'systeme', author_name: 'Mise à jour du site', details: { articles: '2.3, 17.4', validation: 'Ardentia (14/11/2026)' } } as BaseEntity
  return { Rulebook, AuditLog: [log, ...(db.AuditLog ?? [])] }
}

/** Règlement v11 publié (affichage uniquement) : version en vigueur sur /reglement, les autres versions restent dans l'historique.
 *  Ne touche PAS au règlement appliqué par la plateforme (Season.rulebook_version et lib/reglement inchangés). */
export function applyReglementV11(db: Rules6Data): Rules6Data {
  if (!db.Rulebook || db.Rulebook.some((r) => r.version === 'v11')) return {}
  const v11 = buildRulebooks().find((b) => b.version === 'v11')!
  return { Rulebook: [v11, ...db.Rulebook.map((r) => (r.status === 'current' ? { ...r, status: 'archived' as const } : r))] }
}

/** Parebrise Express : logo clair conçu pour un fond noir → « Fond du logo : Noir » (si l'admin n'a rien choisi) */
export function applyLogoBgPbe(db: Rules6Data): Rules6Data {
  const teams = (db.Team ?? []) as unknown as { id: string; short_name?: string; name?: string; logo_bg?: string }[]
  const hit = teams.filter((t) => !t.logo_bg && (t.short_name === 'PBE' || /pare-?brise/i.test(t.name ?? '')))
  if (!hit.length) return {}
  return { Team: teams.map((t) => hit.includes(t) ? { ...t, logo_bg: 'black' } : t) } as unknown as Rules6Data
}

/**
 * Parebrise Express : nouveau logo officiel au ras (SVG fond clair + fond sombre, PNG 2000 px), même identifiant d'équipe.
 * Équipes et clubs qui utilisaient un fichier du dépôt (/logos/pbe…) passent aux nouveaux fichiers ; un logo importé à la
 * main par un admin n'est pas touché.
 */
export function applyLogoPbeV2(db: Rules6Data & { Club?: Club[] }): Rules6Data & { Club?: Club[] } {
  const o = LOGO_FILES.PBE
  const official = (u?: string) => !!u && u.startsWith('/logos/pbe')
  const out: Rules6Data & { Club?: Club[] } = {}
  const T = (db.Team ?? []).map((t) => (official(t.logo_url) || official(t.company_logo_url)) && (t.logo_url !== o.logo_url || t.logo_dark_url !== o.logo_dark_url)
    ? { ...t, logo_url: o.logo_url, company_logo_url: o.company_logo_url, logo_dark_url: o.logo_dark_url } : t)
  if (T.some((t, i) => t !== db.Team![i])) out.Team = T
  const C = (db.Club ?? []).map((c) => official(c.logo_url) && c.logo_url !== o.logo_url ? { ...c, logo_url: o.logo_url } : c)
  if (C.some((c, i) => c !== db.Club![i])) out.Club = C
  return out
}

/** Règlement v11 (affichage) : ajout du paragraphe « Intérimaires et stagiaires » à l'Art. 2.3, juste après « Statut de
 *  salarié ». Seul le texte affiché sur /reglement change. */
export const INTERIM_PARAGRAPH = "**Intérimaires et stagiaires :** les intérimaires et les stagiaires de l'entreprise peuvent également faire partie de l'équipe, sous réserve de la validation préalable d'Ardentia."
export function applyReglementV11Interim(db: Rules6Data): Rules6Data {
  const row = db.Rulebook?.find((r) => r.version === 'v11')
  if (!row?.content || row.content.includes('Intérimaires et stagiaires')) return {}
  const anchor = row.content.match(/\*\*Statut de salarié :\*\*[^\n]*\n/)
  if (!anchor) return {}
  const i = anchor.index! + anchor[0].length
  const content = `${row.content.slice(0, i)}\n${INTERIM_PARAGRAPH}\n${row.content.slice(i)}`
  return { Rulebook: db.Rulebook!.map((r) => (r === row ? { ...r, content } : r)) }
}

/** Règlement v11, conseil de discipline (validé par Ardentia le 28/12/2026) : liste de sanctions fixée avant le vote (Art. 19.4)
 *  et votes non publiés (Art. 19.6). Le reste du texte, éventuellement modifié dans l'admin, est conservé. */
export const COUNCIL_SANCTIONS_TEXT = 'Avant chaque vote, Ardentia fixe la liste des sanctions possibles : un avertissement et une ou plusieurs suspensions.'
export const COUNCIL_PRIVACY_TEXT = 'Les votes ne sont pas publiés et ne sont pas communiqués aux équipes.'
export function applyReglementV11Council(db: Rules6Data): Rules6Data {
  const row = db.Rulebook?.find((r) => r.version === 'v11')
  if (!row?.content) return {}
  const content = row.content
    .replace(/(^## 19\.4[^\n]*\n)[\s\S]*?(?=\n## 19\.5)/m, (_, h: string) => `${h}\n${COUNCIL_SANCTIONS_TEXT}\n`)
    .replace(/^## 19\.6[^\n]*\n[\s\S]*?(?=\n## 19\.7)/m, `## 19.6 Confidentialité du vote\n\n${COUNCIL_PRIVACY_TEXT}\n`)
  if (content === row.content) return {}
  const log = { id: `log_rules_conseil_${Date.now().toString(36)}`, created_date: new Date().toISOString(), action: 'rulebook_update', entity: 'Rulebook', entity_id: row.id, entity_label: 'v11', author_email: 'systeme', author_name: 'Mise à jour du site', details: { articles: '19.4, 19.6', validation: 'Ardentia (28/12/2026)' } } as BaseEntity
  return { Rulebook: db.Rulebook!.map((r) => (r === row ? { ...r, content, date: '2026-12-28', changes: [r.changes, COUNCIL_CHANGES].filter(Boolean).join('\n') } : r)), AuditLog: [log, ...(db.AuditLog ?? [])] }
}
const COUNCIL_CHANGES = 'Déc. 2026 : liste des sanctions possibles fixée par Ardentia avant chaque vote (Art. 19.4) ; votes non publiés et non communiqués aux équipes (Art. 19.6).'

const STEPS = [applyRules6v6, applyLot1, applyReglementV4, applyRenameCompetitions, applySplitSharedTeams, applyClubs, applyCaptains, applyOfficialTeams2026, applyDisciplineV8, applyReglementV9, applyRemoveSimulation2026, applyOfficialJ1, applyPlayersSeasonTeams, applyHideSeason2025, applyLogoRevisions, applyRemoveCanpack2026, applyTierCorrections2026, applyTagline2026, applyRulesEmployees2026, applyLogoBgPbe, applyReglementV11, applyLogoPbeV2, applyReglementV11Interim, applyReglementV11Council]
const VERSION_FLAG = 'data-version'

/** Enchaîne les étapes de migration ; chacune lit le résultat de la précédente. */
export function migrate(db: Rules6Data, from = 0): Rules6Data {
  let cur = { ...db }
  const changed: Rules6Data = {}
  for (const step of STEPS.slice(from)) {
    const out = step(cur)
    Object.assign(changed, out); cur = { ...cur, ...out }
  }
  return changed
}

export const MIGRATION_COUNT = STEPS.length
const MIGRATED = ['Player', 'MatchEvent', 'MatchTeamStats', 'Award', 'TeamOfWeek', 'Lineup', 'Page', 'Team', 'Settings', 'Rulebook', 'Season', 'Competition', 'Match', 'Division', 'Club', 'Suspension', 'Draw', 'CaptainTeam', 'AuditLog'] as const

/** Applique au contenu du store les migrations à partir de l'étape `from` (données du navigateur ou de Supabase). */
export function migrateStoreFrom(from: number) {
  if (from >= STEPS.length) return
  const db = Object.fromEntries(MIGRATED.map((n) => [n, store.all(n)])) as Rules6Data
  const changed = migrate(db, from)
  store.batch(() => { for (const [name, rows] of Object.entries(changed)) store.replace(name as (typeof MIGRATED)[number], rows as never) })
}

/** Applique les migrations manquantes sur les données du navigateur. */
export function migrateStoredData() {
  const legacy = store.getFlag('migrated-6v6') ? 1 : 0
  const from = Number(store.getFlag(VERSION_FLAG) ?? legacy) || legacy
  if (from >= STEPS.length) return
  migrateStoreFrom(from)
  store.setFlag(VERSION_FLAG, String(STEPS.length))
}
