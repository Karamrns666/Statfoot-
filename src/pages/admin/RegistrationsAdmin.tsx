// Admin → Inscriptions : inscriptions à la Challenge Cup 2027 (privées, lues par le serveur après contrôle de l'admin).
// Le compteur de places public garde la valeur saisie ici ; il ne suit les inscriptions confirmées que si l'option est activée.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import Papa from 'papaparse'
import { AlertTriangle, ArrowDownUp, Download, FileSpreadsheet, Mail, Phone, RefreshCw, Save, Settings2, Trash2 } from 'lucide-react'
import { base44 } from '@/api/base44Client'
import { deleteRegistration, listRegistrations, saveOffer, setFreshRegistrations, updateRegistration, type RegistrationPatch } from '@/api/registrationsApi'
import { AdminPage } from '@/components/admin/AdminLayout'
import { IconWhatsapp } from '@/components/layout/SocialIcons'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toast'
import { useData } from '@/hooks/useData'
import { cn } from '@/lib/utils'
import { makeXlsx } from '@/lib/xlsx'
import { CUP_PATH, LOST_REASONS, STATUSES, cupConfig, publicPlaces, type CupConfig, type LostReason, type RegistrationStatus } from '@/lib/challengeCup'
import { LOST_LABEL, NO_PACK, SOURCE_LABEL, STATUS_META, clientWhatsapp, duplicatesOf, filterRegistrations, fmtDH, localPhone, packName, summary, type CupOffer, type PackId, type Registration, type RegistrationLog } from '@/lib/registrations'

const at = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca' })
const SELECT = 'h-11 w-full rounded-lg border border-input bg-night-950 px-3 text-sm text-white'
const Pill = ({ s }: { s: RegistrationStatus }) => <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/8 px-2.5 py-1 text-xs font-bold"><span aria-hidden className="size-2 rounded-full" style={{ background: STATUS_META[s].dot }} />{STATUS_META[s].label}</span>
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Action impossible')
function download(name: string, blob: Blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }

const HEADER = ['Date', 'Statut', 'Motif', 'Entreprise', 'Nom', 'Poste', 'E-mail', 'Téléphone', 'Pack', 'Équipes', 'Joueurs', 'Packs HT (DH)', 'Assurance (DH)', 'Total estimé HT (DH)', 'Source', 'Message', 'Notes internes', 'Pack choisi le', 'Brochure téléchargée']
const brochureText = (r: Registration) => (r.brochure_at ? `Oui (${at(r.brochure_at)})` : 'Non')
const exportRow = (offer: CupOffer | undefined) => (r: Registration) => [at(r.created_date), STATUS_META[r.status].label, r.lost_reason ? LOST_LABEL[r.lost_reason] : '', r.company, r.name, r.position, r.email, localPhone(r.phone), packName(offer, r.pack), r.teams, r.players, r.estimate?.packs ?? null, r.estimate?.insurance ?? null, r.estimate?.total ?? null, SOURCE_LABEL[r.source], r.message, r.notes, r.pack_at ? at(r.pack_at) : '', brochureText(r)]
/** CSV : une cellule saisie par un visiteur ne doit jamais être lue comme une formule par Excel */
const safe = (v: unknown) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v)

