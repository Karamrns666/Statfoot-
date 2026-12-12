// Admin → Récompenses du mois : But du mois, Joueur du mois, Équipe du mois, SÉPARÉS pour MASTER et CHALLENGER.
//  · But du mois : TOUS les buts du mois affichés d'emblée (buteur, équipe, contre qui, score final, journée, date,
//    minute, passeur) ; filtres ; buts nommés + vidéo ; vote du public facultatif ; validation du vainqueur.
//  · Joueur du mois : top 5 proposé (XP du mois, IPG du mois, buts, passes, notes, hommes du match ; 2 matchs minimum).
//  · Équipe du mois : proposée d'après les points du mois, puis la différence de buts, puis les buts marqués.
// Rien n'apparaît sur le site avant la validation. Un choix différent de la proposition demande un motif (journalisé).
import { useEffect, useMemo, useState } from 'react'
import { Check, Film, Medal, Search, Shield, Trophy, Upload, Vote } from 'lucide-react'
import { base44 } from '@/api/base44Client'
import { cloudEnabled, restRows } from '@/api/cloud'
import { useData, useLookup } from '@/hooks/useData'
import { useAdminScope } from '@/hooks/useAdminScope'
import { useAuth } from '@/hooks/useAuth'
import { AdminPage } from '@/components/admin/AdminLayout'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FilterSelect } from '@/components/league/FilterSelect'
import { PlayerAvatar, TeamLogo } from '@/components/league/Identity'
import { toast } from '@/components/ui/toast'
import { awardOf, competitionMonths, goalsOfMonth, monthLabel, playerOfMonthRanking, tallyGoalVotes, teamOfMonthRanking, voteOpen, MIN_MATCHES_PLAYER_OF_MONTH, type GoalRow } from '@/lib/monthlyAwards'
import { fmtDate, playerName } from '@/lib/format'
import { fmtMinute } from '@/lib/matchEngine'
import { cn } from '@/lib/utils'
import type { Competition, MonthlyAward } from '@/types/entities'

type Kind = MonthlyAward['type']

export default function MonthlyAwardsAdmin() {
  const { db, league } = useData()
  const { seasonId } = useAdminScope()
  const comps = db.Competition.filter((c) => c.season_id === seasonId && (c.phase === 'gold' || c.phase === 'silver')).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const [compId, setCompId] = useState('')
  const comp = comps.find((c) => c.id === compId) ?? comps[0]
  const months = useMemo(() => (comp ? competitionMonths(league, comp.id) : []), [league, comp])
  const [month, setMonth] = useState('')
  const mo = months.includes(month) ? month : months.at(-1) ?? ''
  return (
    <AdminPage title="Récompenses du mois" subtitle="But du mois, Joueur du mois et Équipe du mois — séparés pour chaque championnat. La pré-saison et les matchs des capitaines ne comptent pas.">
      {!comp ? <Card><CardContent className="pt-5 text-sm text-muted-foreground">Les récompenses du mois commencent avec les championnats (MASTER et CHALLENGER), une fois créés à la répartition.</CardContent></Card> : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex gap-2" role="tablist" aria-label="Championnat">
              {comps.map((c) => <button key={c.id} role="tab" aria-selected={c.id === comp.id} onClick={() => setCompId(c.id)} className={cn('min-h-10 cursor-pointer rounded-xl border px-4 text-sm font-bold', c.id === comp.id ? 'border-neon bg-neon text-night-950' : 'border-white/15 text-muted-foreground hover:text-white')}>{c.name}</button>)}
            </div>
            <FilterSelect label="Mois" value={mo} onChange={setMonth} allLabel={null} options={[...months].reverse().map((m) => ({ value: m, label: monthLabel(m) }))} className="sm:w-56" />
          </div>
          {!mo ? <Card><CardContent className="pt-5 text-sm text-muted-foreground">Aucun match joué en {comp.name} pour l’instant.</CardContent></Card> : <>
            <GoalOfMonth comp={comp} month={mo} seasonId={seasonId!} />
            <div className="grid gap-5 xl:grid-cols-2">
              <PlayerOfMonth comp={comp} month={mo} seasonId={seasonId!} />
              <TeamOfMonth comp={comp} month={mo} seasonId={seasonId!} />
            </div>
          </>}
        </div>
      )}
    </AdminPage>
  )
}

