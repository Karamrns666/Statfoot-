// Site public — RÉCOMPENSES DU MOIS (But du mois, Joueur du mois, Équipe du mois), séparées MASTER / CHALLENGER,
// avec l'historique des mois précédents, la vidéo du but si disponible et le vote du public quand il est ouvert.
// Seules les récompenses VALIDÉES par l'admin apparaissent.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Film, Medal, Shield, Trophy, Vote } from 'lucide-react'
import { useData, useLookup } from '@/hooks/useData'
import { PlayerAvatar, TeamLogo } from '@/components/league/Identity'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { goalsOfMonth, monthLabel, playerOfMonthRanking, teamOfMonthRanking, voteOpen } from '@/lib/monthlyAwards'
import { fmtDate, playerName } from '@/lib/format'
import { fmtMinute } from '@/lib/matchEngine'
import { cn } from '@/lib/utils'
import type { Competition, MonthlyAward } from '@/types/entities'

/** Récompense affichée sur le site : validée (ou ancienne fiche, sans compétition) */
export const shownAward = (a: MonthlyAward) => (!a.competition_id || !!a.validated_at) && !!(a.player_id || a.team_id || a.event_id)
export const AWARD_TITLE: Record<MonthlyAward['type'], string> = { goal: 'But du mois', player: 'Joueur du mois', team: 'Équipe du mois' }

/** Mois de récompenses d'une compétition (du plus récent au plus ancien), votes ouverts compris */
export function useMonthlyAwards(comp?: Competition) {
  const { db } = useData()
  return useMemo(() => {
    if (!comp) return []
    const list = db.MonthlyAward.filter((a) => a.competition_id === comp.id && (shownAward(a) || voteOpen(a)))
    return [...new Set(list.map((a) => a.month))].sort().reverse().map((month) => ({ month, awards: list.filter((a) => a.month === month) }))
  }, [db.MonthlyAward, comp])
}

export function MonthlyAwardsSection({ comps, compact = false }: { comps: Competition[]; compact?: boolean }) {
  const divs = comps.filter((c) => c.phase === 'gold' || c.phase === 'silver')
  if (!divs.length) return null
  return (
    <div className={cn('grid gap-6', !compact && divs.length > 1 && 'xl:grid-cols-2')}>
      {divs.map((c) => <CompetitionMonthly key={c.id} comp={c} compact={compact} />)}
    </div>
  )
}

