import { Trophy } from 'lucide-react'
import { AWARD_TITLE, shownAward } from '@/components/awards/MonthlyAwards'
import { monthLabel } from '@/lib/monthlyAwards'
import { useMemo } from 'react'
import { TrackOnce } from '@/components/layout/Analytics'
import { usePageMeta } from '@/lib/pageMeta'
import { Link, useParams } from 'react-router-dom'
import { ClubHistory } from '@/components/league/ClubHistory'
import { usePreseason } from '@/hooks/usePreseason'
import { TeamPathCard } from '@/pages/public/Preseason'
import { SeniorityBadge } from '@/components/league/SeniorityBadge'
import { SuspendedBadge } from '@/components/reglement/PlayerDisciplineCard'
import { useSeasonDiscipline } from '@/hooks/useDiscipline'
import { useEffectiveSeason } from '@/hooks/useStats'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData, useLookup } from '@/hooks/useData'
import { useSeason } from '@/hooks/useSeason'
import { usePlayerXP, useTeamStats, useSeasonCompetitions } from '@/hooks/useStats'
import { CompetitionBadge, EmptyState, FormPills, SectionTitle, StatTile } from '@/components/league/Bits'
import { PlayerAvatar, RoleBadge } from '@/components/league/Identity'
import { TeamBanner } from '@/components/league/TeamBanner'
import { SeasonTeamCard } from '@/components/cards/TeamCard'
import { RANK_PENDING, rankLabel, useCompetitionRanking } from '@/hooks/useRanking'
import { CardShareActions } from '@/components/players/CardShare'
import { MatchCard } from '@/components/match/MatchCard'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SortableTable } from '@/components/league/SortableTable'
import { shotColumns } from '@/components/league/shotColumns'
import type { Player } from '@/types/entities'
import { AXIS, ChartBox, GRID, Legend, SERIES, TOOLTIP } from '@/components/charts/theme'
import { teamForm } from '@/lib/stats'
import { playerName } from '@/lib/format'
import { fmtAccuracy, fmtShots, fmtShotsPerGoal } from '@/lib/shots'

// 6 contre 6 : gardiens d'abord, puis les joueurs de champ par numéro
const POS_ORDER: Record<string, number> = { GK: 0, FIELD: 1 }

