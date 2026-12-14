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
import { computePlayerXP, isPlayed, teamRankBefore, xpConfig, xpScaleOf, XP_DEFAULTS, XP_V2_DEFAULTS, XP_LABELS, XP_LABELS_V1, MULTIPLIER_KEYS } from '@/lib/stats'
import { fmtDate, playerName } from '@/lib/format'
import type { XPKey } from '@/types/entities'

// Barème v2 (MASTER, CHALLENGER et suivantes) : modifiable. Barème v1 (pré-saison, saisons passées) : figé, affiché pour mémoire.
const GROUPS_V2: { title: string; keys: XPKey[] }[] = [
  { title: 'Actions offensives', keys: ['goal', 'assist', 'mult_top3', 'mult_4_6', 'mult_7_8', 'mult_9plus'] },
  { title: 'Résultat', keys: ['win', 'loss'] },
  { title: 'Discipline', keys: ['yellow', 'double_yellow_total', 'red_direct', 'per_suspension_match'] },
  { title: 'Gardien', keys: ['gk_save_rate', 'clean_sheet_gk', 'importance_league_phase', 'importance_gold', 'importance_silver', 'importance_knockout', 'penalty_saved', 'shootout_saved', 'gk_min_matches_glove'] },
  { title: 'Homme du match', keys: ['motm'] },
  { title: 'Bonus mensuels & trophées', keys: ['player_of_month', 'team_of_month', 'goal_of_month', 'min_matches_awards'] },
]
const GROUPS_V1: { title: string; keys: XPKey[] }[] = [
  { title: 'Actions offensives', keys: ['goal', 'assist', 'mult_top3', 'mult_4_6', 'mult_7plus'] },
  { title: 'Résultat', keys: ['win', 'loss'] },
  { title: 'Discipline', keys: ['yellow', 'double_yellow_total', 'red_direct', 'per_suspension_match'] },
  { title: 'Gardien', keys: ['clean_sheet_gk', 'importance_league_phase', 'importance_gold', 'importance_silver', 'importance_knockout', 'save', 'penalty_saved', 'shootout_saved', 'goal_conceded_gk'] },
  { title: 'Homme du match', keys: ['motm'] },
  { title: 'Bonus mensuels & trophées', keys: ['player_of_month', 'team_of_month', 'goal_of_month', 'min_matches_awards'] },
]
const V2_KEYS = [...new Set(GROUPS_V2.flatMap((g) => g.keys))]
const NOTE: Partial<Record<XPKey, string>> = {
  gk_save_rate: 'arrêts ÷ (arrêts + buts encaissés) × cette base × multiplicateur adversaire × importance ; remplace « arrêt » et « but encaissé »',
  mult_9plus: 'en MASTER : 9e à 11e ; en CHALLENGER : 9e à 10e',
  gk_min_matches_glove: 'les gardiens sous ce minimum sont listés à part, sous le classement',
}

