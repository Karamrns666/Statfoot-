// Rendu côté serveur de la page d'accueil (fonction Vercel /api/home) : le HTML envoyé contient déjà le billboard,
// les chiffres de la saison, les résultats, les prochains matchs et le classement ; le JavaScript du site prend
// ensuite le relais (même rendu, mêmes calculs). Aucune donnée privée : seulement les lignes publiques de /api/data.
type Row = { entity: string; id: string; data: Record<string, unknown> }

/** Environnement minimal de navigateur pour les modules du site (rien n'est réellement lu ni écrit) */
function installGlobals() {
  const g = globalThis as Record<string, unknown>
  if (g.__mblSsr) return
  g.__mblSsr = true
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, String(v)) }, removeItem: (k: string) => { m.delete(k) }, clear: () => m.clear(), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size } } }
  const noop = () => undefined
  g.window ??= g
  g.localStorage ??= mem(); g.sessionStorage ??= mem()
  g.addEventListener ??= noop; g.removeEventListener ??= noop; g.dispatchEvent ??= () => true
  g.matchMedia ??= () => ({ matches: false, media: '', addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop, onchange: null })
  g.location ??= { hostname: 'www.ardentia-foot.com', pathname: '/', origin: 'https://www.ardentia-foot.com', href: 'https://www.ardentia-foot.com/', search: '', hash: '', protocol: 'https:' }
  g.requestAnimationFrame ??= (f: () => void) => setTimeout(f, 16); g.cancelAnimationFrame ??= clearTimeout
  g.document ??= { hidden: false, visibilityState: 'visible', addEventListener: noop, removeEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], documentElement: { style: {}, classList: { add: noop, remove: noop, contains: () => false }, dataset: {} }, body: { style: {} }, fonts: { ready: Promise.resolve() } }
}

const PRIVATE_FILE = /^\/_files\//

export async function renderHome(rows: Row[]): Promise<{ html: string; preload: string[] }> {
  installGlobals()
  const [{ renderToString }, React, { StaticRouter }, { Routes, Route }, { StaticDataProvider, EMPTY_DB }, { SeasonProvider }, { AuthProvider }, { PublicLayout }, { default: Home }] = await Promise.all([
    import('react-dom/server'), import('react'), import('react-router-dom'), import('react-router-dom'),
    import('@/hooks/useData'), import('@/hooks/useSeason'), import('@/hooks/useAuth'), import('@/components/layout/PublicLayout'), import('@/pages/public/Home'),
  ])
  // même forme que la copie locale du site : une liste de fiches par entité (fichiers locaux d'un admin retirés)
  const db: Record<string, unknown[]> = Object.fromEntries(Object.keys(EMPTY_DB).map((k) => [k, []]))
  for (const r of rows) {
    if (!(r.entity in db) || !r.data) continue
    const d = { ...r.data }
    for (const [k, v] of Object.entries(d)) if (typeof v === 'string' && PRIVATE_FILE.test(v)) d[k] = undefined
    db[r.entity].push(d)
  }
  const active = (db.Season as { id: string; is_active?: boolean; hidden?: boolean }[]).find((s) => s.is_active && !s.hidden)?.id
  const h = React.createElement
  const tree = h(StaticRouter, { location: '/' },
    h(StaticDataProvider, { db: db as never },
      h(SeasonProvider, { initial: active },
        h(AuthProvider, null,
          h(Routes, null, h(Route, { element: h(PublicLayout) }, h(Route, { index: true, element: h(Home) })))))))
  const html = renderToString(tree)
  // photos des premières cartes : téléchargement lancé avec la page (avant le JavaScript)
  const preload = [...new Set([...html.matchAll(/data-photo-src="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&')))].slice(0, 4)
  return { html, preload }
}