export default function TeamDetail() {
  const { id } = useParams()
  const { db } = useData()
  const L = useLookup()
  const { scopeSeasonId, seasons, hasHidden } = useSeason()
  const comps = useSeasonCompetitions()
  const raw = L.team.get(id ?? '')
  const rawSeason = raw ? raw.season_id ?? db.Competition.find((c) => c.team_ids?.includes(raw.id))?.season_id : undefined
  // équipe d'une saison masquée : introuvable sur le site public
  const team = raw && (!hasHidden || !rawSeason || seasons.some((s) => s.id === rawSeason)) ? raw : undefined
  usePageMeta(team?.name, team ? `${team.name} en Morocco Business League : effectif, matchs, résultats et statistiques.` : undefined)
  const pre = usePreseason(team?.season_id ?? scopeSeasonId)
  const ts = useTeamStats({ seasonId: scopeSeasonId }).get(id ?? '')
  const xp = usePlayerXP({ seasonId: scopeSeasonId })
  const effSeason = useEffectiveSeason()
  const discipline = useSeasonDiscipline(scopeSeasonId ?? effSeason?.id)
  const suspended = useMemo(() => { const m = new Map<string, number>(); for (const d of discipline.values()) if (d.remaining > 0) m.set(d.player_id, d.remaining); return m }, [discipline])
  const squad = useMemo(() => db.Player.filter((p) => p.team_id === id && (!scopeSeasonId || p.season_ids?.includes(scopeSeasonId))).sort((a, b) => (POS_ORDER[a.position] ?? 1) - (POS_ORDER[b.position] ?? 1) || (a.number ?? 0) - (b.number ?? 0)), [db.Player, id, scopeSeasonId])
  const matches = db.Match.filter((m) => (m.home_team_id === id || m.away_team_id === id) && (!scopeSeasonId || m.season_id === scopeSeasonId)).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  if (!team) return <EmptyState title="Équipe introuvable" />
  const cup = comps.find((c) => (c.phase === 'gold' || c.phase === 'silver') && c.team_ids?.includes(team.id)) ?? comps.find((c) => c.team_ids?.includes(team.id))
  const timeline = ts?.timeline ?? []
  return (
    <div className="space-y-8">
      <TeamBanner team={team}>
        <div className="mt-3 flex flex-col gap-2 text-sm text-white/85 sm:flex-row sm:flex-wrap sm:items-center">
          {team.company && team.company !== team.name && <span className="font-semibold text-white">{team.company}</span>}
          <div className="flex flex-wrap items-center gap-2"><SeniorityBadge teamId={team.id} size="md" showSeasons /><CompetitionBadge competition={cup} /><TeamRank teamId={team.id} competitionId={cup?.id} /></div>
        </div>
        {teamForm(matches, team.id).length > 0 && (
          <div className="mt-3 flex items-center gap-2 text-xs text-white/70" title="Résultats des derniers matchs : V victoire, N nul, D défaite (le plus récent à droite)">
            <span>Derniers matchs</span><FormPills form={teamForm(matches, team.id)} size="md" />
          </div>
        )}
        <ClubHistory team={team} />
        <TeamMonthlyTitles teamId={team.id} />
      </TeamBanner>
      <TrackOnce event="view_team" k={team.id} params={{ team: team.name }} />
      <section className="flex flex-col items-center gap-4 sm:flex-row sm:items-end" aria-label="Carte de l'équipe">
        <div className="w-full max-w-[22rem] shrink-0"><SeasonTeamCard team={team} faceOnly /></div>
        <div className="w-full max-w-56">
          <CardShareActions cardWidth={940} card={<SeasonTeamCard team={team} faceOnly />} fileName={`carte-equipe-${team.short_name.toLowerCase()}.png`} downloadLabel="Télécharger la carte"
            url={`${location.origin}/equipes/${team.id}`} text={`${team.name} · Morocco Business League`} subtitle={effSeason?.name} />
        </div>
      </section>
      {pre && pre.teamIds.includes(team.id) && pre.matches.length > 0 && (
        <section>
          <SectionTitle title="Parcours en pré-saison" action={<Link to="/pre-saison?onglet=parcours" className="tap text-sm font-semibold text-neon hover:underline">Toutes les équipes</Link>} />
          <div className="max-w-xl"><TeamPathCard v={pre} teamId={team.id} /></div>
        </section>
      )}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <StatTile label="Matchs joués" value={ts?.played ?? 0} sub={`${ts?.won ?? 0}V · ${ts?.drawn ?? 0}N · ${ts?.lost ?? 0}D`} />
        <StatTile label="Buts marqués" value={ts?.gf ?? 0} color="#E04E00" sub={`${ts?.gf_avg ?? 0} / match`} />
        <StatTile label="Buts encaissés" value={ts?.ga ?? 0} color="#2a8fc4" sub={`${ts?.ga_avg ?? 0} / match`} />
      </div>
      <Tabs defaultValue="squad">
        <TabsList><TabsTrigger value="squad">Effectif</TabsTrigger><TabsTrigger value="results">Résultats</TabsTrigger><TabsTrigger value="stats">Statistiques</TabsTrigger></TabsList>
        <TabsContent value="squad">
          <div className="glass rounded-2xl p-2 sm:p-4">
            <SortableTable rows={squad} rowKey={(p) => p.id} initial={{ key: 'role', dir: 'asc' }} columns={[
              { key: 'number', label: '#', first: 'asc', className: 'num text-muted-foreground', sort: (p) => p.number, render: (p) => p.number },
              { key: 'name', label: 'Joueur', sort: (p) => playerName(p), render: (p) => <Link to={`/joueurs/${p.id}`} className="flex items-center gap-2 hover:text-neon"><PlayerAvatar player={p} team={team} size={30} /><span className="font-semibold">{playerName(p)}</span><SuspendedBadge remaining={suspended.get(p.id) ?? 0} /></Link> },
              { key: 'role', label: 'Rôle', first: 'asc', sort: (p) => (p.position === 'GK' ? 0 : p.is_captain || team?.captain_player_id === p.id ? 1 : 2), render: (p) => <RoleBadge long position={p.position} captain={p.is_captain || team?.captain_player_id === p.id} /> },
              { key: 'mj', label: 'MJ', title: 'Matchs joués', headClassName: 'text-center', className: 'num text-center', sort: (p) => xp.get(p.id)?.matches ?? 0, render: (p) => xp.get(p.id)?.matches ?? 0 },
              { key: 'goals', label: 'Buts', headClassName: 'text-center', className: 'num text-center', sort: (p) => xp.get(p.id)?.goals ?? 0, render: (p) => xp.get(p.id)?.goals ?? 0 },
              { key: 'assists', label: 'Passes', headClassName: 'text-center', className: 'num text-center', sort: (p) => xp.get(p.id)?.assists ?? 0, render: (p) => xp.get(p.id)?.assists ?? 0 },
              ...shotColumns<Player>((p) => xp.get(p.id)?.shot, 'hidden md:table-cell'),
              { key: 'xp', label: 'XP', headClassName: 'text-center', className: 'num text-center text-neon', sort: (p) => xp.get(p.id)?.xp ?? 0, render: (p) => xp.get(p.id)?.xp ?? 0 },
            ]} />
          </div>
        </TabsContent>
        <TabsContent value="results"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{matches.map((m) => <MatchCard key={m.id} match={m} />)}</div></TabsContent>
        <TabsContent value="stats">
          {timeline.length ? (<>
            <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
              <StatTile label="Tirs" value={fmtShots(ts?.shot, 'shots')} sub={ts?.shot.matches ? `${ts.shot.matches} match(s) saisis` : 'non saisis'} />
              <StatTile label="Tirs cadrés" value={fmtShots(ts?.shot, 'on_target')} color="#2a8fc4" />
              <StatTile label="Précision" value={fmtAccuracy(ts?.shot)} color="#22c55e" sub="cadrés / tirs" />
              <StatTile label="Tirs par but" value={fmtShotsPerGoal(ts?.shot)} color="#E04E00" />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartBox title="Points cumulés">
                <ResponsiveContainer><LineChart data={timeline} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid {...GRID} /><XAxis dataKey="label" {...AXIS} /><YAxis {...AXIS} allowDecimals={false} />
                  <Tooltip {...TOOLTIP} formatter={(v) => [`${v} pts`, 'Points']} />
                  <Line type="monotone" dataKey="points" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4, fill: SERIES[0], stroke: '#0A2556', strokeWidth: 2 }} activeDot={{ r: 6 }} />
                </LineChart></ResponsiveContainer>
              </ChartBox>
              <ChartBox title="Buts par match" legend={<Legend items={[{ label: 'Marqués', color: SERIES[0] }, { label: 'Encaissés', color: SERIES[1] }]} />}>
                <ResponsiveContainer><BarChart data={timeline} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barGap={2}>
                  <CartesianGrid {...GRID} /><XAxis dataKey="label" {...AXIS} /><YAxis {...AXIS} allowDecimals={false} />
                  <Tooltip {...TOOLTIP} />
                  <Bar dataKey="gf" name="Marqués" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={18} />
                  <Bar dataKey="ga" name="Encaissés" fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={18} />
                </BarChart></ResponsiveContainer>
              </ChartBox>
            </div>
          </>) : <EmptyState title="Pas encore de match joué" />}
        </TabsContent>
      </Tabs>
      <SectionTitle title="" className="hidden" />
    </div>
  )
}

