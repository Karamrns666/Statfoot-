import { describe, expect, it } from 'vitest'
import { BILLBOARD_SLIDES, billboardLayout } from './billboard'

describe('billboard : ordre des panneaux', () => {
  it('par défaut : logo, vidéo ONE 2027 en 2e position, affiche', () => {
    expect(billboardLayout().slice(0, 3).map((x) => x.key)).toEqual(['brand', 'video', 'poster'])
  })
  it('un réglage enregistré avant la vidéo la reçoit en 2e position, sans toucher au reste', () => {
    const saved = BILLBOARD_SLIDES.filter((s) => s.key !== 'video').map((s) => ({ key: s.key, enabled: s.key !== 'keeper' }))
    const out = billboardLayout(saved)
    expect(out[0].key).toBe('brand'); expect(out[1]).toEqual({ key: 'video', enabled: true })
    expect(out.find((x) => x.key === 'keeper')?.enabled).toBe(false)
  })
})
