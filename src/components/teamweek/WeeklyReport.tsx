// Page Équipe type → onglet « Rapport de la semaine » : équipe type + Top 10 buteurs, passeurs et gardiens d'une
// journée d'une compétition. Choix gardés dans l'adresse (?onglet=rapport&competition=…&journee=…).
// Calcul en direct : mis à jour dès qu'un match de la journée est validé ou corrigé.
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Download, Share2 } from 'lucide-react'
import { useData, useLookup } from '@/hooks/useData'
import { seasonLogs, useTeamOfWeek } from '@/hooks/useStats'
import { useVisualsConfig } from '@/hooks/useMatchVisuals'
import { CompetitionTabs } from '@/components/league/CompetitionTabs'
import { PlayerAvatar, TeamLogo } from '@/components/league/Identity'
import { Button } from '@/components/ui/button'
import { TeamOfWeekPitch, ratingColor } from '@/components/teamweek/TeamOfWeekPitch'
import { TeamOfWeekShare } from '@/components/teamweek/TeamOfWeekShare'
import { VisualShareDialog } from '@/components/visuals/VisualShareDialog'
import { fmtNote, reportRounds, weeklyReport, type ReportRow } from '@/lib/weeklyReport'
import { periodMatches } from '@/lib/rewards'
import { renderTop10 } from '@/lib/visuals/weeklyRender'
import { canvasToPng } from '@/lib/visuals/render'
import { shortName } from '@/lib/visuals/model'
import type { TopEntry } from '@/lib/visuals/weekly'
import { fmtDate, playerName } from '@/lib/format'
import type { Competition } from '@/types/entities'

