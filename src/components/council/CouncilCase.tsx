// Dossier en cours du conseil de discipline (admin) : lien de vote, vote Ardentia, résultats, sanction appliquée.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ClipboardCopy, ExternalLink, Gavel, Link2, Lock, Pencil, RefreshCw } from 'lucide-react'
import { applySanction, ardentiaVote, cancelVote, closeVote, deleteCase, openVote } from '@/api/councilApi'
import { IconWhatsapp } from '@/components/layout/SocialIcons'
import { TeamLogo } from '@/components/league/Identity'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { useData, useLookup } from '@/hooks/useData'
import { decisionLabel } from '@/lib/reglement'
import { fmtDate } from '@/lib/format'
import { refereeName } from '@/lib/referee'
import { cn } from '@/lib/utils'
import type { DisciplineCase } from '@/types/entities'
import { COMMENT_MAX, COUNCIL_ARTICLES, councilConfig, fmtMoment, votingSide, type CouncilSession } from '../../../api/_lib/councilVote.js'
import { CouncilResults, voteUrl, whatsappUrl } from './CouncilResults'

export const SELECT = 'h-11 w-full rounded-lg border border-input bg-night-950 px-3 text-sm text-white'
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Action impossible')
const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast.success('Lien copié') } catch { toast.error('Copie impossible : sélectionnez le lien') } }

/** Décisions déjà rendues pour ce joueur, toutes saisons */
export function PlayerCouncilHistory({ playerId, except }: { playerId?: string; except?: string }) {
  const { db } = useData()
  if (!playerId) return null
  const past = db.DisciplineCase.filter((c) => c.player_id === playerId && c.status === 'decided' && c.id !== except).sort((a, b) => (b.decided_at ?? '').localeCompare(a.decided_at ?? ''))
  return (
    <div className="text-sm"><h4 className="font-bold">Historique disciplinaire du joueur</h4>
      {past.length ? <ul aria-label="Historique disciplinaire du joueur" className="mt-1 space-y-1">{past.map((c) => <li key={c.id}><b>{decisionLabel(c)}</b><span className="text-muted-foreground"> · {fmtDate(c.decided_at, 'd MMM yyyy')} · {c.council_reason ?? c.incident}</span></li>)}</ul> : <p className="text-muted-foreground">Aucune décision précédente.</p>}
    </div>
  )
}

