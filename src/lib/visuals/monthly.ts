// Visuels réseaux sociaux des RÉCOMPENSES DU MOIS (même charte que les visuels de la semaine, 1080 × 1350) :
//  • Joueur du mois et But du mois : podium du modèle Top 10 avec le seul lauréat (photo, nom, logo du club) ;
//  • Équipe du mois : tableau du mois (points, V-N-D, buts) du modèle Classement, l'équipe du mois en tête.
// Avec le texte de publication prêt à copier.
import type { LeagueData } from '@/lib/stats'
import { goalsOfMonth, monthLabel, playerOfMonthRanking, teamOfMonthRanking } from '@/lib/monthlyAwards'
import { fmtMinute } from '@/lib/matchEngine'
import { logoPlate, tileLogo } from '@/lib/logoPlate'
import type { MonthlyAward } from '@/types/entities'
import type { VisualsConfig } from './config'
import { renderTop10, renderWeeklyStandings } from './weeklyRender'
import { competitionTitle, fmtXP, type TopEntry } from './weekly'
import type { WeeklyVisual } from './index'
import { shortName } from './model'

const upper = (s: string) => s.toLocaleUpperCase('fr-FR')
const TAGS = '#MoroccoBusinessLeague #MBL #Ardentia #FootEntreprise'

