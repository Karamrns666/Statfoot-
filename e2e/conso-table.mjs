// Tableau avant / après à partir des resume.json du banc (e2e/mock/measure.mjs)
import fs from 'node:fs'
const dir = process.argv[2]
const runs = fs.readdirSync(dir).filter((d) => fs.existsSync(`${dir}/${d}/resume.json`)).map((d) => JSON.parse(fs.readFileSync(`${dir}/${d}/resume.json`, 'utf8')))
const sizes = fs.existsSync(`${dir}/tailles-donnees.txt`) ? fs.readFileSync(`${dir}/tailles-donnees.txt`, 'utf8') : ''
const evPerMatch = +(sizes.match(/événements par match \(moyenne\) ([\d.]+)/)?.[1] ?? 60)
const MIN = 60 // durée d'un match au bord du terrain (minutes), possession comprise
const rows = [['', ...runs.map((r) => `${r.label} ${r.device === 'webkit' ? 'iPhone Safari' : 'Android Chrome 4G'}`)]]
const line = (k, f) => rows.push([k, ...runs.map(f)])
line('Match centre utilisable (ms)', (r) => r.ready_ms)
line('Chargement (cache vide) Ko', (r) => r.operateur.chargement_ko)
line('Requêtes au chargement', (r) => r.operateur.requetes_chargement)
line('Rechargement (cache plein) Ko', (r) => r.operateur.rechargement_ko)
line('Au repos Ko/min', (r) => r.operateur.repos_ko_min)
line('Par action saisie Ko', (r) => r.operateur.saisie_ko_par_action)
line('Onglet caché 60 s : requêtes', (r) => r.operateur.onglet_cache_requetes)
line('Stockage localStorage Ko', (r) => Math.round(r.operateur.stockage.localStorage / 1024))
line('Images envoyées (Ko)', (r) => Math.round(r.serveur.octets_images / 1024))
const match = (r) => r.operateur.chargement_ko + MIN * r.operateur.repos_ko_min + 2 * evPerMatch * r.operateur.saisie_ko_par_action
line(`Un match complet (${MIN} min, ${Math.round(evPerMatch)} évts + autant de possessions) Mo`, (r) => (match(r) / 1024).toFixed(2))
line('Une soirée de 4 matchs Mo', (r) => ((match(r) + 3 * (match(r) - r.operateur.chargement_ko + r.operateur.rechargement_ko)) / 1024).toFixed(2))
line('Page publique : chargement Ko', (r) => r.public.chargement_ko)
line('Page publique : repos Ko/min', (r) => r.public.repos_ko_min)
line('Page publique : délai d’affichage (médiane ms)', (r) => { const l = [...r.public.latence_ms].sort((a, b) => a - b); return l.length ? l[Math.floor(l.length / 2)] : '—' })
line('Mode TV : repos Ko/min', (r) => r.tv.repos_ko_min)
line('Mode TV : délai d’affichage (médiane ms)', (r) => { const l = [...r.tv.latence_ms].sort((a, b) => a - b); return l.length ? l[Math.floor(l.length / 2)] : '—' })
line('Abonnements temps réel', (r) => r.serveur.abonnements.length)
const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)))
console.log(rows.map((r) => r.map((c, i) => String(c).padEnd(w[i])).join(' | ')).join('\n'))
console.log(`\n(hypothèses : match de ${MIN} min, ${evPerMatch} événements par match d'après les vraies données, autant de changements de possession)`)
