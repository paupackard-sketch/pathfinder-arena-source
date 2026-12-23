// Banners over the battle map (BATTLE_VISUALS_PLAN B6.1, B6.2): FFT-style ability names, round sweeps and the bout
// intro. Pure: picks what to show from the log; BattleBanners.tsx draws it.
import type { BattleState, LogEntry } from '../engine/combat';
import { SPELLS } from '../engine/data/spells';
import { captionFor } from './turnOrder';

export interface AbilityBanner { key: number; text: string; by: string; team: string; spell?: string }

const SPELL_BY_NAME = new Map(Object.values(SPELLS).map((s) => [s.name, s.id]));

/** Special actions that earn a banner (named the way the log's first mechanics line names them). Plain attacks,
 *  moves, draws, steps and healing amounts get none, or the map would flash a banner every turn. */
const SPECIAL: [RegExp, string?][] = [
  [/^Charge$/], [/^(Trip|Disarm|Sunder|Feint|Grapple|Bull rush|Overrun|Dirty trick|Steal|Reposition|Drag)$/],
  [/^(\w+ )?bomb$/i], [/^Mutagen$/], [/^Rage$/], [/^Flurry of blows$/], [/^Brawler's flurry$/],
  [/^Stunning Fist declared$/, 'Stunning Fist'], [/^Knockout declared$/, 'Knockout'], [/^Spell combat$/], [/^Spellstrike$/],
  [/^Channel (positive|negative) energy$/], [/^Smite evil$/], [/^Lay on hands$/], [/^Coup de grace$/],
  [/^Arcane pool$/], [/^Archaeologist's luck$/], [/^Bardic performance$/], [/^(Inspire courage|Fascinate|Countersong|Distraction)$/],
  [/^(Evil Eye|Slumber|Misfortune|Cackle|Fortune|Charm|Healing hex|Agony)$/], [/^Ice Armor$/], [/^Ki$/, 'Ki strike'],
  [/^Precise strike$/], [/^Flicker$/], [/^Hunter's bond$/], [/^Smokestick$/],
];

/** The banner for one log line, if it names a spell or a special action. */
export function bannerFor(e: LogEntry, st: BattleState): AbilityBanner | null {
  if (e.kind !== 'narration' || !e.actor) return null;
  const c = st.combatants[e.actor];
  if (!c) return null;
  const head = captionFor(e);
  // a spell: by its exact name in the first mechanics line, else in the narration ("X casts Fireball at …")
  const named = head && SPELL_BY_NAME.get(head) ? head : /\bcasts ([A-Z][\w' ]*?)(?: on | at |\.|!|$)/.exec(e.text)?.[1];
  const spell = named ? SPELL_BY_NAME.get(named) : undefined;
  if (spell) return { key: e.id, text: SPELLS[spell].name, by: c.sb.name, team: c.team, spell };
  if (!head) return null;
  for (const [re, as] of SPECIAL) if (re.test(head)) return { key: e.id, text: as ?? head, by: c.sb.name, team: c.team };
  return null;
}

/** The newest banner among fresh log lines (several in one burst: the last one wins). */
export function latestBanner(fresh: LogEntry[], st: BattleState): AbilityBanner | null {
  for (let i = fresh.length - 1; i >= 0; i--) { const b = bannerFor(fresh[i], st); if (b) return b; }
  return null;
}

/** The bout intro's line: the two sides by name (a team by its first fighter and how many more). */
export function introLine(st: BattleState): { a: string; b: string } | null {
  const side = (t: string) => Object.values(st.combatants).filter((c) => c.team === t && !c.companionOf && !c.dormantUntilRound);
  const name = (t: string) => { const s = side(t); return s.length ? `${s[0].sb.name}${s.length > 1 ? ` +${s.length - 1}` : ''}` : ''; };
  const a = name('A'), b = name('B');
  return a && b ? { a, b } : null;
}

/** B6.3: how hard the newest results land: a critical hit, or a heavy one (a third of the target's HP or more). */
export function joltFor(pops: { target: string; text: string; tone: string }[], st: BattleState): 'crit' | 'heavy' | null {
  if (pops.some((p) => p.tone === 'crit')) return 'crit';
  for (const p of pops) {
    if (p.tone !== 'dmg') continue;
    const n = +(/^(\d+)\s*DMG/i.exec(p.text.trim())?.[1] ?? 0), t = st.combatants[p.target];
    if (t && n > 0 && n * 3 >= t.sb.hpMax) return 'heavy';
  }
  return null;
}
