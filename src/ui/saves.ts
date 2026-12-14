// Campaign saves in this browser, per player: several heroes (slots), plus a profile that keeps unlocks across them.
// Each save can also be downloaded as a file and loaded back (a backup that survives clearing the browser).
import { CAMPAIGN_KEY, loadCampaign, type CampaignState } from '../engine/campaign';
import { SAVE_VERSION, campaignProblem, migrateBook } from '../engine/saveFormat';

export interface Profile { totalWins: number }
export interface SaveBook { version: number; active: string | null; slots: Record<string, CampaignState>; profile: Profile }

const KEY = 'pfarena.saves.v1';

// Players (local profiles, no passwords): each has its own SaveBook — heroes, save slots and unlocks.
export interface Player { id: string; name: string; icon: string }
export interface PlayerList { version: 1; active: string | null; players: Player[] }
const PLAYERS_KEY = 'pfarena.players.v1';
export const PLAYER_ICONS = ['🦁', '🐉', '🦊', '🐺', '🦉', '🐻', '🦄', '🐢', '🦅', '🐙', '🌟', '🗡️'];
export const bookKey = (playerId: string) => `${KEY}:${playerId}`;
export const SAVES_KEY = KEY;
export const PLAYERS_STORAGE_KEY = PLAYERS_KEY;

/**
 * Copy a stored value to a backup key before anything replaces it: `pfarena.backup.<key>.<time>`. Never deletes.
 * Skips the copy when an identical backup of that key already exists. Returns the backup key, or null.
 */
export function backupRaw(key: string, raw: string, store: Pick<Storage, 'getItem' | 'setItem' | 'key' | 'length'> = localStorage): string | null {
  try {
    const prefix = `pfarena.backup.${key}.`;
    for (let i = 0; i < store.length; i++) { const k = store.key(i); if (k?.startsWith(prefix) && store.getItem(k) === raw) return k; }
    const bk = `${prefix}${new Date().toISOString().replace(/[:.]/g, '-')}`;
    store.setItem(bk, raw);
    return bk;
  } catch { return null; }
}
/** Parse a stored book through the migration; anything unreadable is backed up first (never silently lost). */
function parseBook(key: string, raw: string): SaveBook | null {
  let data: unknown;
  try { data = JSON.parse(raw); } catch { backupRaw(key, raw); return null; }
  const m = migrateBook(data);
  if (!m) { backupRaw(key, raw); return null; }
  if (Object.keys(m.unreadable).length || (data as { version?: number }).version !== SAVE_VERSION) backupRaw(key, raw);
  return m.book;
}

