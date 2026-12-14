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
import { computePlayerXP, isPlayed, teamRankBefore, xpConfig, xpScaleOf, XP_DEFAULTS, XP_KEYS, XP_LABELS, XP_V2_DEFAULTS, XP_V2_KEYS, MULTIPLIER_KEYS } from '@/lib/stats'
import { fmtDate, playerName } from '@/lib/format'
import type { XPKey } from '@/types/entities'

const GROUPS: { title: string; keys: XPKey[] }[] = [
  { title: 'Actions offensives', keys: ['goal', 'assist'] },
  { title: 'Résultat', keys: ['win', 'loss'] },
  { title: 'Discipline', keys: ['yellow', 'double_yellow_total', 'red_direct', 'per_suspension_match'] },
  { title: 'Gardien', keys: ['clean_sheet_gk', 'importance_league_phase', 'importance_gold', 'importance_silver', 'importance_knockout', 'save', 'penalty_saved', 'shootout_saved', 'goal_conceded_gk'] },
  { title: 'Homme du match', keys: ['motm'] },
  { title: 'Bonus mensuels & trophées', keys: ['player_of_month', 'team_of_month', 'goal_of_month', 'min_matches_awards'] },
]

// multiplicateur selon le rang de l'adversaire : v1 figé (pré-saison), v2 modifiable (MASTER / CHALLENGER)
const V1_MULT: XPKey[] = ['mult_top3', 'mult_4_6', 'mult_7plus']
const V1_MULT_LABEL: Partial<Record<XPKey, string>> = { mult_top3: 'Adversaire classé 1er–3e', mult_4_6: 'Adversaire classé 4e–6e', mult_7plus: 'Adversaire classé 7e et +' }
const V2_MULT_LABEL: Partial<Record<XPKey, string>> = { mult_top3: 'Adversaire classé 1er–3e', mult_4_6: 'Adversaire classé 4e–6e', mult_7_8: 'Adversaire classé 7e–8e', mult_9plus: 'Adversaire classé 9e et + (MASTER : 9e–11e ; CHALLENGER : 9e–10e)' }
const MULT_KEYS = new Set<XPKey>(['mult_top3', 'mult_4_6', 'mult_7plus', ...XP_V2_KEYS])
const EDIT_KEYS = XP_KEYS.filter((k) => !MULT_KEYS.has(k))

