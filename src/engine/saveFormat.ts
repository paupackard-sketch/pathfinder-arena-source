// Save format versions and migration (F10, 2026-12-14). Pure: no storage here (see ui/saves.ts, ui/saveRescue.ts).
//
// History of the format:
// - v1 (2026-11-20 .. 2026-12-14): `version: 1` everywhere. Fields were only ever added (all optional), never renamed.
// - v2 (2026-12-14): same shape as v1, plus `traitChange` (the beginner's one free trait change, see creation.ts).
// Every reader goes through migrateCampaign / migrateBook, so a save written by any earlier version still loads, and a
// save missing a field gets a sensible default instead of being rejected.
import { DIFFICULTIES, makeLadder, ownPicks, reprepare, type CampaignState, type DifficultyId } from './campaign';
import { CLASSES } from './data/classes';
import { RACES } from './data/races';
import { ARENAS } from './data/arenas';

/** The version written by this build. Readers accept every version from 1 up to this one. */
export const SAVE_VERSION = 2;

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = <T>(x: unknown, d: T[] = []): T[] => (Array.isArray(x) ? (x as T[]) : d);
const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);

/** Why a save could not be read, in plain words (shown to the player), or null when it is fine. */
export function campaignProblem(x: unknown): string | null {
  if (!isObj(x)) return 'Not a save (no data).';
  if (typeof x.version === 'number' && x.version > SAVE_VERSION) return `Made by a newer version of the game (save version ${x.version}). Update the game first.`;
  const g = x.gladiator;
  if (!isObj(g)) return 'No gladiator in this save.';
  if (typeof g.classId !== 'string' || !CLASSES[g.classId]) return `Unknown class "${String(g.classId)}".`;
  if (typeof g.raceId !== 'string' || !RACES[g.raceId]) return `Unknown race "${String(g.raceId)}".`;
  if (!isObj(g.baseAbilities)) return 'The gladiator has no ability scores.';
  return null;
}

/**
 * Upgrade a hero save from any version to the current one, filling missing fields with defaults.
 * Returns null only when there is no usable gladiator (see campaignProblem for the reason). Never mutates its input.
 */
export function migrateCampaign(x: unknown): CampaignState | null {
  if (campaignProblem(x)) return null;
  const s = structuredClone(x) as Record<string, unknown>;
  const g = s.gladiator as Record<string, unknown>;
  // the hero
  g.level = num(g.level, 1);
  g.levelUps = arr(g.levelUps);
  g.feats = arr(g.feats);
  g.weapons = arr(g.weapons);
  g.gold = num(g.gold, 0);
  g.xp = num(g.xp, 0);
  const rec = isObj(g.record) ? g.record : {};
  g.record = { ...rec, wins: num(rec.wins, 0), losses: num(rec.losses, 0) };
  if (!isObj(g.portrait)) g.portrait = { hue: 30, glyph: String(g.name ?? '?').slice(0, 1) || '?' };
  if (typeof g.name !== 'string' || !g.name.trim()) g.name = 'Gladiator';
  if (typeof g.id !== 'string') g.id = `hero-${String(g.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  // the campaign
  s.difficulty = typeof s.difficulty === 'string' && s.difficulty in DIFFICULTIES ? s.difficulty : ('beginner' satisfies DifficultyId);
  s.seed = num(s.seed, 1);
  s.history = arr(s.history);
  s.bouts = num(s.bouts, (s.history as unknown[]).length);
  s.offers = arr(s.offers);
  s.ladder = arr(s.ladder);
  if (!(s.ladder as unknown[]).length) s.ladder = makeLadder(s.seed as number);
  const un = isObj(s.unlocked) ? s.unlocked : {};
  const arenas = arr<string>(un.arenas).filter((a) => typeof a === 'string' && ARENAS[a]);
  s.unlocked = { arenas: arenas.length ? arenas : ['colosseum'], lion: !!un.lion };
  s.version = SAVE_VERSION;
  const st = s as unknown as CampaignState;
  // Clerics made before 2026-12-23 had their domain spell among their own picks, where it took a normal slot.
  const picks = st.spellPriority;
  if (Array.isArray(picks) && picks.every(Array.isArray) && ownPicks(st.gladiator.classId, picks).some((l, i) => l.length < picks[i].length)) reprepare(st);
  return st;
}

/** A save book (one player's heroes) as stored, upgraded. Heroes that can't be read are kept aside, not dropped. */
export interface MigratedBook<B> { book: B; unreadable: Record<string, { raw: unknown; why: string }> }
export interface BookShape { version: number; active: string | null; slots: Record<string, CampaignState>; profile: { totalWins: number } }

export function migrateBook(x: unknown): MigratedBook<BookShape> | null {
  if (!isObj(x)) return null;
  if (typeof x.version === 'number' && x.version > SAVE_VERSION) return null;
  if (!isObj(x.slots) && !isObj(x.gladiator)) return null;
  const unreadable: MigratedBook<BookShape>['unreadable'] = {};
  const slots: Record<string, CampaignState> = {};
  // A single hero stored where a book is expected (the oldest format): wrap it.
  const entries: [string, unknown][] = isObj(x.slots) ? Object.entries(x.slots) : [['hero-legacy', x]];
  for (const [id, raw] of entries) {
    const st = migrateCampaign(raw);
    if (st) slots[id] = st; else unreadable[id] = { raw, why: campaignProblem(raw) ?? 'Unreadable.' };
  }
  const prof = isObj(x.profile) ? x.profile : {};
  const wins = Object.values(slots).reduce((t, s) => t + s.gladiator.record.wins, 0);
  const active = typeof x.active === 'string' && slots[x.active] ? x.active : null;
  return { book: { version: SAVE_VERSION, active, slots, profile: { ...prof, totalWins: num(prof.totalWins, wins) } }, unreadable };
}
