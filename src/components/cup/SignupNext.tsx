// Étape 2 de l'inscription Challenge Cup : brochure et choix du pack (facultatif). Chargée seulement après l'envoi du
// formulaire, ou avec le lien personnel reçu par e-mail. Les packs et les prix viennent du serveur, qui recalcule le total.
import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, ChevronDown, Copy, Download, Loader2 } from 'lucide-react'
import { inscription } from '@/api/inscription'
import { IconWhatsapp } from '@/components/layout/SocialIcons'
import { Button } from '@/components/ui/button'
import { track } from '@/lib/analytics'
import { CUP_PATH, cupWhatsapp } from '@/lib/challengeCup'
import { fmtDH, packName, signupMessage, type CupOffer, type Estimate, type PackId, type SignupResult, type SignupView } from '@/lib/registrations'
import { cn } from '@/lib/utils'
import { estimate } from '../../../api/_lib/cupEstimate.js'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Cela n’a pas fonctionné. Réessayez dans un instant.')
const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Casablanca' })

function EstimateLines({ e, name }: { e: Estimate; name: string }) {
  const Line = ({ l, v }: { l: string; v: string }) => <div className="flex justify-between gap-4 py-1"><dt>{l}</dt><dd className="whitespace-nowrap font-semibold tabular-nums text-white">{v}</dd></div>
  return (
    <dl className="text-sm text-muted-foreground">
      <Line l={`${name} × ${e.teams} équipe${e.teams > 1 ? 's' : ''}`} v={fmtDH(e.unit * e.teams)} />
      {e.discount > 0 && <Line l={`Remise de ${e.discount_rate} % dès la 2e équipe`} v={`− ${fmtDH(e.discount)}`} />}
      <Line l={e.players ? `Assurance : ${e.players} joueur${e.players > 1 ? 's' : ''} × ${fmtDH(e.insurance_rate)}` : `Assurance : ${fmtDH(e.insurance_rate)} par joueur`} v={e.players ? fmtDH(e.insurance) : 'à ajouter'} />
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-white/10 pt-3"><dt className="font-semibold text-white">Total estimé HT</dt><dd className="num whitespace-nowrap text-3xl text-white" data-testid="total">{fmtDH(e.total)}</dd></div>
    </dl>
  )
}