/** Création / mise à jour de la fiche de ce mois pour cette compétition */
function useSaver(comp: Competition, month: string, seasonId: string, type: Kind) {
  const { db } = useData()
  const { user } = useAuth()
  const cur = awardOf(db.MonthlyAward, seasonId, comp.id, month, type)
  const save = async (patch: Partial<MonthlyAward>, log?: Record<string, unknown>) => {
    const row = { ...patch, designated_by: user?.email }
    if (cur) await base44.entities.MonthlyAward.update(cur.id, row)
    else await base44.entities.MonthlyAward.create({ season_id: seasonId, competition_id: comp.id, month, type, ...row } as never)
    if (log) base44.logActivity(`monthly_${type}`, 'MonthlyAward', { id: cur?.id ?? '', name: `${comp.name} ${month}` } as never, log)
  }
  return { cur, save }
}

// ---------------------------------------------------------------------------
function GoalOfMonth({ comp, month, seasonId }: { comp: Competition; month: string; seasonId: string }) {
  const { league } = useData()
  const L = useLookup()
  const { cur, save } = useSaver(comp, month, seasonId, 'goal')
  const all = useMemo(() => goalsOfMonth(league, comp.id, month), [league, comp.id, month])
  const [round, setRound] = useState('')
  const [team, setTeam] = useState('')
  const [q, setQ] = useState('')
  const [og, setOg] = useState(false)
  const [pick, setPick] = useState('')
  const [reason, setReason] = useState('')
  const nominees = cur?.nominees ?? []
  const rows = all.filter((g) => (og || !g.own_goal) && (!round || String(g.round) === round) && (!team || g.team_id === team) && (!q || playerName(L.player.get(g.scorer_id ?? '')).toLowerCase().includes(q.toLowerCase())))
  const rounds = [...new Set(all.map((g) => g.round ?? 0))].sort((a, b) => a - b)
  const teams = [...new Set(all.map((g) => g.team_id))]
  const toggle = (id: string) => save({ nominees: nominees.includes(id) ? nominees.filter((x) => x !== id) : [...nominees, id] })
  const name = (id?: string) => playerName(L.player.get(id ?? ''))
  // vote
  const [votes, setVotes] = useState<{ event_id: string }[]>([])
  const [openAt, setOpenAt] = useState(cur?.vote?.open_at?.slice(0, 16) ?? '')
  const [closeAt, setCloseAt] = useState(cur?.vote?.close_at?.slice(0, 16) ?? '')
  useEffect(() => {
    if (!cur?.id || !cloudEnabled || !cur.vote?.open_at) return
    let alive = true
    restRows(`entity=eq.__private&data->>ref_entity=eq.MonthlyVote&data->>ref_id=eq.${encodeURIComponent(cur.id)}`).then((r) => { if (alive) setVotes(r.map((x) => x.data as unknown as { event_id: string })) }).catch(() => null)
    return () => { alive = false }
  }, [cur?.id, cur?.vote?.open_at])
  const tally = tallyGoalVotes(votes, nominees)
  const winner = all.find((g) => g.event.id === cur?.event_id)
  const chosen = pick || tally[0]?.event_id || ''
  const validate = async () => {
    const g = all.find((x) => x.event.id === chosen); if (!g) return
    const top = tally[0]?.votes ? tally[0].event_id : undefined
    if (top && top !== g.event.id && reason.trim().length < 3) { toast.error('Indiquez le motif : le but choisi n’est pas celui qui a le plus de voix.'); return }
    await save({ event_id: g.event.id, player_id: g.scorer_id, team_id: g.team_id, validated_at: new Date().toISOString(), proposed_id: top, reason: top && top !== g.event.id ? reason.trim() : undefined }, { but: `${name(g.scorer_id)} contre ${L.team.get(g.opponent_id)?.name}`, voix: tally.find((t) => t.event_id === g.event.id)?.votes ?? 0 })
    toast.success('But du mois validé')
  }
  const uploadVideo = async (id: string, f?: File) => {
    if (!f) return
    if (f.size > 20 * 1024 * 1024) { toast.error('Vidéo trop lourde (20 Mo au plus) : mettez plutôt un lien.'); return }
    const { storeFile } = await import('@/api/fileStore')
    const url = await storeFile(f, 'video-but-du-mois')
    await save({ videos: { ...(cur?.videos ?? {}), [id]: url } }); toast.success('Vidéo ajoutée')
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2"><Trophy className="size-5 text-neon" />But du mois · {comp.name} · {monthLabel(month)}{winner && <Badge variant="success"><Check className="size-3" />{name(winner.scorer_id)}</Badge>}</CardTitle>
        <CardDescription>{all.filter((g) => !g.own_goal).length} buts ce mois{all.some((g) => g.own_goal) ? ` (+ ${all.filter((g) => g.own_goal).length} contre son camp, non proposés)` : ''}. Cochez les buts nommés, ajoutez une vidéo si vous en avez, puis validez le But du mois.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <FilterSelect label="Journée" value={round} onChange={setRound} allLabel="Toutes les journées" options={rounds.map((r) => ({ value: String(r), label: `J${r}` }))} className="sm:w-44" />
          <FilterSelect label="Équipe" value={team} onChange={setTeam} allLabel="Toutes les équipes" options={teams.map((t) => ({ value: t, label: L.team.get(t)?.name ?? t }))} className="sm:w-56" />
          <div className="relative w-full sm:w-56"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Rechercher un buteur" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un buteur" className="h-10 pl-9" /></div>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={og} onChange={(e) => setOg(e.target.checked)} className="size-4" />Afficher les buts contre son camp</label>
        </div>
        <ul className="divide-y divide-white/5 rounded-xl border border-white/10" aria-label="Buts du mois">
          {rows.map((g) => <GoalLine key={g.event.id} g={g} nominated={nominees.includes(g.event.id)} chosen={chosen === g.event.id} winner={cur?.event_id === g.event.id} video={cur?.videos?.[g.event.id]} onToggle={() => toggle(g.event.id)} onPick={() => setPick(g.event.id)} onVideo={(url) => save({ videos: { ...(cur?.videos ?? {}), [g.event.id]: url } })} onUpload={(f) => uploadVideo(g.event.id, f)} votes={tally.find((t) => t.event_id === g.event.id)} />)}
          {!rows.length && <li className="p-4 text-center text-sm text-muted-foreground">Aucun but avec ces filtres.</li>}
        </ul>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2 rounded-xl bg-white/[.03] p-3">
            <p className="flex items-center gap-2 font-semibold"><Vote className="size-4 text-neon" />Vote du public (facultatif)</p>
            <p className="text-xs text-muted-foreground">Parmi les {nominees.length} buts nommés. Un vote par personne, protection anti-robots, aucune donnée personnelle affichée. Résultat consultatif : vous validez le vainqueur.</p>
            <div className="flex flex-wrap items-end gap-2">
              <div><Label htmlFor="v-open" className="text-xs">Ouverture</Label><Input id="v-open" type="datetime-local" value={openAt} onChange={(e) => setOpenAt(e.target.value)} className="h-9" /></div>
              <div><Label htmlFor="v-close" className="text-xs">Fermeture</Label><Input id="v-close" type="datetime-local" value={closeAt} onChange={(e) => setCloseAt(e.target.value)} className="h-9" /></div>
              <Button size="sm" disabled={nominees.length < 2 || !openAt || !closeAt || closeAt <= openAt} onClick={() => save({ vote: { open_at: new Date(openAt).toISOString(), close_at: new Date(closeAt).toISOString() } }, { vote: `${openAt} → ${closeAt}` }).then(() => toast.success('Vote programmé'))}>Programmer le vote</Button>
              {cur?.vote?.open_at && <Button size="sm" variant="ghost" onClick={() => save({ vote: undefined }).then(() => toast.info('Vote retiré'))}>Retirer</Button>}
            </div>
            {nominees.length < 2 && <p className="text-xs text-amber-200">Nommez au moins 2 buts pour ouvrir un vote.</p>}
            {cur?.vote?.open_at && <p className="text-sm">{voteOpen(cur) ? <Badge variant="live">Vote ouvert</Badge> : Date.now() < Date.parse(cur.vote.open_at) ? <Badge variant="outline">Programmé</Badge> : <Badge variant="outline">Clos</Badge>} <span className="num ml-2">{votes.length}</span> voix</p>}
          </div>
          <div className="space-y-2 rounded-xl bg-white/[.03] p-3">
            <p className="font-semibold">Valider le But du mois</p>
            <p className="text-sm">{chosen ? <>Sélection : <b>{name(all.find((g) => g.event.id === chosen)?.scorer_id)}</b> contre {L.team.get(all.find((g) => g.event.id === chosen)?.opponent_id ?? '')?.name}</> : 'Choisissez un but dans la liste (« Choisir »).'}</p>
            {tally[0]?.votes > 0 && chosen !== tally[0].event_id && <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif (ce n’est pas le but le plus voté)" aria-label="Motif" />}
            <Button onClick={validate} disabled={!chosen}><Check />Valider le But du mois</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function GoalLine({ g, nominated, chosen, winner, video, votes, onToggle, onPick, onVideo, onUpload }: { g: GoalRow; nominated: boolean; chosen: boolean; winner: boolean; video?: string; votes?: { votes: number; pct: number }; onToggle: () => void; onPick: () => void; onVideo: (url: string) => void; onUpload: (f?: File) => void }) {
  const L = useLookup()
  const [link, setLink] = useState(video ?? '')
  const scorer = L.player.get(g.scorer_id ?? '')
  return (
    <li className={cn('grid gap-2 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center', winner ? 'bg-win/10' : chosen ? 'bg-neon/10' : nominated && 'bg-white/[.04]')}>
      <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={nominated} onChange={onToggle} className="size-5" aria-label={`Nommer le but de ${playerName(scorer)}`} />Nommé</label>
      <div className="flex min-w-0 items-center gap-3">
        <PlayerAvatar player={scorer} team={L.team.get(g.team_id)} size={44} />
        <div className="min-w-0 text-sm">
          <div className="flex flex-wrap items-center gap-x-2 font-semibold"><span>{scorer ? playerName(scorer) : 'Buteur non renseigné'}</span>{g.own_goal && <Badge variant="warning">Contre son camp</Badge>}{winner && <Badge variant="success">But du mois</Badge>}</div>
          <div className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground"><TeamLogo team={L.team.get(g.team_id)} size="xs" />{L.team.get(g.team_id)?.name} <b className="text-foreground">contre {L.team.get(g.opponent_id)?.name}</b> · score final <b className="num text-foreground">{g.final.for}-{g.final.against}</b></div>
          <div className="text-xs text-muted-foreground">J{g.round} · {fmtDate(g.date, 'EEE d MMM')} · {fmtMinute(g.minute, g.added_minute)}{g.assist_id ? ` · passe de ${playerName(L.player.get(g.assist_id))}` : ' · sans passeur'}{votes && votes.votes > 0 ? ` · ${votes.votes} voix (${votes.pct} %)` : ''}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {nominated && <>
          <Input value={link} onChange={(e) => setLink(e.target.value)} onBlur={() => link !== (video ?? '') && onVideo(link.trim())} placeholder="Lien vidéo (facultatif)" aria-label="Lien vidéo" className="h-9 w-48" />
          <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-white/15 px-2 text-xs"><Upload className="size-3.5" />Fichier<input type="file" accept="video/mp4" className="sr-only" onChange={(e) => onUpload(e.target.files?.[0])} /></label>
          {video && <a href={video} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-neon"><Film className="size-3.5" />Vidéo</a>}
        </>}
        <Button size="sm" variant={chosen ? 'default' : 'outline'} onClick={onPick}>Choisir</Button>
      </div>
    </li>
  )
}

// ---------------------------------------------------------------------------
function PlayerOfMonth({ comp, month, seasonId }: { comp: Competition; month: string; seasonId: string }) {
  const { league } = useData()
  const L = useLookup()
  const { cur, save } = useSaver(comp, month, seasonId, 'player')
  const list = useMemo(() => playerOfMonthRanking(league, seasonId, comp.id, month), [league, seasonId, comp.id, month])
  const top = list.filter((r) => r.eligible).slice(0, 5)
  const [other, setOther] = useState('')
  const [reason, setReason] = useState('')
  const validate = async (pid: string) => {
    const proposed = top[0]?.player_id
    if (pid !== proposed && reason.trim().length < 3) { toast.error('Indiquez le motif : ce joueur n’est pas la proposition n°1.'); return }
    const r = list.find((x) => x.player_id === pid)
    await save({ player_id: pid, team_id: r?.team_id ?? L.player.get(pid)?.team_id, validated_at: new Date().toISOString(), proposed_id: proposed, reason: pid !== proposed ? reason.trim() : undefined }, { joueur: playerName(L.player.get(pid)), xp: r?.xp })
    toast.success('Joueur du mois validé')
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2"><Medal className="size-5 text-neon" />Joueur du mois{cur?.validated_at && cur.player_id && <Badge variant="success"><Check className="size-3" />{playerName(L.player.get(cur.player_id))}</Badge>}</CardTitle>
        <CardDescription>Proposition : XP gagnés dans le mois, puis IPG du mois ; au moins {MIN_MATCHES_PLAYER_OF_MONTH} matchs joués dans le mois.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground"><th className="py-1">#</th><th>Joueur</th><th className="text-center">Matchs</th><th className="text-center">XP</th><th className="text-center">IPG</th><th className="text-center">Buts</th><th className="text-center">Passes</th><th className="text-center">Note moy.</th><th className="text-center">HdM</th><th /></tr></thead>
            <tbody>{top.map((r, i) => (
              <tr key={r.player_id} className={cn('border-t border-white/5', cur?.player_id === r.player_id && cur.validated_at && 'bg-win/10')}>
                <td className="num py-1.5">{i + 1}</td>
                <td><span className="flex items-center gap-2"><PlayerAvatar player={L.player.get(r.player_id)} team={L.team.get(r.team_id)} size={28} /><span className="truncate">{playerName(L.player.get(r.player_id))}</span></span></td>
                <td className="num text-center">{r.matches}</td><td className="num text-center font-bold">{r.xp}</td><td className="num text-center">{r.ipg ?? '—'}</td><td className="num text-center">{r.goals}</td><td className="num text-center">{r.assists}</td><td className="num text-center">{r.rating.toFixed(1)}</td><td className="num text-center">{r.motm}</td>
                <td><Button size="sm" variant={i === 0 ? 'default' : 'outline'} onClick={() => validate(r.player_id)}>Valider</Button></td>
              </tr>
            ))}</tbody>
          </table>
          {!top.length && <p className="py-3 text-sm text-muted-foreground">Aucun joueur n’a encore {MIN_MATCHES_PLAYER_OF_MONTH} matchs ce mois-ci.</p>}
        </div>
        <div className="flex flex-wrap items-end gap-2 border-t border-white/5 pt-3">
          <FilterSelect label="Autre joueur" value={other} onChange={setOther} allLabel="Choisir un autre joueur…" options={list.filter((r) => !top.some((t) => t.player_id === r.player_id)).map((r) => ({ value: r.player_id, label: `${playerName(L.player.get(r.player_id))} · ${r.matches} match(s) · ${r.xp} XP` }))} className="sm:w-72" />
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif (si ce n’est pas le n°1)" aria-label="Motif" className="h-10 w-full sm:w-64" />
          <Button variant="outline" disabled={!other} onClick={() => validate(other)}>Valider ce joueur</Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function TeamOfMonth({ comp, month, seasonId }: { comp: Competition; month: string; seasonId: string }) {
  const { league } = useData()
  const L = useLookup()
  const { cur, save } = useSaver(comp, month, seasonId, 'team')
  const list = useMemo(() => teamOfMonthRanking(league, comp.id, month), [league, comp.id, month])
  const [reason, setReason] = useState('')
  const validate = async (tid: string) => {
    const proposed = list[0]?.team_id
    if (tid !== proposed && reason.trim().length < 3) { toast.error('Indiquez le motif : cette équipe n’est pas la proposition n°1.'); return }
    await save({ team_id: tid, validated_at: new Date().toISOString(), proposed_id: proposed, reason: tid !== proposed ? reason.trim() : undefined }, { equipe: L.team.get(tid)?.name })
    toast.success('Équipe du mois validée')
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2"><Shield className="size-5 text-neon" />Équipe du mois{cur?.validated_at && cur.team_id && <Badge variant="success"><Check className="size-3" />{L.team.get(cur.team_id)?.name}</Badge>}</CardTitle>
        <CardDescription>Proposition : points gagnés dans le mois, puis différence de buts, puis buts marqués.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground"><th className="py-1">#</th><th>Équipe</th><th className="text-center">J</th><th className="text-center">V-N-D</th><th className="text-center">Buts</th><th className="text-center">Diff.</th><th className="text-center">Pts</th><th /></tr></thead>
          <tbody>{list.slice(0, 5).map((r, i) => (
            <tr key={r.team_id} className={cn('border-t border-white/5', cur?.team_id === r.team_id && cur.validated_at && 'bg-win/10')}>
              <td className="num py-1.5">{i + 1}</td>
              <td><span className="flex items-center gap-2"><TeamLogo team={L.team.get(r.team_id)} size="xs" /><span className="truncate">{L.team.get(r.team_id)?.name}</span></span></td>
              <td className="num text-center">{r.played}</td><td className="num text-center">{r.won}-{r.drawn}-{r.lost}</td><td className="num text-center">{r.gf}:{r.ga}</td><td className="num text-center">{r.diff > 0 ? `+${r.diff}` : r.diff}</td><td className="num text-center font-bold">{r.points}</td>
              <td><Button size="sm" variant={i === 0 ? 'default' : 'outline'} onClick={() => validate(r.team_id)}>Valider</Button></td>
            </tr>
          ))}</tbody>
        </table>
        {list.length > 1 && <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif (si ce n’est pas le n°1)" aria-label="Motif" />}
      </CardContent>
    </Card>
  )
}