export function CouncilCase({ c, s, ready, onChange, onReload }: { c: DisciplineCase; s?: CouncilSession; ready: boolean; onChange: (s: CouncilSession) => void; onReload: () => void }) {
  const L = useLookup()
  const p = L.player.get(c.player_id), t = L.team.get(c.team_id), m = L.match.get(c.match_id ?? '')
  const [edit, setEdit] = useState(false)
  const [ask, setAsk] = useState<'' | 'close' | 'delete'>('')
  const [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<CouncilSession | void>, ok?: string) => {
    if (busy) return
    setBusy(true)
    try { const r = await f(); if (r) onChange(r); if (ok) toast.success(ok); setAsk('') } catch (e) { toast.error(errorText(e)) } finally { setBusy(false) }
  }
  const voted = !!s?.votes.length
  const url = s ? voteUrl(s.token) : ''
  const share = s ? `Conseil de discipline : votre vote est attendu.\nDossier : ${s.file.player_name} (${s.file.team_name}).\nVotent : ${s.voters ? `les capitaines ${s.voters}` : 'les capitaines des autres équipes'} et ${s.referees.map((r) => r.name).join(' et ')} (arbitre${s.referees.length > 1 ? 's' : ''}).\nVote ouvert jusqu'au ${fmtMoment(s.ends_at)}.\n${url}` : ''
  return (
    <article className="rounded-2xl border border-white/10 bg-night-900/50 p-4 sm:p-5" aria-label={`Dossier ${p?.first_name} ${p?.last_name}`}>
      <header className="flex flex-wrap items-start gap-3">
        <TeamLogo team={t} size="md" />
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-xl font-black uppercase leading-tight">{p?.first_name} {p?.last_name} <span className="text-sm font-semibold normal-case text-muted-foreground">{t?.name}</span></h3>
          <p className="text-sm text-muted-foreground">{m ? <Link to={`/matchs/${m.id}`} className="hover:text-neon">{L.team.get(m.home_team_id)?.short_name}–{L.team.get(m.away_team_id)?.short_name}, {fmtDate(m.date, 'd MMM')}</Link> : 'Hors match'}</p>
        </div>
        <Badge variant={s && !s.closed ? 'success' : 'outline'}>{!s ? 'Lien à générer' : s.closed ? 'Vote clos' : 'Vote en cours'}</Badge>
      </header>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">Carton rouge</dt><dd className="whitespace-pre-line">{c.incident}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Passage au conseil</dt><dd className="whitespace-pre-line">{c.council_reason ?? <span className="text-amber-200">À compléter avant de générer le lien</span>}</dd></div>
      </dl>
      <div className="mt-3"><PlayerCouncilHistory playerId={c.player_id} except={c.id} /></div>

      {!s ? <div className="mt-4"><Button size="lg" disabled={!ready} onClick={() => setEdit(true)}><Link2 />Générer le lien de vote</Button></div> : (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <div className="space-y-5">
            <section aria-label="Lien de vote" className="space-y-2">
              <h4 className="font-bold">Lien de vote</h4>
              {s.closed ? <p className="flex items-center gap-2 text-sm"><Lock className="size-4" aria-hidden />Vote clos le {fmtMoment(s.closed_at ?? s.ends_at)}. Le lien ne fonctionne plus.</p> : <>
                <p className="text-sm text-muted-foreground">Ouvert jusqu’au <b className="text-white">{fmtMoment(s.ends_at)}</b></p>
                <Input readOnly aria-label="Adresse du lien de vote" value={url} onFocus={(e) => e.target.select()} className="h-10 text-xs" />
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => copy(url)}><ClipboardCopy />Copier le lien</Button>
                  <Button asChild variant="outline"><a href={whatsappUrl(share)} target="_blank" rel="noopener noreferrer"><IconWhatsapp className="text-[#25D366]" />Partager sur WhatsApp</a></Button>
                  <Button asChild variant="ghost"><a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink />Voir la page</a></Button>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {!voted && <Button size="sm" variant="ghost" onClick={() => setEdit(true)}><Pencil />Modifier et changer le lien</Button>}
                  {ask === 'close' ? <span className="flex flex-wrap items-center gap-2 text-sm">Fermer le vote maintenant ? Personne ne pourra plus voter.<Button size="sm" variant="destructive" disabled={busy} onClick={() => run(() => closeVote(c.id), 'Vote fermé')}>Fermer</Button><Button size="sm" variant="ghost" onClick={() => setAsk('')}>Garder ouvert</Button></span>
                    : <Button size="sm" variant="ghost" onClick={() => setAsk('close')}><Lock />Fermer le vote</Button>}
                </div>
              </>}
            </section>
            <ArdentiaBlock key={s.votes.find((v) => v.group === 'ardentia')?.at ?? 'x'} s={s} busy={busy} onVote={(id, comment) => run(() => ardentiaVote(c.id, id, comment), 'Vote Ardentia enregistré')} />
            {s.closed && <ApplyBlock s={s} busy={busy} onApply={(id, reason) => run(() => applySanction(c.id, id, reason), 'Sanction appliquée, procès-verbal créé')} />}
          </div>
          <section aria-label="Résultats du vote">
            <div className="mb-2 flex items-center justify-between"><h4 className="title-caps text-lg">Votes reçus</h4><Button size="sm" variant="ghost" onClick={onReload}><RefreshCw />Actualiser</Button></div>
            <CouncilResults s={s} onCancelVote={(v, reason) => run(() => cancelVote(c.id, v.id, reason), 'Vote annulé')} />
          </section>
        </div>
      )}
      <div className="mt-4 text-sm">
        {ask === 'delete' ? <span className="flex flex-wrap items-center gap-2">Supprimer ce dossier et tous ses votes ?<Button size="sm" variant="destructive" disabled={busy} onClick={() => run(() => deleteCase(c.id), 'Dossier supprimé')}>Supprimer</Button><Button size="sm" variant="ghost" onClick={() => setAsk('')}>Garder</Button></span>
          : <button type="button" className="min-h-8 cursor-pointer text-xs text-muted-foreground underline-offset-2 hover:text-red-300 hover:underline" onClick={() => setAsk('delete')}>Supprimer le dossier</button>}
      </div>
      {edit && <OpenDialog c={c} s={s} onClose={() => setEdit(false)} onDone={(x) => { onChange(x); setEdit(false) }} />}
    </article>
  )
}

