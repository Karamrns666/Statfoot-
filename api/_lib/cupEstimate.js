/** Total estimé HT : 1re équipe au tarif, puis remise sur chaque équipe à partir de la 2e ; assurance à part.
 *  Seulement la formule : les montants viennent du serveur. */
export function estimate({ unit, discount: rate, insurance: perPlayer }, teams, players) {
  const n = Math.max(1, Math.floor(Number(teams) || 1)), p = Math.max(0, Math.floor(Number(players) || 0))
  const discount = Math.round(unit * (n - 1) * rate) / 100
  const packs = unit * n - discount
  const insurance = perPlayer * p
  return { unit, teams: n, players: p, discount_rate: rate, discount, packs, insurance_rate: perPlayer, insurance, total: packs + insurance }
}