function CompetitionMonthly({ comp, compact }: { comp: Competition; compact: boolean }) {
  const months = useMonthlyAwards(comp)
  const [sel, setSel] = useState('')
  const cur = months.find((m) => m.month === sel) ?? months[0]
  if (!cur) return compact ? null : <div className="rounded-2xl border border-white/10 p-5 text-sm text-muted-foreground"><b style={{ color: comp.color }}>{comp.name}</b> · les premières récompenses du mois seront annoncées à la fin du premier mois de championnat.</div>
  return (
    <section className="space-y-3" aria-label={`Récompenses du mois ${comp.name}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-display text-2xl font-black"><span style={{ color: comp.color }}>{comp.name}</span> · {monthLabel(cur.month)}</h3>
        {!compact && months.length > 1 && (
          <div className="ml-auto flex flex-wrap gap-1.5" role="tablist" aria-label="Mois précédents">
            {months.map((m) => <button key={m.month} role="tab" aria-selected={m.month === cur.month} onClick={() => setSel(m.month)} className={cn('min-h-9 cursor-pointer rounded-lg border px-2.5 text-xs font-semibold', m.month === cur.month ? 'border-neon bg-neon text-night-950' : 'border-white/15 text-muted-foreground hover:text-white')}>{monthLabel(m.month)}</button>)}
          </div>
        )}
      </div>
      <div className={cn('grid gap-3', compact ? 'sm:grid-cols-3' : 'md:grid-cols-3')}>
        <GoalCard comp={comp} month={cur.month} a={cur.awards.find((a) => a.type === 'goal')} compact={compact} />
        <PlayerCard comp={comp} month={cur.month} a={cur.awards.find((a) => a.type === 'player' && shownAward(a))} />
        <TeamCard comp={comp} month={cur.month} a={cur.awards.find((a) => a.type === 'team' && shownAward(a))} />
      </div>
    </section>
  )
}

const Frame = ({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) => (
  <article className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[.03] p-4">
    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-award-gold">{icon}{title}</p>
    {children}
  </article>
)
const Pending = () => <p className="text-sm text-muted-foreground">À venir</p>

function GoalCard({ comp, month, a, compact }: { comp: Competition; month: string; a?: MonthlyAward; compact: boolean }) {
  const { league } = useData()
  const L = useLookup()
  const goals = useMemo(() => goalsOfMonth(league, comp.id, month), [league, comp.id, month])
  if (a && !shownAward(a) && voteOpen(a)) return <Frame icon={<Vote className="size-4" />} title="But du mois · vote ouvert">{compact ? <Link to="/trophees?onglet=mois" className="text-sm text-neon">Voter pour le But du mois</Link> : <GoalVote award={a} goals={goals} />}</Frame>
  const g = a && shownAward(a) ? goals.find((x) => x.event.id === a.event_id) : undefined
  if (!g) return <Frame icon={<Trophy className="size-4" />} title="But du mois"><Pending /></Frame>
  const video = a?.videos?.[g.event.id]
  return (
    <Frame icon={<Trophy className="size-4" />} title="But du mois">
      <div className="flex items-center gap-3"><PlayerAvatar player={L.player.get(g.scorer_id ?? '')} team={L.team.get(g.team_id)} size={52} /><div className="min-w-0"><Link to={`/joueurs/${g.scorer_id}`} className="block truncate font-display text-lg font-black hover:underline">{playerName(L.player.get(g.scorer_id ?? ''))}</Link><p className="flex items-center gap-1 truncate text-sm text-muted-foreground"><TeamLogo team={L.team.get(g.team_id)} size="xs" />{L.team.get(g.team_id)?.name}</p></div></div>
      <p className="text-sm"><b>contre {L.team.get(g.opponent_id)?.name}</b> · {fmtMinute(g.minute, g.added_minute)}</p>
      <Link to={`/matchs/${g.match.id}`} className="text-xs text-muted-foreground hover:underline">J{g.round} · {fmtDate(g.date, 'EEE d MMM')} · score final {g.final.for}-{g.final.against}{g.assist_id ? ` · passe de ${playerName(L.player.get(g.assist_id))}` : ''}</Link>
      {video && (/\.mp4(\?|$)/.test(video) ? <video src={video} controls preload="none" className="mt-1 w-full rounded-xl" /> : <a href={video} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-neon"><Film className="size-4" />Voir la vidéo</a>)}
    </Frame>
  )
}

function PlayerCard({ comp, month, a }: { comp: Competition; month: string; a?: MonthlyAward }) {
  const { league } = useData()
  const L = useLookup()
  const r = useMemo(() => (a?.player_id ? playerOfMonthRanking(league, a.season_id, comp.id, month).find((x) => x.player_id === a.player_id) : undefined), [league, a, comp.id, month])
  if (!a?.player_id) return <Frame icon={<Medal className="size-4" />} title="Joueur du mois"><Pending /></Frame>
  const p = L.player.get(a.player_id)
  return (
    <Frame icon={<Medal className="size-4" />} title="Joueur du mois">
      <div className="flex items-center gap-3"><PlayerAvatar player={p} team={L.team.get(p?.team_id ?? '')} size={52} /><div className="min-w-0"><Link to={`/joueurs/${a.player_id}`} className="block truncate font-display text-lg font-black hover:underline">{playerName(p)}</Link><p className="flex items-center gap-1 truncate text-sm text-muted-foreground"><TeamLogo team={L.team.get(p?.team_id ?? '')} size="xs" />{L.team.get(p?.team_id ?? '')?.name}</p></div></div>
      {r && <p className="num text-sm">{r.matches} matchs · {r.goals} but{r.goals > 1 ? 's' : ''} · {r.assists} passe{r.assists > 1 ? 's' : ''} · note {r.rating.toFixed(1)} · {r.xp} XP{r.motm ? ` · ${r.motm}× homme du match` : ''}</p>}
    </Frame>
  )
}

function TeamCard({ comp, month, a }: { comp: Competition; month: string; a?: MonthlyAward }) {
  const { league } = useData()
  const L = useLookup()
  const r = useMemo(() => (a?.team_id ? teamOfMonthRanking(league, comp.id, month).find((x) => x.team_id === a.team_id) : undefined), [league, a, comp.id, month])
  if (!a?.team_id) return <Frame icon={<Shield className="size-4" />} title="Équipe du mois"><Pending /></Frame>
  return (
    <Frame icon={<Shield className="size-4" />} title="Équipe du mois">
      <Link to={`/equipes/${a.team_id}`} className="flex items-center gap-3 hover:underline"><TeamLogo team={L.team.get(a.team_id)} size="lg" /><span className="font-display text-lg font-black">{L.team.get(a.team_id)?.name}</span></Link>
      {r && <p className="num text-sm">{r.won} V · {r.drawn} N · {r.lost} D · buts {r.gf}-{r.ga} · {r.points} pts</p>}
    </Frame>
  )
}

/** Vote du public pour le But du mois : un vote par personne (contrôlé par le serveur) */
function GoalVote({ award, goals }: { award: MonthlyAward; goals: ReturnType<typeof goalsOfMonth> }) {
  const L = useLookup()
  const key = `statfoot:vote-mois:${award.id}`
  const [token, setToken] = useState('')
  const [done, setDone] = useState(() => { try { return localStorage.getItem(key) } catch { return null } })
  const [hp, setHp] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { fetch(`/api/vote?award=${encodeURIComponent(award.id)}`).then((r) => (r.ok ? r.json() : null)).then((d) => d?.token && setToken(d.token)).catch(() => null) }, [award.id])
  const device = (() => { try { let d = localStorage.getItem('statfoot:voter'); if (!d) { d = crypto.randomUUID(); localStorage.setItem('statfoot:voter', d) } return d } catch { return '' } })()
  const vote = async (ev: string) => {
    setBusy(true)
    try {
      const r = await fetch('/api/vote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ award: award.id, event_id: ev, token, hp, device }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { toast.error(d.error ?? 'Vote impossible'); return }
      try { localStorage.setItem(key, ev) } catch { /* stockage indisponible */ }
      setDone(ev); toast.success(d.already ? 'Vous avez déjà voté' : 'Vote enregistré, merci !')
    } finally { setBusy(false) }
  }
  const nominees = goals.filter((g) => award.nominees?.includes(g.event.id))
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Vote jusqu’au {fmtDate(award.vote?.close_at, "EEE d MMM 'à' HH'h'mm")} · un vote par personne · décision finale de l’organisation.</p>
      <input value={hp} onChange={(e) => setHp(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] size-px opacity-0" name="site" />
      <ul className="space-y-1.5">{nominees.map((g) => (
        <li key={g.event.id} className={cn('flex items-center gap-2 rounded-xl border p-2 text-sm', done === g.event.id ? 'border-neon bg-neon/10' : 'border-white/10')}>
          <PlayerAvatar player={L.player.get(g.scorer_id ?? '')} team={L.team.get(g.team_id)} size={32} />
          <div className="min-w-0 flex-1"><p className="truncate font-semibold">{playerName(L.player.get(g.scorer_id ?? ''))}</p><p className="truncate text-xs text-muted-foreground">contre {L.team.get(g.opponent_id)?.name} · {fmtMinute(g.minute, g.added_minute)}{award.videos?.[g.event.id] ? ' · ' : ''}{award.videos?.[g.event.id] && <a href={award.videos[g.event.id]} target="_blank" rel="noreferrer" className="text-neon">vidéo</a>}</p></div>
          {done ? done === g.event.id && <Check className="size-4 text-neon" /> : <Button size="sm" onClick={() => vote(g.event.id)} disabled={busy || !token}>Voter</Button>}
        </li>
      ))}</ul>
    </div>
  )
}