type Kind = 'scorers' | 'assisters' | 'keepers'
const META: Record<Kind, { title: string; visual: string; emoji: string; empty: string }> = {
  scorers: { title: 'Top 10 buteurs', visual: 'TOP 10 BUTEURS', emoji: '⚽', empty: 'Aucun but marqué sur cette journée.' },
  assisters: { title: 'Top 10 passeurs', visual: 'TOP 10 PASSEURS', emoji: '🅰️', empty: 'Aucune passe décisive sur cette journée.' },
  keepers: { title: 'Top 10 gardiens', visual: 'TOP 10 GARDIENS', emoji: '🧤', empty: 'Aucun gardien sur cette journée.' },
}
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`

export function WeeklyReport({ seasonId, comps }: { seasonId: string; comps: Competition[] }) {
  const { league } = useData()
  const L = useLookup()
  const cfg = useVisualsConfig()
  const [sp, setSp] = useSearchParams()
  // compétitions du rapport : pré-saison, MASTER, CHALLENGER — dès qu'une journée y est jouée
  const list = useMemo(() => comps.filter((c) => ['league_phase', 'gold', 'silver'].includes(c.phase) && reportRounds(league.matches, c.id).length), [comps, league.matches])
  const latest = useMemo(() => [...league.matches].filter((m) => list.some((c) => c.id === m.competition_id) && m.date && reportRounds([m], m.competition_id).length).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0]?.competition_id, [league.matches, list])
  const compId = list.some((c) => c.id === sp.get('competition')) ? sp.get('competition')! : latest ?? list[0]?.id
  const comp = list.find((c) => c.id === compId)
  const rounds = useMemo(() => (compId ? reportRounds(league.matches, compId) : []), [league.matches, compId])
  const asked = Number(sp.get('journee'))
  const round = rounds.includes(asked) ? asked : rounds.at(-1)
  const set = (p: Record<string, string | undefined>) => { const n = new URLSearchParams(sp); n.set('onglet', 'rapport'); for (const [k, v] of Object.entries(p)) { if (v) n.set(k, v); else n.delete(k) } setSp(n, { replace: true }) }
  const logs = useMemo(() => seasonLogs(league, seasonId), [league, seasonId])
  const report = useMemo(() => (compId && round != null ? weeklyReport(league, logs, compId, round) : null), [league, logs, compId, round])
  const tow = useTeamOfWeek(seasonId, round, compId)
  const [shareTow, setShareTow] = useState(false)
  const [share, setShare] = useState<Kind | null>(null)
  if (!comp || round == null || !report) return <p className="text-sm text-muted-foreground">Aucune journée jouée pour le moment.</p>
  const idx = rounds.indexOf(round)
  const date = periodMatches(league, seasonId, { type: 'round', round }, comp.id)[0]?.date
  const label = `${comp.name} · J${round}`

  const entries = (kind: Kind): TopEntry[] => report[kind].map((r) => {
    const p = L.player.get(r.player_id)!, t = L.team.get(r.team_id), opp = L.team.get(r.opponent_id)
    const vs = `CONTRE ${(opp?.short_name || opp?.name || '').toUpperCase()} · ${r.gf}-${r.ga}`
    const display = kind === 'scorers' ? plural(r.goals, 'BUT', 'BUTS') : kind === 'assisters' ? plural(r.assists, 'PASSE', 'PASSES') : `NOTE ${fmtNote(r.rating)}`
    const detail = kind === 'keepers' ? `${plural(r.saves, 'arrêt', 'arrêts')} · ${plural(r.conceded, 'encaissé', 'encaissés')}${r.clean_sheet ? ' · clean sheet' : ''}` : `${vs} · NOTE ${fmtNote(r.rating)}`
    return { player: p, team: t, value: kind === 'scorers' ? r.goals : kind === 'assisters' ? r.assists : r.rating, xp: 0, rank: r.rank, name: shortName(p), display, detail, saves: kind === 'keepers' ? r.saves : undefined }
  })
  const caption = (kind: Kind) => [`${META[kind].emoji} ${META[kind].visual} | ${comp.name.toUpperCase()} · J${round}`, ...report[kind].slice(0, 3).map((r) => { const p = L.player.get(r.player_id); return `${r.rank}. ${p?.first_name.charAt(0)}. ${p?.last_name} (${L.team.get(r.team_id)?.name ?? ''}) – ${kind === 'scorers' ? plural(r.goals, 'but', 'buts') : kind === 'assisters' ? plural(r.assists, 'passe', 'passes') : `note ${fmtNote(r.rating)}`}` }), '', '#MoroccoBusinessLeague #MBL #Ardentia #FootEntreprise'].join('\n')

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CompetitionTabs comps={list} value={comp.id} allLabel={null} onChange={(v) => set({ competition: v, journee: undefined })} />
        <div className="flex items-center gap-2" aria-label="Journée">
          <Button variant="outline" size="icon" aria-label="Journée précédente" disabled={idx <= 0} onClick={() => set({ competition: comp.id, journee: String(rounds[idx - 1]) })}><ChevronLeft /></Button>
          <select aria-label="Choisir la journée" value={round} onChange={(e) => set({ competition: comp.id, journee: e.target.value })} className="h-10 rounded-lg border border-white/15 bg-night-950 px-3 font-display text-lg font-black">
            {rounds.map((r) => <option key={r} value={r}>J{r}</option>)}
          </select>
          <Button variant="outline" size="icon" aria-label="Journée suivante" disabled={idx >= rounds.length - 1} onClick={() => set({ competition: comp.id, journee: String(rounds[idx + 1]) })}><ChevronRight /></Button>
        </div>
      </div>
      <h2 className="font-display text-2xl font-black">{label}{date && <span className="ml-2 inline-block text-base font-semibold text-muted-foreground first-letter:uppercase">{fmtDate(date, 'EEEE d MMMM yyyy')}</span>}</h2>

      {tow && (
        <section aria-label="Équipe type de la journée" className="glass rounded-2xl p-3 sm:p-4">
          <BlockHead title="Équipe type de la journée" onShare={() => setShareTow(true)} />
          <TeamOfWeekPitch result={tow} size="lg" className="mx-auto max-w-[520px]" />
        </section>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-3">
        {(['scorers', 'assisters', 'keepers'] as Kind[]).map((kind) => (
          <section key={kind} aria-label={META[kind].title} className="glass rounded-2xl p-2 sm:p-3">
            <BlockHead title={META[kind].title} onShare={report[kind].length ? () => setShare(kind) : undefined} />
            {report[kind].length ? (
              <ol className="divide-y divide-white/5">
                {report[kind].map((r) => <Row key={`${r.player_id}-${r.match_id}`} r={r} kind={kind} />)}
              </ol>
            ) : <p className="px-2 py-4 text-sm text-muted-foreground">{META[kind].empty}</p>}
          </section>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Classements de la seule journée choisie. Départage par la note de match. Ne comptent pas : buts contre son camp, tirs au but, buts sur tapis vert et Match des capitaines.</p>

      {tow && shareTow && <TeamOfWeekShare open={shareTow} onOpenChange={setShareTow} result={tow} title={`${label}`} />}
      {share && (
        <VisualShareDialog open onOpenChange={(o) => !o && setShare(null)} title={META[share].title} description={`${label} · 1080 × 1350`} aspect="4 / 5"
          fileName={`mbl-${comp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-j${round}-${share === 'scorers' ? 'buteurs' : share === 'assisters' ? 'passeurs' : 'gardiens'}.png`}
          caption={caption(share)}
          render={async () => canvasToPng(await renderTop10(entries(share), cfg, { title: META[share].visual, subtitle: `${comp.name.toUpperCase()} · J${round}`, icon: share === 'scorers' ? 'ball' : undefined }))} />
      )}
    </div>
  )

  function Row({ r, kind }: { r: ReportRow; kind: Kind }) {
    const p = L.player.get(r.player_id), t = L.team.get(r.team_id), opp = L.team.get(r.opponent_id)
    return (
      <li>
        <Link to={`/joueurs/${r.player_id}`} className="flex items-center gap-2.5 rounded-xl px-2 py-2 hover:bg-white/5">
          <span className="num w-6 text-center text-lg text-muted-foreground">{r.rank}</span>
          <PlayerAvatar player={p} team={t} size={36} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{playerName(p)}</div>
            <div className="flex items-center gap-1 truncate text-xs text-muted-foreground"><TeamLogo team={t} size="xs" />{t?.short_name} <span className="truncate">· contre {opp?.short_name ?? opp?.name} {r.gf}-{r.ga}{r.forfeit ? ' (tapis vert)' : ''}</span></div>
            {kind === 'keepers' && <div className="text-xs text-muted-foreground">{plural(r.saves, 'arrêt', 'arrêts')} · {plural(r.conceded, 'but encaissé', 'buts encaissés')}{r.clean_sheet ? ' · clean sheet' : ''}</div>}
          </div>
          {kind !== 'keepers' && <div className="text-right"><div className="num text-xl text-neon">{kind === 'scorers' ? r.goals : r.assists}</div><div className="text-[10px] uppercase text-muted-foreground">{kind === 'scorers' ? (r.goals > 1 ? 'buts' : 'but') : (r.assists > 1 ? 'passes' : 'passe')}</div></div>}
          <span className="w-11 rounded-md text-center font-display text-base font-black text-ink" style={{ background: ratingColor(r.rating) }} title="Note de match">{fmtNote(r.rating)}</span>
        </Link>
      </li>
    )
  }
}

function BlockHead({ title, onShare }: { title: string; onShare?: () => void }) {
  return (
    <div className="mb-2 flex items-center gap-2 px-1">
      <h3 className="flex-1 font-display text-xl font-black">{title}</h3>
      {onShare && <>
        <Button size="sm" variant="outline" onClick={onShare} aria-label={`Télécharger : ${title}`}><Download />Télécharger</Button>
        <Button size="sm" variant="outline" onClick={onShare} aria-label={`Partager : ${title}`}><Share2 />Partager</Button>
      </>}
    </div>
  )
}
