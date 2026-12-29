// /challenge-cup-2027/inscription — bloc Challenge Cup, photos, formulaire et coordonnées, dans le style de la page
// Compétitions d'ardentia.ma (components/cup/cup-page.css).
// La suite n'arrive qu'après l'envoi : rien de l'offre n'est affiché ni chargé avant (voir components/cup/SignupNext.tsx).
import { lazy, Suspense, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { preload } from 'react-dom'
import { Loader2, Lock } from 'lucide-react'
import { RegistrationError, inscription, type FormErrors } from '@/api/inscription'
import { useData } from '@/hooks/useData'
import { track } from '@/lib/analytics'
import { CUP_CONTACT, CUP_LOGO, CUP_PATH, EVENT_DATE, EVENT_LABEL, SOURCES, cupConfig, cupMap, cupTel, cupWhatsapp, publicPlaces, validateRegistration, type RegistrationSource } from '@/lib/challengeCup'
import type { SignupResult } from '@/lib/registrations'
import '@/components/cup/cup-page.css'

const EMPTY = { name: '', company: '', position: '', email: '', phone: '', teams: '1', players: '', message: '', consent: false, website: '' }
type Form = typeof EMPTY
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
/** bloc Challenge Cup : mêmes textes et mêmes pastilles que sur ardentia.ma */
const POINTS = [
  ['⚽', '32 équipes d’entreprises, en foot à 6'], ['📅', 'Du 29 mars au 10 mai 2027'], ['📍', 'Atlantique Club, en bord d’océan à Casablanca'],
  ['🕗', '1 match par semaine, du lundi au jeudi, entre 20h et 23h'], ['🗂️', 'Phase de groupes (3 matchs minimum), puis élimination directe'],
  ['📸', 'Arbitrage professionnel, photos et vidéos à chaque match'], ['🏆', 'Cérémonie des trophées, et le vainqueur va en Super Cup'],
]
/** [fichier, légende, texte alternatif] */
const PHOTOS = [
  ['ceremonies', 'Cérémonies sur terrain', 'Une équipe médaillée soulève la coupe au bord du terrain'],
  ['recompenses', 'Récompenses individuelles', 'Un joueur tient ses trois trophées dorés devant le mur des partenaires'],
  ['networking', 'Networking inter-entreprises', 'Deux équipes d’entreprises et l’arbitre alignés sur la pelouse, le soir'],
  ['souvenirs', 'Souvenirs entre collègues', 'Des collègues en maillot se prennent en photo après le match'],
  ['tenues', 'Tenues personnalisées', 'Deux participantes au micro, en maillot aux couleurs de leur entreprise'],
  ['photos-videos', 'Photos et vidéos d’équipe', 'Des supporters agitent les drapeaux de leur entreprise'],
  ['arbitrage', 'Arbitrage professionnel', 'L’arbitre entouré des deux capitaines avant le coup d’envoi'],
  ['assurance', 'Assurance et assistance médicale', 'L’équipe médicale intervient auprès d’un joueur au sol'],
  ['statistiques', 'Statistiques et suivi sportif', 'Un capitaine et un organisateur relisent la feuille de match'],
]
const photo = (n: string, w: number) => `/media/challenge-cup/${n}-${w}.webp`

function Field({ label, required, error, hint, full, children }: { full?: boolean; label: string; required?: boolean; error?: string; hint?: string; children: (p: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string; required?: boolean }) => ReactNode }) {
  const id = useId()
  return (
    <div className={full ? 'field full' : 'field'}>
      <label htmlFor={id}>{label}{required && <span className="req" aria-hidden> *</span>}</label>
      {children({ id, required, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-d` : undefined })}
      {(error || hint) && <p id={`${id}-d`} className={error ? 'err' : 'hint'}>{error ?? hint}</p>}
    </div>
  )
}

function Contact() {
  return (
    <aside className="contact" aria-label="Nous contacter">
      <dl>
        <div><dt>Téléphone et WhatsApp</dt><dd><a href={cupTel}>{CUP_CONTACT.phone}</a></dd></div>
        <div><dt>E-mail</dt><dd><a href={`mailto:${CUP_CONTACT.email}`}>{CUP_CONTACT.email}</a></dd></div>
        <div><dt>Adresse</dt><dd>{CUP_CONTACT.address}</dd></div>
      </dl>
      <div className="btn-row">
        <a className="btn btn-primary" href={cupWhatsapp()} target="_blank" rel="noopener noreferrer">Écrire sur WhatsApp</a>
        <a className="btn btn-ghost" href={cupMap} target="_blank" rel="noopener noreferrer">Voir sur la carte <span aria-hidden>↗</span></a>
      </div>
    </aside>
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
  const section = useRef<HTMLElement>(null)
  const [formSeen, setFormSeen] = useState(false)
  for (const n of ['archivo-condensed-900', 'inter-latin-var']) preload(`/fonts/${n}.woff2`, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  const toForm = (smooth = true) => section.current?.scrollIntoView({ behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto', block: 'start' })
  useEffect(() => { if (loc.hash === '#inscription') toForm(false) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // téléphone : la barre « Inscrire mon équipe » s'efface quand le formulaire est à l'écran
  useEffect(() => {
    if (!section.current || typeof IntersectionObserver === 'undefined') return
    const o = new IntersectionObserver(([e]) => setFormSeen(e.isIntersecting || e.boundingClientRect.top < 0))
    o.observe(section.current)
    return () => o.disconnect()
  }, [])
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

  const { taken, total } = publicPlaces(cfg), left = total - taken
  const cta = cfg.closed || next ? null : <a className="btn btn-primary" href="#inscription" onClick={(e) => { e.preventDefault(); toForm() }}>Inscrire mon équipe <span className="arrow" aria-hidden>→</span></a>
  return (
    <div className="cup">
      <section className="top" aria-label="Challenge Cup 2027">
        <div className="wrap">
          <nav aria-label="Fil d’Ariane"><ol className="crumb"><li><Link to="/">Accueil</Link></li><li>Challenge Cup 2027</li><li aria-current="page">Inscription</li></ol></nav>
          <div className="cc-block">
            <img className="cc-logo" src={CUP_LOGO} alt="Logo de la Challenge Cup" width={190} height={190} />
            <div className="cc-main">
              <p className="eyebrow">Tournoi de fin de saison</p>
              <h1>Challenge Cup 2027</h1>
              <p>1er tournoi de football inter-entreprises au Maroc.</p>
              <ul className="cc-points">{POINTS.map(([icon, t]) => <li key={t}><span aria-hidden>{icon}</span>{t}</li>)}</ul>
            </div>
            <div className="cc-side">
              <div className="cc-gauge" role="img" aria-label={`${taken} places réservées sur ${total}`}>
                <div className="cc-gauge-top"><b>{taken}<small>/{total}</small></b><span>places réservées</span></div>
                <div className="cc-bar"><i style={{ width: `${total ? Math.round((taken / total) * 100) : 0}%` }} /></div>
                <p>{left > 1 ? <>Plus que <b>{left} places</b> disponibles</> : left === 1 ? <>Plus qu’<b>une place</b> disponible</> : 'Toutes les places sont réservées'}</p>
              </div>
              {cta}
              {cfg.closed && <p><b>Inscriptions fermées</b></p>}
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="cup-photos">
        <div className="wrap">
          <div className="section-head"><p className="eyebrow">L’expérience ARDENTIA</p><h2 id="cup-photos">Bien plus qu’un <span className="hl">match</span></h2></div>
          <div className="mg-grid">
            {PHOTOS.map(([n, t, alt]) => (
              <figure key={n} className="mg-tile">
                <img src={photo(n, 600)} srcSet={[400, 600, 800].map((w) => `${photo(n, w)} ${w}w`).join(', ')} sizes="(max-width: 520px) calc(100vw - 32px), (max-width: 860px) 46vw, (max-width: 1280px) 30vw, 386px" width={800} height={600} loading="lazy" decoding="async" alt={alt} />
                <figcaption>{t}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section ref={section} id="inscription" className="section signup" aria-label="Inscription">
        <div className="wrap">
          {next?.token ? (
            <Suspense fallback={<p className="btn-row"><Loader2 className="size-5 animate-spin" aria-hidden />Chargement…</p>}>
              <SignupNext key={next.token} token={next.token} sent={next.sent} brochure={next.direct} onReady={() => toForm(false)} onAnother={() => { keep(''); setNext(null); setF(EMPTY); setErrors({}); requestAnimationFrame(() => toForm(false)) }} />
            </Suspense>
          ) : (
            <div className="split">
              <div>
                <p className="eyebrow">Inscription</p>
                <h2>Inscrivez votre équipe</h2>
                {next ? <p role="status" className="sheet"><b>Merci, votre demande d’inscription est enregistrée.</b><br />L’équipe Ardentia vous répond sous 24 à 48 heures.</p>
                  : cfg.closed ? <p className="sheet"><b>Les inscriptions sont fermées.</b><br />Écrivez-nous sur WhatsApp pour savoir si une place s’est libérée.</p>
                  : (
                    <form ref={formRef} noValidate onSubmit={submit} className="form" aria-label="Inscription à la Challenge Cup 2027">
                      <Field label="Nom et prénom" required error={errors.name}>{(p) => <input {...p} autoComplete="name" value={f.name} onChange={(x) => set({ name: x.target.value })} />}</Field>
                      <Field label="Entreprise" required error={errors.company}>{(p) => <input {...p} autoComplete="organization" value={f.company} onChange={(x) => set({ company: x.target.value })} />}</Field>
                      <Field label="Poste" error={errors.position}>{(p) => <input {...p} autoComplete="organization-title" value={f.position} onChange={(x) => set({ position: x.target.value })} />}</Field>
                      <Field label="Email professionnel" required error={errors.email}>{(p) => <input {...p} type="email" inputMode="email" autoComplete="email" value={f.email} onChange={(x) => set({ email: x.target.value })} />}</Field>
                      <Field full label="Téléphone" required error={errors.phone}>{(p) => <input {...p} type="tel" inputMode="tel" autoComplete="tel" placeholder="06 12 34 56 78" value={f.phone} onChange={(x) => set({ phone: x.target.value })} />}</Field>
                      <Field label="Type d’événement">{(p) => <span className="lock"><input {...p} readOnly value={EVENT_LABEL} /><Lock aria-hidden /></span>}</Field>
                      <Field label="Date souhaitée">{(p) => <span className="lock"><input {...p} readOnly value={EVENT_DATE} /><Lock aria-hidden /></span>}</Field>
                      <Field label="Nombre d’équipes inscrites" error={errors.teams}>{(p) => <input {...p} type="number" inputMode="numeric" min={1} max={20} value={f.teams} onChange={(x) => set({ teams: x.target.value })} />}</Field>
                      <Field label="Nombre de joueurs prévus" error={errors.players} hint="Toutes équipes confondues.">{(p) => <input {...p} type="number" inputMode="numeric" min={0} max={500} value={f.players} onChange={(x) => set({ players: x.target.value })} />}</Field>
                      <Field full label="Votre message (facultatif)">{(p) => <textarea {...p} rows={4} maxLength={2000} value={f.message} onChange={(x) => set({ message: x.target.value })} />}</Field>
                      {/* champ piège : invisible pour une personne, rempli par les robots */}
                      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Ne pas remplir<input tabIndex={-1} autoComplete="off" name="website" value={f.website} onChange={(x) => set({ website: x.target.value })} /></label></div>
                      <div className="full">
                        <label className="check"><input type="checkbox" checked={f.consent} aria-invalid={errors.consent ? true : undefined} aria-describedby={errors.consent ? 'consent-erreur' : undefined} onChange={(x) => set({ consent: x.target.checked })} /><span>J’accepte d’être contacté par Ardentia au sujet de mon inscription.<span className="req" aria-hidden> *</span></span></label>
                        {errors.consent && <p id="consent-erreur" className="err">{errors.consent}</p>}
                      </div>
                      {failure && <p role="alert" className="form-err full">{failure}</p>}
                      <div className="btn-row full">
                        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <><Loader2 className="size-5 animate-spin" aria-hidden />Envoi en cours…</> : <>Envoyer et accéder à la brochure <span className="arrow" aria-hidden>→</span></>}</button>
                        <span className="note">Réponse sous 24 à 48 heures.</span>
                      </div>
                    </form>
                  )}
              </div>
              <Contact />
            </div>
          )}
          {next?.token && <div className="step2" style={{ marginTop: 28 }}><Contact /></div>}
          <p className="mbl-note">Les résultats, classements et meilleurs joueurs sont sur <Link to="/">le site de la MBL</Link>.</p>
        </div>
      </section>
      {cta && !formSeen && <div className="cta-bar">{cta}</div>}
    </div>
  )
}
