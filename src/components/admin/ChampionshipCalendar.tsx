// Admin → Tirage & divisions : calendriers des championnats MASTER et CHALLENGER en aller simple.
//  · Équipes prises AUTOMATIQUEMENT dans la répartition de chaque compétition (jamais cochées à la main).
//  · Aperçu complet (journées, équipe au repos, matrice « qui joue contre qui », contrôles) avant création.
//  · Les deux championnats démarrent en parallèle à la date choisie ; option : CHALLENGER décalé de 2 semaines pour
//    que les deux finissent la même semaine (11 journées contre 9).
//  · Création : sauvegarde de la base d'abord, confirmation, protection contre un double lancement ; matchs en brouillon
//    (« Horaire à définir », non publiés), numérotés MA-01… / CH-01…, étape « Championnat », journées J1… propres à
//    chaque compétition. Série (division) des équipes renseignée.
//  · Ensuite : horaires et terrains dans le Planning, puis « Publier la J… » ici quand la journée est complète.
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, Check, Grid3x3, Loader2, Send, Shuffle, Trophy } from 'lucide-react'
import { base44 } from '@/api/base44Client'
import { accessToken, cloudEnabled } from '@/api/cloud'
import { newId } from '@/api/localStore'
import { useData, useLookup } from '@/hooks/useData'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { TeamLogo } from '@/components/league/Identity'
import { toast } from '@/components/ui/toast'
import { addDaysIso, championshipFormat, championshipMatches, checkPlan, pairMatrix, singleRoundRobin, type ChampPlan } from '@/lib/championship'
import { checkRound, fmtDay, fmtWhen } from '@/lib/matchTime'
import { cn } from '@/lib/utils'
import type { Competition } from '@/types/entities'

const nextMonday = () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return d.toISOString().slice(0, 10) }

export function ChampionshipCalendar({ seasonId }: { seasonId: string | null }) {
  const { db } = useData()
  const divisions = db.Competition.filter((c) => c.season_id === seasonId && (c.phase === 'gold' || c.phase === 'silver')).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  if (!divisions.length) return null
  const pending = divisions.filter((c) => !db.Match.some((m) => m.competition_id === c.id))
  return (
    <div className="space-y-4">
      {pending.length > 0 && <Generator divisions={pending} all={divisions} />}
      {divisions.filter((c) => !pending.includes(c)).map((c) => <Publisher key={c.id} comp={c} />)}
    </div>
  )
}

