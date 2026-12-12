// ============================================================================
//  CHAMPIONNATS MASTER / CHALLENGER — aller simple (fonctions PURES, testées)
//   • Méthode du cercle (tables de Berger) : chaque équipe rencontre toutes les autres exactement UNE fois.
//   • Nombre impair d'équipes : une équipe au repos à CHAQUE journée, chacune une seule fois
//     (MASTER, 11 équipes : 11 journées de 5 matchs, 10 matchs par équipe, 55 matchs).
//   • Nombre pair : aucune équipe au repos (CHALLENGER, 10 équipes : 9 journées de 5 matchs, 45 matchs).
//   • Domicile / extérieur : alternance de Berger, puis rééquilibrage exact (écart domicile − extérieur ≤ 1 par équipe).
//   • Ordre des équipes dans la table tiré au sort avec une graine enregistrée (rejouable à l'identique).
//   • Journées numérotées J1… dans LEUR compétition, indépendamment de la pré-saison et de l'autre championnat.
// ============================================================================
import { balanceHomeAway, seededRng } from './draw'
import type { Competition, Match } from '@/types/entities'

export interface ChampFixture { round: number; home: string; away: string }
export interface ChampRound { round: number; rest?: string; fixtures: ChampFixture[] }
export interface ChampPlan { teams: string[]; seed: number; rounds: ChampRound[] }

/** Format attendu : journées, matchs par journée, matchs par équipe, total */
export function championshipFormat(teams: number) {
  const odd = teams % 2 === 1
  const rounds = odd ? teams : teams - 1
  return { teams, rounds, perRound: Math.floor(teams / 2), perTeam: teams - 1, total: (teams * (teams - 1)) / 2, resting: odd }
}

/** Calendrier aller simple. `teamIds` dans l'ordre de la répartition ; la graine fixe le tirage de la table. */
export function singleRoundRobin(teamIds: string[], seed: number): ChampPlan {
  if (teamIds.length < 2) throw new Error('Il faut au moins 2 équipes.')
  if (new Set(teamIds).size !== teamIds.length) throw new Error('Une équipe figure deux fois dans la liste.')
  const rng = seededRng(seed)
  const order = [...teamIds]
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
  const BYE = '__repos__'
  const list = order.length % 2 ? [...order, BYE] : order
  const n = list.length
  const rounds: ChampRound[] = []
  // cercle : list[n-1] fixe, les autres tournent
  let ring = list.slice(0, n - 1)
  const fixed = list[n - 1]
  for (let r = 0; r < n - 1; r++) {
    const fixtures: ChampFixture[] = []
    let rest: string | undefined
    // match de l'équipe fixe : domicile une journée sur deux
    const a = ring[0]
    if (a === BYE || fixed === BYE) rest = a === BYE ? fixed : a
    else fixtures.push(r % 2 === 0 ? { round: r + 1, home: a, away: fixed } : { round: r + 1, home: fixed, away: a })
    for (let i = 1; i < n / 2; i++) {
      const x = ring[i], y = ring[n - 1 - i]
      if (x === BYE || y === BYE) { rest = x === BYE ? y : x; continue }
      fixtures.push(i % 2 === 1 ? { round: r + 1, home: y, away: x } : { round: r + 1, home: x, away: y })
    }
    rounds.push({ round: r + 1, rest, fixtures })
    ring = [ring[ring.length - 1], ...ring.slice(0, -1)]
  }
  // rééquilibrage exact domicile / extérieur (au plus 1 d'écart par équipe)
  const flat = rounds.flatMap((r) => r.fixtures.map((f) => ({ round: f.round, home_team_id: f.home, away_team_id: f.away })))
  balanceHomeAway(flat)
  let k = 0
  for (const r of rounds) for (const f of r.fixtures) { f.home = flat[k].home_team_id; f.away = flat[k].away_team_id; k++ }
  return { teams: order, seed, rounds }
}

