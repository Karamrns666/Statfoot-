// /challenge-cup-2027/inscription — formulaire d'inscription (à gauche) et coordonnées, récapitulatif du tournoi (à droite).
// La suite n'arrive qu'après l'envoi : rien de l'offre n'est affiché ni chargé avant (voir components/cup/SignupNext.tsx).
import { lazy, Suspense, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Award, CalendarDays, Camera, Clock, Loader2, Lock, Mail, MapPin, Phone, ShieldCheck, Trophy, Users } from 'lucide-react'
import { RegistrationError, inscription, type FormErrors } from '@/api/inscription'
import { PlacesCounter } from '@/components/cup/ChallengeCupCard'
import { IconWhatsapp } from '@/components/layout/SocialIcons'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { useData } from '@/hooks/useData'
import { track } from '@/lib/analytics'
import { cn } from '@/lib/utils'
import { CUP_CONTACT, CUP_LOGO, CUP_PATH, EVENT_DATE, EVENT_LABEL, SOURCES, cupConfig, cupMap, cupTel, cupWhatsapp, validateRegistration, type RegistrationSource } from '@/lib/challengeCup'
import type { SignupResult } from '@/lib/registrations'

const EMPTY = { name: '', company: '', position: '', email: '', phone: '', teams: '1', players: '', message: '', consent: false, website: '' }
type Form = typeof EMPTY
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
const FIELD = 'h-12 text-base sm:text-[15px]'