// ---------------------------------------------------------------------------
function Generator({ divisions, all }: { divisions: Competition[]; all: Competition[] }) {
  const { db } = useData()
  const L = useLookup()
  const { user } = useAuth()
  const [start, setStart] = useState(nextMonday())
  const [offset, setOffset] = useState(false)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9))
  const [matrix, setMatrix] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const name = (id: string) => L.team.get(id)?.name ?? id
  const plans = useMemo(() => divisions.map((c) => {
    const teams = c.team_ids ?? []
    try {
      const plan = singleRoundRobin(teams, seed + (c.phase === 'silver' ? 1 : 0))
      return { comp: c, teams, plan, errors: checkPlan(plan, teams), fmt: championshipFormat(teams.length) }
    } catch (e) { return { comp: c, teams, plan: null as ChampPlan | null, errors: [(e as Error).message], fmt: championshipFormat(teams.length) } }
  }), [divisions, seed])
  const maxRounds = Math.max(...all.map((c) => championshipFormat(c.team_ids?.length ?? 0).rounds))
  const shiftOf = (c: Competition) => (offset && c.phase === 'silver' ? 2 : 0)
  const ok = plans.every((p) => p.plan && !p.errors.length) && !!start
  const dupTeams = all.flatMap((c) => c.team_ids ?? []).filter((t, i, a) => a.indexOf(t) !== i)

  const create = async () => {
    if (lock.current || !ok) return
    lock.current = true; setBusy(true)
    try {
      // protection contre un double lancement : la base locale est relue juste avant
      const already = divisions.filter((c) => db.Match.some((m) => m.competition_id === c.id) || c.calendar)
      if (already.length) { toast.error(`Un calendrier existe déjà pour ${already.map((c) => c.name).join(' et ')}.`); return }
      // 1. sauvegarde de la base (site en ligne)
      if (cloudEnabled) {
        const t = await accessToken()
        const r = await fetch('/api/backup', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ action: 'backup' }) }).catch(() => null)
        const d = r?.ok ? await r.json().catch(() => null) : null
        if (!d?.file) { toast.error('Sauvegarde impossible : rien n’a été créé. Réessayez (Paramètres → Sauvegardes de la base).'); return }
        toast.info(`Sauvegarde faite : ${d.file}`)
      }
      // 2. matchs en brouillon
      for (const p of plans) {
        const rows = championshipMatches(p.plan!, p.comp, start, shiftOf(p.comp))
        await base44.entities.Match.bulkCreate(rows.map((r) => ({ ...r, id: newId() })) as never)
        await base44.entities.Competition.update(p.comp.id, { status: 'active', rounds: p.plan!.rounds.map((r) => r.round), calendar: { seed: p.plan!.seed, start: addDaysIso(start, shiftOf(p.comp) * 7), offset_weeks: shiftOf(p.comp), created_at: new Date().toISOString(), created_by: user?.email, matches: rows.length } })
        base44.logActivity('championship_calendar', 'Competition', { id: p.comp.id, name: p.comp.name } as never, { equipes: p.teams.length, journees: p.plan!.rounds.length, matchs: rows.length, depart: start, decalage_semaines: shiftOf(p.comp), graine: p.plan!.seed })
      }
      // 3. Série (division) des équipes
      for (const c of all) {
        const div = c.phase === 'gold' ? 'div_gold' : 'div_silver'
        if (!db.Division.some((d) => d.id === div)) await base44.entities.Division.create({ id: div, name: c.name, level: c.phase === 'gold' ? 1 : 2, color: c.color } as never)
        for (const t of c.team_ids ?? []) if (L.team.get(t)?.division_id !== div) await base44.entities.Team.update(t, { division_id: div })
      }
      toast.success('Calendriers créés en brouillon — fixez les horaires dans le Planning, puis publiez chaque journée ici')
      setConfirm(false)
    } catch (e) { toast.error((e as Error).message) } finally { lock.current = false; setBusy(false) }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2"><Trophy className="size-5 text-neon" />Calendriers des championnats · aller simple</CardTitle>
        <CardDescription>Chaque équipe rencontre une fois toutes les autres de sa division. Équipes reprises de la répartition de la pré-saison ; journées J1… propres à chaque championnat.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-end gap-4">
          <div><Label htmlFor="ch-start">Semaine de la J1 (les deux championnats)</Label><Input id="ch-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} className="w-44" /></div>
          {all.length > 1 && (
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={offset} onChange={(e) => setOffset(e.target.checked)} className="size-4 accent-[var(--color-neon)]" />
              Décaler le début de {all.find((c) => c.phase === 'silver')?.name ?? 'CHALLENGER'} de 2 semaines (fin la même semaine)
            </label>
          )}
          <Button variant="outline" onClick={() => setSeed(Math.floor(Math.random() * 1e9))}><Shuffle />Nouveau tirage de l’ordre</Button>
          <span className="text-xs text-muted-foreground">Graine <b className="num">{seed}</b> (rejouable)</span>
        </div>
        {dupTeams.length > 0 && <p className="text-sm text-red-300">⚠ Une équipe figure dans les deux divisions : vérifiez la répartition.</p>}

        <div className="grid gap-4 xl:grid-cols-2">
          {plans.map((p) => (
            <div key={p.comp.id} className="rounded-xl border border-white/10 p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="font-display text-xl font-black" style={{ color: p.comp.color }}>{p.comp.name}</span>
                <Badge variant="outline">{p.fmt.teams} équipes · {p.fmt.rounds} journées de {p.fmt.perRound} matchs · {p.fmt.perTeam} matchs par équipe · {p.fmt.total} matchs</Badge>
                {p.errors.length ? <Badge variant="destructive">{p.errors.length} problème(s)</Badge> : <Badge variant="success"><Check className="size-3" />Contrôles OK</Badge>}
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setMatrix(p.comp.id)} disabled={!p.plan}><Grid3x3 />Qui joue contre qui</Button>
              </div>
              {p.errors.map((e) => <p key={e} className="text-sm text-red-300">⚠ {e}</p>)}
              <ol className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {p.plan?.rounds.map((r) => (
                  <li key={r.round} className="rounded-lg bg-white/[.03] p-2">
                    <div className="mb-1 flex flex-wrap items-baseline gap-2 text-xs text-muted-foreground"><b className="font-display text-base text-foreground">J{r.round}</b>semaine du {fmtDay(`${addDaysIso(start, (r.round - 1 + shiftOf(p.comp)) * 7)}T12:00:00Z`)}{r.rest && <span className="ml-auto">Au repos : <b className="text-foreground">{name(r.rest)}</b></span>}</div>
                    <ul className="grid gap-0.5 text-sm sm:grid-cols-2">{r.fixtures.map((f) => <li key={f.home} className="flex items-center gap-1.5 truncate"><TeamLogo team={L.team.get(f.home)} size="xs" /><span className="truncate">{name(f.home)}</span><span className="text-muted-foreground">–</span><span className="truncate">{name(f.away)}</span></li>)}</ul>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">Les deux championnats finissent la semaine du {fmtDay(`${addDaysIso(start, (Math.max(...plans.map((p) => p.fmt.rounds + shiftOf(p.comp))) - 1) * 7)}T12:00:00Z`)}{maxRounds && !offset && all.length > 1 ? ' (sans décalage, CHALLENGER finit 2 semaines plus tôt)' : ''}. Matchs créés en brouillon « Horaire à définir », non publiés.</p>
        <Button size="lg" onClick={() => setConfirm(true)} disabled={!ok || busy}><CalendarPlus />Créer les calendriers ({plans.reduce((a, p) => a + p.fmt.total, 0)} matchs)</Button>
      </CardContent>
      {matrix && <MatrixDialog plan={plans.find((p) => p.comp.id === matrix)!.plan!} comp={plans.find((p) => p.comp.id === matrix)!.comp} onClose={() => setMatrix(null)} />}
      {confirm && (
        <Dialog open onOpenChange={(o) => !o && !busy && setConfirm(false)}>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>Créer les calendriers ?</DialogTitle><DialogDescription>Une sauvegarde de la base est faite d’abord. Les matchs sont créés en brouillon (non visibles sur le site) ; la pré-saison et la répartition ne sont pas modifiées.</DialogDescription></DialogHeader>
            <ul className="space-y-1 text-sm">{plans.map((p) => <li key={p.comp.id}>· <b>{p.comp.name}</b> : {p.fmt.total} matchs, J1 semaine du {fmtDay(`${addDaysIso(start, shiftOf(p.comp) * 7)}T12:00:00Z`)}</li>)}<li>· Série des {all.reduce((a, c) => a + (c.team_ids?.length ?? 0), 0)} équipes renseignée</li></ul>
            <DialogFooter><Button variant="outline" onClick={() => setConfirm(false)} disabled={busy}>Annuler</Button><Button onClick={create} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Check />}Confirmer la création</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </Card>
  )
}

function MatrixDialog({ plan, comp, onClose }: { plan: ChampPlan; comp: Competition; onClose: () => void }) {
  const L = useLookup()
  const teams = comp.team_ids ?? []
  const m = pairMatrix(plan, teams)
  const short = (id: string) => L.team.get(id)?.short_name || L.team.get(id)?.name?.slice(0, 4) || '?'
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader><DialogTitle>{comp.name} · qui joue contre qui</DialogTitle><DialogDescription>Chaque case indique la journée de la rencontre : chaque paire d’équipes se rencontre exactement une fois.</DialogDescription></DialogHeader>
        <div className="overflow-x-auto">
          <table className="text-xs">
            <thead><tr><th />{teams.map((t) => <th key={t} className="px-1 py-1 font-semibold [writing-mode:vertical-rl]">{short(t)}</th>)}<th className="px-2">Matchs</th></tr></thead>
            <tbody>{teams.map((a, i) => (
              <tr key={a}><th className="whitespace-nowrap pr-2 text-left font-semibold">{L.team.get(a)?.name}</th>
                {m[i].map((v, j) => <td key={j} className={cn('num size-7 border border-white/5 text-center', i === j ? 'bg-white/10' : v ? 'bg-neon/15' : 'bg-red-500/30')}>{i === j ? '' : v ? `J${v}` : '✗'}</td>)}
                <td className="num px-2 text-center">{m[i].filter(Boolean).length}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
/** Calendrier créé : état des journées (placées dans le Planning ou non) et publication journée par journée */
function Publisher({ comp }: { comp: Competition }) {
  const { db } = useData()
  const L = useLookup()
  const [busy, setBusy] = useState<number | null>(null)
  const name = (id: string) => L.team.get(id)?.name ?? id
  const ms = db.Match.filter((m) => m.competition_id === comp.id && m.status !== 'cancelled')
  const all = db.Match.filter((m) => m.season_id === comp.season_id && m.status !== 'cancelled')
  const rounds = [...new Set(ms.map((m) => m.round ?? 0))].sort((a, b) => a - b)
  const pub = rounds.filter((r) => ms.filter((m) => m.round === r).every((m) => m.published !== false)).length
  const publish = async (r: number) => {
    const list = ms.filter((m) => m.round === r)
    setBusy(r)
    try {
      for (const m of list) if (m.published === false) await base44.entities.Match.update(m.id, { published: true })
      base44.logActivity('championship_publish', 'Competition', { id: comp.id, name: comp.name } as never, { journee: `J${r}`, matchs: list.map((m) => `${m.number} ${fmtWhen(m)}`).join(' · ') })
      toast.success(`${comp.name} · J${r} publiée`)
    } finally { setBusy(null) }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2"><span style={{ color: comp.color }}>{comp.name}</span> · calendrier<Badge variant="outline">{ms.length} matchs · {pub}/{rounds.length} journées publiées</Badge></CardTitle>
        <CardDescription>Fixez date, heure et terrain dans le <Link to="/admin/planning" className="text-neon">Planning</Link> (2 terrains, 2 matchs au plus par créneau), puis publiez la journée.{comp.calendar ? ` Graine ${comp.calendar.seed}.` : ''}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rounds.map((r) => {
            const list = ms.filter((m) => m.round === r)
            const done = list.every((m) => m.published !== false)
            const chk = checkRound(list, all, name)
            const placed = list.filter((m) => m.date && m.pitch).length
            const rest = (comp.team_ids ?? []).filter((t) => !list.some((m) => m.home_team_id === t || m.away_team_id === t))
            return (
              <div key={r} className={cn('rounded-xl border p-3 text-sm', done ? 'border-win/40 bg-win/10' : 'border-white/10')}>
                <div className="flex items-center gap-2"><b className="font-display text-lg">J{r}</b><span className="text-xs text-muted-foreground">{list[0]?.planned_date ? `sem. du ${fmtDay(`${list[0].planned_date}T12:00:00Z`)}` : ''}</span></div>
                <div className="text-xs text-muted-foreground">{done ? 'Publiée' : `${placed}/${list.length} matchs placés`}{rest.length === 1 ? ` · repos : ${name(rest[0])}` : ''}</div>
                {!done && chk.errors[0] && placed > 0 && <p className="mt-1 text-[11px] text-amber-200">{chk.errors[0]}</p>}
                {!done && <Button size="sm" className="mt-2" onClick={() => publish(r)} disabled={!!chk.errors.length || busy != null}>{busy === r ? <Loader2 className="animate-spin" /> : <Send />}Publier la J{r}</Button>}
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
