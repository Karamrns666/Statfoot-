// /conseil/vote/<jeton> — vote du conseil de discipline, sans connexion. La page lit le dossier et envoie UN vote : elle ne
// reçoit jamais les autres votes ni les résultats. Non référencée (noindex), jamais mesurée par Google Analytics.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { Check, CheckCircle2, Clock, Loader2, Lock } from 'lucide-react'
import { CouncilError, hasVoted, readVoteFile, sendVote } from '@/api/councilApi'
import { TeamLogo } from '@/components/league/Identity'
import { ArtLink } from '@/components/reglement/ArtLink'
import { Logo } from '@/components/layout/Logo'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { useLookup } from '@/hooks/useData'
import { setPageMeta } from '@/lib/pageMeta'
import { cn } from '@/lib/utils'
import { COMMENT_MAX, fmtDay, fmtMoment, type CouncilPublicFile } from '../../../api/_lib/councilVote.js'

/** de la plus légère (jaune) à la plus lourde (rouge) */
export const severity = (i: number, n: number) => `color-mix(in oklab, #ef4444 ${n > 1 ? Math.round((i / (n - 1)) * 100) : 0}%, #facc15)`

function Choice({ name, checked, onChange, children, color }: { name: string; checked: boolean; onChange: () => void; children: ReactNode; color?: string }) {
  return (
    <label className={cn('flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white', checked ? 'border-neon bg-neon/12' : 'border-white/12 bg-night-950/40 hover:border-white/30')}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {color && <span aria-hidden className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: color }} />}
      <span className="min-w-0 flex-1">{children}</span>
      <span aria-hidden className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border-2', checked ? 'border-neon bg-neon text-night-950' : 'border-white/35')}>{checked && <Check className="size-4" strokeWidth={3} />}</span>
    </label>
  )
}
const Step = ({ title, children }: { title: string; children: ReactNode }) => <section className="border-t border-white/10 pt-6"><h2 className="title-caps mb-3 text-2xl">{title}</h2>{children}</section>
const Shell = ({ children }: { children: ReactNode }) => (
  <div className="min-h-dvh">
    <header className="border-b border-white/10 bg-night-950/60"><div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3"><Logo /><span className="ml-auto text-sm text-muted-foreground">Conseil de discipline</span></div></header>
    <main className="mx-auto max-w-2xl px-4 pb-16 pt-6">{children}</main>
  </div>
)

