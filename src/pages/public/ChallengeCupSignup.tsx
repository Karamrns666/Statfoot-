// /challenge-cup-2027/inscription — formulaire d'inscription (à gauche) et coordonnées, récapitulatif du tournoi (à droite).
// Le total affiché est une estimation : le serveur le recalcule avec les prix de l'admin (voir api/_lib/registrations.js).
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { CalendarDays, CheckCircle2, ChevronDown, Clock, Download, Loader2, Lock, Mail, MapPin, Phone, Trophy, Users } from 'lucide-react'
import { RegistrationError, submitRegistration, type FormErrors } from '@/api/registrationsApi'
import { PlacesCounter } from '@/components/cup/ChallengeCupCard'
import { IconWhatsapp } from '@/components/layout/SocialIcons'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { useData } from '@/hooks/useData'
import { track } from '@/lib/analytics'
import { cn } from '@/lib/utils'
import { CUP_BROCHURE, CUP_CONTACT, CUP_LOGO, EVENT_DATE, EVENT_LABEL, PACKS, PACK_NAMES, SOURCES, cupConfig, cupMap, cupTel, cupWhatsapp, estimate, fmtDH, signupMessage, validateRegistration, type CupConfig, type Estimate, type PackId, type RegistrationSource } from '@/lib/challengeCup'

const EMPTY = { name: '', company: '', position: '', email: '', phone: '', teams: '1', players: '', pack: '' as PackId | '', message: '', consent: false, website: '' }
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

export function EstimateLines({ e, pack }: { e: Estimate; pack: PackId }) {
  const Line = ({ l, v, strong }: { l: string; v: string; strong?: boolean }) => <div className={cn('flex justify-between gap-4 py-1', strong && 'text-white')}><dt>{l}</dt><dd className="whitespace-nowrap font-semibold tabular-nums text-white">{v}</dd></div>
  return (
    <dl className="text-sm text-muted-foreground">
      <Line l={`${PACK_NAMES[pack]} × ${e.teams} équipe${e.teams > 1 ? 's' : ''}`} v={fmtDH(e.unit * e.teams)} />
      {e.discount > 0 && <Line l={`Remise de ${e.discount_rate} % dès la 2e équipe`} v={`− ${fmtDH(e.discount)}`} />}
      <Line l={e.players ? `Assurance : ${e.players} joueur${e.players > 1 ? 's' : ''} × ${fmtDH(e.insurance_rate)}` : `Assurance : ${fmtDH(e.insurance_rate)} par joueur`} v={e.players ? fmtDH(e.insurance) : 'à ajouter'} />
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-white/10 pt-3"><dt className="font-semibold text-white">Total estimé HT</dt><dd className="num whitespace-nowrap text-3xl text-white" data-testid="total">{fmtDH(e.total)}</dd></div>
    </dl>
  )
}

