export type PackId = 'competition' | 'club' | 'pro' | 'sponsor'
export interface CupPack { id: PackId; rank: string; name: string; per_team: boolean; color: string; includes?: string; features: string[]; price: number }
export interface CupOffer { insurance: number; discount: number; packs: CupPack[] }
export const PACK_IDS: PackId[]
export const PACK_NAMES: Record<PackId, string>
export function cupOffer(saved?: unknown): CupOffer
export function packRates(offer: CupOffer, id: string): { unit: number; discount: number; insurance: number }