export default function CouncilVotePage() {
  const token = useParams().token ?? ''
  const L = useLookup()
  const [d, setD] = useState<CouncilPublicFile | null>(null)
  const [stop, setStop] = useState<{ title: string; text: string } | null>(null)
  const [retry, setRetry] = useState('')
  const [profile, setProfile] = useState<'captain' | 'referee' | ''>('')
  const [v, setV] = useState({ team_id: '', referee_id: '', first_name: '', last_name: '', sanction_id: '', comment: '', website: '' })
  const [already, setAlready] = useState('')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const doneRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    setPageMeta('Vote du conseil de discipline', 'Page de vote réservée aux membres du conseil de discipline.')
    let el = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
    const before = el?.content
    if (!el) { el = document.createElement('meta'); el.name = 'robots'; document.head.appendChild(el) }
    el.content = 'noindex, nofollow'
    return () => { if (before) el.content = before; else el.remove() }
  }, [])
  const halt = useCallback((e: unknown) => {
    const state = e instanceof CouncilError ? e.state : undefined
    if (state === 'closed') setStop({ title: 'Le vote est terminé', text: 'Ce lien ne permet plus de voter. La décision sera communiquée par Ardentia.' })
    else if (state === 'invalid') setStop({ title: 'Lien non valable', text: 'Ce lien de vote n’existe pas ou a été remplacé. Demandez le bon lien à Ardentia.' })
    else return false
    return true
  }, [])
  const load = useCallback(() => {
    setRetry('')
    readVoteFile(token).then(setD, (e) => { if (!halt(e)) setRetry((e as Error).message) })
  }, [token, halt])
  useEffect(load, [load])
  useEffect(() => { if (done || stop) { window.scrollTo({ top: 0 }); doneRef.current?.focus({ preventScroll: true }) } }, [done, stop])

  // « Votre équipe a déjà voté » dès le choix de l'équipe (ou de l'arbitre)
  const who = profile === 'captain' && v.team_id ? { profile, team_id: v.team_id } as const : profile === 'referee' && v.referee_id ? { profile, referee_id: v.referee_id } as const : null
  const whoKey = JSON.stringify(who)
  useEffect(() => {
    setAlready(''); setError('')
    if (!who) return
    let on = true
    hasVoted(token, who).then((r) => { if (on && r.voted) setAlready(r.message ?? 'Vous avez déjà voté.') }, (e) => { if (on) halt(e) })
    return () => { on = false }
  }, [whoKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<typeof v>) => { setV((x) => ({ ...x, ...p })); setError('') }
  const ask = () => {
    const miss = !profile ? 'Choisissez votre profil : capitaine ou arbitre.' : profile === 'captain' && !v.team_id ? 'Choisissez votre équipe.' : profile === 'referee' && !v.referee_id ? 'Choisissez votre nom.'
      : profile === 'captain' && (v.first_name.trim().length < 2 || v.last_name.trim().length < 2) ? 'Indiquez votre prénom et votre nom.' : already || (!v.sanction_id ? 'Choisissez une sanction.' : '')
    if (miss) setError(miss); else setConfirm(true)
  }
  const send = async () => {
    if (busy || !who) return
    setBusy(true)
    try {
      await sendVote(token, { ...(profile === 'captain' ? { profile, team_id: v.team_id, first_name: v.first_name, last_name: v.last_name } : { profile: 'referee', referee_id: v.referee_id }), sanction_id: v.sanction_id, comment: v.comment.trim(), website: v.website })
      setConfirm(false); setDone(true)
    } catch (e) {
      setConfirm(false)
      if (!halt(e)) { setError((e as Error).message); if (e instanceof CouncilError && e.state === 'voted') setAlready(e.message) }
    } finally { setBusy(false) }
  }

  if (done || stop) return (
    <Shell>
      <div className="py-10 text-center" role="status">
        {done ? <CheckCircle2 className="mx-auto size-14 text-win" aria-hidden /> : <Lock className="mx-auto size-12 text-muted-foreground" aria-hidden />}
        <h1 ref={doneRef} tabIndex={-1} className="title-caps mt-4 text-3xl outline-none">{done ? 'Merci, votre vote a été enregistré.' : stop!.title}</h1>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">{done ? 'Il ne peut plus être modifié. La décision sera communiquée par Ardentia après la fin du vote.' : stop!.text}</p>
      </div>
    </Shell>
  )
  if (!d) return <Shell>{retry ? <div role="alert" className="py-10 text-center"><p>{retry}</p><Button className="mt-4" onClick={load}>Réessayer</Button></div> : <p className="flex items-center justify-center gap-2 py-16 text-muted-foreground"><Loader2 className="size-5 animate-spin" aria-hidden />Chargement du dossier…</p>}</Shell>

  const f = d.file, chosen = d.sanctions.find((s) => s.id === v.sanction_id)
  return (
    <Shell>
      <h1 className="sr-only">Vote du conseil de discipline : {f.player_name}</h1>
      <div className="flex items-center gap-4">
        <TeamLogo team={L.team.get(f.team_id)} size="lg" />
        <div className="min-w-0"><p className="title-caps text-3xl leading-none sm:text-4xl">{f.player_name}</p><p className="mt-1.5 text-muted-foreground"><b className="text-white">{f.team_name}</b>, {f.competition}</p></div>
      </div>
      <p className="mt-4 flex items-center gap-2 text-sm"><Clock className="size-4 text-neon-soft" aria-hidden />Vote ouvert jusqu’au <b>{fmtMoment(d.ends_at)}</b></p>

      {f.match && (
        <div className="mt-5 rounded-2xl bg-night-950/50 p-4">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center text-sm font-semibold">
            <span className="flex flex-col items-center gap-1.5"><TeamLogo team={L.team.get(f.match.home_id)} size="md" />{f.match.home}</span>
            <span className="num whitespace-nowrap text-3xl">{f.match.score || '–'}</span>
            <span className="flex flex-col items-center gap-1.5"><TeamLogo team={L.team.get(f.match.away_id)} size="md" />{f.match.away}</span>
          </div>
          <p className="mt-3 text-center text-sm text-muted-foreground">{[f.match.round ? `Journée ${f.match.round}` : '', fmtDay(f.match.date)].filter(Boolean).join(', ')}</p>
        </div>
      )}
      <div className="mt-6 space-y-5">
        <div className="border-l-4 border-[#ef4444] pl-4"><h2 className="font-bold">Pourquoi le carton rouge a été donné</h2><p className="mt-1 whitespace-pre-line text-[#dce7f7]">{f.red_reason}</p></div>
        <div className="border-l-4 border-neon pl-4"><h2 className="font-bold">Pourquoi le joueur passe au conseil</h2><p className="mt-1 whitespace-pre-line text-[#dce7f7]">{f.council_reason}</p></div>
        <p className="text-sm">Article concerné : <ArtLink art={f.article.ref} className="text-sm">Art. {f.article.ref}, {f.article.title}</ArtLink></p>
      </div>

      <form className="mt-8 space-y-7" onSubmit={(e) => { e.preventDefault(); ask() }} noValidate>
        <Step title="Vous votez en tant que">
          <div role="radiogroup" aria-label="Votre profil" className="grid grid-cols-2 gap-3">
            <Choice name="profil" checked={profile === 'captain'} onChange={() => setProfile('captain')}><b>Capitaine</b></Choice>
            <Choice name="profil" checked={profile === 'referee'} onChange={() => setProfile('referee')}><b>Arbitre</b></Choice>
          </div>
          {profile === 'captain' && (
            <div className="mt-5 space-y-4">
              <div role="radiogroup" aria-label="Votre équipe">
                <p className="mb-2 font-semibold">Votre équipe</p>
                <p className="mb-3 text-sm text-muted-foreground">{d.voters ? `Pour ce dossier, seuls les capitaines ${d.voters} votent.` : 'Pré-saison : les capitaines de toutes les autres équipes votent.'}</p>
                <div className="grid gap-2 sm:grid-cols-2">{d.teams.map((t) => <Choice key={t.id} name="equipe" checked={v.team_id === t.id} onChange={() => set({ team_id: t.id })}><span className="flex items-center gap-2.5"><span aria-hidden><TeamLogo team={L.team.get(t.id)} size="sm" /></span><span className="min-w-0 break-words font-semibold">{t.name}</span></span></Choice>)}</div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">Prénom du capitaine<Input className="mt-1.5 h-12 text-base" autoComplete="given-name" maxLength={60} value={v.first_name} onChange={(e) => set({ first_name: e.target.value })} /></label>
                <label className="text-sm font-semibold">Nom du capitaine<Input className="mt-1.5 h-12 text-base" autoComplete="family-name" maxLength={60} value={v.last_name} onChange={(e) => set({ last_name: e.target.value })} /></label>
              </div>
            </div>
          )}
          {profile === 'referee' && (
            <div role="radiogroup" aria-label="Votre nom" className="mt-5 grid gap-2">
              <p className="font-semibold">Votre nom</p>
              {d.referees.map((r) => <Choice key={r.id} name="arbitre" checked={v.referee_id === r.id} onChange={() => set({ referee_id: r.id })}><b className="block">{r.name}</b><span className="text-sm text-muted-foreground">{r.roles.map((x) => (x === 'golden' ? 'Sifflet d’or' : 'Arbitre du match')).join(' et ')}</span></Choice>)}
            </div>
          )}
          {already && <p role="alert" className="mt-4 rounded-xl bg-amber-400/12 p-3 font-semibold text-amber-100">{already}</p>}
        </Step>

        <Step title="Votre sanction">
          <p className="mb-3 text-sm text-muted-foreground">Une seule réponse, de la plus légère à la plus lourde.</p>
          <div role="radiogroup" aria-label="Sanction" className="grid gap-2">{d.sanctions.map((s, i) => <Choice key={s.id} name="sanction" color={severity(i, d.sanctions.length)} checked={v.sanction_id === s.id} onChange={() => set({ sanction_id: s.id })}><b>{s.label}</b></Choice>)}</div>
          <label className="mt-5 block text-sm font-semibold">Commentaire (facultatif)
            <Textarea className="mt-1.5 min-h-24 text-base" maxLength={COMMENT_MAX} value={v.comment} onChange={(e) => set({ comment: e.target.value })} />
            <span className="mt-1 block text-right text-xs font-normal text-muted-foreground">{v.comment.length}/{COMMENT_MAX}</span>
          </label>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0" value={v.website} onChange={(e) => set({ website: e.target.value })} />
        </Step>
        {error && <p role="alert" className="rounded-xl bg-red-500/15 p-3 font-semibold text-red-100">{error}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={!!already}>Voter</Button>
        <p className="text-sm text-muted-foreground">Votre nom et votre vote sont visibles seulement par Ardentia. Les résultats ne sont pas affichés sur cette page.</p>
      </form>

      <Dialog open={confirm} onOpenChange={(o) => !busy && setConfirm(o)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Confirmer votre vote</DialogTitle><DialogDescription>Une fois envoyé, il ne peut plus être modifié.</DialogDescription></DialogHeader>
          <p className="text-lg">Vous votez : <b>{chosen?.label}</b>. Confirmer ?</p>
          <DialogFooter><Button variant="outline" size="lg" disabled={busy} onClick={() => setConfirm(false)}>Revenir</Button><Button size="lg" disabled={busy} onClick={send}>{busy && <Loader2 className="animate-spin" />}Confirmer mon vote</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Shell>
  )
}