function PackCards({ cfg, value, onChange, error }: { cfg: CupConfig; value: string; onChange: (p: PackId) => void; error?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <fieldset aria-describedby={error ? 'pack-erreur' : undefined}>
      <legend className="mb-2 text-sm font-semibold">Choix du pack<span className="text-neon-soft" aria-hidden> *</span></legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {PACKS.map((p) => {
          const on = value === p.id, shown = open === p.id
          return (
            <div key={p.id} className={cn('flex flex-col overflow-hidden rounded-2xl border-2 bg-night-950/40 transition-colors', on ? 'border-[var(--pack)] bg-white/[.06]' : 'border-white/12 hover:border-white/30')} style={{ '--pack': p.color } as React.CSSProperties}>
              <label className="flex cursor-pointer items-start gap-3 p-4 has-focus-visible:outline-2 has-focus-visible:-outline-offset-4 has-focus-visible:outline-white">
                <input type="radio" name="pack" value={p.id} checked={on} onChange={() => onChange(p.id)} className="peer sr-only" />
                <span aria-hidden className={cn('mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-[var(--pack)]' : 'border-white/40')}>{on && <span className="size-2.5 rounded-full bg-[var(--pack)]" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[var(--pack)]">{p.rank}</span>
                  <span className="block font-display text-2xl font-black uppercase leading-tight">{p.name}</span>
                  <span className="mt-1 block text-sm text-muted-foreground"><b className="num text-2xl font-normal text-white">{fmtDH(cfg.prices[p.id])}</b> HT{p.perTeam ? ' / équipe' : ''}</span>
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
      {error && <p id="pack-erreur" className="mt-2 text-sm font-semibold text-[#ffb08a]">{error}</p>}
      <p className="mt-3 text-sm text-muted-foreground">*Hors frais d’assurance joueurs ({fmtDH(cfg.insurance)} / joueur).</p>
      <p className="text-sm text-muted-foreground">{cfg.discount} % de remise sur chaque équipe supplémentaire inscrite ou parrainée, à partir de la 2e équipe.</p>
    </fieldset>
  )
}

export default function ChallengeCupSignup() {
  const { settings } = useData()
  const cfg = cupConfig(settings.challenge_cup)
  const from = (useLocation().state as { source?: RegistrationSource } | null)?.source
  const source = from && SOURCES.includes(from) ? from : 'direct'
  const [f, setF] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<FormErrors>({})
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ company: string; pack: PackId; e: Estimate } | null>(null)
  const client = useRef('')
  const formRef = useRef<HTMLFormElement>(null), doneRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => { track('inscription_cc_ouverte', { source }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (done) { window.scrollTo({ top: 0 }); doneRef.current?.focus({ preventScroll: true }) } }, [done])

  const set = (p: Partial<Form>) => { setF((x) => ({ ...x, ...p })); setErrors((e) => { const n = { ...e }; for (const k of Object.keys(p)) delete n[k]; return n }) }
  const e = f.pack ? estimate(cfg, f.pack, f.teams, f.players) : null
  const showErrors = (errs: FormErrors) => {
    setErrors(errs)
    requestAnimationFrame(() => { const el = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid] input'); el?.focus(); el?.scrollIntoView({ block: 'center' }) })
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
      const r = await submitRegistration({ ...f, source, client_id: client.current })
      const pack = f.pack as PackId
      setDone({ company: f.company.trim(), pack, e: r.estimate ?? estimate(cfg, pack, f.teams, f.players) })
      track('inscription_cc_envoyee', { pack, equipes: Number(f.teams) })
      client.current = ''
    } catch (err) {
      if (err instanceof RegistrationError && err.errors) showErrors(err.errors)
      setFailure(err instanceof Error ? err.message : 'L’envoi n’a pas fonctionné.')
    } finally { setBusy(false) }
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0">
        <header className="mb-6">
          <h1 className="title-caps text-4xl sm:text-6xl">Inscrivez votre équipe</h1>
          <p className="mt-1 font-display text-2xl font-bold text-neon-soft sm:text-3xl">Challenge Cup 2027</p>
        </header>

        {done ? (
          <section className="glass rounded-2xl p-5 sm:p-7" aria-label="Confirmation">
            <CheckCircle2 className="size-10 text-win" aria-hidden />
            <h2 ref={doneRef} tabIndex={-1} className="title-caps mt-3 text-3xl outline-none">Votre inscription est bien envoyée</h2>
            <p className="mt-2 text-muted-foreground">Merci ! L’équipe Ardentia vous répond sous 24 à 48 heures avec le devis définitif.</p>
            <dl className="mt-5 grid gap-4 sm:grid-cols-3">
              {[['Entreprise', done.company], ['Pack', PACK_NAMES[done.pack]], ['Nombre d’équipes', String(done.e.teams)]].map(([l, v]) => <div key={l}><dt className="text-sm text-muted-foreground">{l}</dt><dd className="break-words text-lg font-bold">{v}</dd></div>)}
            </dl>
            <div className="mt-5 rounded-xl border border-white/10 bg-night-950/40 p-4"><EstimateLines e={done.e} pack={done.pack} /><p className="mt-2 text-sm text-muted-foreground">Estimation, devis définitif envoyé par Ardentia.</p></div>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <a href={cupWhatsapp(signupMessage(done.company, done.pack))} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-6 font-bold text-[#06210f] hover:brightness-110"><IconWhatsapp className="size-5" />Écrire sur WhatsApp</a>
              <Button asChild variant="outline" size="lg"><a href={CUP_BROCHURE} download="CHALLENGE_CUP_2027.pdf"><Download />Télécharger la brochure</a></Button>
            </div>
            <button type="button" onClick={() => { setDone(null); setF(EMPTY); setErrors({}) }} className="mt-5 min-h-11 text-sm font-semibold text-muted-foreground underline underline-offset-4 hover:text-white">Inscrire une autre entreprise</button>
          </section>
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
              <Field label="Nombre de joueurs prévus" error={errors.players} hint="Toutes équipes confondues, pour l’assurance.">{(p) => <Input {...p} className={FIELD} type="number" inputMode="numeric" min={0} max={500} value={f.players} onChange={(x) => set({ players: x.target.value })} />}</Field>
            </div>
            <div data-invalid={errors.pack ? '' : undefined}><PackCards cfg={cfg} value={f.pack} onChange={(pack) => set({ pack })} error={errors.pack} /></div>
            <div aria-live="polite" className="rounded-2xl border border-white/10 bg-night-950/50 p-4 sm:p-5">
              {e && f.pack ? <><EstimateLines e={e} pack={f.pack} /><p className="mt-2 text-sm text-muted-foreground">Estimation, devis définitif envoyé par Ardentia.</p></> : <p className="text-sm text-muted-foreground">Choisissez un pack pour voir le total estimé HT.</p>}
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
              <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto">{busy ? <><Loader2 className="animate-spin" />Envoi en cours…</> : 'Envoyer mon inscription →'}</Button>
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
            {([[CalendarDays, 'Du 29 mars au 10 mai 2027'], [MapPin, 'Atlantique Club (Casablanca)'], [Users, '32 équipes en foot à 6'], [Clock, '1 match par semaine, du lundi au jeudi entre 20h et 23h'], [Trophy, 'Phase de groupes (3 matchs minimum) puis élimination directe']] as const).map(([Icon, t]) => <li key={t} className="flex gap-3"><Icon className="mt-0.5 size-5 shrink-0 text-neon" aria-hidden />{t}</li>)}
          </ul>
          <PlacesCounter className="mt-5 border-t border-white/10 pt-4" />
          <Button asChild variant="outline" className="mt-4 h-11 w-full"><a href={CUP_BROCHURE} download="CHALLENGE_CUP_2027.pdf"><Download />Télécharger la brochure (PDF, 6,6 Mo)</a></Button>
        </section>
      </aside>
    </div>
  )
}
