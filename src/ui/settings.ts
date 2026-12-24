export interface Settings {
  sfx: number; // 0..1
  music: number; // 0..1
  showDice: boolean; // mechanics lines in the log (forum-style dice)
  aiSpeed: 'slow' | 'normal' | 'fast' | 'instant';
  showThreat: boolean;
  autoAoO: boolean;
  confirmProvoke: boolean;
  musicTrack: string; // 'auto' = by screen/arena, or a track name from "RPG music"
  cdgMaxDamage: boolean; // house rule: coup de grace crits at full damage
  humanRoundCap: number; // draw after N rounds when a human plays (0 = no limit)
  coach: boolean; // suggested move + plain-words lesson on your turn
  heroPointsSandbox: boolean; // hero points for human gladiators in Sandbox (PF1 APG optional rule)
  fullLog: boolean; // the full scrolling battle log under the map (off: only the message windows; the log opens from a button). New key; the old showLog is ignored
  messageWindows: boolean; // retro message windows under the map: foes, the action in sequence, your party
  mapLabels: boolean; // name tags, status icons and floating results on the map
  victoryScene: boolean; // pixel-art victory / defeat scene at the end of a bout
  battleTour: boolean; // show the short tour of the battle screen on the next bout (turned off once seen)
  figures: 'lpc' | 'lpcClass' | 'kenney'; // P1 (2026-12-21): 'lpc' = figures built from each fighter's race and gear (first races/classes; others use their class figure), 'lpcClass' = the older one-figure-per-class look; // map figures with the arena tileset: LPC figures (every class with a sheet in assets/generated/sprites/lpc) or the Kenney tokens
  artStyle: 'arena' | 'tiles' | 'drawn';
  /** P1 follow-up (user, 2026-12-21: portraits should match the figure on the map): 'figure' = head and shoulders of the
   *  fighter's LPC map figure; 'art' = the older AI-made pixel portraits and glyph discs. */
  portraits: 'figure' | 'art';
  /** VISUAL_PLAN P7: '16bit' = blue windows in silver frames (16-bit RPG menus); 'brass' = the slate and brass skin before. */
  menuSkin: '16bit' | 'brass';
  // D8 battle UI redesign: old looks are kept as options, never removed (owner's rule, 2026-12-14)
  mapColours: 'tactics' | 'classic' | 'colourblind'; // 'tactics' = blue move / red provokes / yellow-green targets / orange aimed; 'classic' = the pre-redesign green/orange squares and red target rings
  promptPill: boolean;
  // Feedback 2026-12-23 (replaces the Q3 decision of 2026-12-14): one click on a lit foe attacks. 'auto' = a second click only
  // when that attack would provoke, while beginner help is on (or outside the campaign); 'always' = every target twice
  confirmTargets: 'auto' | 'always' | 'never';
  rewind: boolean; // battles: offer Rewind where the mode and difficulty allow it (rewind.ts)
  gamepad: boolean; // battles: a connected gamepad works like the keyboard (see gamepad.ts)
  /** BATTLE_VISUALS_PLAN B1 (2026-12-22): spell, projectile and item effects on the map; 'off' = the older look. */
  battleFx: 'full' | 'reduced' | 'off';
  statusWords: boolean; // B4 (2026-12-17): status words over figures (HELD 3, PRONE…); off = the older emoji icons
  cascadeMenu: boolean; // B1 (2026-12-17): Move / Act open cascading windows beside the figure (FFT); off = Act opens the right-hand deck
  floatMenu: boolean; // D8 phase 4: small Move / Act / End turn / Status menu beside your figure (the deck's menu stays too) // "what to do now" pill over the map; off = the older status sentence // 'arena' = new AI-made arena tileset (characters still Kenney for now); 'tiles' = Kenney Tiny Dungeon (CC0) map tiles and characters; 'drawn' = the code-drawn look
  // Feedback of 2026-12-23 (planning/FEEDBACK_2026-12-23_PLAN.md); the older looks stay as options
  battleLayout: 'full' | 'panels'; // 'full' = the map fills the screen, info opens from the icons at the side; 'panels' = the older windows around the map
  campaignLook: 'scenes' | 'classic'; // campaign Arena and Market tabs: 'scenes' = pictures and animation; 'classic' = the older text panels
  hoverMenus: boolean; // the command menu's windows also change when the mouse passes over them; off = only on a click
  animSpeed: 'slow' | 'normal' | 'fast'; // attack, hit and effect animations; 'fast' = the speed before 2026-12-23
}

/** How much longer battle animations last than their base frame times. */
export const ANIM_SCALE: Record<Settings['animSpeed'], number> = { slow: 2.6, normal: 1.8, fast: 1 };

/** Does a click on a target need a second click (or Enter) to act? */
export function needsConfirm(s: Pick<Settings, 'confirmTargets'>, aids: boolean | undefined, provokes: boolean): boolean {
  if (s.confirmTargets === 'always') return true;
  if (s.confirmTargets === 'never') return false;
  return provokes && (aids ?? true);
}

export const DEFAULT_SETTINGS: Settings = { sfx: 0.7, music: 0.5, showDice: true, aiSpeed: 'normal', showThreat: false, autoAoO: true, confirmProvoke: true, musicTrack: 'auto', cdgMaxDamage: false, humanRoundCap: 0, coach: true, heroPointsSandbox: false, fullLog: false, messageWindows: true, mapLabels: true, victoryScene: false, battleTour: true, artStyle: 'arena', figures: 'lpc', portraits: 'figure', menuSkin: '16bit', mapColours: 'tactics', promptPill: true, confirmTargets: 'auto', floatMenu: true, gamepad: true, rewind: true, statusWords: true, cascadeMenu: true, battleFx: 'full', battleLayout: 'full', campaignLook: 'scenes', hoverMenus: false, animSpeed: 'normal' };

const KEY = 'pfarena.settings.v1';
/** One-time changes to saved settings asked for on 2026-12-23: the separate victory scene off, silent music back on. */
const FEEDBACK_1223 = 'pfarena.settings.feedback1223';
const ART_MIGRATED = 'pfarena.artStyle.arenaDefault';

/** The portrait look in use (read by Portrait without threading settings through every screen). */
export let portraitMode: Settings['portraits'] = DEFAULT_SETTINGS.portraits;

export function loadSettings(): Settings {
  const s = loadSettingsRaw();
  portraitMode = s.portraits;
  applySkin(s);
  return s;
}
/** Puts the menu look on the page (a class on <body>, read by skin.css). */
function applySkin(s: Settings) {
  if (typeof document !== 'undefined') document.body?.classList.toggle('skin16', s.menuSkin === '16bit');
}
function loadSettingsRaw(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    const s: Settings = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    // one-time: a saved 'tiles' was only ever the old default, so move it to the new arena tileset (still selectable afterwards)
    if (raw && s.artStyle === 'tiles' && !localStorage.getItem(ART_MIGRATED)) { localStorage.setItem(ART_MIGRATED, '1'); s.artStyle = 'arena'; saveSettings(s); }
    if (raw && !localStorage.getItem(FEEDBACK_1223)) {
      s.victoryScene = false;
      if (!(s.music > 0)) s.music = DEFAULT_SETTINGS.music;
      saveSettings(s);
    }
    localStorage.setItem(FEEDBACK_1223, '1');
    return s;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: Settings) {
  portraitMode = s.portraits;
  applySkin(s);
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

export const AI_DELAY: Record<Settings['aiSpeed'], number> = { slow: 1400, normal: 750, fast: 300, instant: 0 };