export function monthlyPlan(league: LeagueData, awards: MonthlyAward[], competitionId: string, month: string, cfg: VisualsConfig): WeeklyVisual[] {
  const comp = league.competitions.find((c) => c.id === competitionId)
  const title = competitionTitle(comp), mo = upper(monthLabel(month)), slug = (comp?.name ?? 'mbl').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const P = new Map(league.players.map((p) => [p.id, p])), T = new Map(league.teams.map((t) => [t.id, t]))
  const of = (type: MonthlyAward['type']) => awards.find((a) => a.competition_id === competitionId && a.month === month && a.type === type && a.validated_at)
  const out: WeeklyVisual[] = []
  const pa = of('player')
  if (pa?.player_id && P.get(pa.player_id)) {
    const p = P.get(pa.player_id)!, t = T.get(p.team_id)
    const ranking = playerOfMonthRanking(league, pa.season_id, competitionId, month)
    const r = ranking.find((x) => x.player_id === p.id)
    const mk = (x: typeof r, pl: typeof p, rank: number): TopEntry => ({ player: pl, team: T.get(pl.team_id), value: x?.xp ?? 0, xp: x?.xp ?? 0, rank, display: fmtXP(x?.xp ?? 0), name: upper(shortName(pl)), detail: x ? `${x.goals} BUT${x.goals > 1 ? 'S' : ''} · ${x.assists} PASSE${x.assists > 1 ? 'S' : ''} · NOTE ${x.rating.toFixed(1)}` : undefined })
    const entry = mk(r, p, 1)
    // 2e et 3e cartes du podium : les suivants du mois (éligibles)
    const next = ranking.filter((x) => x.eligible && x.player_id !== p.id && P.get(x.player_id)).slice(0, 2).map((x, i) => mk(x, P.get(x.player_id)!, i + 2))
    out.push({ key: 'mois-joueur', label: `Joueur du mois · ${monthLabel(month)}`, aspect: '4 / 5', fileName: `mbl-${slug}-${month}-joueur-du-mois.png`,
      caption: [`🏅 JOUEUR DU MOIS | ${title} · ${monthLabel(month)}`, `${p.first_name} ${p.last_name} (${t?.name ?? ''})`, ...(r ? [`${r.matches} matchs · ${r.goals} but(s) · ${r.assists} passe(s) · note moyenne ${r.rating.toFixed(1)} · ${fmtXP(r.xp)}`] : []), '', TAGS].join('\n'),
      render: (o) => renderTop10([entry, ...next], cfg, { title: 'JOUEUR DU MOIS', subtitle: `${title} · ${mo}`, showZones: o?.showZones }) })
  }
  const ga = of('goal')
  const g = ga?.event_id ? goalsOfMonth(league, competitionId, month).find((x) => x.event.id === ga.event_id) : undefined
  if (g && g.scorer_id && P.get(g.scorer_id)) {
    const p = P.get(g.scorer_id)!, t = T.get(g.team_id), opp = T.get(g.opponent_id)
    const mkG = (x: NonNullable<typeof g>, rank: number): TopEntry | null => { const pl = P.get(x.scorer_id ?? ''); if (!pl) return null; const o = T.get(x.opponent_id); return { player: pl, team: T.get(x.team_id), value: 1, xp: 0, rank, display: fmtMinute(x.minute, x.added_minute) || 'BUT', name: upper(shortName(pl)), detail: `CONTRE ${upper(o?.short_name || o?.name || '')} · ${x.final.for}-${x.final.against}` } }
    const entry = mkG(g, 1)!
    // 2e et 3e cartes : les autres buts nommés
    const others = goalsOfMonth(league, competitionId, month).filter((x) => x.event.id !== g.event.id && ga?.nominees?.includes(x.event.id)).slice(0, 2).map((x, i) => mkG(x, i + 2)).filter(Boolean) as TopEntry[]
    const video = ga?.videos?.[g.event.id]
    out.push({ key: 'mois-but', label: `But du mois · ${monthLabel(month)}`, aspect: '4 / 5', fileName: `mbl-${slug}-${month}-but-du-mois.png`,
      caption: [`⚽ BUT DU MOIS | ${title} · ${monthLabel(month)}`, `${p.first_name} ${p.last_name} (${t?.name ?? ''}) contre ${opp?.name ?? ''} · ${fmtMinute(g.minute, g.added_minute)} · J${g.round} · score final ${g.final.for}-${g.final.against}${g.assist_id && P.get(g.assist_id) ? ` · passe de ${P.get(g.assist_id)!.first_name} ${P.get(g.assist_id)!.last_name}` : ''}`, ...(video ? [`🎥 ${video}`] : []), '', TAGS].join('\n'),
      render: (o) => renderTop10([entry, ...others], cfg, { title: 'BUT DU MOIS', subtitle: `${title} · ${mo}`, showZones: o?.showZones, icon: 'ball' }) })
  }
  const ta = of('team')
  if (ta?.team_id) {
    const all = teamOfMonthRanking(league, competitionId, month)
    const ordered = [...all.filter((r) => r.team_id === ta.team_id), ...all.filter((r) => r.team_id !== ta.team_id)]
    const rows = ordered.map((r, i) => { const t = T.get(r.team_id); return { team_id: r.team_id, rank: i + 1, played: r.played, won: r.won, drawn: r.drawn, lost: r.lost, gf: r.gf, ga: r.ga, gd: r.diff, points: r.points, yellow: 0, red: 0, form: [], name: upper(t?.name ?? '?'), short: upper(t?.short_name ?? ''), logo: tileLogo(t, true), logoBg: logoPlate(t).bg, color: t?.primary_color } })
    const r = all.find((x) => x.team_id === ta.team_id), t = T.get(ta.team_id)
    out.push({ key: 'mois-equipe', label: `Équipe du mois · ${monthLabel(month)}`, aspect: '4 / 5', fileName: `mbl-${slug}-${month}-equipe-du-mois.png`,
      caption: [`🛡️ ÉQUIPE DU MOIS | ${title} · ${monthLabel(month)}`, `${t?.name ?? ''}${r ? ` : ${r.won} victoire(s), ${r.drawn} nul(s), ${r.lost} défaite(s) · ${r.gf} buts marqués, ${r.ga} encaissés · ${r.points} pts` : ''}`, '', TAGS].join('\n'),
      render: (o) => renderWeeklyStandings(rows, cfg, { title: 'ÉQUIPE DU MOIS', subtitle: `${title} · ${mo} · BILAN DU MOIS`, showZones: o?.showZones }) })
  }
  return out
}
