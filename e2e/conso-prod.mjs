// Vérifications sur le site en ligne après la mise en ligne (aucune donnée personnelle affichée : statuts et tailles).
const SITE = 'https://www.ardentia-foot.com'
const out = []
const say = (s) => { out.push(s); console.log(s) }
const head = async (p) => { const r = await fetch(SITE + p, { headers: { 'accept-encoding': 'br, gzip' } }); const b = Buffer.from(await r.arrayBuffer()); return { s: r.status, t: r.headers.get('content-type') ?? '', c: r.headers.get('cache-control') ?? '', n: b.length, b } }
let r = await head('/version.json'); say(`version.json : ${r.s} · ${r.t} · cache « ${r.c} » · ${r.b.toString().slice(0, 80)}`)
r = await head('/assets-manifest.json')
try { const m = JSON.parse(r.b.toString()); const f = Object.entries(m.files); say(`assets-manifest.json : ${r.s} · ${f.filter(([, v]) => v.live).length} fichiers de la version en ligne · ${f.filter(([, v]) => !v.live).length} fichiers de versions précédentes gardés`); const old = f.find(([, v]) => !v.live); if (old) { const o = await head(`/assets/${old[0]}`); say(`ancien fichier ${old[0]} : ${o.s} · ${o.t}`) } } catch { say(`assets-manifest.json : ${r.s} (illisible)`) }
for (const p of ['/assets/core-ABCDEFGH.js', '/assets/MatchCenter-zzzzzzzz.js', '/assets/inexistant.css']) { r = await head(p); say(`${p} : ${r.s} · ${r.t}${/html/.test(r.t) ? ' ← HTML !' : ''}`) }
const cur = JSON.parse((await head('/api/data?part=current')).b.toString())
const m = cur.filter((x) => x.entity === 'Match').sort((a, b) => String(b.data.date).localeCompare(String(a.data.date))).find((x) => x.data.status === 'finished')
if (m) {
  r = await head(`/api/data?part=match&id=${m.id}`); say(`/api/data?part=match (match terminé, toutes ses lignes) : ${r.s} · ${(r.n / 1024).toFixed(1)} Ko compressés · ${JSON.parse(r.b.toString()).length} lignes`)
  r = await head(`/api/data?part=match&id=${m.id}&since=${encodeURIComponent(new Date().toISOString())}`); say(`/api/data?part=match&since=maintenant : ${r.s} · ${r.n} octets · ${r.b.toString().slice(0, 40)}`)
  r = await head(`/api/data?part=match&id=x';drop&since=1`); say(`paramètres invalides refusés : ${r.s}`)
}
r = await head('/api/data?part=current'); say(`/api/data?part=current : ${(r.n / 1024).toFixed(1)} Ko compressés`)
