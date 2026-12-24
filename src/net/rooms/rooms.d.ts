// Types for the parts of rooms.js the game uses (the .js files are unchanged copies of the shared tool).
import type { Transport } from './transport';
export interface Seat { name: string; kind: 'host' | 'human' | 'remote' | 'bot' | 'empty'; clientId?: string }
export interface OpenRoom { code: string; host: string; seats: number; taken: number; started: boolean }
export interface RoomHost {
  role: 'host'; clientId: string; seats: Seat[]; mySeat: 0; readonly code: string;
  view(): Seat[]; openCode(): string | null; send(event: string, payload?: unknown): Promise<boolean>;
  refuse(seat: number, error: string): Promise<boolean>; close(): Promise<void>;
}
export interface RoomClient {
  role: 'client'; code: string; clientId: string; mySeat: number; roomSeats: Seat[]; readonly closed: boolean;
  openCode(): string | null; send(event: string, payload?: unknown): Promise<boolean>; close(): Promise<void>;
}
export function createRoomHost(o: {
  transport: Transport; game: string; lobbySuffix?: string; name: string; seats: number; clientId?: string; graceMs?: number;
  defaultName?: (i: number) => string; messages?: Record<string, (seat: number, payload: any) => void>; onSync?: () => void; onChanged?: () => void;
}): Promise<RoomHost>;
export function joinRoom(o: {
  transport: Transport; game: string; code: string; clientId?: string; name: string; lobbySuffix?: string;
  messages?: Record<string, (payload: any, client: RoomClient) => void>;
  onRoom?: (c: RoomClient) => void; onClosed?: (why: string) => void; onFull?: (started: boolean) => void; onError?: (text: string) => void;
  helloRetryMs?: number; helloGiveUpMs?: number; hostGraceMs?: number;
}): Promise<RoomClient>;
export function watchLobby(o: { transport: Transport; game: string; lobbySuffix?: string; onList: (rooms: OpenRoom[]) => void }): Promise<{ close(): void }>;
export function tabClientId(storageKey: string): string;
export function newClientId(): string;
export function cleanCode(s: string): string;
export function cleanName(s: string, max?: number): string;
