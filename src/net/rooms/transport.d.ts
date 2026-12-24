export interface Transport { openChannel(name: string, o?: { presenceKey?: string }): Promise<unknown> }
export function supabaseTransport(url: string, key: string, o?: { onProblem?: (err: unknown) => void }): Transport;
export function memoryTransport(o?: { maxBytes?: number }): Transport;
export function onlineErrorText(err: unknown): string;
