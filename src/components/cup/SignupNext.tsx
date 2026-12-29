// Étape 2 de l'inscription Challenge Cup : brochure et choix du pack (facultatif). Chargée seulement après l'envoi du
// formulaire, ou avec le lien personnel reçu par e-mail. Les packs et les prix viennent du serveur, qui recalcule le total.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, Copy, Download, Loader2 } from 'lucide-react'
import { inscription } from '@/api/inscription'
import { track } from '@/lib/analytics'
import { CUP_PATH, cupWhatsapp } from '@/lib/challengeCup'
import { fmtDH, packName, signupMessage, type CupOffer, type Estimate, type PackId, type SignupResult, type SignupView } from '@/lib/registrations'
import { estimate } from '../../../api/_lib/cupEstimate.js'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Cela n’a pas fonctionné. Réessayez dans un instant.')
const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Casablanca' })

function EstimateLines({ e, name }: { e: Estimate; name: string }) {
  const line = (l: string, v: string) => <div><dt>{l}</dt><dd>{v}</dd></div>
  return (
    <dl className="lines">
      {line(`${name} × ${e.teams} équipe${e.teams > 1 ? 's' : ''}`, fmtDH(e.unit * e.teams))}
      {e.discount > 0 && line(`Remise de ${e.discount_rate} % dès la 2e équipe`, `− ${fmtDH(e.discount)}`)}
      {line(e.players ? `Assurance : ${e.players} joueur${e.players > 1 ? 's' : ''} × ${fmtDH(e.insurance_rate)}` : `Assurance : ${fmtDH(e.insurance_rate)} par joueur`, e.players ? fmtDH(e.insurance) : 'à ajouter')}
      <div className="sum"><dt>Total estimé HT</dt><dd data-testid="total">{fmtDH(e.total)}</dd></div>
    </dl>
  )
}

