// Résultats du vote d'un dossier (admin seulement) : participation, voix de chaque sanction, détail des votes.
import { useState } from 'react'
import { AlertTriangle, Trophy } from 'lucide-react'
import { IconWhatsapp } from '@/components/layout/SocialIcons'
import { TeamLogo } from '@/components/league/Identity'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useData, useLookup } from '@/hooks/useData'
import { captainOf } from '@/lib/council'
import { cn } from '@/lib/utils'
import { normalizePhone } from '../../../api/_lib/challengeCup.js'
import { GROUPS, GROUP_LABEL, fmtMoment, resultNotes, type CouncilSession, type CouncilVote, type TallyResult, type VoteGroup } from '../../../api/_lib/councilVote.js'

export const voteUrl = (token: string) => `${location.origin}/conseil/vote/${token}`
export const whatsappUrl = (text: string, phone?: string | null) => `https://wa.me/${phone ? phone.replace('+', '') : ''}?text=${encodeURIComponent(text)}`

/** Voix de chaque groupe et total sur 3 (Art. 19.2, 19.8) */
export function VoiceTable({ result, caption }: { result: TallyResult; caption: string }) {
  const cell = (r: TallyResult['rows'][number], g: VoteGroup) => {
    const on = result.voices[g] === r.id, n = r.votes[g]
    return <span className={cn(on ? 'font-bold text-white' : 'text-muted-foreground')}>{on ? '1 voix' : '–'}{g !== 'ardentia' && n > 0 && <span className="block text-xs font-normal text-muted-foreground">{n} vote{n > 1 ? 's' : ''}</span>}</span>
  }
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead><tr className="text-xs text-muted-foreground"><th className="py-1.5 text-left font-semibold">Sanction</th>{GROUPS.map((g) => <th key={g} className="hidden px-2 text-center font-semibold sm:table-cell">{GROUP_LABEL[g]}</th>)}<th className="w-[42%] pl-3 text-left font-semibold sm:w-[30%]">Voix</th></tr></thead>
      <tbody>{result.rows.map((r) => {
        const win = r.id === result.winner
        return (
          <tr key={r.id} className={cn('border-t border-white/8', win && 'bg-neon/12')} data-winner={win || undefined}>
            <th scope="row" className="py-2 pl-1 pr-2 text-left font-semibold">{win && <Trophy className="mr-1.5 inline size-4 text-neon-soft" aria-label="Sanction retenue" />}{r.label}
              {r.voices + r.votes.captains + r.votes.referees > 0 && <span className="mt-0.5 block text-xs font-normal text-muted-foreground sm:hidden">{[GROUPS.filter((g) => result.voices[g] === r.id).map((g) => GROUP_LABEL[g]).join(' + '), r.votes.captains ? `${r.votes.captains} vote${r.votes.captains > 1 ? 's' : ''} de capitaines` : ''].filter(Boolean).join(', ')}</span>}</th>
            {GROUPS.map((g) => <td key={g} className="hidden px-2 text-center tabular-nums sm:table-cell">{cell(r, g)}</td>)}
            <td className="pl-3"><span className="flex items-center gap-2"><span className="flex flex-1 gap-1" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className="h-2.5 flex-1 rounded-full" style={{ background: i < r.voices ? (win ? 'var(--color-neon)' : 'var(--color-sky)') : 'rgb(255 255 255 / .1)' }} />)}</span><b className="w-9 text-right tabular-nums">{r.voices}/3</b></span></td>
          </tr>
        )
      })}</tbody>
    </table>
  )
}

