type Data = Record<string, unknown>
export interface CupRepo {
  one(id: string): Promise<Data | null>
  byHash(hash: string): Promise<Data | null>
  list(): Promise<Data[]>
  countNew(): Promise<number>
  countFrom(net: string, since: string): Promise<number>
  insert(r: Data): Promise<unknown>
  save(r: Data): Promise<unknown>
  remove(id: string): Promise<unknown>
  settings(): Promise<unknown>
  offer(): Promise<unknown>
  saveOffer(o: Data): Promise<unknown>
  audit(me: Data, action: string, id: string, details?: unknown): Promise<unknown>
}
export interface CupEnv {
  site: string; mailReady: boolean; hits: Map<string, number[]>
  now(): number; nonce(): string
  token(nonce: string, id: string): string | Promise<string>
  hash(token: string): string | Promise<string>
  net(ip: string): string | Promise<string>
  mail(m: { to: string[]; reply_to: string; subject: string; text: string }): Promise<boolean>
  /** lien de téléchargement temporaire */
  brochure(): Promise<string>
}
export interface CupContext { ip: string; admin(): Promise<{ email: string; full_name?: string; role: string } | null> }
export const LINK_DAYS: number
export function cupCore(repo: CupRepo, env: CupEnv): (body: Data, ctx: CupContext) => Promise<{ status: number; body: Data }>