function PackCards({ offer, value, onChange }: { offer: CupOffer; value: PackId | null; onChange: (p: PackId) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <fieldset>
      <legend className="sr-only">Choix du pack</legend>
      <div className="packs">
        {offer.packs.map((p) => {
          const shown = open === p.id
          return (
            <div key={p.id} className={value === p.id ? 'pack on' : 'pack'}>
              <label>
                <input type="radio" name="pack" value={p.id} checked={value === p.id} onChange={() => onChange(p.id)} className="sr-only" />
                <span className="rank">{p.rank}<span className="dot" aria-hidden /></span>
                <span className="name">{p.name}</span>
                <span className="price"><b>{fmtDH(p.price)}</b> HT{p.per_team ? ' / équipe' : ''}</span>
              </label>
              <button type="button" className="more" aria-expanded={shown} aria-controls={`pack-${p.id}`} onClick={() => setOpen(shown ? null : p.id)}>
                <span>{shown ? 'Masquer le détail' : 'Voir le détail'}<span className="sr-only"> du pack {p.name}</span></span><ChevronDown className="size-4" aria-hidden />
              </button>
              <div id={`pack-${p.id}`} className={shown ? 'detail' : 'detail shut'}>
                {p.includes && <strong>{p.includes}</strong>}
                <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-4 text-[.9rem]">*Hors frais d’assurance joueurs ({fmtDH(offer.insurance)} / joueur).</p>
      <p className="text-[.9rem]">{offer.discount} % de remise sur chaque équipe supplémentaire, à partir de la 2e équipe.</p>
    </fieldset>
  )
}

export default function SignupNext({ token, sent, brochure, onReady, onAnother }: { token: string; sent: SignupResult | null; brochure: boolean; onReady: () => void; onAnother: () => void }) {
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
  useEffect(() => { if (ready) { onReady(); title.current?.focus({ preventScroll: true }) } }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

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
    <section className="step2 sheet" role="alert">
      <h2>Votre inscription ne s’ouvre pas</h2>
      <p>{failure}</p>
      <div className="btn-row">
        <a href={cupWhatsapp()} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Écrire sur WhatsApp</a>
        <button type="button" className="btn btn-ghost" onClick={() => void load()}>Réessayer</button>
        <button type="button" className="btn btn-ghost" onClick={onAnother}>Nouvelle inscription</button>
      </div>
    </section>
  )
  if (!v) return <p className="btn-row"><Loader2 className="size-5 animate-spin" aria-hidden />Ouverture de votre inscription…</p>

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
  const alert = (on: 'pack' | 'brochure') => problem?.on === on && <p role="alert" className="form-err mt-4">{problem.text}</p>
  const spin = <Loader2 className="size-5 animate-spin" aria-hidden />
  return (
    <div className="step2">
      <section aria-label="Inscription enregistrée">
        <p className="eyebrow">Inscription enregistrée</p>
        <h2 ref={title} tabIndex={-1}>Merci {v.first_name}, votre demande d’inscription est enregistrée.</h2>
        <p className="mb-5 mt-4">L’équipe Ardentia vous répond sous 24 à 48 heures.</p>
        <div className="btn-row">
          <button type="button" className="btn btn-primary" disabled={busy === 'brochure'} onClick={() => void download()}>{busy === 'brochure' ? spin : <Download className="size-5" aria-hidden />}Télécharger la brochure</button>
          <span className="note">PDF, 30 pages, 6,6 Mo.</span>
        </div>
        {alert('brochure')}
      </section>

      {v.pack && v.estimate && !editing ? (
        <section className="panel" aria-label="Pack choisi">
          <h3 ref={recap} tabIndex={-1}>Votre pack est enregistré</h3>
          <dl className="recap">
            {[['Entreprise', v.company], ['Pack', packName(offer, v.pack)], ['Nombre d’équipes', String(v.teams)]].map(([l, x]) => <div key={l}><dt>{l}</dt><dd>{x}</dd></div>)}
          </dl>
          <div className="total"><EstimateLines e={v.estimate} name={packName(offer, v.pack)} /><p className="mt-2">Estimation, devis définitif envoyé par Ardentia.</p></div>
          <div className="btn-row mt-6">
            <a href={cupWhatsapp(signupMessage(v.company, packName(offer, v.pack)))} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Écrire sur WhatsApp</a>
            <button type="button" className="btn btn-ghost" onClick={() => { setChoice(v.pack); setEditing(true) }}>Changer de pack</button>
          </div>
        </section>
      ) : (
        <section className="panel" aria-label="Choisissez votre pack">
          <h3>Choisissez votre pack</h3>
          <p className="mt-3">Ce choix est facultatif : votre inscription est déjà enregistrée. Vous pourrez choisir plus tard avec votre lien personnel.</p>
          <PackCards offer={offer} value={choice} onChange={setChoice} />
          <div aria-live="polite" className="total">
            {preview && picked ? <><EstimateLines e={preview} name={picked.name} /><p className="mt-2">Estimation, devis définitif envoyé par Ardentia.</p></> : <p>Choisissez un pack pour voir le total estimé HT.</p>}
          </div>
          {alert('pack')}
          <div className="btn-row mt-6">
            <button type="button" className="btn btn-primary" disabled={!choice || busy === 'pack'} onClick={() => void save()}>{busy === 'pack' && spin}Valider mon pack</button>
            {editing && <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>Garder mon pack actuel</button>}
          </div>
        </section>
      )}

      <section className="sheet" aria-label="Lien personnel">
        <h3>Revenir plus tard</h3>
        <p className="mt-3">{sent?.mailed ? 'Nous vous avons envoyé ce lien personnel par e-mail. Il' : 'Gardez ce lien personnel : il'} permet de choisir ou de changer votre pack jusqu’au {day(v.expires)}. Ne le partagez pas.</p>
        <div className="linkbox">
          <input readOnly aria-label="Lien personnel" value={link} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn btn-ghost" onClick={() => { void navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 3000) }, () => undefined) }}><Copy className="size-4" aria-hidden />{copied ? 'Lien copié' : 'Copier le lien'}</button>
        </div>
      </section>
      <button type="button" onClick={onAnother} className="textlink">Inscrire une autre entreprise</button>
    </div>
  )
}