export default function XPRules() {
  const { db, league } = useData()
  const { seasonId } = useAdminScope()
  const season = db.Season.find((s) => s.id === seasonId)
  const cfg = xpConfig(db.XPRule, seasonId, 'v2')
  const cfg1 = xpConfig(db.XPRule, seasonId)
  const init = () => Object.fromEntries(V2_KEYS.map((k) => [k, String(cfg[k])]))
  const [vals, setVals] = useState<Record<string, string>>(init)
  const [seasonSeen, setSeasonSeen] = useState(seasonId)
  if (seasonSeen !== seasonId) { setSeasonSeen(seasonId); setVals(init()) }
  const save = async () => {
    for (const k of V2_KEYS) {
      const value = Number(vals[k])
      if (Number.isNaN(value)) { toast.error(`Valeur invalide : ${XP_LABELS[k]}`); return }
    }
    // seules les lignes du barème v2 sont écrites : la pré-saison (v1) ne bouge jamais
    let n = 0
    for (const k of V2_KEYS) {
      const value = Number(vals[k])
      const row = db.XPRule.find((r) => r.season_id === seasonId && r.key === k && r.scale === 'v2')
      if (row) { if (row.value !== value) { await base44.entities.XPRule.update(row.id, { value }); n++ } }
      else if (value !== cfg[k]) { await base44.entities.XPRule.create({ season_id: seasonId, key: k, value, scale: 'v2' }); n++ }
    }
    toast.success(n ? `Barème v2 enregistré (${n} valeur(s)) — XP de MASTER / CHALLENGER recalculés partout` : 'Aucun changement')
  }
  const recalc = async () => {
    // L'XP est toujours recalculé depuis les événements ; ici on refige le rang des adversaires (multiplicateur) des matchs
    // validés du barème v2 (MASTER / CHALLENGER). Les matchs de pré-saison (v1) ne sont jamais touchés.
    const ms = db.Match.filter((m) => m.season_id === seasonId && isPlayed(m) && xpScaleOf(m, db.Competition) === 'v2')
    const cache = new Map()
    const unfrozen = { ...league, matches: league.matches.map((m) => ({ ...m, validated: false })) }
    let n = 0
    for (const m of ms.sort((a, b) => (a.round ?? 0) - (b.round ?? 0))) {
      const snap = { home_rank: teamRankBefore(unfrozen, m, m.home_team_id, cache), away_rank: teamRankBefore(unfrozen, m, m.away_team_id, cache) }
      if (JSON.stringify(snap) !== JSON.stringify(m.opponent_rank_snapshot) || m.xp_scale !== 'v2') { await base44.entities.Match.update(m.id, { opponent_rank_snapshot: snap, xp_scale: 'v2' }); n++ }
    }
    const total = [...computePlayerXP(league, { seasonId }).values()].reduce((a, s) => a + s.xp, 0)
    toast.success(`MASTER / CHALLENGER recalculés : ${ms.length} matchs, ${n} mis à jour, ${total.toLocaleString('fr-FR')} XP au total sur la saison`)
  }
  const field = (k: XPKey, value: string, onChange?: (v: string) => void, label = XP_LABELS[k]) => (
    <div key={k} className="flex items-center gap-3">
      <label htmlFor={onChange ? `xp-${k}` : `xp1-${k}`} className="flex-1 text-sm">{label}{k.startsWith('importance') && onChange && <Badge variant="warning" className="ml-2">à confirmer</Badge>}{onChange && NOTE[k] && <span className="block text-xs text-muted-foreground">{NOTE[k]}</span>}</label>
      <div className="relative w-28">
        {MULTIPLIER_KEYS.includes(k) && k !== 'min_matches_awards' && k !== 'gk_min_matches_glove' && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">×</span>}
        <Input id={onChange ? `xp-${k}` : `xp1-${k}`} type="number" step="any" value={value} disabled={!onChange} readOnly={!onChange} onChange={(e) => onChange?.(e.target.value)} className={`h-9 text-right num text-base ${Number(value) < 0 ? 'text-sky-400' : Number(value) > 0 && !MULTIPLIER_KEYS.includes(k) ? 'text-neon' : ''}`} />
      </div>
    </div>
  )
  return (
    <AdminPage title="Règles XP" subtitle={`Barème, suspensions et bonus mensuels · ${season?.name ?? ''}`}
      actions={<>
        <Button variant="outline" onClick={recalc}><RefreshCw />Recalculer MASTER / CHALLENGER</Button>
        <Button variant="outline" onClick={() => setVals(Object.fromEntries(V2_KEYS.map((k) => [k, String({ ...XP_DEFAULTS, ...XP_V2_DEFAULTS }[k])])))}><RotateCcw />Valeurs par défaut</Button>
        <Button onClick={save}><Save />Enregistrer le barème v2</Button>
      </>}>
      <Card className="mb-4 border-neon/30"><CardContent className="pt-4 text-sm">
        <b>Barème v2</b> : MASTER, CHALLENGER et compétitions suivantes (modifiable ci-dessous). <b>Barème v1</b> : pré-saison et saisons passées, <b>figé</b> (affiché plus bas pour mémoire). Le cumul d’un joueur = XP de pré-saison (v1) + XP de MASTER ou CHALLENGER (v2).
      </CardContent></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {GROUPS_V2.map((g) => (
          <Card key={g.title}>
            <CardHeader><CardTitle>{g.title}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {g.keys.map((k) => field(k, vals[k], (v) => setVals({ ...vals, [k]: v })))}
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="mt-4"><CardContent className="pt-4 text-xs text-muted-foreground">
        <b className="text-white">Ordre d'application (v2) :</b> but et passe = valeur × multiplicateur selon le rang de l'adversaire dans sa compétition avant la journée (rang figé à la clôture du match ; en J1, ordre de la répartition) · gardien = taux d’arrêt du match × base × multiplicateur adversaire × importance (aucun tir cadré subi : 0) · clean sheet = valeur × importance du match · autres actions = valeur · arrondi à l'entier sur chaque ligne. Un match gagné aux tirs au but compte comme un nul.
      </CardContent></Card>
      <details className="mt-4 rounded-xl border border-white/10 p-3">
        <summary className="cursor-pointer text-sm font-semibold">Barème v1 — pré-saison (figé, non modifiable)</summary>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          {GROUPS_V1.map((g) => (
            <Card key={g.title}>
              <CardHeader><CardTitle className="text-base">{g.title}</CardTitle></CardHeader>
              <CardContent className="space-y-2">{g.keys.map((k) => field(k, String(cfg1[k]), undefined, XP_LABELS_V1[k] ?? XP_LABELS[k]))}</CardContent>
            </Card>
          ))}
        </div>
      </details>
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