export function CouncilResults({ s, onCancelVote }: { s: CouncilSession; onCancelVote?: (v: CouncilVote, reason: string) => Promise<unknown> }) {
  const { db } = useData()
  const L = useLookup()
  const [cancel, setCancel] = useState<{ id: string; reason: string } | null>(null)
  const label = (id: string) => s.sanctions.find((x) => x.id === id)?.label ?? id
  const live = s.votes.filter((v) => !v.cancelled)
  const missing = s.teams.filter((t) => !live.some((v) => v.team_id === t.id))
  const notes = resultNotes(s.result)
  const remind = (teamId: string, name: string) => {
    const team = L.team.get(teamId), cap = team ? captainOf(team, db.Player) : undefined
    const phone = normalizePhone(team?.contact_phone ?? '')
    return { phone, url: whatsappUrl(`Bonjour${cap ? ` ${cap.first_name}` : ''}, le conseil de discipline vote sur le dossier de ${s.file.player_name} (${s.file.team_name}). Votre équipe ${name} n'a pas encore voté.\nVote ouvert jusqu'au ${fmtMoment(s.ends_at)} : ${voteUrl(s.token)}`, phone) }
  }
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[['Capitaines', `${s.result.counts.captains}/${s.teams.length}`], [s.referees.length > 1 ? 'Arbitres' : 'Arbitre', `${s.result.counts.referees}/${s.referees.length}`], ['Ardentia', s.result.counts.ardentia ? 'A voté' : 'Pas encore']].map(([k, v]) => <div key={k} className="rounded-xl bg-white/[.05] p-2.5"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="num text-2xl">{v}</dd></div>)}
      </dl>

      <div>
        <h4 className="mb-1 font-bold">{s.closed ? 'Résultat du vote' : 'Résultat provisoire'}</h4>
        <VoiceTable result={s.result} caption="Voix de chaque sanction" />
        {notes.length > 0 && <div className="mt-2 flex gap-2 rounded-xl bg-amber-400/12 p-3 text-sm text-amber-100"><AlertTriangle className="size-4 shrink-0" aria-hidden /><ul className="space-y-1">{notes.map((n) => <li key={n}>{n}</li>)}</ul></div>}
      </div>

      {missing.length > 0 && !s.applied && (
        <div><h4 className="mb-2 font-bold">{missing.length} équipe{missing.length > 1 ? 's n’ont' : ' n’a'} pas {s.closed ? '' : 'encore '}voté</h4>
          <ul aria-label="Équipes qui n’ont pas voté" className="grid gap-1.5 sm:grid-cols-2">{missing.map((t) => { const r = remind(t.id, t.name); return <li key={t.id} className="flex min-h-11 items-center gap-2 rounded-lg bg-white/[.04] px-2 text-sm"><TeamLogo team={L.team.get(t.id)} size="xs" /><span className="min-w-0 flex-1 truncate">{t.name}</span>{!s.closed && <a href={r.url} target="_blank" rel="noopener noreferrer" title={r.phone ? 'Ouvre la conversation avec le contact de l’équipe' : 'Aucun numéro sur la fiche de l’équipe : choisissez le contact dans WhatsApp'} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-xs font-semibold hover:bg-white/10"><IconWhatsapp className="size-4 text-[#25D366]" />Relancer<span className="sr-only"> {t.name}</span></a>}</li> })}</ul></div>
      )}

      <div><h4 className="mb-2 font-bold">Détail des votes</h4>
        {s.votes.length ? <ul aria-label="Détail des votes" className="divide-y divide-white/8">{s.votes.map((v) => (
          <li key={v.id} className={cn('py-2.5 text-sm', v.cancelled && 'opacity-70')}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {v.team_id && <TeamLogo team={L.team.get(v.team_id)} size="xs" />}
              <span className="min-w-0 flex-1"><b>{v.team_name ?? v.name}</b><span className="text-muted-foreground"> · {v.group === 'captains' ? `${v.name}, capitaine` : v.group === 'referees' ? 'Arbitre' : 'Vote Ardentia'} · {fmtMoment(v.at)}</span></span>
              <b className={cn('max-sm:order-last max-sm:w-full', v.cancelled && 'line-through')}>{label(v.sanction_id)}</b>
              {v.verify && !v.cancelled && <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-bold text-amber-100">À vérifier</span>}
              {v.cancelled && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-bold">Annulé</span>}
            </div>
            {v.comment && <p className="mt-1 text-muted-foreground">« {v.comment} »</p>}
            {v.verify && !v.cancelled && <p className="mt-1 text-xs text-amber-100">{v.expected_name ? `Capitaine enregistré : ${v.expected_name}.` : 'Aucun capitaine enregistré pour cette équipe.'}
              {onCancelVote && !s.applied && cancel?.id !== v.id && <button type="button" onClick={() => setCancel({ id: v.id, reason: '' })} className="ml-2 min-h-8 font-semibold underline">Annuler ce vote</button>}</p>}
            {cancel?.id === v.id && onCancelVote && (
              <form className="mt-2 flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); await onCancelVote(v, cancel.reason); setCancel(null) }}>
                <Input autoFocus aria-label="Motif de l’annulation" placeholder="Motif (obligatoire)" className="h-10 min-w-48 flex-1" value={cancel.reason} onChange={(e) => setCancel({ ...cancel, reason: e.target.value })} />
                <Button type="submit" variant="destructive" disabled={cancel.reason.trim().length < 3}>Annuler le vote</Button><Button type="button" variant="ghost" onClick={() => setCancel(null)}>Garder</Button>
              </form>
            )}
            {v.cancelled && <p className="mt-1 text-xs text-muted-foreground">Annulé par {v.cancelled.by} le {fmtMoment(v.cancelled.at)} : {v.cancelled.reason}</p>}
          </li>
        ))}</ul> : <p className="text-sm text-muted-foreground">Aucun vote reçu pour l’instant.</p>}
      </div>

      <details className="text-sm"><summary className="min-h-9 cursor-pointer font-bold">Historique du dossier</summary>
        <ul className="mt-1 space-y-1 text-muted-foreground">{[...s.history].reverse().map((h, i) => <li key={i}><span className="text-white">{HISTORY[h.action]?.(h) ?? h.action}</span> · {h.by}, {fmtMoment(h.at)}</li>)}</ul></details>
    </div>
  )
}
const HISTORY: Record<string, (h: CouncilSession['history'][number]) => string> = {
  opened: () => 'Lien de vote généré', regenerated: () => 'Dossier modifié, nouveau lien généré', closed: () => 'Vote fermé',
  ardentia_voted: (h) => `Vote Ardentia : ${h.to}`, ardentia_changed: (h) => `Vote Ardentia modifié : ${h.from} → ${h.to}`,
  vote_cancelled: (h) => `Vote annulé (${h.team}, ${h.name}) : ${h.reason}`, applied: (h) => `Sanction appliquée : ${h.to}`,
}
