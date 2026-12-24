export function roomFromAddress(search?: string): string;
export function connectPortal(o?: { onPlayer?: (p: { nickname: string | null }) => void }): { nickname: string | null; whenNickname(ms?: number): Promise<string | null>; setRoom(code: string | null): void };
