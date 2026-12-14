// Admin → Accidents : toutes les déclarations (privées), statuts, e-mail de déclaration généré automatiquement.
// Accès contrôlé par le serveur (super-admins + responsables accidents). Rien n'est envoyé sans un clic de l'admin.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Copy, FileDown, Mail, Paperclip, Send, Settings2, ShieldAlert } from 'lucide-react'
import { base44 } from '@/api/base44Client'
import { accidentsApi, loadAccidentAccess, setAccidentUser, type ListResult } from '@/api/accidentsApi'
import { useData, useLookup } from '@/hooks/useData'
import { useAuth } from '@/hooks/useAuth'
import { AdminPage } from '@/components/admin/AdminLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PlayerAvatar } from '@/components/league/Identity'
import { toast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { CIN_BLANK, MOMENT_LABEL, SEVERITY_LABEL, STATUS_LABEL, STATUS_ORDER, TYPE_LABEL, accidentEmail, insuranceAlert, mailtoLink, matchDay, type Accident, type AccidentSettings, type AccidentStatus } from '@/lib/accidents'

const SEV_COLOR = { light: 'bg-sky-500/15 text-sky-200', medium: 'bg-amber-400/15 text-amber-200', serious: 'bg-red-500/20 text-red-200' } as const
const STATUS_COLOR: Record<AccidentStatus, string> = { new: 'bg-neon/15 text-neon', email_ready: 'bg-sky-500/15 text-sky-200', sent: 'bg-violet-500/15 text-violet-200', follow_up: 'bg-amber-400/15 text-amber-200', closed: 'bg-white/10 text-muted-foreground' }
const fmtAt = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca' }) : '')
const HOW = { copy: 'E-mail copié', mailto: 'Ouvert dans la messagerie', site: 'Envoyé depuis le site', pdf: 'PDF exporté' } as const

export default function AccidentsAdmin() {
  const { user } = useAuth()
  const { db } = useData()
  const L = useLookup()
  const [data, setData] = useState<ListResult | null>(null)
  const [denied, setDenied] = useState<string | null>(null)
  const [f, setF] = useState({ season: '', comp: '', team: '', status: '' })
  const [open, setOpen] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  setAccidentUser(user?.email)
  const load = useCallback(async () => {
    try { setData(await accidentsApi<ListResult>('list')); setDenied(null) } catch (e) { setDenied(e instanceof Error ? e.message : 'Accès refusé') }
  }, [])
  useEffect(() => { void load() }, [load])
  const matchOf = (id: string) => db.Match.find((m) => m.id === id)
  const list = useMemo(() => (data?.accidents ?? []).filter((a) => {
    const m = matchOf(a.match_id)
    return (!f.season || (a.season_id ?? m?.season_id) === f.season) && (!f.comp || (a.competition_id ?? m?.competition_id) === f.comp) && (!f.team || a.team_id === f.team) && (!f.status || a.status === f.status)
  }).sort((a, b) => b.created_at.localeCompare(a.created_at)), [data, f, db.Match]) // eslint-disable-line react-hooks/exhaustive-deps
  const updateLocal = (a: Accident) => { setData((d) => (d ? { ...d, accidents: d.accidents.map((x) => (x.id === a.id ? { ...x, ...a, files: x.files } : x)) } : d)); void loadAccidentAccess(true) }

  if (denied) return <AdminPage title="Accidents" subtitle="Déclarations d’accident et de blessure"><Card><CardContent className="flex items-center gap-3 p-6"><ShieldAlert className="size-6 text-amber-300" /><div><div className="font-semibold">Accès réservé</div><p className="text-sm text-muted-foreground">{denied} Les déclarations contiennent des données de santé et des numéros de CIN : seuls les super-admins et les responsables accidents y ont accès.</p></div></CardContent></Card></AdminPage>
  const sel = (label: string, value: string, onChange: (v: string) => void, options: [string, string][]) => (
    <label className="text-xs text-muted-foreground">{label}<select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-white/15 bg-night-950 px-2 text-sm text-white"><option value="">Toutes</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
  )
  return (
    <AdminPage title="Accidents" subtitle="Déclarations d’accident et de blessure (privées · loi 09-08)" actions={<Button variant="outline" onClick={() => setSettingsOpen(true)}><Settings2 />Paramètres</Button>}>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {sel('Saison', f.season, (v) => setF({ ...f, season: v }), db.Season.map((s) => [s.id, s.name]))}
        {sel('Compétition', f.comp, (v) => setF({ ...f, comp: v }), db.Competition.filter((c) => !f.season || c.season_id === f.season).map((c) => [c.id, c.name]))}
        {sel('Équipe', f.team, (v) => setF({ ...f, team: v }), [...new Set((data?.accidents ?? []).map((a) => a.team_id))].map((id) => [id, L.team.get(id)?.name ?? id]))}
        {sel('Statut', f.status, (v) => setF({ ...f, status: v }), STATUS_ORDER.map((s) => [s, STATUS_LABEL[s]]))}
      </div>
      {!data ? <p className="text-sm text-muted-foreground">Chargement…</p> : !list.length ? <Card><CardContent className="p-6 text-sm text-muted-foreground">Aucune déclaration{f.season || f.comp || f.team || f.status ? ' pour ces filtres' : ''}. Elles sont saisies dans le match centre, à la fin de chaque match.</CardContent></Card> : (
        <Card><CardContent className="divide-y divide-white/5 p-1 sm:p-2" role="list" aria-label="Déclarations">
          {list.map((a) => {
            const m = matchOf(a.match_id), p = L.player.get(a.player_id), t = L.team.get(a.team_id)
            return (
              <button key={a.id} role="listitem" onClick={() => setOpen(a.id)} className="flex w-full flex-wrap items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-white/[.04]">
                <PlayerAvatar player={p} team={t} size={36} />
                <div className="min-w-0 flex-1"><div className="truncate font-semibold">{p ? `${p.first_name} ${p.last_name}` : 'Joueur'} <span className="text-xs font-normal text-muted-foreground">· {t?.name}</span></div>
                  <div className="truncate text-xs text-muted-foreground">{matchDay(m?.date)} · {L.team.get(m?.home_team_id ?? '')?.short_name} – {L.team.get(m?.away_team_id ?? '')?.short_name} · {TYPE_LABEL[a.type]}</div></div>
                <span className={cn('rounded-full px-2 py-0.5 text-xs', SEV_COLOR[a.severity])}>{SEVERITY_LABEL[a.severity]}</span>
                <span className={cn('rounded-full px-2 py-0.5 text-xs', STATUS_COLOR[a.status])}>{STATUS_LABEL[a.status]}</span>
              </button>
            )
          })}
        </CardContent></Card>
      )}
      {open && data && <AccidentDetail id={open} settings={data.settings} mail={data.mail} onClose={() => setOpen(null)} onChange={updateLocal} />}
      {settingsOpen && data && <SettingsDialog settings={data.settings} superAdmin={user?.role === 'super_admin'} onClose={() => setSettingsOpen(false)} onSaved={(s) => setData({ ...data, settings: { ...data.settings, ...s } })} />}
    </AdminPage>
  )
}

function AccidentDetail({ id, settings, mail, onClose, onChange }: { id: string; settings: AccidentSettings; mail: boolean; onClose: () => void; onChange: (a: Accident) => void }) {
  const { db } = useData()
  const L = useLookup()
  const [a, setA] = useState<Accident | null>(null)
  const [to, setTo] = useState(''), [subject, setSubject] = useState(''), [body, setBody] = useState('')
  const [cin, setCin] = useState(''), [saveCin, setSaveCin] = useState(true)
  const [edited, setEdited] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { accidentsApi<{ accident: Accident }>('get', { id }).then((r) => setA(r.accident)).catch((e) => toast.error(e.message)) }, [id])
  const m = a ? db.Match.find((x) => x.id === a.match_id) : undefined
  const p = a ? L.player.get(a.player_id) : undefined
  const team = a ? db.Team.find((t) => t.id === a.team_id) : undefined
  const gen = useMemo(() => (a && m ? accidentEmail({
    accident: a, player: p, team, match: m, home: L.team.get(m.home_team_id), away: L.team.get(m.away_team_id), competition: db.Competition.find((c) => c.id === m.competition_id),
    venue: db.Venue?.find((v) => v.id === m.venue_id), settings, declarant: a.created_by_name || a.created_by, cin: cin || a.email?.cin,
  }) : null), [a, m, p, team, settings, cin, L.team, db.Competition, db.Venue])
  // e-mail généré automatiquement ; un texte modifié par l'admin est gardé
  useEffect(() => {
    if (!gen || !a) return
    if (a.email && !edited) { setTo(a.email.to); setSubject(a.email.subject); setBody(a.email.cin || !gen.cinMissing ? a.email.body.replace(CIN_BLANK, cin || a.email.cin || CIN_BLANK) : a.email.body); if (a.email.cin && !cin) setCin(a.email.cin); return }
    if (!edited) { setTo(gen.to.join(', ')); setSubject(gen.subject); setBody(gen.body) }
  }, [gen, a]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!a) return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>Déclaration</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">Chargement…</p></DialogContent></Dialog>
  const alert = m ? insuranceAlert(p, m) : null
  const cinMissing = !p?.cin && !cin.trim() && !a.email?.cin
  const applyCin = (v: string) => { setCin(v); setBody((b) => b.replace(/CIN : .*/, `CIN : ${v.trim() || CIN_BLANK}`)) }
  const persist = async (patch: Record<string, unknown> = {}) => {
    const r = await accidentsApi<{ accident: Accident }>('update', { id: a.id, patch: { email: { to, subject, body, cin: cin.trim() || undefined }, ...patch } })
    if (cin.trim() && saveCin && p && p.cin !== cin.trim()) await base44.entities.Player.update(p.id, { cin: cin.trim() })
    setA({ ...r.accident, files: a.files }); onChange(r.accident); return r.accident
  }
  const status = async (s: AccidentStatus) => { setBusy(true); try { await persist({ status: s }); toast.success(`Statut : ${STATUS_LABEL[s]}`) } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) } }
  const logSend = async (how: 'copy' | 'mailto' | 'pdf') => { const r = await accidentsApi<{ accident: Accident }>('log_send', { id: a.id, how, to }); setA({ ...r.accident, files: a.files }) }
  const ready = async () => { if (a.status === 'new') await status('email_ready'); else await persist() }
  const copy = async () => { try { await navigator.clipboard.writeText(`À : ${to}\nObjet : ${subject}\n\n${body}`) } catch { /* presse-papiers indisponible */ } await ready(); await logSend('copy'); toast.success('E-mail copié') }
  const openMail = async () => { await ready(); await logSend('mailto'); location.href = mailtoLink(to, subject, body) }
  const pdf = async () => { await logSend('pdf'); printDeclaration(subject, body, a) }
  const send = async () => {
    setBusy(true)
    try { await persist(); const r = await accidentsApi<{ accident: Accident }>('send', { id: a.id, to, subject, body, confirm: true }); setA({ ...r.accident, files: a.files }); onChange(r.accident); toast.success('E-mail envoyé'); setConfirm(false) } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>{p ? `${p.first_name} ${p.last_name}` : 'Déclaration'} · {matchDay(m?.date)}</DialogTitle><DialogDescription>{team?.name} · {L.team.get(m?.home_team_id ?? '')?.name} – {L.team.get(m?.away_team_id ?? '')?.name} · déclarée par {a.created_by_name || a.created_by} le {fmtAt(a.created_at)}</DialogDescription></DialogHeader>
        {alert && <p role="alert" className="flex gap-2 rounded-lg bg-amber-400/10 px-3 py-2 text-sm text-amber-200"><AlertTriangle className="size-4 shrink-0" />{alert}</p>}
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <div><b>Moment :</b> {MOMENT_LABEL[a.moment]}{a.minute != null ? `, ${a.minute}e min` : ''}</div><div><b>Type :</b> {TYPE_LABEL[a.type]}{a.type_other ? ` (${a.type_other})` : ''}</div>
          <div><b>Partie du corps :</b> {[...a.body_parts, a.body_other].filter(Boolean).join(', ')}</div><div><b>Gravité :</b> {SEVERITY_LABEL[a.severity]}</div>
          <div><b>Infirmier :</b> {a.nurse_care ? `Oui${a.nurse_details ? ` (${a.nurse_details})` : ''}` : 'Non'}</div><div><b>Ambulance :</b> {a.ambulance ? `Oui – ${a.ambulance_destination === 'hospital' ? 'hôpital' : 'clinique'}${a.ambulance_place ? ` (${a.ambulance_place})` : ''}` : 'Non'}</div>
          <div><b>Reprise du match :</b> {a.resumed ? 'Oui' : 'Non'}</div><div><b>Témoins :</b> {[...a.witnesses, a.witness_other].filter(Boolean).join(' ; ') || 'aucun'}</div>
          <div className="sm:col-span-2"><b>Circonstances :</b> {a.circumstances}</div>
          {a.files.length > 0 && <div className="sm:col-span-2"><b>Pièces jointes :</b> {a.files.map((fl, i) => <a key={i} href={fl.url ?? undefined} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 text-neon underline"><Paperclip className="size-3" />{fl.name}</a>)} <span className="text-xs text-muted-foreground">(liens valables 10 minutes)</span></div>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Statut :</span>
          {STATUS_ORDER.map((s) => <Button key={s} size="sm" variant={a.status === s ? 'default' : 'outline'} disabled={busy || a.status === s} onClick={() => status(s)}>{STATUS_LABEL[s]}</Button>)}
        </div>
        <Card className="border-white/10"><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Mail className="size-4" />E-mail de déclaration</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {cinMissing && (
              <div className="rounded-lg bg-amber-400/15 p-3 text-sm" data-testid="cin-manquante">
                <div className="mb-2 font-semibold text-amber-200">CIN non enregistrée : la ligne « CIN : {CIN_BLANK} » est à compléter.</div>
                <div className="flex flex-wrap items-center gap-2"><Input aria-label="Numéro de CIN" placeholder="N° de CIN" value={cin} onChange={(e) => applyCin(e.target.value)} className="h-10 w-48" />
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={saveCin} onChange={(e) => setSaveCin(e.target.checked)} />Enregistrer aussi dans la fiche du joueur</label></div>
              </div>
            )}
            <label className="block text-xs text-muted-foreground">Destinataires<Input value={to} onChange={(e) => { setTo(e.target.value); setEdited(true) }} aria-label="Destinataires" className="mt-1" /></label>
            {!settings.insurer_email && <p className="text-xs text-amber-200">Adresse de l’assurance non réglée : Paramètres de la page Accidents.</p>}
            <label className="block text-xs text-muted-foreground">Objet<Input value={subject} onChange={(e) => { setSubject(e.target.value); setEdited(true) }} aria-label="Objet" className="mt-1" /></label>
            <div className="relative">
              <textarea aria-label="Texte de l’e-mail" value={body} onChange={(e) => { setBody(e.target.value); setEdited(true) }} rows={16} className="w-full rounded-lg border border-white/15 bg-night-950 p-3 font-mono text-xs leading-relaxed" />
            </div>
            {body.includes(CIN_BLANK) && <p className="rounded bg-amber-400/20 px-2 py-1 font-mono text-xs text-amber-100" data-testid="ligne-cin">CIN : {CIN_BLANK} ← à compléter</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={copy}><Copy />Copier l’e-mail</Button>
              <Button variant="outline" onClick={openMail}><Mail />Ouvrir dans ma messagerie</Button>
              <Button onClick={() => setConfirm(true)} disabled={!mail} title={mail ? undefined : 'L’envoi d’e-mails n’est pas configuré sur le serveur : utilisez « Copier » ou « Ouvrir dans ma messagerie ».'}><Send />Envoyer</Button>
              <Button variant="outline" onClick={pdf}><FileDown />Exporter en PDF</Button>
              {edited && <Button variant="ghost" onClick={async () => { await persist(); setEdited(false); toast.success('Texte enregistré') }}>Enregistrer le texte</Button>}
            </div>
            {!mail && <p className="text-xs text-muted-foreground">Envoi depuis le site non configuré : copiez l’e-mail ou ouvrez-le dans votre messagerie.</p>}
          </CardContent></Card>
        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <div><div className="mb-1 font-semibold">Historique des statuts</div>{a.history.map((h, i) => <div key={i} className="text-muted-foreground">{fmtAt(h.at)} · {STATUS_LABEL[h.status]} · {h.by}</div>)}</div>
          <div><div className="mb-1 font-semibold">Historique des envois</div>{a.sends.length ? a.sends.map((s, i) => <div key={i} className="text-muted-foreground">{fmtAt(s.at)} · {HOW[s.how]}{s.to ? ` · ${s.to}` : ''} · {s.by}</div>) : <div className="text-muted-foreground">Aucun envoi.</div>}</div>
        </div>
        <DialogFooter><Button variant="ghost" onClick={onClose}>Fermer</Button></DialogFooter>
        {confirm && (
          <Dialog open onOpenChange={(o) => !o && setConfirm(false)}>
            <DialogContent><DialogHeader><DialogTitle>Envoyer l’e-mail de déclaration ?</DialogTitle><DialogDescription>À : {to}<br />Objet : {subject}{a.files.length ? <><br />{a.files.length} pièce(s) jointe(s)</> : null}</DialogDescription></DialogHeader>
              {body.includes(CIN_BLANK) && <p className="text-sm text-amber-200">La CIN n’est pas renseignée : l’e-mail partira avec « {CIN_BLANK} ».</p>}
              <DialogFooter><Button variant="ghost" onClick={() => setConfirm(false)}>Annuler</Button><Button disabled={busy} onClick={send}><Send />Confirmer l’envoi</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Formulaire propre à joindre ou imprimer (impression → « Enregistrer au format PDF »), généré dans le navigateur. */
function printDeclaration(subject: string, body: string, a: Accident) {
  const w = window.open('', '_blank')
  if (!w) { toast.error('Fenêtre bloquée : autorisez les fenêtres pour ce site'); return }
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
  const html = esc(body).replace(/^(JOUEUR|MATCH|ACCIDENT)$/gm, '<h2>$1</h2>').replace(/CIN : \( _+ \)/, '<mark>CIN : ( _______________ )</mark>')
  w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(subject)}</title><style>body{font:14px/1.55 system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;color:#111}h1{font-size:18px;border-bottom:2px solid #111;padding-bottom:6px}h2{font-size:13px;letter-spacing:.06em;margin:18px 0 4px;color:#444}pre{white-space:pre-wrap;font:inherit}mark{background:#fde68a}footer{margin-top:28px;font-size:11px;color:#666}@media print{body{margin:0}}</style></head><body><h1>${esc(subject)}</h1><pre>${html}</pre><footer>Déclaration ${a.id} · document confidentiel (données de santé, loi 09-08)</footer><script>setTimeout(()=>print(),300)</script></body></html>`)
  w.document.close()
}

function SettingsDialog({ settings, superAdmin, onClose, onSaved }: { settings: AccidentSettings; superAdmin: boolean; onClose: () => void; onSaved: (s: AccidentSettings) => void }) {
  const [s, setS] = useState({ ...settings, managersText: (settings.managers ?? []).join('\n') })
  const save = async () => {
    try {
      const r = await accidentsApi<{ settings: AccidentSettings }>('settings', { settings: { insurer_email: s.insurer_email, ardentia_email: s.ardentia_email, retention_months: Number(s.retention_months), ...(superAdmin ? { managers: s.managersText.split(/[\s,;]+/).filter(Boolean) } : {}) } })
      onSaved(r.settings); toast.success('Paramètres enregistrés'); onClose()
    } catch (e) { toast.error((e as Error).message) }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent><DialogHeader><DialogTitle>Paramètres des accidents</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          <label className="block">Adresse de l’assurance (AtlantaSanad)<Input type="email" value={s.insurer_email} onChange={(e) => setS({ ...s, insurer_email: e.target.value })} className="mt-1" /></label>
          <label className="block">Adresse Ardentia<Input type="email" value={s.ardentia_email} onChange={(e) => setS({ ...s, ardentia_email: e.target.value })} className="mt-1" /></label>
          <label className="block">Durée de conservation (mois, après clôture)<Input type="number" min={0} max={240} value={s.retention_months} onChange={(e) => setS({ ...s, retention_months: Number(e.target.value) })} className="mt-1 w-32" /><span className="text-xs text-muted-foreground">Les déclarations clôturées plus anciennes sont supprimées avec leurs pièces jointes (0 = pas de suppression).</span></label>
          {superAdmin && <label className="block">Responsables accidents (e-mails des comptes admin, un par ligne)<textarea rows={3} value={s.managersText} onChange={(e) => setS({ ...s, managersText: e.target.value })} className="mt-1 w-full rounded-lg border border-white/15 bg-night-950 p-2" /><span className="text-xs text-muted-foreground">Ils voient la page Accidents, en plus des super-admins.</span></label>}
        </div>
        <DialogFooter><Button variant="ghost" onClick={onClose}>Annuler</Button><Button onClick={save}>Enregistrer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