export function loadPlayers(): PlayerList {
  try {
    const raw = localStorage.getItem(PLAYERS_KEY);
    if (raw) { const l = JSON.parse(raw) as PlayerList; if (l.version === 1 && Array.isArray(l.players)) return l; }
  } catch { /* storage unavailable or corrupt */ }
  return { version: 1, active: null, players: [] };
}
export function savePlayers(l: PlayerList) {
  try { localStorage.setItem(PLAYERS_KEY, JSON.stringify(l)); } catch { /* storage unavailable */ }
}
/** Add a player. The very first player inherits the saves made before players existed. */
export function addPlayer(l: PlayerList, name: string, icon: string): PlayerList {
  const id = `p-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  // The first player also picks up a pre-v1 single campaign save, if any (loadBook migrates it under the old key).
  if (l.players.length === 0) loadBook();
  if (l.players.length === 0) {
    try {
      const legacy = localStorage.getItem(KEY);
      if (legacy) { backupRaw(KEY, legacy); localStorage.setItem(bookKey(id), legacy); localStorage.removeItem(KEY); }
    } catch { /* storage unavailable */ }
  }
  const next: PlayerList = { ...l, active: id, players: [...l.players, { id, name: name.trim() || 'Player', icon }] };
  savePlayers(next);
  return next;
}
export function removePlayer(l: PlayerList, id: string): PlayerList {
  try { localStorage.removeItem(bookKey(id)); } catch { /* storage unavailable */ }
  const next: PlayerList = { ...l, active: l.active === id ? null : l.active, players: l.players.filter((p) => p.id !== id) };
  savePlayers(next);
  return next;
}
/** Where the active player's book lives (the old shared key until the first player is made). */
function activeKey(): string {
  const l = loadPlayers();
  return l.active && l.players.some((p) => p.id === l.active) ? bookKey(l.active) : KEY;
}
/** Read any player's book without touching the active player. */
export function readBookOf(playerId: string): SaveBook | null {
  try {
    const raw = localStorage.getItem(bookKey(playerId));
    if (!raw) return null;
    return parseBook(bookKey(playerId), raw);
  } catch { return null; }
}
/** Write any player's book (family bouts reward both sides). */
export function writeBookOf(playerId: string, b: SaveBook) {
  try { localStorage.setItem(bookKey(playerId), JSON.stringify(b)); } catch { /* storage unavailable */ }
}

export interface FamilyHero { playerId: string; playerName: string; playerIcon: string; slotId: string; state: CampaignState }
/** A family bout picked in the Hub: my gladiator against another player's (or my own other) hero. */
export interface FamilyChallenge { opponent: FamilyHero; arenaId: string; ranked: boolean; opponentHuman: boolean }
/** Every gladiator of every player on this computer (read-only). */
export function allHeroes(): FamilyHero[] {
  const out: FamilyHero[] = [];
  for (const p of loadPlayers().players) {
    const b = readBookOf(p.id);
    if (!b) continue;
    for (const [slotId, state] of Object.entries(b.slots)) out.push({ playerId: p.id, playerName: p.name, playerIcon: p.icon, slotId, state });
  }
  return out;
}

/** True if saves exist from before players were added (offered to the first player). */
export function hasLegacySaves(): boolean {
  try { return !!localStorage.getItem(KEY) || !!localStorage.getItem(CAMPAIGN_KEY); } catch { return false; }
}
const empty = (): SaveBook => ({ version: SAVE_VERSION, active: null, slots: {}, profile: { totalWins: 0 } });
export const newSlotId = () => `hero-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

export function loadBook(): SaveBook {
  try {
    const key = activeKey();
    const raw = localStorage.getItem(key);
    if (raw) {
      const b = parseBook(key, raw);
      if (b) return b;
      return empty(); // unreadable: a backup copy was kept (see backupRaw); never fall through to the legacy keys here
    }
    // migrate the single save from earlier versions
    if (key !== KEY) return empty();
    const old = loadCampaign(localStorage.getItem(CAMPAIGN_KEY));
    if (old) {
      const id = newSlotId();
      backupRaw(CAMPAIGN_KEY, localStorage.getItem(CAMPAIGN_KEY) ?? '');
      const b: SaveBook = { version: SAVE_VERSION, active: id, slots: { [id]: old }, profile: { totalWins: old.gladiator.record.wins } };
      saveBook(b);
      localStorage.removeItem(CAMPAIGN_KEY);
      return b;
    }
  } catch { /* storage unavailable or corrupt: start empty */ }
  return empty();
}

export function saveBook(b: SaveBook) {
  try { localStorage.setItem(activeKey(), JSON.stringify(b)); } catch { /* storage unavailable */ }
}

/** Download one hero as a .json file. */
export function downloadSave(st: CampaignState) {
  const blob = new Blob([JSON.stringify({ kind: 'pathfinder-arena-save', ...st }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `gladiator-${st.gladiator.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'hero'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Read a save file chosen by the player. */
export async function readSaveFile(file: File): Promise<CampaignState> {
  const text = await file.text();
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error("That doesn't look like a Pathfinder Arena save file (it isn't JSON)."); }
  // a whole book (several heroes) is accepted too: take its active hero, or its first
  const m = migrateBook(data);
  if (m && !(data as { gladiator?: unknown }).gladiator) {
    const st = (m.book.active && m.book.slots[m.book.active]) || Object.values(m.book.slots)[0];
    if (st) return st;
  }
  const st = loadCampaign(text);
  if (!st) throw new Error(`That save can't be loaded: ${campaignProblem(data) ?? 'unknown format'}`);
  return st;
}
