type Row = { entity: string; id: string; data: Record<string, any> }
export function splitSeasons<T extends Row>(rows: T[]): { current: T[]; history: T[] }
export default function handler(req: unknown, res: unknown): Promise<void>