/** Rang de l'équipe : même calcul que la page Classement ; « – » avant les premiers résultats */
function TeamRank({ teamId, competitionId }: { teamId: string; competitionId?: string }) {
  const r = useCompetitionRanking(competitionId)
  if (!competitionId) return null
  return r.started ? <span className="font-semibold">{rankLabel(r.byTeam.get(teamId), true)}</span> : <span className="text-white/70">Rang – · {RANK_PENDING}</span>
}

/** Récompenses du mois de l'équipe (Équipe du mois) et de ses joueurs (Joueur / But du mois) */
function TeamMonthlyTitles({ teamId }: { teamId: string }) {
  const { db } = useData()
  const L = useLookup()
  const list = db.MonthlyAward.filter((a) => a.competition_id && shownAward(a) && a.team_id === teamId).sort((a, b) => b.month.localeCompare(a.month))
  if (!list.length) return null
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {list.map((a) => (
        <span key={a.id} className="inline-flex items-center gap-1 rounded-full bg-award-gold/15 px-2.5 py-1 text-xs font-semibold text-award-gold">
          <Trophy className="size-3.5" />{AWARD_TITLE[a.type]}{a.type !== 'team' && a.player_id ? ` (${playerName(L.player.get(a.player_id))})` : ''} · {monthLabel(a.month)}
        </span>
      ))}
    </div>
  )
}
