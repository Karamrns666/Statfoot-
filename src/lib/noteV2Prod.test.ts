// Contrôle « note v2 » sur les VRAIES données du site en ligne (lecture publique /api/data, ou l'ancien /api/snapshot) :
// pour chaque journée jouée de la saison, équipe type et joueur de la journée calculés avec la note actuelle
// ET avec la note v1 figée → doivent être identiques ; hommes du match enregistrés listés (champ stocké, jamais recalculé).
// Lancé par la CI seulement (réseau) : PROD_CHECK=1 npx vitest run src/lib/noteV2Prod.test.ts
import { it } from 'vitest'
import fs from 'node:fs'
import { allPlayerLogs, matchRating } from './badges'
import { teamOfWeek } from './rewards'
import { ratingVersion, V2_FROM } from './ratingRules'
import type { LeagueData } from './stats'

it.skipIf(!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PROD_CHECK)('note v2 : journées passées inchangées (données en ligne)', async () => {

const B = 'https://www.ardentia-foot.com'
const part = async (p: string) => { const r = await fetch(`${B}/api/data?part=${p}`); return r.ok ? await r.json() : null }
const cur = await part('current'), hist = await part('history')
const rows = (cur ? [...cur, ...(hist ?? [])] : await (await fetch(`${B}/api/snapshot`)).json()) as { entity: string; data: Record<string, unknown> }[]
const by = (e: string) => rows.filter((r) => r.entity === e).map((r) => r.data) as never[]
const L: LeagueData = { seasons: by('Season'), competitions: by('Competition'), teams: by('Team'), players: by('Player'), matches: by('Match'), events: by('MatchEvent'), lineups: by('Lineup'), xpRules: by('XPRule'), suspensions: by('Suspension'), monthlyAwards: by('MonthlyAward'), settings: by('Settings')[0] }
const season = (L.seasons as { id: string; is_active?: boolean }[]).find((s) => s.is_active)?.id ?? 'season_2026'
const logs = allPlayerLogs(L, season)
const frozen = new Map([...logs].map(([k, ls]) => [k, ls.map((l) => ({ ...l, rating: matchRating({ ...l, shot_points: 0 }), shot_points: 0 }))]))
const lines = [`Saison ${season} — note v2 à partir du ${V2_FROM}`]
const played = L.matches.filter((m) => m.season_id === season && m.home_score != null)
lines.push(`Matchs joués : ${played.length} (v1 : ${played.filter((m) => ratingVersion(m) === 1).length}, v2 : ${played.filter((m) => ratingVersion(m) === 2).length})`)
let diff = 0
for (const c of L.competitions.filter((c) => c.season_id === season)) {
  const rounds = [...new Set(played.filter((m) => m.competition_id === c.id && m.round != null).map((m) => m.round!))].sort((a, b) => a - b)
  for (const r of rounds) {
    const a = teamOfWeek(L, season, r, { competitionId: c.id, logs }), b = teamOfWeek(L, season, r, { competitionId: c.id, logs: frozen })
    const same = JSON.stringify(a.slots.map((s) => [s.player_id, s.rating])) === JSON.stringify(b.slots.map((s) => [s.player_id, s.rating])) && a.player_of_round?.player_id === b.player_of_round?.player_id
    if (!same) diff++
    lines.push(`${c.name} J${r} : équipe type ${same ? 'IDENTIQUE' : 'DIFFÉRENTE'} · joueur de la journée ${a.player_of_round?.player_id ?? '—'} (note ${a.player_of_round?.rating ?? '—'})`)
  }
}
for (const m of played) lines.push(`HdM ${m.number ?? m.id} : ${m.motm_player_id ?? '—'} (enregistré)`)
// première note v2 (quand un match récent existe)
const firstV2 = [...logs.values()].flat().filter((l) => l.rating_version === 2 && !l.keeper).sort((x, y) => (x.match.date ?? '').localeCompare(y.match.date ?? ''))[0]
if (firstV2) lines.push(`Exemple v2 : match ${firstV2.match.number ?? firstV2.match.id}, équipe ${firstV2.team_id} · ${firstV2.goals} but(s) · tirs ${firstV2.shots ? `${firstV2.shots.shots} (${firstV2.shots.on_target} cadrés)` : 'non saisis'} → +${firstV2.shot_points} → note ${firstV2.rating} (v1 : ${matchRating({ ...firstV2, shot_points: 0 })})`)
lines.push(diff ? `${diff} JOURNÉE(S) DIFFÉRENTE(S)` : 'AUCUNE DIFFÉRENCE sur les journées passées')
fs.writeFileSync('note-v2-check.txt', lines.join('\n') + '\n')
}, 60_000)