function SanctionSelect({ s, value, onChange, label }: { s: CouncilSession; value: string; onChange: (v: string) => void; label: string }) {
  return <select aria-label={label} className={SELECT} value={value} onChange={(e) => onChange(e.target.value)}><option value="">Choisir une sanction</option>{s.sanctions.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
}

function ArdentiaBlock({ s, busy, onVote }: { s: CouncilSession; busy: boolean; onVote: (id: string, comment: string) => void }) {
  const cur = s.votes.find((v) => v.group === 'ardentia')
  const [id, setId] = useState(cur?.sanction_id ?? ''), [comment, setComment] = useState(cur?.comment ?? '')
  const changed = id !== (cur?.sanction_id ?? '') || comment.trim() !== (cur?.comment ?? '')
  return (
    <section aria-label="Vote Ardentia" className="space-y-2">
      <h4 className="font-bold">Vote Ardentia</h4>
      {cur && <p className="text-sm text-muted-foreground">Dernier vote : <b className="text-white">{s.sanctions.find((x) => x.id === cur.sanction_id)?.label}</b>, par {cur.name} le {fmtMoment(cur.at)}</p>}
      {s.closed ? !cur && <p className="text-sm text-muted-foreground">Ardentia n’a pas voté avant la fin du vote.</p> : <>
        <SanctionSelect s={s} value={id} onChange={setId} label="Sanction choisie par Ardentia" />
        <Textarea aria-label="Commentaire du vote Ardentia" placeholder="Commentaire (facultatif)" maxLength={COMMENT_MAX} value={comment} onChange={(e) => setComment(e.target.value)} className="min-h-16" />
        <Button variant="secondary" disabled={busy || !id || !changed} onClick={() => onVote(id, comment)}><Check />{cur ? 'Modifier le vote Ardentia' : 'Enregistrer le vote Ardentia'}</Button>
      </>}
    </section>
  )
}

function ApplyBlock({ s, busy, onApply }: { s: CouncilSession; busy: boolean; onApply: (id: string, reason: string) => void }) {
  const win = s.result.winner
  const [id, setId] = useState(win ?? ''), [reason, setReason] = useState(''), [sure, setSure] = useState(false)
  const other = id !== win, label = s.sanctions.find((x) => x.id === id)?.label
  return (
    <section aria-label="Décision finale" className="space-y-2 rounded-xl border border-neon/40 bg-neon/8 p-3">
      <h4 className="font-bold">Décision finale</h4>
      <p className="text-sm">{win ? <>Sanction retenue par le vote : <b>{s.sanctions.find((x) => x.id === win)?.label}</b></> : 'Aucun vote reçu : choisissez la sanction et indiquez le motif.'}</p>
      <SanctionSelect s={s} value={id} onChange={(v) => { setId(v); setSure(false) }} label="Sanction à appliquer" />
      {other && id && <label className="block text-sm font-semibold">Motif (obligatoire, inscrit dans le procès-verbal)<Textarea className="mt-1 min-h-16" value={reason} onChange={(e) => setReason(e.target.value)} /></label>}
      {sure ? <div className="space-y-2 text-sm"><p>Appliquer « {label} » à {s.file.player_name} ?</p><div className="flex gap-2"><Button disabled={busy} onClick={() => onApply(id, reason)}>Confirmer</Button><Button variant="ghost" onClick={() => setSure(false)}>Revenir</Button></div></div>
        : <Button className="h-auto min-h-10 whitespace-normal" disabled={!id || (other && reason.trim().length < 3)} onClick={() => setSure(true)}><Gavel />{other ? 'Appliquer cette sanction' : 'Appliquer la sanction retenue'}</Button>}
    </section>
  )
}

const toLocal = (d: Date) => { const x = new Date(d.getTime() - d.getTimezoneOffset() * 60_000); return x.toISOString().slice(0, 16) }

function OpenDialog({ c, s, onClose, onDone }: { c: DisciplineCase; s?: CouncilSession; onClose: () => void; onDone: (s: CouncilSession) => void }) {
  const { db, settings } = useData()
  const L = useLookup()
  const cfg = useMemo(() => councilConfig(settings.council), [settings.council])
  const m = L.match.get(c.match_id ?? ''), golden = db.Referee.find((r) => r.id === cfg.golden_referee_id && r.active !== false), ref = db.Referee.find((r) => r.id === m?.referee_id && r.active !== false)
  const roles = s?.referees.flatMap((r) => r.roles)
  const [v, setV] = useState({
    red_reason: s?.file.red_reason ?? c.incident, council_reason: s?.file.council_reason ?? c.council_reason ?? '', article: s?.file.article.ref ?? '11.6',
    sanction_ids: s?.sanctions.map((x) => x.id) ?? cfg.sanctions.map((x) => x.id), golden: roles ? roles.includes('golden') : !!golden, match_referee: roles ? roles.includes('match') : !!ref,
    ends_at: toLocal(s ? new Date(s.ends_at) : new Date(Date.now() + cfg.hours * 3_600_000)),
  })
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const side = votingSide(c.team_id, db.Competition, c.season_id)
  const names = side.teams?.map((id) => L.team.get(id)?.short_name).filter(Boolean).sort().join(', ')
  // notes de la feuille de match : proposées, jamais recopiées seules (la page du vote est publique)
  const notes = [m?.notes, m?.sheet?.notes].map((x) => x?.trim()).filter((x): x is string => !!x && !v.red_reason.includes(x)).join('\n')
  const picked = cfg.sanctions.filter((x) => v.sanction_ids.includes(x.id)).length
  const save = async () => {
    setBusy(true); setError('')
    try { onDone(await openVote({ case_id: c.id, ...v, ends_at: new Date(v.ends_at).toISOString() })); toast.success('Lien de vote généré') } catch (e) { setError(e instanceof RangeError ? 'Indiquez la date et l’heure de fin du vote.' : errorText(e)) } finally { setBusy(false) }
  }
  const box = (k: 'golden' | 'match_referee', label: string, who: string | undefined, none: string) => <label className={cn('flex min-h-12 items-center gap-3 rounded-lg border border-white/12 px-3 py-2 text-sm', who ? 'cursor-pointer' : 'opacity-70')}><input type="checkbox" className="size-5 accent-[#F85A00]" disabled={!who} checked={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.checked })} /><span><b>{label}</b><span className="block text-xs text-muted-foreground">{who ?? none}</span></span></label>
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>{s ? 'Modifier le dossier et changer le lien' : 'Générer le lien de vote'}</DialogTitle><DialogDescription>{s ? 'L’ancien lien ne fonctionnera plus.' : 'Ces textes sont affichés à toute personne qui a le lien : pas de téléphone, d’e-mail, de CIN ni d’information médicale.'}</DialogDescription></DialogHeader>
        <label className="text-sm font-semibold">Pourquoi le carton rouge a été donné<Textarea className="mt-1 min-h-20" value={v.red_reason} onChange={(e) => setV({ ...v, red_reason: e.target.value })} /></label>
        {notes && <div className="-mt-2 rounded-lg bg-white/[.05] p-3 text-sm"><p className="text-xs text-muted-foreground">Notes de la feuille de match</p><p className="whitespace-pre-line">{notes}</p><button type="button" className="mt-1 min-h-8 font-semibold text-neon-soft underline" onClick={() => setV({ ...v, red_reason: `${v.red_reason.trim()}\n${notes}` })}>Ajouter au texte</button></div>}
        <label className="text-sm font-semibold">Pourquoi le joueur passe au conseil<Textarea className="mt-1 min-h-20" placeholder="Récidive, comportement, insulte, agression…" value={v.council_reason} onChange={(e) => setV({ ...v, council_reason: e.target.value })} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Article du règlement<select aria-label="Article du règlement" className={cn(SELECT, 'mt-1 font-normal')} value={v.article} onChange={(e) => setV({ ...v, article: e.target.value })}>{COUNCIL_ARTICLES.map((a) => <option key={a.ref} value={a.ref}>{a.ref} : {a.title}</option>)}</select></label>
          <label className="text-sm font-semibold">Fin du vote<Input type="datetime-local" className="mt-1 h-11 font-normal" value={v.ends_at} onChange={(e) => setV({ ...v, ends_at: e.target.value })} /></label>
        </div>
        <fieldset><legend className="mb-1.5 text-sm font-semibold">Sanctions proposées <span className="font-normal text-muted-foreground">({picked} sur {cfg.sanctions.length}, 2 au moins)</span></legend>
          <div className="grid gap-x-4 sm:grid-cols-2">{cfg.sanctions.map((x) => <label key={x.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm"><input type="checkbox" className="size-5 shrink-0 accent-[#F85A00]" checked={v.sanction_ids.includes(x.id)} onChange={(e) => setV({ ...v, sanction_ids: e.target.checked ? [...v.sanction_ids, x.id] : v.sanction_ids.filter((y) => y !== x.id) })} />{x.label}</label>)}</div></fieldset>
        <fieldset><legend className="mb-1.5 text-sm font-semibold">Arbitres qui votent</legend><div className="grid gap-2 sm:grid-cols-2">
          {box('golden', 'Sifflet d’or', golden && refereeName(golden), 'À désigner dans les paramètres du conseil')}
          {box('match_referee', 'Arbitre du match', ref && refereeName(ref), 'Aucun arbitre enregistré sur ce match')}
        </div>{golden && ref && golden.id === ref.id && v.golden && v.match_referee && <p className="mt-1 text-xs text-muted-foreground">Même personne : elle vote une seule fois.</p>}</fieldset>
        <p className={cn('rounded-lg p-3 text-sm', side.error || !side.voters ? 'bg-amber-400/12 text-amber-100' : 'bg-white/[.05]')}>{side.error ?? (side.voters ? <>Équipe en <b>{side.division!.toUpperCase()}</b> : seuls les capitaines <b>{side.voters.toUpperCase()}</b> votent ({side.teams.length}) : {names}.</> : <>Pré-saison : MASTER et CHALLENGER n’existent pas encore. Les capitaines de toutes les autres équipes votent ({side.teams.length}).</>)}</p>
        {error && <p role="alert" className="rounded-lg bg-red-500/15 p-3 text-sm font-semibold text-red-100">{error}</p>}
        <DialogFooter><Button variant="ghost" disabled={busy} onClick={onClose}>Annuler</Button><Button disabled={busy || !!side.error} onClick={save}><Link2 />{s ? 'Enregistrer et changer le lien' : 'Générer le lien'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