/** Contrôles : chaque paire exactement une fois, nombre de matchs par équipe, une équipe au repos par journée (impair). */
export function checkPlan(plan: ChampPlan, teamIds: string[]): string[] {
  const errs: string[] = []
  const f = championshipFormat(teamIds.length)
  const pairs = new Map<string, number>()
  const games = new Map(teamIds.map((t) => [t, 0]))
  const home = new Map(teamIds.map((t) => [t, 0]))
  const rests = new Map(teamIds.map((t) => [t, 0]))
  if (plan.rounds.length !== f.rounds) errs.push(`${plan.rounds.length} journées au lieu de ${f.rounds}.`)
  for (const r of plan.rounds) {
    const seen = new Set<string>()
    if (r.fixtures.length !== f.perRound) errs.push(`J${r.round} : ${r.fixtures.length} matchs au lieu de ${f.perRound}.`)
    for (const x of r.fixtures) {
      for (const t of [x.home, x.away]) { if (seen.has(t)) errs.push(`J${r.round} : une équipe joue deux fois.`); seen.add(t); games.set(t, (games.get(t) ?? 0) + 1) }
      home.set(x.home, (home.get(x.home) ?? 0) + 1)
      const k = x.home < x.away ? `${x.home}|${x.away}` : `${x.away}|${x.home}`
      pairs.set(k, (pairs.get(k) ?? 0) + 1)
    }
    if (f.resting) {
      const idle = teamIds.filter((t) => !seen.has(t))
      if (idle.length !== 1 || idle[0] !== r.rest) errs.push(`J${r.round} : il faut exactement une équipe au repos.`)
      for (const t of idle) rests.set(t, (rests.get(t) ?? 0) + 1)
    } else if (seen.size !== teamIds.length) errs.push(`J${r.round} : une équipe ne joue pas.`)
  }
  for (let i = 0; i < teamIds.length; i++) for (let j = i + 1; j < teamIds.length; j++) {
    const a = teamIds[i], b = teamIds[j], n = pairs.get(a < b ? `${a}|${b}` : `${b}|${a}`) ?? 0
    if (n !== 1) errs.push(`Deux équipes se rencontrent ${n} fois.`)
  }
  for (const t of teamIds) {
    if (games.get(t) !== f.perTeam) errs.push(`Une équipe joue ${games.get(t)} matchs au lieu de ${f.perTeam}.`)
    const h = home.get(t) ?? 0, away = (games.get(t) ?? 0) - h
    if (Math.abs(h - away) > 1) errs.push(`Domicile / extérieur déséquilibré (${h} / ${away}).`)
    if (f.resting && rests.get(t) !== 1) errs.push(`Une équipe est au repos ${rests.get(t)} fois.`)
  }
  return [...new Set(errs)]
}

/** Matrice « qui joue contre qui » : journée de chaque rencontre (null = jamais) */
export function pairMatrix(plan: ChampPlan, teamIds: string[]): (number | null)[][] {
  const at = new Map<string, number>()
  for (const r of plan.rounds) for (const f of r.fixtures) { at.set(`${f.home}|${f.away}`, r.round); at.set(`${f.away}|${f.home}`, r.round) }
  return teamIds.map((a) => teamIds.map((b) => (a === b ? null : at.get(`${a}|${b}`) ?? null)))
}

/** Plus longue série domicile ou extérieur consécutive (indicateur d'alternance) */
export function longestStreak(plan: ChampPlan, team: string) {
  let best = 0, cur = 0, last: 'H' | 'A' | null = null
  for (const r of plan.rounds) {
    const f = r.fixtures.find((x) => x.home === team || x.away === team)
    if (!f) continue
    const s = f.home === team ? 'H' : 'A'
    cur = s === last ? cur + 1 : 1; last = s; best = Math.max(best, cur)
  }
  return best
}

export const addDaysIso = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
/** Préfixe des numéros officiels : MA-01… (MASTER), CH-01… (CHALLENGER) */
export const numberPrefix = (phase?: string) => (phase === 'gold' ? 'MA' : phase === 'silver' ? 'CH' : 'CM')

/** Matchs à créer (brouillon : non publiés, « Horaire à définir », semaine prévue de la journée) */
export function championshipMatches(plan: ChampPlan, comp: Pick<Competition, 'id' | 'season_id' | 'phase' | 'half_duration_min'>, start: string, offsetWeeks = 0): Omit<Match, 'id'>[] {
  const pre = numberPrefix(comp.phase)
  let n = 0
  return plan.rounds.flatMap((r) => r.fixtures.map((f) => ({
    season_id: comp.season_id, competition_id: comp.id, round: r.round, stage: 'league' as const,
    number: `${pre}-${String(++n).padStart(2, '0')}`,
    home_team_id: f.home, away_team_id: f.away, status: 'scheduled' as const, published: false, date: undefined, pitch: undefined,
    planned_date: addDaysIso(start, (r.round - 1 + offsetWeeks) * 7), half_duration_min: comp.half_duration_min ?? 15,
  })))
}

/** Équipe au repos d'une journée d'un championnat (nombre impair d'équipes) — d'après les matchs existants */
export function restingTeam(comp: Pick<Competition, 'id' | 'team_ids'>, matches: Pick<Match, 'competition_id' | 'round' | 'home_team_id' | 'away_team_id' | 'status'>[], round: number): string | undefined {
  const teams = comp.team_ids ?? []
  if (teams.length % 2 === 0) return undefined
  const ms = matches.filter((m) => m.competition_id === comp.id && m.round === round && m.status !== 'cancelled')
  if (!ms.length) return undefined
  const playing = new Set(ms.flatMap((m) => [m.home_team_id, m.away_team_id]))
  const idle = teams.filter((t) => !playing.has(t))
  return idle.length === 1 ? idle[0] : undefined
}