function Field({ label, required, error, hint, wide, children }: { wide?: boolean; label: string; required?: boolean; error?: string; hint?: string; children: (p: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string; required?: boolean }) => ReactNode }) {
  const id = useId()
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}{required && <span className="text-neon-soft" aria-hidden> *</span>}</label>
      {children({ id, required, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-d` : undefined })}
      {(error || hint) && <p id={`${id}-d`} className={cn('mt-1 text-sm', error ? 'font-semibold text-[#ffb08a]' : 'text-muted-foreground')}>{error ?? hint}</p>}
    </div>
  )
}

// étape 2 (après l'envoi, ou avec le lien personnel) : code et contenu chargés seulement à ce moment-là
const SignupNext = lazy(() => import('@/components/cup/SignupNext'))
/** suite de l'inscription en cours, gardée le temps de l'onglet (une actualisation de la page ne la perd pas) */
const KEY = 'statfoot:cc-suite'
const kept = () => { try { return sessionStorage.getItem(KEY) ?? '' } catch { return '' } }
const keep = (t: string) => { try { if (t) sessionStorage.setItem(KEY, t); else sessionStorage.removeItem(KEY) } catch { /* stockage indisponible */ } }
const fromHash = (hash: string) => { const m = /^#k=([A-Za-z0-9_-]{32,100})(&b=1)?$/.exec(hash); return m ? { token: m[1], direct: !!m[2] } : null }

export default function ChallengeCupSignup() {
  const { settings } = useData()
  const cfg = cupConfig(settings.challenge_cup)
  const loc = useLocation(), navigate = useNavigate()
  const from = (loc.state as { source?: RegistrationSource } | null)?.source
  const source = from && SOURCES.includes(from) ? from : 'direct'
  const [f, setF] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<FormErrors>({})
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [next, setNext] = useState<{ token: string; sent: SignupResult | null; direct: boolean } | null>(() => { const h = fromHash(loc.hash), t = h?.token ?? kept(); return t ? { token: t, sent: null, direct: !!h?.direct } : null })
  const client = useRef('')
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => { track('inscription_cc_ouverte', { source }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // lien personnel : le jeton quitte aussitôt l'adresse de la page (jamais envoyé au serveur du site ni à la mesure d'audience)
  useEffect(() => {
    const h = fromHash(loc.hash)
    if (!h) return
    keep(h.token)
    setNext((n) => (n?.token === h.token && n.direct === h.direct ? n : { token: h.token, sent: null, direct: h.direct }))
    navigate(CUP_PATH, { replace: true, state: loc.state })
  }, [loc.hash]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<Form>) => { setF((x) => ({ ...x, ...p })); setErrors((e) => { const n = { ...e }; for (const k of Object.keys(p)) delete n[k]; return n }) }
  const showErrors = (errs: FormErrors) => {
    setErrors(errs)
    requestAnimationFrame(() => { const el = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]'); el?.focus(); el?.scrollIntoView({ block: 'center' }) })
  }
  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    if (busy) return
    setFailure('')
    const v = validateRegistration({ ...f, source })
    if (v.errors && !f.website) { showErrors(v.errors); return }
    client.current ||= newId()
    setBusy(true)
    try {
      const r = await inscription<SignupResult>('create', { ...f, source, client_id: client.current })
      keep(r.token ?? '')
      setNext({ token: r.token ?? '', sent: r, direct: false })
      track('inscription_cc_envoyee', { equipes: Number(f.teams) })
      client.current = ''
    } catch (err) {
      if (err instanceof RegistrationError && err.errors) showErrors(err.errors)
      setFailure(err instanceof Error ? err.message : 'L’envoi n’a pas fonctionné.')
    } finally { setBusy(false) }
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0">
        {!next && <header className="mb-6">
          <h1 className="title-caps text-4xl sm:text-6xl">Inscrivez votre équipe</h1>
          <p className="mt-1 font-display text-2xl font-bold text-neon-soft sm:text-3xl">Challenge Cup 2027</p>
        </header>}

        {next?.token ? (
          <Suspense fallback={<p className="flex items-center gap-2 py-10 text-muted-foreground"><Loader2 className="size-5 animate-spin" aria-hidden />Chargement…</p>}>
            <SignupNext key={next.token} token={next.token} sent={next.sent} brochure={next.direct} onAnother={() => { keep(''); setNext(null); setF(EMPTY); setErrors({}); window.scrollTo({ top: 0 }) }} />
          </Suspense>
        ) : next ? (
          <section className="glass rounded-2xl p-6"><h1 className="title-caps text-3xl">Merci, votre demande d’inscription est enregistrée.</h1><p className="mt-2 text-muted-foreground">L’équipe Ardentia vous répond sous 24 à 48 heures.</p></section>
        ) : cfg.closed ? (
          <section className="glass rounded-2xl p-6"><h2 className="title-caps text-2xl">Les inscriptions sont fermées</h2><p className="mt-2 text-muted-foreground">Écrivez-nous sur WhatsApp pour savoir si une place s’est libérée.</p></section>
        ) : (
          <form ref={formRef} noValidate onSubmit={submit} className="glass space-y-6 rounded-2xl p-4 sm:p-6" aria-label="Inscription à la Challenge Cup 2027">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom et prénom" required error={errors.name}>{(p) => <Input {...p} className={FIELD} autoComplete="name" value={f.name} onChange={(x) => set({ name: x.target.value })} />}</Field>
              <Field label="Entreprise" required error={errors.company}>{(p) => <Input {...p} className={FIELD} autoComplete="organization" value={f.company} onChange={(x) => set({ company: x.target.value })} />}</Field>
              <Field label="Poste" error={errors.position}>{(p) => <Input {...p} className={FIELD} autoComplete="organization-title" value={f.position} onChange={(x) => set({ position: x.target.value })} />}</Field>
              <Field label="Email professionnel" required error={errors.email}>{(p) => <Input {...p} className={FIELD} type="email" inputMode="email" autoComplete="email" value={f.email} onChange={(x) => set({ email: x.target.value })} />}</Field>
              <Field wide label="Téléphone" required error={errors.phone}>{(p) => <Input {...p} className={FIELD} type="tel" inputMode="tel" autoComplete="tel" placeholder="06 12 34 56 78" value={f.phone} onChange={(x) => set({ phone: x.target.value })} />}</Field>
              <Field label="Type d’événement">{(p) => <span className="relative block"><Input {...p} readOnly value={EVENT_LABEL} className={cn(FIELD, 'cursor-default border-dashed pr-10 text-white')} /><Lock className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /></span>}</Field>
              <Field label="Date souhaitée">{(p) => <span className="relative block"><Input {...p} readOnly value={EVENT_DATE} className={cn(FIELD, 'cursor-default border-dashed pr-10 text-white')} /><Lock className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /></span>}</Field>
              <Field label="Nombre d’équipes inscrites" error={errors.teams}>{(p) => <Input {...p} className={FIELD} type="number" inputMode="numeric" min={1} max={20} value={f.teams} onChange={(x) => set({ teams: x.target.value })} />}</Field>
              <Field label="Nombre de joueurs prévus" error={errors.players} hint="Toutes équipes confondues.">{(p) => <Input {...p} className={FIELD} type="number" inputMode="numeric" min={0} max={500} value={f.players} onChange={(x) => set({ players: x.target.value })} />}</Field>
            </div>
            <Field label="Votre message (facultatif)">{(p) => <Textarea {...p} rows={4} maxLength={2000} className="text-base sm:text-[15px]" value={f.message} onChange={(x) => set({ message: x.target.value })} />}</Field>
            {/* champ piège : invisible pour une personne, rempli par les robots */}
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Ne pas remplir<input tabIndex={-1} autoComplete="off" name="website" value={f.website} onChange={(x) => set({ website: x.target.value })} /></label></div>
            <div>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm"><input type="checkbox" checked={f.consent} aria-invalid={errors.consent ? true : undefined} aria-describedby={errors.consent ? 'consent-erreur' : undefined} onChange={(x) => set({ consent: x.target.checked })} className="mt-0.5 size-5 shrink-0 accent-[#F85A00]" /><span>J’accepte d’être contacté par Ardentia au sujet de mon inscription.<span className="text-neon-soft" aria-hidden> *</span></span></label>
              {errors.consent && <p id="consent-erreur" className="text-sm font-semibold text-[#ffb08a]">{errors.consent}</p>}
            </div>
            {failure && <p role="alert" className="rounded-xl border border-[#ffb08a]/50 bg-[#ffb08a]/10 px-4 py-3 text-sm font-semibold text-[#ffd2bb]">{failure}</p>}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto">{busy ? <><Loader2 className="animate-spin" />Envoi en cours…</> : 'Envoyer et accéder à la brochure →'}</Button>
              <p className="text-sm text-muted-foreground">Réponse sous 24 à 48 heures.</p>
            </div>
          </form>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24" aria-label="Contact et informations du tournoi">
        <section className="glass rounded-2xl p-5">
          <h2 className="title-caps text-2xl">Nous contacter</h2>
          <ul className="mt-3 space-y-1 text-[15px]">
            <li><a href={cupTel} className="flex min-h-11 items-center gap-3 hover:text-neon-soft"><Phone className="size-5 shrink-0 text-neon" aria-hidden /><span><span className="block text-xs text-muted-foreground">Téléphone et WhatsApp</span><b className="whitespace-nowrap">{CUP_CONTACT.phone}</b></span></a></li>
            <li><a href={`mailto:${CUP_CONTACT.email}`} className="flex min-h-11 items-center gap-3 hover:text-neon-soft"><Mail className="size-5 shrink-0 text-neon" aria-hidden />{CUP_CONTACT.email}</a></li>
            <li className="flex min-h-11 items-center gap-3"><MapPin className="size-5 shrink-0 text-neon" aria-hidden />{CUP_CONTACT.address}</li>
          </ul>
          <div className="mt-4 grid gap-2">
            <a href={cupWhatsapp()} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 font-bold text-[#06210f] hover:brightness-110"><IconWhatsapp className="size-5" />Écrire sur WhatsApp</a>
            <Button asChild variant="outline" className="h-11"><a href={cupMap} target="_blank" rel="noopener noreferrer"><MapPin />Voir sur la carte</a></Button>
          </div>
        </section>
        <section className="glass rounded-2xl p-5">
          <div className="flex items-center gap-3"><img src={CUP_LOGO} alt="" width={64} height={64} className="size-16" /><h2 className="title-caps text-2xl">Le tournoi</h2></div>
          <ul className="mt-4 space-y-3 text-[15px]">
            {([[CalendarDays, 'Du 29 mars au 10 mai 2027'], [MapPin, 'Atlantique Club (Casablanca)'], [Users, '32 équipes en foot à 6'], [Clock, '1 match par semaine, du lundi au jeudi entre 20h et 23h'], [Trophy, 'Phase de groupes (3 matchs minimum) puis élimination directe'], [ShieldCheck, 'Arbitrage professionnel'], [Camera, 'Photos et vidéos'], [Award, 'Cérémonie des trophées']] as const).map(([Icon, t]) => <li key={t} className="flex gap-3"><Icon className="mt-0.5 size-5 shrink-0 text-neon" aria-hidden />{t}</li>)}
          </ul>
          <PlacesCounter className="mt-5 border-t border-white/10 pt-4" />
        </section>
      </aside>
    </div>
  )
}