function PackCards({ offer, value, onChange }: { offer: CupOffer; value: PackId | null; onChange: (p: PackId) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <fieldset>
      <legend className="sr-only">Choix du pack</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {offer.packs.map((p) => {
          const on = value === p.id, shown = open === p.id
          return (
            <div key={p.id} className={cn('flex flex-col overflow-hidden rounded-2xl border-2 bg-night-950/40 transition-colors', on ? 'border-[var(--pack)] bg-white/[.06]' : 'border-white/12 hover:border-white/30')} style={{ '--pack': p.color } as React.CSSProperties}>
              <label className="flex cursor-pointer items-start gap-3 p-4 has-focus-visible:outline-2 has-focus-visible:-outline-offset-4 has-focus-visible:outline-white">
                <input type="radio" name="pack" value={p.id} checked={on} onChange={() => onChange(p.id)} className="peer sr-only" />
                <span aria-hidden className={cn('mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-[var(--pack)]' : 'border-white/40')}>{on && <span className="size-2.5 rounded-full bg-[var(--pack)]" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[var(--pack)]">{p.rank}</span>
                  <span className="block font-display text-2xl font-black uppercase leading-tight">{p.name}</span>
                  <span className="mt-1 block text-sm text-muted-foreground"><b className="num text-2xl font-normal text-white">{fmtDH(p.price)}</b> HT{p.per_team ? ' / équipe' : ''}</span>
                </span>
              </label>
              <button type="button" aria-expanded={shown} aria-controls={`pack-${p.id}`} onClick={() => setOpen(shown ? null : p.id)} className="mx-4 mb-3 inline-flex min-h-11 items-center justify-between rounded-lg border border-white/15 px-3 text-sm font-semibold sm:hidden">
                {shown ? 'Masquer le détail' : 'Voir le détail'}<span className="sr-only"> du pack {p.name}</span><ChevronDown className={cn('size-4 transition-transform', shown && 'rotate-180')} aria-hidden />
              </button>
              <div id={`pack-${p.id}`} className={cn('px-4 pb-4 text-sm leading-snug sm:block', !shown && 'hidden')}>
                {p.includes && <p className="mb-2 font-semibold">{p.includes}</p>}
                <ul className="space-y-1.5 text-[#c9d8ef]">{p.features.map((f) => <li key={f} className="flex gap-2"><span aria-hidden className="mt-[.45em] size-1.5 shrink-0 rounded-full bg-[var(--pack)]" />{f}</li>)}</ul>
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">*Hors frais d’assurance joueurs ({fmtDH(offer.insurance)} / joueur).</p>
      <p className="text-sm text-muted-foreground">{offer.discount} % de remise sur chaque équipe supplémentaire, à partir de la 2e équipe.</p>
    </fieldset>
  )
}

export default function SignupNext({ token, sent, brochure, onAnother }: { token: string; sent: SignupResult | null; brochure: boolean; onAnother: () => void }) {
  const [v, setV] = useState<SignupView | null>(sent?.offer ? (sent as SignupView) : null)
  const [failure, setFailure] = useState('')
  const [choice, setChoice] = useState<PackId | null>(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState<'' | 'pack' | 'brochure'>('')
  const [problem, setProblem] = useState<{ on: 'pack' | 'brochure'; text: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const title = useRef<HTMLHeadingElement>(null), recap = useRef<HTMLHeadingElement>(null), auto = useRef(false)

  const load = useCallback(async () => {
    setFailure('')
    try { setV(await inscription<SignupView>('open', { token })) } catch (e) { setFailure(errorText(e)) }
  }, [token])
  useEffect(() => { if (!v) void load() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const ready = !!v
  useEffect(() => { if (ready) { window.scrollTo({ top: 0 }); title.current?.focus({ preventScroll: true }) } }, [ready])

  const download = useCallback(async () => {
    setBusy('brochure'); setProblem(null)
    try {
      const { url } = await inscription<{ url: string }>('brochure', { token })
      const a = document.createElement('a')
      a.href = url; a.download = 'CHALLENGE_CUP_2027.pdf'; a.rel = 'noopener noreferrer'
      document.body.appendChild(a); a.click(); a.remove()
      track('brochure_cc_telechargee')
    } catch (e) { setProblem({ on: 'brochure', text: errorText(e) }) } finally { setBusy('') }
  }, [token])
  // lien « Télécharger la brochure » de l'e-mail : téléchargement lancé dès l'ouverture
  useEffect(() => { if (ready && brochure && !auto.current) { auto.current = true; void download() } }, [ready, brochure, download])

  if (failure) return (
    <section className="glass rounded-2xl p-5 sm:p-7" role="alert">
      <h1 className="title-caps text-3xl sm:text-4xl">Votre inscription ne s’ouvre pas</h1>
      <p className="mt-2 text-muted-foreground">{failure}</p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <a href={cupWhatsapp()} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-6 font-bold text-[#06210f] hover:brightness-110"><IconWhatsapp className="size-5" />Écrire sur WhatsApp</a>
        <Button variant="outline" size="lg" onClick={() => void load()}>Réessayer</Button>
        <Button variant="ghost" size="lg" onClick={onAnother}>Nouvelle inscription</Button>
      </div>
    </section>
  )
  if (!v) return <p className="flex items-center gap-2 py-10 text-muted-foreground"><Loader2 className="size-5 animate-spin" aria-hidden />Ouverture de votre inscription…</p>

  const offer = v.offer, picked = offer.packs.find((p) => p.id === choice)
  const preview = picked ? estimate({ unit: picked.price, discount: offer.discount, insurance: offer.insurance }, v.teams, v.players) : null
  const link = `${location.origin}${CUP_PATH}#k=${token}`
  const save = async () => {
    if (!choice) return
    setBusy('pack'); setProblem(null)
    try {
      const n = await inscription<SignupView>('choose', { token, pack: choice })
      setV(n); setEditing(false)
      track('pack_cc_choisi', { pack: packName(n.offer, n.pack), equipes: n.teams })
      requestAnimationFrame(() => { recap.current?.focus({ preventScroll: true }); recap.current?.scrollIntoView({ block: 'center' }) })
    } catch (e) { setProblem({ on: 'pack', text: errorText(e) }) } finally { setBusy('') }
  }
  const alert = (on: 'pack' | 'brochure') => problem?.on === on && <p role="alert" className="mt-3 rounded-xl border border-[#ffb08a]/50 bg-[#ffb08a]/10 px-4 py-3 text-sm font-semibold text-[#ffd2bb]">{problem.text}</p>
  return (
    <div className="space-y-6">
      <section className="glass rounded-2xl p-5 sm:p-7" aria-label="Inscription enregistrée">
        <CheckCircle2 className="size-10 text-win" aria-hidden />
        <h1 ref={title} tabIndex={-1} className="title-caps mt-3 text-3xl outline-none sm:text-5xl">Merci {v.first_name}, votre demande d’inscription est enregistrée.</h1>
        <p className="mt-2 text-muted-foreground">L’équipe Ardentia vous répond sous 24 à 48 heures.</p>
        <Button size="lg" className="mt-5 w-full sm:w-auto" disabled={busy === 'brochure'} onClick={() => void download()}>{busy === 'brochure' ? <Loader2 className="animate-spin" /> : <Download />}Télécharger la brochure</Button>
        <p className="mt-2 text-sm text-muted-foreground">PDF, 30 pages, 6,6 Mo.</p>
        {alert('brochure')}
      </section>

      {v.pack && v.estimate && !editing ? (
        <section className="glass rounded-2xl p-5 sm:p-7" aria-label="Pack choisi">
          <h2 ref={recap} tabIndex={-1} className="title-caps text-3xl outline-none">Votre pack est enregistré</h2>
          <dl className="mt-5 grid gap-4 sm:grid-cols-3">
            {[['Entreprise', v.company], ['Pack', packName(offer, v.pack)], ['Nombre d’équipes', String(v.teams)]].map(([l, x]) => <div key={l} className="min-w-0"><dt className="text-sm text-muted-foreground">{l}</dt><dd className="break-words text-lg font-bold">{x}</dd></div>)}
          </dl>
          <div className="mt-5 rounded-xl border border-white/10 bg-night-950/40 p-4"><EstimateLines e={v.estimate} name={packName(offer, v.pack)} /><p className="mt-2 text-sm text-muted-foreground">Estimation, devis définitif envoyé par Ardentia.</p></div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <a href={cupWhatsapp(signupMessage(v.company, packName(offer, v.pack)))} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-6 font-bold text-[#06210f] hover:brightness-110"><IconWhatsapp className="size-5" />Écrire sur WhatsApp</a>
            <Button variant="outline" size="lg" onClick={() => { setChoice(v.pack); setEditing(true) }}>Changer de pack</Button>
          </div>
        </section>
      ) : (
        <section className="glass rounded-2xl p-4 sm:p-6" aria-label="Choisissez votre pack">
          <h2 className="title-caps text-3xl sm:text-4xl">Choisissez votre pack</h2>
          <p className="mb-4 mt-1 text-muted-foreground">Ce choix est facultatif : votre inscription est déjà enregistrée. Vous pourrez choisir plus tard avec votre lien personnel.</p>
          <PackCards offer={offer} value={choice} onChange={setChoice} />
          <div aria-live="polite" className="mt-5 rounded-2xl border border-white/10 bg-night-950/50 p-4 sm:p-5">
            {preview && picked ? <><EstimateLines e={preview} name={picked.name} /><p className="mt-2 text-sm text-muted-foreground">Estimation, devis définitif envoyé par Ardentia.</p></> : <p className="text-sm text-muted-foreground">Choisissez un pack pour voir le total estimé HT.</p>}
          </div>
          {alert('pack')}
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" className="w-full sm:w-auto" disabled={!choice || busy === 'pack'} onClick={() => void save()}>{busy === 'pack' && <Loader2 className="animate-spin" />}Valider mon pack</Button>
            {editing && <Button size="lg" variant="ghost" onClick={() => setEditing(false)}>Garder mon pack actuel</Button>}
          </div>
        </section>
      )}

      <section className="glass rounded-2xl p-5" aria-label="Lien personnel">
        <h2 className="text-lg font-bold">Revenir plus tard</h2>
        <p className="mt-1 text-sm text-muted-foreground">{sent?.mailed ? 'Nous vous avons envoyé ce lien personnel par e-mail. Il' : 'Gardez ce lien personnel : il'} permet de choisir ou de changer votre pack jusqu’au {day(v.expires)}. Ne le partagez pas.</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input readOnly aria-label="Lien personnel" value={link} onFocus={(e) => e.target.select()} className="h-11 w-full min-w-0 shrink-0 truncate rounded-lg sm:w-auto sm:flex-1 border border-input bg-night-950 px-3 text-sm text-muted-foreground" />
          <Button variant="outline" className="h-11" onClick={() => { void navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 3000) }, () => undefined) }}><Copy />{copied ? 'Lien copié' : 'Copier le lien'}</Button>
        </div>
      </section>
      <button type="button" onClick={onAnother} className="min-h-11 text-sm font-semibold text-muted-foreground underline underline-offset-4 hover:text-white">Inscrire une autre entreprise</button>
    </div>
  )
}
