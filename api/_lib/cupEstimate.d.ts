export interface Estimate { unit: number; teams: number; players: number; discount_rate: number; discount: number; packs: number; insurance_rate: number; insurance: number; total: number }
export function estimate(rates: { unit: number; discount: number; insurance: number }, teams: number | string, players?: number | string | null): Estimate
