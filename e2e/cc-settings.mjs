const r = await (await fetch('https://www.ardentia-foot.com/api/data?part=current')).json()
const s = r.find((x) => x.entity === 'Settings'); console.log('reglages challenge_cup publics :', JSON.stringify(s?.data?.challenge_cup ?? null))
const h = await fetch('https://www.ardentia-foot.com/brochures/challenge-cup-2027.pdf', { method: 'HEAD' }); console.log('brochure publique', h.status)
