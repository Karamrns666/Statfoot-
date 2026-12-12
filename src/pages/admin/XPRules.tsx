import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, RotateCcw, Save, Gavel, CalendarHeart } from 'lucide-react'
import { base44 } from '@/api/base44Client'
import { useData, useLookup } from '@/hooks/useData'
import { useAdminScope } from '@/hooks/useAdminScope'
import { useAuth } from '@/hooks/useAuth'
import { AdminPage } from '@/components/admin/AdminLayout'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { toast } from '@/components/ui/toast'
import { computePlayerXP, isPlayed, teamRankBefore, xpConfig, XP_DEFAULTS, XP_KEYS, XP_LABELS, MULTIPLIER_KEYS } from '@/lib/stats'
import { fmtDate, playerName } from '@/lib/format'
import type { XPKey } from '@/types/entities'

const GROUPS: { title: string; keys: XPKey[] }[] = [
  { title: 'Actions offensives', keys: ['goal', 'assist', 'mult_top3', 'mult_4_6', 'mult_7plus'] },
  { title: 'Résultat', keys: ['win', 'loss'] },
  { title: 'Discipline', keys: ['yellow', 'double_yellow_total', 'red_direct', 'per_suspension_match'] },
  { title: 'Gardien', keys: ['clean_sheet_gk', 'importance_league_phase', 'importance_gold', 'importance_silver', 'importance_knockout', 'save', 'penalty_saved', 'shootout_saved', 'goal_conceded_gk'] },
  { title: 'Homme du match', keys: ['motm'] },
  { title: 'Bonus mensuels & trophées', keys: ['player_of_month', 'team_of_month', 'goal_of_month', 'min_matches_awards'] },
]