export default function XPRules() {
  const { db, league } = useData()
  const { seasonId } = useAdminScope()
  const season = db.Season.find((s) => s.id === seasonId)
  const cfg = xpConfig(db.XPRule, seasonId)
  const cfg2 = xpConfig(db.XPRule, seasonId, 'v2')
  const init = () => ({ ...Object.fromEntries(EDIT_KEYS.map((k) => [k, String(cfg[k])])), ...Object.fromEntries(XP_V2_KEYS.map((k) => [`v2.${k}`, String(cfg2[k])])) })
  const [vals, setVals] = useState<Record<string, string>>(init)
  const [seasonSeen, setSeasonSeen] = useState(seasonId)
  if (seasonSeen !== seasonId) { setSeasonSeen(seasonId); setVals(init()) }
  const save = async () => {
    for (const k of [...EDIT_KEYS, ...XP_V2_KEYS.map((k) => `v2.${k}`)]) if (Number.isNaN(Number(vals[k]))) { toast.error(`Valeur invalide : ${XP_LABELS[k.replace('v2.', '') as XPKey]}`); return }
    for (const k of EDIT_KEYS) {
      const value = Number(vals[k])
      const row = db.XPRule.find((r) => r.season_id === seasonId && r.key === k && r.scale !== 'v2')
      if (row) { if (row.value !== value) await base44.entities.XPRule.update(row.id, { value }) }
      else await base44.entities.XPRule.create({ season_id: seasonId, key: k, value })
    }
    // multiplicateur v2 (MASTER / CHALLENGER) : lignes à part, le v1 de la pré-saison ne bouge jamais
    for (const k of XP_V2_KEYS) {
      const value = Number(vals[`v2.${k}`])
      const row = db.XPRule.find((r) => r.season_id === seasonId && r.key === k && r.scale === 'v2')
      if (row) { if (row.value !== value) await base44.entities.XPRule.update(row.id, { value }) }
      else if (value !== cfg2[k]) await base44.entities.XPRule.create({ season_id: seasonId, key: k, value, scale: 'v2' })
    }
    toast.success('Barème enregistré — XP recalculé partout')
  }
  const recalc = async () => {
    // L'XP est toujours recalculé depuis les événements ; ici on refige le rang des adversaires (multiplicateur) des matchs
    // validés de MASTER / CHALLENGER (barème v2). Les matchs de pré-saison (v1) ne sont jamais touchés.
    const ms = db.Match.filter((m) => m.season_id === seasonId && isPlayed(m) && xpScaleOf(m, db.Competition) === 'v2')
    const cache = new Map()
    const unfrozen = { ...league, matches: league.matches.map((m) => ({ ...m, validated: false })) }
    let n = 0
    for (const m of ms.sort((a, b) => (a.round ?? 0) - (b.round ?? 0))) {
      const snap = { home_rank: teamRankBefore(unfrozen, m, m.home_team_id, cache), away_rank: teamRankBefore(unfrozen, m, m.away_team_id, cache) }
      if (JSON.stringify(snap) !== JSON.stringify(m.opponent_rank_snapshot) || m.xp_scale !== 'v2') { await base44.entities.Match.update(m.id, { opponent_rank_snapshot: snap, xp_scale: 'v2' }); n++ }
    }
    const total = [...computePlayerXP(league, { seasonId }).values()].reduce((a, s) => a + s.xp, 0)
    toast.success(`MASTER / CHALLENGER recalculés : ${ms.length} matchs, ${n} classement(s) adversaire mis à jour, ${total.toLocaleString('fr-FR')} XP au total`)
  }
  return (
    <AdminPage title="Règles XP" subtitle={`Barème, suspensions et bonus mensuels · ${season?.name ?? ''}`}
      actions={<>
        <Button variant="outline" onClick={recalc}><RefreshCw />Recalculer MASTER / CHALLENGER</Button>
        <Button variant="outline" onClick={() => setVals({ ...Object.fromEntries(EDIT_KEYS.map((k) => [k, String(XP_DEFAULTS[k])])), ...Object.fromEntries(XP_V2_KEYS.map((k) => [`v2.${k}`, String(XP_V2_DEFAULTS[k])])) })}><RotateCcw />Valeurs par défaut</Button>
        <Button onClick={save}><Save />Enregistrer le barème</Button>
      </>}>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-neon/30">
          <CardHeader><CardTitle>Multiplicateur adversaire — MASTER / CHALLENGER</CardTitle><CardDescription>Barème v2 : buts et passes décisives, selon le rang de l’adversaire dans sa compétition avant la journée (en J1 : ordre de la répartition).</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {XP_V2_KEYS.map((k) => (
              <div key={k} className="flex items-center gap-3">
                <label htmlFor={`xp2-${k}`} className="flex-1 text-sm">{V2_MULT_LABEL[k]}</label>
                <div className="relative w-28"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">×</span>
                  <Input id={`xp2-${k}`} type="number" step="any" value={vals[`v2.${k}`]} onChange={(e) => setVals({ ...vals, [`v2.${k}`]: e.target.value })} className="h-9 text-right num text-base" /></div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Multiplicateur adversaire — pré-saison</CardTitle><CardDescription>Barème v1, figé : il reste appliqué aux matchs de pré-saison, même rouverts ou corrigés.</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {V1_MULT.map((k) => (
              <div key={k} className="flex items-center gap-3">
                <label htmlFor={`xp1-${k}`} className="flex-1 text-sm text-muted-foreground">{V1_MULT_LABEL[k]}</label>
                <div className="relative w-28"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">×</span>
                  <Input id={`xp1-${k}`} type="number" value={String(cfg[k])} disabled readOnly className="h-9 text-right num text-base" /></div>
              </div>
            ))}
          </CardContent>
        </Card>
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
