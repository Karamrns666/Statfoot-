export type PackId = 'competition' | 'club' | 'pro' | 'sponsor'
export type RegistrationStatus = 'new' | 'confirmed' | 'quote' | 'to_contact' | 'lost'
export type LostReason = 'price' | 'date' | 'no_answer' | 'other'
export type RegistrationSource = 'carte' | 'menu' | 'direct'
export interface CupConfig { prices: Record<PackId, number>; insurance: number; discount: number; places_reserved: number; places_total: number; places_auto: boolean; places_confirmed: number; closed: boolean; card_hidden: boolean }
export interface Estimate { unit: number; teams: number; players: number; discount_rate: number; discount: number; packs: number; insurance_rate: number; insurance: number; total: number }
export interface RegistrationInput { name: string; company: string; position: string; email: string; phone: string; pack: PackId; teams: number; players: number | null; message: string; source: RegistrationSource }
export const PACK_IDS: PackId[]
export const DEFAULT_CUP: CupConfig
export const EVENT_LABEL: string
export const EVENT_DATE: string
export const SOURCES: RegistrationSource[]
export const STATUSES: RegistrationStatus[]
export const LOST_REASONS: LostReason[]
export const PACK_NAMES: Record<PackId, string>
export function cupConfig(saved?: unknown): CupConfig
export function publicPlaces(cfg: CupConfig): { taken: number; total: number }
export function estimate(cfg: CupConfig, pack: string, teams: number | string, players?: number | string | null): Estimate
export function normalizePhone(raw: unknown): string | null
export function validateRegistration(b: unknown): { value: RegistrationInput; errors?: undefined } | { errors: Partial<Record<keyof RegistrationInput | 'consent', string>>; value?: undefined }