export default function XPRules() {
  const { db, league } = useData()
  const { seasonId } = useAdminScope()
  const season = db.Season.find((s) => s.id === seasonId)
  const cfg = xpConfig(db.XPRule, seasonId)
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(XP_KEYS.map((k) => [k, String(cfg[k])])))
  const [seasonSeen, setSeasonSeen] = useState(seasonId)
  if (seasonSeen !== seasonId) { setSeasonSeen(seasonId); setVals(Object.fromEntries(XP_KEYS.map((k) => [k, String(cfg[k])]))) }
  const save = async () => {
    for (const k of XP_KEYS) {
      const value = Number(vals[k])
      if (Number.isNaN(value)) { toast.error(`Valeur invalide : ${XP_LABELS[k]}`); return }
      const row = db.XPRule.find((r) => r.season_id === seasonId && r.key === k)
      if (row) { if (row.value !== value) await base44.entities.XPRule.update(row.id, { value }) }
      else await base44.entities.XPRule.create({ season_id: seasonId, key: k, value })
    }
    toast.success('Barème enregistré — XP recalculé partout')
  }
  const recalc = async () => {
    // L'XP est toujours recalculé depuis les événements ; ici on refige le rang des adversaires (multiplicateur) des matchs validés.
    const ms = db.Match.filter((m) => m.season_id === seasonId && isPlayed(m))
    const cache = new Map()
    const unfrozen = { ...league, matches: league.matches.map((m) => ({ ...m, validated: false })) }
    let n = 0
    for (const m of ms.sort((a, b) => (a.round ?? 0) - (b.round ?? 0))) {
      const snap = { home_rank: teamRankBefore(unfrozen, m, m.home_team_id, cache), away_rank: teamRankBefore(unfrozen, m, m.away_team_id, cache) }
      if (JSON.stringify(snap) !== JSON.stringify(m.opponent_rank_snapshot)) { await base44.entities.Match.update(m.id, { opponent_rank_snapshot: snap }); n++ }
    }
    const total = [...computePlayerXP(league, { seasonId }).values()].reduce((a, s) => a + s.xp, 0)
    toast.success(`Saison recalculée : ${ms.length} matchs, ${n} classement(s) adversaire mis à jour, ${total.toLocaleString('fr-FR')} XP au total`)
  }
  return (
    <AdminPage title="Règles XP" subtitle={`Barème, suspensions et bonus mensuels · ${season?.name ?? ''}`}
      actions={<>
        <Button variant="outline" onClick={recalc}><RefreshCw />Recalculer toute la saison</Button>
        <Button variant="outline" onClick={() => setVals(Object.fromEntries(XP_KEYS.map((k) => [k, String(XP_DEFAULTS[k])])))}><RotateCcw />Valeurs par défaut</Button>
        <Button onClick={save}><Save />Enregistrer le barème</Button>
      </>}>
      <div className="grid gap-4 lg:grid-cols-2">
        {GROUPS.map((g) => (
          <Card key={g.title}>
            <CardHeader><CardTitle>{g.title}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {g.keys.map((k) => (
                <div key={k} className="flex items-center gap-3">
                  <label htmlFor={`xp-${k}`} className="flex-1 text-sm">{XP_LABELS[k]}{k.startsWith('importance') && <Badge variant="warning" className="ml-2">à confirmer</Badge>}</label>
                  <div className="relative w-28">
                    {MULTIPLIER_KEYS.includes(k) && k !== 'min_matches_awards' && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">×</span>}
                    <Input id={`xp-${k}`} type="number" step="any" value={vals[k]} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} className={`h-9 text-right num text-base ${Number(vals[k]) < 0 ? 'text-sky-400' : Number(vals[k]) > 0 && !MULTIPLIER_KEYS.includes(k) ? 'text-neon' : ''}`} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="mt-4"><CardContent className="pt-4 text-xs text-muted-foreground">
        <b className="text-white">Ordre d'application :</b> but et passe = valeur × multiplicateur selon le rang de l'adversaire avant la journée (rang figé à la clôture du match ; ×1 en J1 de phase de ligue ; ordre d'entrée en début de cup) · clean sheet = valeur × importance du match · autres actions = valeur · arrondi à l'entier sur chaque ligne. Un match gagné aux tirs au but compte comme un nul.
      </CardContent></Card>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <SuspensionsSection seasonId={seasonId} perMatch={cfg.per_suspension_match} />
        <MonthlySection seasonId={seasonId} />
      </div>
    </AdminPage>
  )
}

function SuspensionsSection({ seasonId, perMatch }: { seasonId: string; perMatch: number }) {
  const { db } = useData()
  const L = useLookup()
  const { user } = useAuth()
  const exclusions = useMemo(() => db.MatchEvent.filter((e) => (e.type === 'red_card' || e.type === 'second_yellow') && db.Match.some((m) => m.id === e.match_id && m.season_id === seasonId)), [db.MatchEvent, db.Match, seasonId])
  const [vals, setVals] = useState<Record<string, string>>({})
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Gavel className="size-5 text-red-400" />Suspensions</CardTitle><CardDescription>Joueurs exclus · {perMatch} XP par match de suspension</CardDescription></CardHeader>
      <CardContent className="space-y-2">
        {exclusions.map((e) => {
          const m = db.Match.find((x) => x.id === e.match_id)!
          const s = db.Suspension.find((x) => x.origin_event_id === e.id)
          const v = vals[e.id] ?? String(s?.matches ?? 1)
          return (
            <div key={e.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-sm">
              <span className="flex-1"><b>{playerName(L.player.get(e.player_id ?? ''))}</b> <span className="text-muted-foreground">· {fmtDate(m.date, 'd MMM')} · {e.type === 'second_yellow' ? '2 jaunes' : 'rouge direct'} · {L.team.get(m.home_team_id)?.short_name}-{L.team.get(m.away_team_id)?.short_name}</span></span>
              <Input type="number" min={0} className="h-8 w-16 text-right" value={v} onChange={(x) => setVals({ ...vals, [e.id]: x.target.value })} aria-label="Nombre de matchs" />
              <span className="text-xs text-muted-foreground">match(s)</span>
              <Button size="sm" className="h-8" onClick={async () => {
                const matches = Math.max(0, +v)
                if (s) await base44.entities.Suspension.update(s.id, { matches })
                else await base44.entities.Suspension.create({ season_id: seasonId, player_id: e.player_id!, origin_match_id: m.id, origin_event_id: e.id, date: m.date?.slice(0, 10), matches, created_by: user?.email })
                toast.success(`Suspension enregistrée (${matches * perMatch} XP)`)
              }}>Enregistrer</Button>
            </div>
          )
        })}
        {!exclusions.length && <p className="text-sm text-muted-foreground">Aucun joueur exclu cette saison.</p>}
      </CardContent>
    </Card>
  )
}

function MonthlySection({ seasonId }: { seasonId: string }) {
  void seasonId
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><CalendarHeart className="size-5 text-neon" />Bonus mensuels</CardTitle><CardDescription>But du mois, joueur du mois, équipe du mois — séparés pour MASTER et CHALLENGER</CardDescription></CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p className="text-muted-foreground">Les désignations se font désormais dans la page dédiée (liste de tous les buts du mois, propositions automatiques, vote du public). Les XP des règles ci-dessus s’appliquent à chaque récompense validée.</p>
        <Button asChild size="sm"><Link to="/admin/recompenses-du-mois">Ouvrir les récompenses du mois</Link></Button>
      </CardContent>
    </Card>
  )
}