export default function RegistrationsAdmin() {
  const { settings } = useData()
  const cfg = cupConfig(settings.challenge_cup)
  const [all, setAll] = useState<Registration[] | null>(null)
  const [mail, setMail] = useState(true)
  const [offer, setOffer] = useState<CupOffer>()
  const [error, setError] = useState('')
  const [f, setF] = useState({ status: '', pack: '', q: '', asc: false })
  const [open, setOpen] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const load = useCallback(async () => {
    try { const r = await listRegistrations(); setAll(r.registrations); setMail(r.mail); setOffer(r.offer); setError('') } catch (e) { setError(errorText(e)) }
  }, [])
  useEffect(() => { void load() }, [load])
  const sum = useMemo(() => summary(all ?? []), [all])
  useEffect(() => { if (all) setFreshRegistrations(sum.by.new) }, [all, sum.by.new])
  // option « calculer automatiquement » : le nombre d'équipes confirmées (un simple chiffre) est publié dans les réglages
  useEffect(() => {
    if (!all || !cfg.places_auto || cfg.places_confirmed === sum.teams) return
    void base44.entities.Settings.update(settings.id, { challenge_cup: { ...cfg, places_confirmed: sum.teams } })
  }, [all, cfg.places_auto, cfg.places_confirmed, sum.teams]) // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => filterRegistrations(all ?? [], f), [all, f])
  const current = all?.find((r) => r.id === open)
  const patch = async (id: string, p: RegistrationPatch) => {
    const r = await updateRegistration(id, p)
    setAll((l) => (l ?? []).map((x) => (x.id === id ? r : x)))
    return r
  }
  const stamp = new Date().toISOString().slice(0, 10)
  const places = publicPlaces(cfg)
  const tile = (label: string, value: ReactNode, sub?: ReactNode, s?: RegistrationStatus) => {
    const body = <><span className="flex items-center gap-2 text-sm text-muted-foreground">{s && <span aria-hidden className="size-2.5 rounded-full" style={{ background: STATUS_META[s].dot }} />}{label}</span><span className="num mt-1 block text-3xl text-white">{value}</span>{sub && <span className="block text-xs text-muted-foreground">{sub}</span>}</>
    return s
      ? <button key={label} type="button" aria-pressed={f.status === s} onClick={() => setF({ ...f, status: f.status === s ? '' : s })} className={cn('glass rounded-2xl p-4 text-left hover:bg-white/8', f.status === s && 'ring-2 ring-neon')}>{body}</button>
      : <div key={label} className="glass rounded-2xl p-4">{body}</div>
  }
  return (
    <AdminPage title="Inscriptions" subtitle="Challenge Cup 2027 · visibles seulement par les administrateurs connectés" actions={<>
      <Button variant="outline" disabled={!offer} onClick={() => setSettingsOpen(true)}><Settings2 />Packs, prix et places</Button>
      <Button variant="outline" disabled={!list.length} onClick={() => download(`inscriptions-challenge-cup-${stamp}.xlsx`, makeXlsx('Inscriptions', HEADER, list.map(exportRow(offer))))}><FileSpreadsheet />Excel</Button>
      <Button variant="outline" disabled={!list.length} onClick={() => download(`inscriptions-challenge-cup-${stamp}.csv`, new Blob(['\ufeff' + Papa.unparse({ fields: HEADER, data: list.map((r) => exportRow(offer)(r).map(safe)) }, { delimiter: ';' })], { type: 'text/csv;charset=utf-8' }))}><Download />CSV</Button>
    </>}>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">{(['new', 'to_contact', 'quote', 'confirmed', 'lost'] as RegistrationStatus[]).map((s) => tile(STATUS_META[s].plural, sum.by[s], undefined, s))}</div>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {tile('Équipes confirmées', sum.teams)}
        {tile('Chiffre d’affaires HT estimé', fmtDH(sum.revenue), `inscriptions confirmées, hors assurance (${fmtDH(sum.insurance)})`)}
        {tile('Compteur affiché sur le site', `${places.taken}/${places.total}`, cfg.places_auto ? `calculé avec les ${sum.teams} équipes confirmées ici` : `valeur saisie à la main · ${sum.teams} équipe${sum.teams > 1 ? 's' : ''} confirmée${sum.teams > 1 ? 's' : ''} ici`)}
      </div>

      <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_180px_180px_auto_auto]">
        <Input type="search" aria-label="Rechercher une entreprise ou un nom" placeholder="Entreprise ou nom" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} className="h-11" />
        <select aria-label="Statut" className={SELECT} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">Tous les statuts</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}</select>
        <select aria-label="Pack" className={SELECT} value={f.pack} onChange={(e) => setF({ ...f, pack: e.target.value })}><option value="">Tous les packs</option><option value={NO_PACK}>Pack non choisi</option>{offer?.packs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <Button variant="outline" className="h-11" onClick={() => setF({ ...f, asc: !f.asc })}><ArrowDownUp />{f.asc ? 'Plus anciennes' : 'Plus récentes'}</Button>
        <Button variant="outline" className="h-11" onClick={load} aria-label="Actualiser la liste"><RefreshCw /></Button>
      </div>

      {error ? <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/10 p-4 text-sm">{error}</p>
        : !all ? <p className="text-sm text-muted-foreground">Chargement…</p>
          : !list.length ? <Card><CardContent className="p-6 text-sm text-muted-foreground">{all.length ? 'Aucune inscription pour ces filtres.' : <>Aucune inscription pour le moment. Elles arrivent ici dès qu’une entreprise envoie le <a className="text-neon underline" href={CUP_PATH} target="_blank" rel="noreferrer">formulaire public</a>.</>}</CardContent></Card>
            : (
              <ul aria-label="Inscriptions" className="glass divide-y divide-white/8 rounded-2xl">
                {list.map((r) => {
                  const dup = duplicatesOf(r, all).length > 0
                  return (
                    <li key={r.id}>
                      <button type="button" onClick={() => setOpen(r.id)} className="grid w-full gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-white/5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_110px_130px] sm:items-center lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_100px_190px_110px]">
                        <span className="min-w-0"><span className="flex items-center gap-2 font-semibold"><span className="truncate">{r.company}</span>{dup && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-bold text-amber-200"><AlertTriangle className="size-3" />Doublon ?</span>}</span><span className="block truncate text-sm text-muted-foreground">{r.name} · {localPhone(r.phone)}</span></span>
                        <span className="text-sm"><b className={r.pack ? undefined : 'text-amber-200'}>{r.pack ? packName(offer, r.pack) : 'Pack : non choisi'}</b> · {r.teams} équipe{r.teams > 1 ? 's' : ''}<span className="block text-muted-foreground">{at(r.created_date)}</span></span>
                        <span className="whitespace-nowrap font-semibold tabular-nums sm:text-right">{r.estimate ? fmtDH(r.estimate.total) : <span className="font-normal text-muted-foreground"><span className="sm:hidden">Total : </span>à venir</span>}</span>
                        <span className="whitespace-nowrap text-sm text-muted-foreground max-lg:sm:hidden">Brochure téléchargée : <b className={r.brochure_at ? 'text-white' : 'font-normal'}>{r.brochure_at ? 'oui' : 'non'}</b>{r.brochure_at && <span className="lg:block"> ({at(r.brochure_at)})</span>}</span>
                        <span className="sm:text-right"><Pill s={r.status} /></span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
      {all && !mail && <p className="mt-4 text-sm text-muted-foreground">Notification par e-mail non configurée sur le serveur : les nouvelles inscriptions sont signalées par le badge du menu et une alerte dans l’admin.</p>}

      {current && all && offer && <Fiche key={current.id} r={current} offer={offer} all={all} patch={(p) => patch(current.id, p)} onOpen={setOpen} onClose={() => setOpen(null)} onDelete={async () => { await deleteRegistration(current.id); setAll(all.filter((x) => x.id !== current.id)); setOpen(null); toast.success('Inscription supprimée') }} />}
      {settingsOpen && offer && <SettingsDialog cfg={cfg} offer={offer} confirmed={sum.teams} onClose={() => setSettingsOpen(false)} onSave={async (c, o) => { setOffer(await saveOffer(o)); await base44.entities.Settings.update(settings.id, { challenge_cup: { ...c, places_confirmed: sum.teams } }); toast.success('Réglages enregistrés'); setSettingsOpen(false) }} ready={!!all} />}
    </AdminPage>
  )
}

const logText = (l: RegistrationLog) => l.action === 'created' ? 'Inscription reçue'
  : l.action === 'status' ? `Statut : ${l.from ? `${STATUS_META[l.from as RegistrationStatus].label} → ` : ''}${STATUS_META[l.status!].label}${l.lost_reason ? ` (${LOST_LABEL[l.lost_reason]})` : ''}`
    : l.action === 'pack' ? `Pack : ${l.from} → ${l.to}` : l.action === 'teams' ? `Équipes : ${l.from} → ${l.to}` : l.action === 'brochure' ? 'Brochure téléchargée' : l.action === 'phone' ? 'Téléphone corrigé' : 'Notes modifiées'

function Fiche({ r, offer: catalog, all, patch, onOpen, onClose, onDelete }: { r: Registration; offer: CupOffer; all: Registration[]; patch: (p: RegistrationPatch) => Promise<Registration>; onOpen: (id: string) => void; onClose: () => void; onDelete: () => Promise<void> }) {
  const [notes, setNotes] = useState(r.notes)
  const [offer, setOffer] = useState({ pack: (r.pack ?? '') as PackId | '', teams: String(r.teams), players: r.players == null ? '' : String(r.players) })
  const [busy, setBusy] = useState(false)
  const [del, setDel] = useState(false)
  const run = async (f: () => Promise<unknown>, ok?: string) => { setBusy(true); try { await f(); if (ok) toast.success(ok) } catch (e) { toast.error(errorText(e)) } finally { setBusy(false) } }
  const dups = duplicatesOf(r, all)
  const changed = offer.pack !== (r.pack ?? '') || Number(offer.teams) !== r.teams || (offer.players === '' ? null : Number(offer.players)) !== r.players
  const e = r.estimate
  const Row = ({ l, children }: { l: string; children: ReactNode }) => <div className="min-w-0"><dt className="text-xs text-muted-foreground">{l}</dt><dd className="break-words font-semibold">{children}</dd></div>
  const link = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-bold'
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>{r.company}</DialogTitle><DialogDescription>Reçue le {at(r.created_date)} · {SOURCE_LABEL[r.source]}</DialogDescription></DialogHeader>
        {dups.length > 0 && (
          <div role="alert" className="rounded-xl bg-amber-400/12 p-3 text-sm text-amber-100"><b className="flex items-center gap-2"><AlertTriangle className="size-4" />Doublon possible</b>
            <ul className="mt-1">{dups.map((d) => <li key={d.reg.id}><button type="button" className="min-h-8 text-left underline underline-offset-4" onClick={() => onOpen(d.reg.id)}>{d.reg.company}, {at(d.reg.created_date)}</button> : {[d.phone && 'même téléphone', d.company && 'même entreprise'].filter(Boolean).join(' et ')}</li>)}</ul></div>
        )}
        <div className="flex flex-wrap gap-2">
          <a className={cn(link, 'bg-white text-night-950 hover:bg-white/90')} href={`tel:${r.phone}`}><Phone className="size-4" />Appeler</a>
          <a className={cn(link, 'bg-[#25D366] text-[#06210f] hover:brightness-110')} href={clientWhatsapp(r.phone)} target="_blank" rel="noopener noreferrer"><IconWhatsapp className="size-4" />WhatsApp</a>
          <a className={cn(link, 'border border-white/20 hover:bg-white/10')} href={`mailto:${r.email}?subject=${encodeURIComponent('Votre inscription à la Challenge Cup 2027')}`}><Mail className="size-4" />E-mail</a>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <Row l="Nom">{r.name}</Row><Row l="Poste">{r.position || 'Non précisé'}</Row><Row l="Téléphone">{localPhone(r.phone)}</Row>
          <div className="sm:col-span-3"><Row l="E-mail">{r.email}</Row></div>
          <Row l="Pack choisi le">{r.pack ? at(r.pack_at ?? r.created_date) : 'Pas encore choisi'}</Row><div className="sm:col-span-2"><Row l="Brochure téléchargée">{brochureText(r)}</Row></div>
          {r.message && <div className="sm:col-span-3"><dt className="text-xs text-muted-foreground">Message</dt><dd className="whitespace-pre-wrap break-words">{r.message}</dd></div>}
        </dl>

        <section aria-label="Statut"><h3 className="mb-2 text-sm font-bold">Statut</h3>
          <div className="flex flex-wrap gap-2">
            {STATUSES.map((s) => <button key={s} type="button" aria-pressed={r.status === s} disabled={busy} onClick={() => r.status !== s && run(() => patch({ status: s }), `Statut : ${STATUS_META[s].label}`)} className={cn('inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-bold disabled:opacity-60', r.status === s ? cn('border-transparent', STATUS_META[s].on) : 'border-white/20 hover:bg-white/10')}>{r.status !== s && <span aria-hidden className="size-2.5 rounded-full" style={{ background: STATUS_META[s].dot }} />}{STATUS_META[s].label}</button>)}
          </div>
          {r.status === 'lost' && <label className="mt-3 block max-w-xs text-xs text-muted-foreground">Motif (facultatif)<select aria-label="Motif (facultatif)" className={cn(SELECT, 'mt-1')} value={r.lost_reason ?? ''} disabled={busy} onChange={(x) => run(() => patch({ status: 'lost', lost_reason: (x.target.value || undefined) as LostReason | undefined }), 'Motif enregistré')}><option value="">Non précisé</option>{LOST_REASONS.map((l) => <option key={l} value={l}>{LOST_LABEL[l]}</option>)}</select></label>}
        </section>

        <section aria-label="Pack et total" className="rounded-xl border border-white/10 p-3">
          <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end">
            <label className="text-xs text-muted-foreground">Pack<select aria-label="Pack" className={cn(SELECT, 'mt-1')} value={offer.pack} onChange={(x) => setOffer({ ...offer, pack: x.target.value as PackId })}>{!r.pack && <option value="">Non choisi</option>}{catalog.packs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="text-xs text-muted-foreground">Équipes<Input type="number" min={1} max={20} className="mt-1 h-11" value={offer.teams} onChange={(x) => setOffer({ ...offer, teams: x.target.value })} /></label>
            <label className="text-xs text-muted-foreground">Joueurs<Input type="number" min={0} max={500} className="mt-1 h-11" value={offer.players} onChange={(x) => setOffer({ ...offer, players: x.target.value })} /></label>
            <Button className="h-11" disabled={!changed || busy || !(Number(offer.teams) >= 1)} onClick={() => run(() => patch({ ...(offer.pack ? { pack: offer.pack } : {}), teams: Number(offer.teams), players: offer.players === '' ? null : Number(offer.players) }), 'Fiche mise à jour')}><Save />Enregistrer</Button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{e ? <>Total estimé HT : <b className="text-lg text-white">{fmtDH(e.total)}</b> (packs {fmtDH(e.packs)}{e.discount > 0 ? `, remise de ${fmtDH(e.discount)} déduite` : ''}, assurance {fmtDH(e.insurance)})</> : <>Pack : <b className="text-amber-200">non choisi</b>. Le total estimé apparaît dès qu’un pack est choisi, par l’entreprise ou ici.</>}</p>
        </section>

        <label className="block text-sm font-bold">Notes internes<Textarea rows={3} maxLength={5000} className="mt-1 font-normal" value={notes} onChange={(x) => setNotes(x.target.value)} /></label>
        {notes !== r.notes && <Button size="sm" className="w-fit" disabled={busy} onClick={() => run(() => patch({ notes }), 'Notes enregistrées')}><Save />Enregistrer les notes</Button>}

        <section aria-label="Historique"><h3 className="mb-1 text-sm font-bold">Historique</h3><ul className="space-y-1 text-sm text-muted-foreground">{[...r.history].reverse().map((l, i) => <li key={i}><span className="text-white">{logText(l)}</span> · {l.by}, {at(l.at)}</li>)}</ul></section>
        <DialogFooter>
          {del ? <span className="flex flex-wrap items-center gap-2 text-sm">Supprimer définitivement cette inscription ?<Button size="sm" variant="destructive" disabled={busy} onClick={() => run(onDelete)}>Supprimer</Button><Button size="sm" variant="outline" onClick={() => setDel(false)}>Garder</Button></span>
            : <Button variant="ghost" onClick={() => setDel(true)}><Trash2 />Supprimer</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SettingsDialog({ cfg, offer, confirmed, ready, onClose, onSave }: { cfg: CupConfig; offer: CupOffer; confirmed: number; ready: boolean; onClose: () => void; onSave: (c: CupConfig, o: CupOffer) => Promise<void> }) {
  const [v, setV] = useState({ insurance: String(offer.insurance), discount: String(offer.discount), reserved: String(cfg.places_reserved), total: String(cfg.places_total), auto: cfg.places_auto, closed: cfg.closed, hidden: cfg.card_hidden })
  const [packs, setPacks] = useState(offer.packs.map((p) => ({ id: p.id, price: String(p.price), text: p.features.join('\n') })))
  const [busy, setBusy] = useState(false)
  const n = (label: string, k: 'insurance' | 'discount' | 'reserved' | 'total') => <label key={k} className="text-xs text-muted-foreground">{label}<Input type="number" min={0} className="mt-1 h-11" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>
  const sw = (label: string, help: string, k: 'auto' | 'closed' | 'hidden') => <label className="flex items-start justify-between gap-4 text-sm"><span><b>{label}</b><span className="block text-xs text-muted-foreground">{help}</span></span><Switch checked={v[k]} onCheckedChange={(x) => setV({ ...v, [k]: x })} aria-label={label} /></label>
  const setPack = (id: PackId, p: Partial<{ price: string; text: string }>) => setPacks((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const next: CupConfig = { places_reserved: Number(v.reserved), places_total: Number(v.total), places_auto: v.auto, places_confirmed: confirmed, closed: v.closed, card_hidden: v.hidden }
  const nextOffer: CupOffer = { insurance: Number(v.insurance), discount: Number(v.discount), packs: offer.packs.map((p, i) => ({ ...p, price: Number(packs[i].price), features: packs[i].text.split('\n').map((x) => x.trim()).filter(Boolean) })) }
  const bad = [...packs.map((p) => p.price), v.insurance, v.discount, v.reserved, v.total].some((x) => x.trim() === '' || !(Number(x) >= 0)) || nextOffer.discount > 100 || next.places_total < 1 || nextOffer.packs.some((p) => !p.features.length)
  const before = publicPlaces(cfg), after = publicPlaces(next)
  const save = async () => { setBusy(true); try { await onSave(next, nextOffer) } catch (e) { toast.error(errorText(e)) } finally { setBusy(false) } }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>Packs, prix et places</DialogTitle><DialogDescription>Les nouveaux prix s’appliquent aux prochains choix de pack. Les packs déjà choisis gardent leur total. Le visiteur ne voit les packs et les prix qu’après l’envoi de son inscription.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-3">{offer.packs.map((p, i) => <label key={p.id} className="text-xs text-muted-foreground">{p.name} (DH HT)<Input type="number" min={0} className="mt-1 h-11" value={packs[i].price} onChange={(e) => setPack(p.id, { price: e.target.value })} /></label>)}{n('Assurance par joueur (DH)', 'insurance')}{n('Remise dès la 2e équipe (%)', 'discount')}{n('Places réservées (saisie)', 'reserved')}{n('Places au total', 'total')}</div>
        <details className="rounded-xl border border-white/10 p-3"><summary className="min-h-8 cursor-pointer text-sm font-bold">Contenu des packs</summary>
          <div className="mt-2 space-y-3">{offer.packs.map((p, i) => <label key={p.id} className="block text-xs text-muted-foreground">{p.name}, un élément par ligne<Textarea rows={5} className="mt-1 text-sm" value={packs[i].text} onChange={(e) => setPack(p.id, { text: e.target.value })} /></label>)}</div></details>
        {sw('Calculer automatiquement à partir des inscriptions confirmées', `Désactivé : le site affiche la valeur saisie. Activé : il affiche ${Math.min(confirmed, next.places_total)}/${next.places_total}.`, 'auto')}
        {sw('Fermer les inscriptions', 'Le formulaire et le bouton du menu disparaissent.', 'closed')}
        {sw('Masquer la carte de l’accueil', 'La page d’inscription reste accessible.', 'hidden')}
        {(before.taken !== after.taken || before.total !== after.total) && !bad && <p role="status" className="rounded-xl bg-amber-400/12 p-3 text-sm text-amber-100">Le compteur public passera de {before.taken}/{before.total} à {after.taken}/{after.total}.</p>}
        <DialogFooter><Button variant="ghost" onClick={onClose}>Annuler</Button><Button disabled={bad || !ready || busy} onClick={() => void save()}><Save />Enregistrer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
