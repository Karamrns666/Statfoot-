// Préparation des photos des cartes HORS du fil principal (OffscreenCanvas) : la page reste fluide pendant que les
// photos des cartes sont recadrées, fondues et ombrées. Même dessin que useBakedPhoto (bakeCutout / bakeArch).
type Req = { id: number; url: string; alt?: string; kind: 'cutout' | 'arch' }

async function bitmap(url: string, alt?: string) {
  for (const u of [url, alt]) {
    if (!u) continue
    try { const r = await fetch(u, { mode: 'cors', credentials: 'omit' }); if (r.ok) return await createImageBitmap(await r.blob()) } catch { /* essai suivant */ }
  }
  throw new Error('image')
}

async function cutout(img: ImageBitmap) {
  const w = img.width, h = img.height
  const k = Math.min(1, 900 / h), W = Math.round(w * k), H = Math.round(h * k)
  const a = new OffscreenCanvas(W, H), ca = a.getContext('2d')!
  ca.drawImage(img, 0, 0, W, H)
  const d = ca.getImageData(0, 0, W, H), px = d.data
  for (let i = 3; i < px.length; i += 4) { const v = px[i]; px[i] = v < 48 ? 0 : v < 200 ? Math.round((v - 48) * 255 / 152) : v }
  ca.putImageData(d, 0, 0)
  ca.globalCompositeOperation = 'destination-in'
  const g = ca.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#000'); g.addColorStop(0.82, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)')
  ca.fillStyle = g; ca.fillRect(0, 0, W, H)
  const pad = Math.round(H * 0.04)
  const b = new OffscreenCanvas(W + pad * 2, H + pad), cb = b.getContext('2d')!
  cb.shadowColor = 'rgba(0,0,0,.45)'; cb.shadowBlur = Math.round(H * 0.022); cb.shadowOffsetY = Math.round(H * 0.012)
  cb.drawImage(a, pad, pad)
  return b.convertToBlob({ type: 'image/png' })
}

async function arch(img: ImageBitmap) {
  const w = img.width, h = img.height, W = 600, H = 900
  const c = new OffscreenCanvas(W, H), x = c.getContext('2d')!
  const s = Math.max(W / w, H / h), dw = w * s, dh = h * s
  x.save()
  x.beginPath(); x.moveTo(0, H); x.lineTo(0, W / 2); x.arc(W / 2, W / 2, W / 2, Math.PI, 0); x.lineTo(W, H); x.closePath(); x.clip()
  x.drawImage(img, (W - dw) / 2, -(dh - H) * 0.18, dw, dh)
  x.restore()
  x.globalCompositeOperation = 'destination-in'
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#000'); g.addColorStop(0.7, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g; x.fillRect(0, 0, W, H)
  return c.convertToBlob({ type: 'image/png' })
}

self.onmessage = async (e: MessageEvent<Req>) => {
  const { id, url, alt, kind } = e.data
  try {
    const img = await bitmap(url, alt)
    if (!img.width || !img.height) throw new Error('vide')
    const blob = await (kind === 'cutout' ? cutout(img) : arch(img))
    img.close()
    ;(self as unknown as Worker).postMessage({ id, blob })
  } catch { (self as unknown as Worker).postMessage({ id, blob: null }) }
}
