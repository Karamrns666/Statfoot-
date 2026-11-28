export const GENERIC_PRIVATE: string[]
export const PRIVATE_FIELDS: Record<string, string[]>
export const PRIVATE_ENTITIES: Set<string>
export function publicRow<T extends { entity: string; id: string; data: unknown }>(row: T): (T & { data: Record<string, any> }) | null
