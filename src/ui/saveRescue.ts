// "Find old saves" (F10, 2026-12-14): heroes stored in this browser that no player can reach any more.
// - the shared book from before players existed (pfarena.saves.v1), the oldest single save (pfarena.campaign.v1),
// - books of players that no longer exist (pfarena.saves.v1:<id>), and backup copies (pfarena.backup.*).
// Scanning only reads. Adding a hero to a player backs up that player's book first, and never deletes the source.
import type { CampaignState } from '../engine/campaign';
import { SAVE_VERSION, migrateBook } from '../engine/saveFormat';
import { CAMPAIGN_KEY } from '../engine/campaign';
import { PLAYERS_STORAGE_KEY, SAVES_KEY, backupRaw, bookKey, newSlotId, type PlayerList, type SaveBook } from './saves';

export type ScanStore = Pick<Storage, 'getItem' | 'setItem' | 'key' | 'length'>;

export interface FoundHero {
  /** Storage key the hero was found under. */
  key: string;
  /** Slot id inside that book. */
  slot: string;
  /** Where it came from, in plain words. */
  where: string;
  state: CampaignState;
}

/** Same hero, at any point of its career (id, name, class, race): a player who has it already isn't offered an older copy. */
export const heroSig = (s: CampaignState) => {
  const g = s.gladiator;
  return [g.id, g.name, g.classId, g.raceId].join('|');
};
/** How far a hero has got (to keep the most advanced copy when one hero is found in several places). */
const progress = (s: CampaignState) => s.bouts * 1e6 + (s.gladiator.xp ?? 0);

function describe(key: string): string | null {
  if (key === SAVES_KEY) return 'Saves from before players were added';
  if (key === CAMPAIGN_KEY) return 'The oldest kind of save';
  if (key.startsWith(`${SAVES_KEY}:`)) return 'Saves of a player who is no longer listed';
  if (key.startsWith('pfarena.backup.')) return `Backup copy (${key.slice('pfarena.backup.'.length)})`;
  return null;
}

/** All heroes in this browser that no current player has. Read-only. */
export function findOldSaves(store: ScanStore, players: PlayerList): FoundHero[] {
  const owned = new Set<string>();
  const known = new Set(players.players.map((p) => bookKey(p.id)));
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) { const k = store.key(i); if (k) keys.push(k); }
  for (const k of known) {
    const m = readBook(store.getItem(k));
    if (m) for (const s of Object.values(m.slots)) owned.add(heroSig(s));
  }
  const best = new Map<string, FoundHero>();
  for (const key of keys.sort()) {
    if (known.has(key) || key === PLAYERS_STORAGE_KEY) continue;
    const where = describe(key);
    if (!where) continue;
    const m = readBook(store.getItem(key));
    if (!m) continue;
    for (const [slot, state] of Object.entries(m.slots)) {
      const sig = heroSig(state);
      if (owned.has(sig)) continue;
      const cur = best.get(sig);
      // prefer the most advanced copy; on a tie, the real save over a backup
      if (!cur || progress(state) > progress(cur.state) || (progress(state) === progress(cur.state) && cur.key.startsWith('pfarena.backup.') && !key.startsWith('pfarena.backup.'))) best.set(sig, { key, slot, where, state });
    }
  }
  return [...best.values()];
}

function readBook(raw: string | null): SaveBook | null {
  if (!raw) return null;
  try { return migrateBook(JSON.parse(raw))?.book ?? null; } catch { return null; }
}

/** Give a found hero to a player: backs up that player's book first; the place it was found is left untouched. */
export function adoptHero(store: ScanStore, playerId: string, found: FoundHero): SaveBook {
  const key = bookKey(playerId);
  const raw = store.getItem(key);
  if (raw) backupRaw(key, raw, store);
  const book: SaveBook = readBook(raw) ?? { version: SAVE_VERSION, active: null, slots: {}, profile: { totalWins: 0 } };
  const id = newSlotId();
  const next: SaveBook = {
    ...book, version: SAVE_VERSION, active: id, slots: { ...book.slots, [id]: structuredClone(found.state) },
    profile: { ...book.profile, totalWins: Math.max(book.profile.totalWins, 0) + found.state.gladiator.record.wins },
  };
  store.setItem(key, JSON.stringify(next));
  return next;
}
