// Pixel portraits (A4): a 96 px bust and a 24 px face per character, picked by roster id or by class + race.
// Add a new portrait by dropping `<key>.png` and `<key>_face.png` into assets/generated/portraits/ (key = roster id
// like `artemisa`, or `<classId>_<raceId>` like `wizard_elf`). Roster ids win over class + race; no file = old glyph.
const files = import.meta.glob('../../assets/generated/portraits/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const BY_NAME = new Map<string, string>();
for (const [p, url] of Object.entries(files)) BY_NAME.set(p.split('/').pop()!.replace(/\.png$/, ''), url);

export interface PortraitWho { id?: string; classId?: string; raceId?: string; armor?: { id: string }; figureBody?: 'male' | 'female' }

export function portraitKey(who?: PortraitWho): string | undefined {
  if (!who) return undefined;
  const rosterId = who.id?.startsWith('forum-') ? who.id.slice(6) : undefined;
  const cands = [rosterId, who.classId && who.raceId ? `${who.classId}_${who.raceId}` : undefined];
  return cands.find((k) => k && BY_NAME.has(k));
}

/** URL of the portrait picture for this character (bust, or the 24 px face), or undefined to use the glyph. */
export function portraitArtFor(who?: PortraitWho, face = false): string | undefined {
  const k = portraitKey(who);
  return k ? BY_NAME.get(face ? `${k}_face` : k) : undefined;
}

export const PORTRAIT_KEYS = [...BY_NAME.keys()].filter((k) => !k.endsWith('_face')).sort();
export const portraitUrl = (key: string, face = false) => BY_NAME.get(face ? `${key}_face` : key);
