export function seal(key: Uint8Array, obj: unknown): string
export function unseal(key: Uint8Array, s: string): any
export default function handler(req: unknown, res: unknown): Promise<void>
