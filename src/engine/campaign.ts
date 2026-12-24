// Gladiator Campaign rules (pure, no DOM): progression, rewards, feat budgets, shop, NPC ladder, PvE difficulty.
// Everything follows the RPG Crossing arena rules (rules thread + Scoreboard + NPC thread) on top of PF1 Core.
import { abilityMod, buildStatBlock, finalAbilities } from './character';
import { schoolProblem, type SchoolId } from './data/schools';
import { SAVE_VERSION, migrateCampaign } from './saveFormat';
import { traitProblem } from './data/traits';
import { CLASSES, CLASS_UNLOCKS, STARTER_CLASSES, XP_FOR_LEVEL, babFor, casterStatFor } from './data/classes';
import { isSpontaneous, oracleKnown } from './data/oracle';
import { FEATS, armorProficient, featBase, meetsPrereq } from './data/feats';
import { ARMORS, WEAPONS, armorPrice, weaponPrice } from './data/items';
import { CONSUMABLES } from './data/consumables';
import { SLOT_LABEL, WORN } from './data/worn';
import { FORUM_ROSTER, forumSheet } from './data/roster';
import { STYLE_LIST, generateGladiator, prepareFromPriority } from './generator';
import { SPELLS, parsePrepared, spellLevelFor, spellsPerDay } from './data/spells';
import { CORE_RACES, FORUM_RACE_UNLOCKS, RACES } from './data/races';
import { Rng } from './rng';
import { abilityRebuild, afterFirstBout, closeChoice, freeChanges, isOpen, rebuildProblem, setFavoredBonus, skillChoices } from './creation';
import { CLASS_SKILLS, SKILL_IDS, type SkillId } from './data/skills';
import type { AiIntel } from './combat';
import type { Ability, CharacterSheet, OwnedArmor, OwnedWeapon } from './types';

// ---------------- difficulty (PvE) ----------------

/** One set of opponent levers. All stay inside the rules: AI tactics, build quality (point buy), level, wealth. */
export interface DifficultyParams {
  label: string; pointBuy: number; levelOffset: number; ai: AiIntel; wealth: number; extraFoe: number; showSheets: boolean;
  /** Only fighters and rogues as opponents until this many wins (no Sleep / Color Spray surprises). */
  martialUntilWins?: number;
  /** Novice AI: chance per turn to hesitate. */
  hesitate?: number;
  /**
   * Gentle opponents: two-handed "smash or get smashed" builds fight sword-and-board instead (the forum council's
   * advice for low-level NPCs: easier, defensive builds first, "like a videogame").
   */
  gentle?: boolean;
  /** Opponents use a PF1 NPC class (Core Rulebook): commoner (untrained recruit) or warrior (fighter, no bonus feats). */
  npcClass?: 'commoner' | 'warrior';
  /** Beginner aids (campaign): hero points per bout (PF1 APG optional rule) and rematches after losses. */
  aids?: boolean;
  desc: string;
}

/** Auto difficulty: rungs from very gentle trainees up to Champion. Every 2 wins climbs a rung; a loss drops one. */
export const AUTO_RUNGS: Omit<DifficultyParams, 'desc'>[] = [
  { label: 'First steps', pointBuy: 10, levelOffset: -2, ai: 'novice', wealth: 0.1, extraFoe: 0, showSheets: true, martialUntilWins: 99, hesitate: 0.4, aids: true, gentle: true, npcClass: 'commoner' },
  { label: 'Trainee sparring', pointBuy: 10, levelOffset: -1, ai: 'novice', wealth: 0.1, extraFoe: 0, showSheets: true, martialUntilWins: 99, hesitate: 0.35, aids: true, gentle: true, npcClass: 'commoner' },
  { label: 'Trainees', pointBuy: 10, levelOffset: -1, ai: 'novice', wealth: 0.25, extraFoe: 0, showSheets: true, martialUntilWins: 99, hesitate: 0.25, aids: true, gentle: true, npcClass: 'warrior' },
  { label: 'Apprentices', pointBuy: 15, levelOffset: -1, ai: 'novice', wealth: 0.4, extraFoe: 0, showSheets: true, martialUntilWins: 99, hesitate: 0.15, aids: true, gentle: true, npcClass: 'warrior' },
  { label: 'Rookies', pointBuy: 15, levelOffset: -1, ai: 'brute', wealth: 0.5, extraFoe: 0, showSheets: true, aids: true },
  { label: 'Gladiators', pointBuy: 20, levelOffset: 0, ai: 'tactician', wealth: 0.75, extraFoe: 0, showSheets: true, aids: true },
  { label: 'Veterans', pointBuy: 25, levelOffset: 0, ai: 'tactician', wealth: 1, extraFoe: 0, showSheets: false },
  { label: 'Champions', pointBuy: 32, levelOffset: 0, ai: 'mastermind', wealth: 1, extraFoe: 0, showSheets: false },
];

export const DIFFICULTIES = {
  auto: { label: 'Auto (adapts to you)', pointBuy: 10, levelOffset: -1, ai: 'novice' as AiIntel, wealth: 0.1, extraFoe: 0, showSheets: true, aids: true,
    desc: 'Best for new players: starts with gentle trainees and gets harder as you win (a step every 4 wins), easier after a loss — aiming for about 4 wins in 5. Hero points and rematches help you learn.' },
  beginner: { label: 'Normal', pointBuy: 10, levelOffset: -1, ai: 'novice' as AiIntel, wealth: 0.25, extraFoe: 0, showSheets: true, martialUntilWins: 10, hesitate: 0.25, aids: true, gentle: true, npcClass: 'warrior',
    desc: 'The standard campaign: the Colosseum\'s up-and-coming gladiators (PF1 warriors with sword and shield) who fight simply. No spellcasters until you\'ve won 10 bouts.' },
  rookie: { label: 'Hard', pointBuy: 15, levelOffset: -1, ai: 'brute' as AiIntel, wealth: 0.5, extraFoe: 0, showSheets: true, desc: '15-point builds a level below you, half wealth, simple tactics. Opponents\' sheets visible.' },
  gladiator: { label: 'Very hard', pointBuy: 20, levelOffset: 0, ai: 'tactician' as AiIntel, wealth: 0.75, extraFoe: 0, showSheets: true, desc: '20-point builds at your level, sensible tactics. Opponents\' sheets visible.' },
  veteran: { label: 'Expert', pointBuy: 25, levelOffset: 0, ai: 'tactician' as AiIntel, wealth: 1, extraFoe: 0, showSheets: false, desc: '25-point builds at your level, full arena wealth. Sheets hidden, as on the forum.' },
  champion: { label: 'Hardest', pointBuy: 32, levelOffset: 0, ai: 'mastermind' as AiIntel, wealth: 1, extraFoe: 0, showSheets: false, desc: 'Full 32-point arena builds that weigh every option — like the forum veterans.' },
  legend: { label: 'Nightmare', pointBuy: 32, levelOffset: 1, ai: 'mastermind' as AiIntel, wealth: 1, extraFoe: 0, showSheets: false, desc: 'Post-game: 32-point builds a level above you (the forum allowed ±1) that weigh every option. Unlocks after you become Champion of the Colosseum.' },
} satisfies Record<string, DifficultyParams>;
export type DifficultyId = keyof typeof DIFFICULTIES;

/** Harder modes open with progress, so a new player is never thrown in too deep. */
export const DIFFICULTY_UNLOCKS: Record<DifficultyId, { level: number; wins: number }> = {
  // Normal (beginner) is where everyone starts; the harder modes open well into the game.
  auto: { level: 1, wins: 0 }, beginner: { level: 1, wins: 0 }, rookie: { level: 3, wins: 8 }, gladiator: { level: 4, wins: 12 },
  veteran: { level: 5, wins: 16 }, champion: { level: 6, wins: 20 }, legend: { level: 6, wins: 25 },
};
type Progress = Pick<CampaignState, 'difficulty' | 'skill' | 'gladiator' | 'allDifficulties' | 'champion'>;
export function isUnlocked(st: Progress, d: DifficultyId): boolean {
  if (st.allDifficulties) return true;
  if (d === 'legend') return !!st.champion; // Nightmare is post-game: becoming Champion opens it
  const u = DIFFICULTY_UNLOCKS[d];
  return st.gladiator.level >= u.level && st.gladiator.record.wins >= u.wins;
}
export const unlockText = (d: DifficultyId) => d === 'legend' ? 'become Champion of the Colosseum (win the Title Bout)' : (() => { const u = DIFFICULTY_UNLOCKS[d]; return `reach level ${u.level}${u.wins ? ` and ${u.wins} wins` : ''}`; })();

/** "Beating the campaign": at level 6 with this many wins, the Title Bout opens. */
export const TITLE_BOUT = { level: 6, wins: 20 };
export const titleBoutOpen = (st: CampaignState) => !st.champion && st.gladiator.level >= TITLE_BOUT.level && st.gladiator.record.wins >= TITLE_BOUT.wins;

/** Highest Auto rung allowed right now: the gentle three always; the rest follow level and unlocked modes. */
export function autoCap(st: Progress): number {
  const gates: (DifficultyId | 'level2' | null)[] = [null, null, null, 'level2', 'rookie', 'gladiator', 'veteran', 'champion'];
  let cap = 0;
  for (let i = 0; i < AUTO_RUNGS.length; i++) {
    const g = gates[i];
    const ok = st.allDifficulties || g === null || (g === 'level2' ? st.gladiator.level >= 2 : isUnlocked(st, g));
    if (!ok) break;
    cap = i;
  }
  return cap;
}

/** The levers in force for the next bout (Auto reads the player's recent results, within the unlocked ceiling). */
export function effective(st: Progress): DifficultyParams {
  if (st.difficulty !== 'auto') return DIFFICULTIES[st.difficulty];
  const rung = AUTO_RUNGS[Math.max(0, Math.min(autoCap(st), Math.floor(st.skill ?? 0)))];
  return { ...rung, desc: `Auto: now facing ${rung.label.toLowerCase()}.` };
}
const asParams = (d: DifficultyId | DifficultyParams): DifficultyParams => (typeof d === 'string' ? DIFFICULTIES[d] : d);

// ---------------- state ----------------

export interface LadderNpc {
  id: string;
  name: string;
  styleId: string; // generator style or "forum:<id>"
  raceId: string;
  seed: number;
  tier: number; // 1 = opening bouts … 4 = champions
  wins: number; // against the player
  losses: number;
  /** The living league (league.ts): XP and record from bouts against other NPCs. Missing in old saves. */
  league?: { xp: number; wins: number; losses: number };
}
/** One NPC-vs-NPC league bout, for the Hub's League news. */
export interface LeagueResult { round: number; a: string; b: string; winner: 'a' | 'b' | null; arenaId: string; levels: [number, number]; rounds: number; note?: string }
export interface BoutOffer { npcIds: string[]; arenaId: string; lion: boolean; level: number; rematch?: boolean; practice?: boolean; title?: boolean;
  /** The queue's fixed-level slots (user, 2026-12-20): 'same' = an NPC at your level, 'up' = one a level above you. */
  pick?: 'same' | 'up' }
export interface BoutRecord { round: number; npcs: string[]; arenaId: string; won: boolean | null; xp: number; gold: number; family?: boolean;
  /** H8 sidequests (hub/quests.ts): the lion was released; the opponent's level was above yours. Missing in older records. */
  lion?: boolean; up?: boolean;
  /** Online team bout: the names of the players who fought beside you. */
  team?: string[] }

export interface CampaignState {
  /** Save format version (engine/saveFormat.ts SAVE_VERSION); older saves are upgraded on load. */
  version: number;
  gladiator: CharacterSheet;
  /** Spell preferences per spell level (casters): prepared slots are filled from these on every level-up. */
  spellPriority?: string[][];
  difficulty: DifficultyId;
  ladder: LadderNpc[];
  offers: BoutOffer[];
  history: BoutRecord[];
  unlocked: { arenas: string[]; lion: boolean };
  seed: number;
  bouts: number;
  /** T1 (playtest 2026-12-17): how the hero was made. Missing in older saves (treated like Quick start). */
  createdWith?: 'quick' | 'custom';
  /** T1: the one free ability-score rebuild of a Quick-start hero has been used. */
  rebuildUsed?: boolean;
  /** Auto difficulty: rises 0.25 per win, falls 1 per loss (rung = floor): settles near 4 wins in 5. */
  skill?: number;
  /** Beginner aids (on by default for Auto/Beginner): hero points in bouts, rematches after a loss. */
  aids?: boolean;
  /** Experienced player: every difficulty mode and Auto rung available from the start. */
  allDifficulties?: boolean;
  /** Won the Title Bout: the campaign is beaten (on this difficulty, after this many bouts). Post-game unlocks follow. */
  champion?: { difficulty: string; bout: number };
  /** League news: the latest NPC-vs-NPC results, newest first (league.ts). */
  news?: LeagueResult[];
  /** Hall of Honor: NPCs who retired after making their name in the league. */
  hall?: { name: string; level: number; wins: number; losses: number; round: number }[];
  /** Rookies who joined the ladder to replace retired NPCs. */
  rookies?: number;
  /**
   * Beginner help's one free trait change after the first bout (creation.ts): 'offered' = the popup was shown,
   * 'used' = spent. Missing = not offered yet (old saves get it too).
   */
  traitChange?: 'offered' | 'used';
  /** Online: the last team bouts already collected, so none is ever paid twice. */
  teamBouts?: string[];
}

/** Hero points per bout when aids are on (PF1 Advanced Player's Guide optional rule; the forum didn't use it). */
export const HERO_POINTS_PER_BOUT = 2;
export const aidsOn = (st: CampaignState) => st.aids ?? !!effective(st).aids;

export const CAMPAIGN_KEY = 'pfarena.campaign.v1';

// ---------------- progression (forum rules) ----------------

export const levelForXp = (xp: number) => { let l = 1; for (let i = 2; i <= 6; i++) if (xp >= XP_FOR_LEVEL[i]) l = i; return l; };
/** Scoreboard: win 1,000 XP + 500 gp × level; loss 500 XP + 200 gp × level (level at the start of the bout). */
export function boutRewards(won: boolean | null, level: number) {
  if (won === null) return { xp: 500, gold: 200 * level }; // draw: treated as a loss for rewards
  return won ? { xp: 1000, gold: 500 * level } : { xp: 500, gold: 200 * level };
}
/** Post-6 (P6, Scoreboard): a new feat every 5,000 XP past 15,000. */
export const postSixFeats = (xp: number) => Math.max(0, Math.floor((xp - XP_FOR_LEVEL[6]) / 5000));

/** How many feats the sheet may have: 1 + one per odd level, human bonus, class bonus feats, post-6 feats. */
export function featBudget(s: CharacterSheet) {
  const cls = CLASSES[s.classId];
  const general = Math.ceil(s.level / 2) + (s.raceId === 'human' ? 1 : 0) + postSixFeats(s.xp);
  const bonus = (cls.bonusFeatLevels ?? []).filter((l) => l <= s.level).length;
  return { general, bonus, total: general + bonus, bonusKind: cls.id === 'fighter' ? 'combat feats' : cls.id === 'wizard' ? 'a feat with no prerequisites (arena rule: replaces Scribe Scroll)' : '' };
}

/** Feats this sheet may take now (implemented, prerequisites met, not already taken unless parameterized). */
export function eligibleFeats(s: CharacterSheet): { id: string; name: string; desc: string; combat: boolean; param?: 'weapon' | 'school' }[] {
  const abilities = finalAbilities(s);
  const cls = CLASSES[s.classId];
  const bab = babFor(cls, s.level);
  const have = [...s.feats.map(featBase), ...(s.classId === 'monk' || s.classId === 'brawler' ? ['improved_unarmed_strike'] : [])];
  return Object.values(FEATS).filter((f) => f.implemented && (!!f.param || !have.includes(f.id)) &&
    meetsPrereq(f, { abilities, bab, feats: have, fighterLevel: cls.id === 'fighter' ? s.level : 0, level: s.level, classId: cls.id }))
    .map((f) => ({ id: f.id, name: f.name, desc: f.desc, combat: !!f.combat, param: f.param }));
}

/** Applies XP gain: new level, max HP is derived; the player still picks feats / ability increases (pending). */
export function levelUpInfo(before: CharacterSheet, after: CharacterSheet) {
  const lines: string[] = [];
  if (after.level > before.level) lines.push(`Level ${after.level}! Max HP and attack bonuses rise (max HP every level, arena rule).`);
  const fb = featBudget(after), fa = featBudget(before);
  if (fb.total > fa.total) lines.push(`${fb.total - fa.total} new feat${fb.total - fa.total > 1 ? 's' : ''} to choose.`);
  if (before.level < 4 && after.level >= 4) lines.push('Ability score increase: +1 to an ability of your choice.');
  if (CLASSES[after.classId].id === 'rogue' && Math.ceil(after.level / 2) > Math.ceil(before.level / 2)) lines.push('Sneak attack improves.');
  if (after.classId === 'alchemist' && Math.ceil(after.level / 2) > Math.ceil(before.level / 2)) lines.push('Bombs grow stronger (+1d6).');
  if (after.classId === 'alchemist' && Math.floor(after.level / 2) > Math.floor(before.level / 2)) lines.push('New discovery — check your discovery order in Training.');
  if (after.classId === 'barbarian' && [2, 4, 6].some((l) => before.level < l && after.level >= l)) lines.push('New rage power.');
  if (spellsPerDay(after.classId, after.level).length > spellsPerDay(after.classId, before.level).length) lines.push('New spell level unlocked — prepare your spells.');
  return lines;
}
/**
 * T5 (playtest 2026-12-17): the "Last bout" level-up lines, re-checked against the hero now. The to-do lines (new feats,
 * the level-4 ability increase, a new spell level to prepare) are marked done once the player has made those choices.
 */
export function levelUpStatus(lines: string[], st: CampaignState): { text: string; done: boolean }[] {
  const g = st.gladiator;
  const top = spellsPerDay(g.classId, g.level).length - 1;
  return lines.map((text) => {
    if (/new feats? to choose/.test(text)) return { text, done: pendingFeats(g) === 0 };
    if (/^Ability score increase/.test(text)) return { text, done: !pendingAbility(g) };
    if (/prepare your spells/.test(text)) return { text, done: top > 0 && ((st.spellPriority?.[top]?.length ?? 0) > 0 || (g.spellsKnown?.[top]?.length ?? 0) > 0) };
    return { text, done: false };
  });
}
export const pendingFeats = (s: CharacterSheet) => Math.max(0, featBudget(s).total - s.feats.length);
export const pendingAbility = (s: CharacterSheet) => s.level >= 4 && s.levelUps.length < 1;

/** Wizard arcane bond: a bonded object (one of your weapons, made masterwork if it isn't: the arena bans free items, so
 *  the upgrade is paid) or back to a familiar. The bond is a 1st-level choice: free before the first bout, then
 *  retraining (class choice, 50 gp per level). */
export function bondCost(state: CampaignState, index: number | undefined): number {
  const g = state.gladiator;
  const w = index === undefined ? undefined : g.weapons[index];
  const mw = w && !w.mw && !(w.enh ?? 0) ? weaponPrice({ ...w, mw: true }) - weaponPrice(w) : 0;
  return mw + (freeChanges(state) ? 0 : 50 * g.level);
}
export function setBond(state: CampaignState, index: number | undefined, familiar?: string) {
  const g = state.gladiator;
  if (g.classId !== 'wizard' || g.archetype === 'exploiter') fail('Only wizards (not Exploiters) have an arcane bond.');
  if (index !== undefined && !g.weapons[index]) fail('No such weapon.');
  if (index === g.bondedWeapon && (index !== undefined || familiar === g.familiar)) return;
  const cost = bondCost(state, index);
  if (g.gold < cost) fail(`That costs ${cost} gp; you have ${g.gold} gp.`);
  g.gold -= cost;
  if (index !== undefined) { const w = g.weapons[index]; if (!w.mw && !(w.enh ?? 0)) w.mw = true; }
  g.bondedWeapon = index;
  if (index === undefined && familiar !== undefined) g.familiar = familiar;
}

/** Sets the wizard's arcane school (data/schools.ts) and re-prepares the spells for its slots. */
export function setSchool(state: CampaignState, v: { school?: string; opposition?: string[]; schoolOption?: string }) {
  const s = state.gladiator;
  if (s.classId !== 'wizard' || s.archetype === 'exploiter') throw new Error('Only wizards (not Exploiters) have an arcane school.');
  const school = (v.school ?? 'universalist') as SchoolId;
  const why = schoolProblem(school, v.opposition);
  if (why) throw new Error(why);
  const same = (s.school ?? 'universalist') === school && JSON.stringify(s.opposition ?? []) === JSON.stringify(school === 'universalist' ? [] : v.opposition) && (s.schoolOption ?? '') === (school === 'universalist' ? '' : v.schoolOption ?? '');
  if (same) return;
  if (!freeChanges(state)) {
    const cost = 50 * s.level;
    if (s.gold < cost) throw new Error(`Retraining your arcane school costs ${cost} gp; you have ${s.gold} gp.`);
    s.gold -= cost;
  }
  s.school = school === 'universalist' ? undefined : school;
  s.opposition = s.school ? [...v.opposition!] : undefined;
  s.schoolOption = s.school ? v.schoolOption : undefined;
  reprepare(state);
}

/** A cleric's own picks: only spells on the cleric list at that level. The domain spell gets its own slot automatically,
 *  so it must not sit among the picks as well (it would take a normal slot, which the rules don't allow). */
export function ownPicks(classId: string, picks: string[][]): string[][] {
  if (classId !== 'cleric') return picks;
  return picks.map((l, L) => l.filter((id) => { const s = SPELLS[parsePrepared(id).spell]; return !!s && spellLevelFor(s, classId) === L; }));
}

/** Re-prepares a caster's slots from their spell priorities (after level-ups or edits). */
export function reprepare(state: CampaignState) {
  const s = state.gladiator;
  if (!casterStatFor(s.classId)) return;
  const keep = (id: string, have: string[]) => id.startsWith('item:') || id.startsWith('sla:') || id === 'mutagen' || id === 'ice_armor' || have.includes(id);
  if (isSpontaneous(s.classId)) {
    // Spontaneous casters: the priority lists are the spells known (trimmed to the table when cast).
    s.spellsKnown = (state.spellPriority ?? s.spellsKnown ?? []).map((l) => [...l]);
    const known = oracleKnown(s).flat();
    s.preBuffs = (s.preBuffs ?? []).filter((id) => keep(id, known));
    return;
  }
  if (state.spellPriority) state.spellPriority = ownPicks(s.classId, state.spellPriority);
  const sb = buildStatBlock(s);
  s.spells = prepareFromPriority(s.classId, s.level, sb.caster?.statMod ?? 0, state.spellPriority ?? s.spells ?? [], s.domains, s.archetype, { id: s.school, opposition: s.opposition });
  if (s.classId === 'wizard') s.spellbook = (state.spellPriority ?? s.spellbook ?? s.spells).map((l) => [...new Set(l)]);
  s.preBuffs = (s.preBuffs ?? []).filter((id) => keep(id, s.spells!.flat()));
}

// ---------------- creation ----------------

/** A new rookie (level 1, 32-point buy, 500 gp spent on the style's kit per the arena's starting wealth). */
export function newGladiator(o: { name: string; styleId: string; raceId: string; seed: number }): CharacterSheet {
  const g = generateGladiator({ level: 1, styleId: o.styleId, raceId: o.raceId, pointBuy: 32, seed: o.seed, name: o.name });
  return { ...g, levelUps: [], xp: 0, record: { wins: 0, losses: 0 } };
}

/** T1: redo the base ability scores (32-point buy) when abilityRebuild allows it. Returns why not, or undefined. */
export function rebuildAbilities(st: CampaignState, base: CharacterSheet['baseAbilities']): string | undefined {
  const kind = abilityRebuild(st);
  if (!kind) return 'Your one free rebuild has been used.';
  const why = rebuildProblem(base);
  if (why) return why;
  st.gladiator = recheckFeats({ ...st.gladiator, baseAbilities: { ...base } });
  if (kind === 'quick') st.rebuildUsed = true;
  reprepare(st);
  return undefined;
}

/** After changing ability scores or race: keep only feats whose prerequisites still hold (in the order taken). */
export function recheckFeats(s: CharacterSheet): CharacterSheet {
  const kept: string[] = [];
  const budget = featBudget(s).total;
  for (const f of s.feats) {
    if (kept.length >= budget) break;
    const probe = { ...s, feats: kept };
    if (eligibleFeats(probe).some((e) => e.id === featBase(f))) kept.push(f);
  }
  return { ...s, feats: kept };
}

export function newCampaign(gladiator: CharacterSheet, difficulty: DifficultyId, seed: number, allDifficulties = false): CampaignState {
  const picks = (gladiator.spells ?? gladiator.spellsKnown)?.map((l) => [...new Set(l)]);
  const st: CampaignState = {
    version: SAVE_VERSION, gladiator, spellPriority: picks && ownPicks(gladiator.classId, picks), difficulty, allDifficulties: allDifficulties || undefined,
    ladder: makeLadder(seed), offers: [], history: [], unlocked: { arenas: ['colosseum'], lion: false }, seed, bouts: 0,
  };
  st.offers = makeOffers(st);
  return st;
}

// ---------------- NPC ladder (forum-style queue) ----------------

const NPC_NAMES = ['Varro', 'Kessa Ironbrand', 'Old Tobin', 'Ysolde', 'Brakka', 'Senna Quickstep', 'Dagmar', 'Ilyan the Pale', 'Gorth', 'Mirelle', 'Tasko', 'Rhun Ashveil', 'Petra Coal', 'Hesk', 'Lady Vauquelin', 'Murdo'];

/** The ladder: the forum-inspired roster plus generated rivals, in four tiers of rising danger. */
export function makeLadder(seed: number): LadderNpc[] {
  const rng = new Rng(seed ^ 0x5eed);
  const forum: LadderNpc[] = FORUM_ROSTER.filter((g) => g.origin !== 'Alex1983').map((g) => ({
    id: `forum:${g.id}`, name: g.name, styleId: `forum:${g.id}`, raceId: g.raceId, seed: 0,
    tier: g.origin.includes('NPC') ? 1 : g.level <= 2 ? 2 : g.level <= 3 ? 3 : 4, wins: 0, losses: 0,
  }));
  const rivals: LadderNpc[] = NPC_NAMES.map((name, i) => {
    const style = STYLE_LIST[Math.floor(rng.next() * STYLE_LIST.length)];
    return { id: `rival${i}`, name, styleId: style.id, raceId: '', seed: Math.floor(rng.next() * 1e9), tier: 1 + (i % 4), wins: 0, losses: 0 };
  });
  return [...forum, ...rivals];
}

/** An NPC's sheet for a bout at a given level and difficulty (deterministic per NPC). */
export function npcSheet(n: LadderNpc, level: number, d: DifficultyId | DifficultyParams): CharacterSheet {
  const diff = asParams(d);
  // Gentle opponents: a two-handed build fights sword-and-board instead (same name and race).
  const gentleStyle = (sheet: CharacterSheet) => diff.gentle && sheet.weapons[0] && WEAPONS[sheet.weapons[0].id]?.hands === 'two' && ['fighter', 'barbarian', 'rogue'].includes(sheet.classId);
  let s: CharacterSheet;
  if (n.styleId.startsWith('forum:')) {
    // Forum NPCs follow the difficulty's wealth lever too (they used to arrive with full arena wealth on every mode).
    s = { ...forumSheet(n.styleId.slice(6), diff.pointBuy, level, diff.wealth), name: n.name };
    if (gentleStyle(s)) s = generateGladiator({ level, styleId: 'sword_board', raceId: s.raceId, pointBuy: diff.pointBuy, seed: n.seed || 1, name: n.name, wealthFactor: diff.wealth });
  } else {
    s = generateGladiator({ level, styleId: n.styleId, raceId: n.raceId || undefined, pointBuy: diff.pointBuy, seed: n.seed, name: n.name, wealthFactor: diff.wealth });
    if (gentleStyle(s)) s = generateGladiator({ level, styleId: 'sword_board', raceId: s.raceId, pointBuy: diff.pointBuy, seed: n.seed, name: n.name, wealthFactor: diff.wealth });
  }
  if (!diff.npcClass) return s;
  // Easy: level-1 trainees are commoners (warriors from level 2).
  const cls = diff.npcClass === 'warrior' && diff.gentle && level <= 1 ? 'commoner' : diff.npcClass;
  return asNpcClass(s, cls, !!diff.gentle);
}

/**
 * Re-cuts a martial build as a PF1 NPC class: warrior (keeps the gear, loses fighter bonus feats and features) or
 * commoner (a spear or quarterstaff, no armor or shield, no bonus feats). Spells and class abilities go away.
 */
export function asNpcClass(s: CharacterSheet, cls: 'commoner' | 'warrior', gentle = false): CharacterSheet {
  const general = Math.ceil(s.level / 2) + (s.raceId === 'human' ? 1 : 0);
  const out: CharacterSheet = { ...s, classId: cls, feats: s.feats.slice(0, general), spells: undefined, domains: undefined, channel: undefined, preBuffs: [], familiar: undefined, discoveries: undefined, mutagen: undefined, archetype: undefined, offHand: undefined };
  if (cls === 'commoner') {
    // A commoner is proficient with one simple weapon: a dagger for gentle trainees, else a spear.
    out.weapons = [{ id: gentle ? 'dagger' : 'spear' }];
    out.armor = undefined;
    out.shield = undefined;
    out.feats = out.feats.filter((f) => !/^(weapon_focus|weapon_specialization|power_attack|improved_trip|combat_expertise|improved_disarm)/.test(f));
  }
  if (cls === 'warrior' && gentle && out.armor && ARMORS[out.armor.id]?.weight === 'heavy') {
    // Gentle trainees wear plain training mail: scale mail instead of heavy armor.
    out.armor = { id: 'scale_mail' };
  }
  out.portrait = { ...s.portrait, glyph: cls === 'commoner' ? 'staff' : s.portrait.glyph };
  return out;
}

export function npcClass(n: LadderNpc): string {
  if (n.styleId.startsWith('forum:')) return FORUM_ROSTER.find((g) => `forum:${g.id}` === n.styleId)?.classId ?? 'fighter';
  return STYLE_LIST.find((s) => s.id === n.styleId)?.classId ?? 'fighter';
}

const ARENA_UNLOCKS: { arenaId: string; wins: number }[] = [
  { arenaId: 'colosseum', wins: 0 }, { arenaId: 'medium_rare', wins: 1 }, { arenaId: 'tiny', wins: 3 }, { arenaId: 'wide_enough', wins: 5 }, { arenaId: 'au_natural', wins: 7 },
];

/**
 * The level an NPC fights you at. Before the living league has run, the difficulty's level (your level + offset).
 * After, the NPC's own league level, kept inside a window so the difficulty modes keep their promise:
 * - modes that put opponents below you (Normal, Auto, Hard): at most the difficulty's level, at least one below it,
 *   so these modes can only get easier than before (the ≥70% floor holds);
 * - modes at your level or above (Very hard and up): within ±1 of your level, as the forum allowed
 *   (Nightmare: up to your level + 1, at least your level).
 */
export function boutLevel(st: CampaignState, n: LadderNpc, base: number): number {
  if (!n.league) return base;
  const own = levelForXp(n.league.xp);
  const lo = Math.max(1, base - 1);
  const hi = effective(st).levelOffset < 0 ? base : Math.min(6, Math.max(base, st.gladiator.level + 1));
  return Math.max(lo, Math.min(hi, own));
}

/**
 * Three bouts to choose from: rising tiers as the record grows, arenas from what's unlocked. The first is at the
 * difficulty's level; the second is always an NPC at your level and the third one a level above you (user,
 * 2026-12-20). The forum allowed duels within one level, and the council paid them as equal-level bouts ("1 level
 * difference is treated the same as equal levels for xp & gold"), so rewards don't change. None above 6th (E6).
 * The fixed-level slots never add a second foe.
 */
export function makeOffers(st: CampaignState): BoutOffer[] {
  const rng = new Rng((st.seed + st.bouts * 7919) | 0);
  const diff = effective(st);
  const wins = st.gladiator.record.wins;
  const tier = Math.min(4, 1 + Math.floor(wins / 3));
  const level = Math.max(1, Math.min(6, st.gladiator.level + diff.levelOffset));
  const martialOnly = diff.martialUntilWins !== undefined && wins < diff.martialUntilWins;
  // Living league: among the same tier, rivals whose own league level is close to the bout level come first.
  const gap = (n: LadderNpc) => (n.league ? Math.abs(levelForXp(n.league.xp) - level) : 0);
  const pool = st.ladder.filter((n) => n.tier <= tier && (!martialOnly || ['fighter', 'rogue'].includes(npcClass(n)))).sort((a, b) => b.tier - a.tier || gap(a) - gap(b) || a.wins + a.losses - (b.wins + b.losses));
  const offers: BoutOffer[] = [];
  const used = new Set<string>();
  const own = st.gladiator.level;
  const slots: ('same' | 'up' | undefined)[] = [undefined, 'same', own < 6 ? 'up' : 'same'];
  // When the tier's pool runs out, the fixed-level slots take the nearest-tier NPC from the rest of the ladder.
  const wider = st.ladder.filter((n) => !martialOnly || ['fighter', 'rogue'].includes(npcClass(n))).sort((a, b) => a.tier - b.tier);
  for (let i = 0; i < 3 && pool.length; i++) {
    let cand = pool.filter((n) => !used.has(n.id));
    if (!cand.length && slots[i]) cand = wider.filter((n) => !used.has(n.id));
    const pick = cand[Math.floor(rng.next() * Math.min(cand.length, 5))] ?? cand[0];
    if (!pick) break;
    used.add(pick.id);
    const npcIds = [pick.id];
    const slot = slots[i];
    const extra = rng.next() < diff.extraFoe;
    if (slot) {
      const arenas = st.unlocked.arenas;
      const arenaId = arenas[Math.floor(rng.next() * arenas.length)];
      offers.push({ npcIds, arenaId, lion: false, level: slot === 'up' ? Math.min(6, own + 1) : own, pick: slot });
      continue;
    }
    if (extra) {
      const second = cand.find((n) => n.id !== pick.id && !used.has(n.id));
      if (second) { npcIds.push(second.id); used.add(second.id); }
    }
    const arenas = st.unlocked.arenas;
    const arenaId = arenas[Math.floor(rng.next() * arenas.length)];
    offers.push({ npcIds, arenaId, lion: arenaId === 'colosseum' && st.unlocked.lion && rng.next() < 0.3, level: boutLevel(st, pick, level) });
  }
  // The Title Bout: the ladder's strongest opponent, in the Colosseum, on your current difficulty.
  if (titleBoutOpen(st)) {
    const champ = [...st.ladder].sort((a, b) => b.tier - a.tier || b.wins - a.wins)[0];
    if (champ) offers.unshift({ npcIds: [champ.id], arenaId: 'colosseum', lion: false, level, title: true });
  }
  return offers.slice(0, 3);
}

/** Banks a finished bout: XP, gold, record, consumables used up (gear restored — arena rule), unlocks, new offers. */
/** `team`: a team bout (online), with the names of the others. It pays and counts like a solo bout, but leaves the Auto
 *  difficulty alone: how well a team does says little about how hard your own bouts should be. */
export function applyBout(st: CampaignState, offer: BoutOffer, won: boolean | null, itemsLeft: string[], team?: string[]): { lines: string[]; levelUp: string[] } {
  if (offer.practice) {
    return { lines: [won ? 'Practice won! No XP or gold for sparring — but now you know how it works. Try a real bout!' : 'Practice over — no harm done (no XP, gold or record change). Try again, or follow the Coach\'s "Do it" to see good moves.'], levelUp: [] };
  }
  const g = st.gladiator;
  const rungBefore = Math.min(autoCap(st), Math.floor(st.skill ?? 0));
  const unlockedBefore = (Object.keys(DIFFICULTIES) as DifficultyId[]).filter((d) => isUnlocked(st, d));
  const before = structuredClone(g);
  const r = boutRewards(won, g.level);
  g.xp += r.xp;
  g.gold += r.gold;
  if (won) g.record.wins++; else g.record.losses++;
  g.items = itemsLeft;
  g.level = levelForXp(g.xp);
  for (const id of offer.npcIds) {
    const n = st.ladder.find((x) => x.id === id);
    if (n) { if (won) n.losses++; else n.wins++; }
  }
  st.history.unshift({ round: st.bouts + 1, npcs: offer.npcIds.map((id) => st.ladder.find((x) => x.id === id)?.name ?? id), arenaId: offer.arenaId, won, xp: r.xp, gold: r.gold,
    ...(offer.lion ? { lion: true } : {}), ...(offer.level > before.level ? { up: true } : {}), ...(team ? { team } : {}) });
  st.bouts++;
  const lines = [`${won ? 'Victory' : won === null ? 'Draw' : 'Defeat'}: +${r.xp.toLocaleString()} XP, +${r.gold.toLocaleString()} gp.`];
  if (!won) lines.push(`Every bout makes you stronger — you still earned experience and gold. ${LOSS_TIPS[st.bouts % LOSS_TIPS.length]}`);
  for (const d of Object.keys(DIFFICULTIES) as DifficultyId[]) {
    if (!unlockedBefore.includes(d) && isUnlocked(st, d)) lines.push(`New difficulty unlocked: ${DIFFICULTIES[d].label}!${st.difficulty === 'auto' ? ' Auto can now bring tougher opponents too, step by step.' : ''}`);
  }
  if (st.difficulty === 'auto' && !team) {
    // Climb slowly and never past what's unlocked; the stored rating can't run ahead of the ceiling.
    const cap = autoCap(st);
    // +¼ per win, −1 per loss: the rung settles where the player wins about 4 bouts in 5 (¼·p = 1·(1−p) → p = 0.8).
    st.skill = Math.max(0, Math.min(cap + 0.75, (st.skill ?? 0) + (won ? 0.25 : -1)));
    const rung = Math.min(cap, Math.floor(st.skill));
    if (rung > rungBefore) lines.push(`You're getting good! Your next opponents will be ${AUTO_RUNGS[rung].label.toLowerCase()}.`);
    if (rung < rungBefore) lines.push(`The next opponents will be a little easier (${AUTO_RUNGS[rung].label.toLowerCase()}) while you practise.`);
  }
  const streak = st.history.slice(0, 5);
  if (st.difficulty !== 'auto' && streak.length === 5 && streak.every((h) => h.won) && st.difficulty !== 'legend') {
    const order = Object.keys(DIFFICULTIES) as DifficultyId[];
    const next = order[order.indexOf(st.difficulty) + 1];
    if (next && isUnlocked(st, next)) lines.push(`Five wins in a row! When you feel ready, try ${DIFFICULTIES[next].label} difficulty (Arena → Settings).`);
    else if (next) lines.push(`Five wins in a row! ${DIFFICULTIES[next].label} difficulty opens when you ${unlockText(next)}.`);
  }
  if (offer.title && won && !st.champion) {
    st.champion = { difficulty: st.difficulty === 'auto' ? `Auto (${effective(st).label})` : DIFFICULTIES[st.difficulty].label, bout: st.bouts };
    lines.push(`🏆 You are the Champion of the Colosseum! You've beaten the campaign on ${st.champion.difficulty}.`);
    lines.push('Post-game: Nightmare difficulty is unlocked, P6 feats keep coming every 5,000 XP, and challengers keep lining up to take your title.');
  } else if (titleBoutOpen(st) && !offer.title) lines.push('👑 The Title Bout is open: beat the Colosseum\'s champion to win the campaign!');
  for (const u of ARENA_UNLOCKS) if (g.record.wins >= u.wins && !st.unlocked.arenas.includes(u.arenaId)) { st.unlocked.arenas.push(u.arenaId); lines.push(`New arena unlocked: ${u.arenaId.replace('_', ' ')}.`); }
  if (!st.unlocked.lion && g.record.wins >= 5) { st.unlocked.lion = true; lines.push('The lion can now be released in the Colosseum.'); }
  const levelUp = levelUpInfo(before, g);
  if (g.level > before.level) reprepare(st);
  st.offers = makeOffers(st);
  // Another chance: after a loss (with aids on), the same opponent is offered again first.
  if (!won && aidsOn(st)) {
    st.offers = [{ ...offer, rematch: true, level: offer.pick ? (offer.pick === 'up' ? Math.min(6, g.level + 1) : g.level) : (() => { const base = Math.max(1, Math.min(6, g.level + effective(st).levelOffset)); const n = st.ladder.find((x) => x.id === offer.npcIds[0]); return n ? boutLevel(st, n, base) : base; })() }, ...st.offers.filter((o) => o.npcIds.join() !== offer.npcIds.join())].slice(0, 3);
    lines.push('Want another go? A rematch is waiting at the top of the queue.');
  }
  afterFirstBout(st);
  return { lines, levelUp };
}

/**
 * A family bout (one player's gladiator against another's). Ranked bouts pay the forum's rewards to this side
 * (call it once per gladiator, each from its own point of view); friendlies change nothing but the history.
 * Difficulty, the NPC ladder and the auto rating are untouched: this isn't a ladder bout.
 */
export function applyFamilyBout(st: CampaignState, won: boolean | null, opponent: string, arenaId: string, ranked: boolean, itemsLeft: string[]): { lines: string[]; levelUp: string[] } {
  const g = st.gladiator;
  const result = won ? 'Victory' : won === null ? 'Draw' : 'Defeat';
  if (!ranked) {
    st.history.unshift({ round: st.bouts + 1, npcs: [opponent], arenaId, won, xp: 0, gold: 0, family: true });
    afterFirstBout(st);
    return { lines: [`${result} against ${opponent} — a friendly bout: no XP, gold or record change.`], levelUp: [] };
  }
  const before = structuredClone(g);
  const r = boutRewards(won, g.level);
  g.xp += r.xp;
  g.gold += r.gold;
  if (won) g.record.wins++; else if (won === false) g.record.losses++;
  g.items = itemsLeft;
  g.level = levelForXp(g.xp);
  st.history.unshift({ round: st.bouts + 1, npcs: [opponent], arenaId, won, xp: r.xp, gold: r.gold, family: true });
  st.bouts++;
  const levelUp = levelUpInfo(before, g);
  if (g.level > before.level) reprepare(st);
  afterFirstBout(st);
  return { lines: [`${result} against ${opponent}: +${r.xp.toLocaleString()} XP, +${r.gold.toLocaleString()} gp.`], levelUp };
}

/** A no-risk practice bout against a gentle trainee (no XP, gold or record change). */
export function practiceOffer(st: CampaignState): BoutOffer {
  const trainee = st.ladder.find((n) => n.tier === 1 && ['fighter', 'rogue'].includes(npcClass(n))) ?? st.ladder[0];
  return { npcIds: [trainee.id], arenaId: 'colosseum', lion: false, level: Math.max(1, st.gladiator.level - 1), practice: true };
}

/** Opponent levers for a given offer (practice bouts always use the gentlest rung). */
export const offerParams = (st: CampaignState, o: BoutOffer): DifficultyParams => (o.practice ? { ...AUTO_RUNGS[0], desc: 'Practice' } : effective(st));

const LOSS_TIPS = [
  'Tip: the Coach\'s "Do it" button always picks a sensible move.',
  'Tip: better armor in the Market makes you harder to hit.',
  'Tip: a potion of cure light wounds can save you when your HP gets low.',
  'Tip: try the Fighter — the easiest class for learning.',
  'Tip: hover over actions in the menu to see your chance to hit before you choose.',
];

/** "Choose for me": a sensible feat for new players (first eligible from a simple preference list). */
const AUTO_FEATS = ['weapon_focus', 'power_attack', 'toughness', 'dodge', 'improved_initiative', 'weapon_finesse', 'iron_will', 'great_fortitude', 'lightning_reflexes', 'combat_reflexes'];
export function autoLevelUp(st: CampaignState) {
  const g = st.gladiator;
  for (let guard = 0; guard < 10 && pendingFeats(g) > 0; guard++) {
    const elig = eligibleFeats(g);
    const main = g.weapons[0]?.id;
    const pick = AUTO_FEATS.map((id) => elig.find((f) => f.id === id)).find((f) => f && !(f.param === 'weapon' && g.feats.includes(`${f.id}:${main}`)))
      ?? elig.find((f) => !f.param);
    if (!pick) break;
    g.feats.push(pick.param === 'weapon' ? `${pick.id}:${main}` : pick.id);
  }
  if (pendingAbility(g)) g.levelUps = [CLASSES[g.classId].primary[0]];
  if (pendingFeats(g) === 0) closeChoice(g, 'feats');
  reprepare(st);
}

// ---------------- shop (rules thread: list price, sell at 50%; enhancements capped at +3) ----------------

export const MAX_ENHANCEMENT = 3;
export interface ShopLine { kind: 'weapon' | 'armor' | 'shield' | 'item' | 'worn'; id: string; name: string; price: number; note?: string; enh?: number }

export function shopCatalog(s: CharacterSheet): ShopLine[] {
  const cls = CLASSES[s.classId];
  const out: ShopLine[] = [];
  for (const w of Object.values(WEAPONS)) {
    if (w.natural || w.id === 'unarmed') continue;
    out.push({ kind: 'weapon', id: w.id, name: w.name, price: weaponPrice({ id: w.id }), note: `${w.dmg} ${w.critRange < 20 ? `${w.critRange}–20/` : ''}×${w.critMult}, ${w.hands === 'light' ? 'light' : w.hands === 'one' ? 'one-handed' : 'two-handed'}${w.kind !== 'melee' ? `, ${w.rangeInc} ft` : ''}` });
  }
  for (const a of Object.values(ARMORS)) {
    const can = armorProficient(cls.id, s.feats, a);
    out.push({ kind: a.weight === 'shield' ? 'shield' : 'armor', id: a.id, name: a.name, price: armorPrice({ id: a.id }), note: `+${a.bonus} AC, max Dex ${a.maxDex === 99 ? '—' : a.maxDex}, ACP ${a.acp}${can ? '' : ' — not proficient'}` });
  }
  for (const c of Object.values(CONSUMABLES)) out.push({ kind: 'item', id: c.id, name: c.kind === 'wand' ? `${c.name} (50 charges)` : c.name, price: c.cost, note: c.desc });
  for (const w of Object.values(WORN)) out.push({ kind: 'worn', id: w.id, name: w.name, price: w.cost, note: `${SLOT_LABEL[w.slot]} slot` });
  return out;
}

const fail = (msg: string) => { throw new Error(msg); };

export function buy(st: CampaignState, line: ShopLine) {
  const g = st.gladiator;
  if (g.gold < line.price) fail(`Not enough gold (${line.price} gp).`);
  g.gold -= line.price;
  if (line.kind === 'weapon') g.weapons.push({ id: line.id });
  else if (line.kind === 'armor') { if (g.armor) g.gold += Math.floor(armorPrice(g.armor) / 2); g.armor = { id: line.id }; }
  else if (line.kind === 'shield') { if (g.shield) g.gold += Math.floor(armorPrice(g.shield) / 2); g.shield = { id: line.id }; }
  else if (line.kind === 'worn') {
    // one item per body slot: the old one is sold back at half price
    const slot = WORN[line.id].slot;
    for (const old of (g.worn ?? []).filter((id) => WORN[id]?.slot === slot)) g.gold += Math.floor(WORN[old].cost / 2);
    g.worn = [...(g.worn ?? []).filter((id) => WORN[id]?.slot !== slot), line.id];
  }
  // a wand comes with all its charges (one item copy per charge)
  else { const it = CONSUMABLES[line.id]; g.items = [...(g.items ?? []), ...Array(it?.kind === 'wand' ? it.charges : 1).fill(line.id)]; }
  closeChoice(g, 'gear'); // gear left for later: shopping makes the choice
}

/** Sell at half price (rules thread). */
export function sellWeapon(st: CampaignState, index: number) {
  const g = st.gladiator;
  const w = g.weapons[index];
  if (!w) return;
  g.gold += Math.floor(weaponPrice(w) / 2);
  g.weapons.splice(index, 1);
  if (g.offHand !== undefined) g.offHand = g.offHand === index ? undefined : g.offHand > index ? g.offHand - 1 : g.offHand;
  if (g.bondedWeapon !== undefined) g.bondedWeapon = g.bondedWeapon === index ? undefined : g.bondedWeapon > index ? g.bondedWeapon - 1 : g.bondedWeapon;
}
export function sellArmor(st: CampaignState, slot: 'armor' | 'shield') {
  const g = st.gladiator;
  const a = g[slot];
  if (!a) return;
  g.gold += Math.floor(armorPrice(a) / 2);
  g[slot] = undefined;
}
export function sellWorn(st: CampaignState, id: string) {
  const g = st.gladiator;
  if (!(g.worn ?? []).includes(id)) return;
  g.worn = g.worn!.filter((x) => x !== id);
  g.gold += Math.floor((WORN[id]?.cost ?? 0) / 2);
}
export function sellItem(st: CampaignState, id: string) {
  const g = st.gladiator;
  const i = (g.items ?? []).indexOf(id);
  if (i < 0) return;
  const it = CONSUMABLES[id];
  if (it?.kind === 'wand') {
    // a wand sells whole, its charges left at half price: (charges / 50) of half its price
    const n = g.items!.filter((x) => x === id).length;
    g.items = g.items!.filter((x) => x !== id);
    g.gold += Math.floor((it.cost / 2) * n / it.charges);
    return;
  }
  g.items!.splice(i, 1);
  g.gold += Math.floor((it?.cost ?? 0) / 2);
}

/** Upgrade cost: the price difference (masterwork, then +1 … +3). */
export function upgradeCost(item: OwnedWeapon | OwnedArmor, kind: 'weapon' | 'armor'): { cost: number; label: string } | null {
  const price = (x: OwnedWeapon | OwnedArmor) => (kind === 'weapon' ? weaponPrice(x as OwnedWeapon) : armorPrice(x));
  if (kind === 'weapon' && !item.enh && !(item as OwnedWeapon).mw) return { cost: price({ ...item, mw: true }) - price(item), label: 'Masterwork (+1 attack)' };
  const next = (item.enh ?? 0) + 1;
  if (next > MAX_ENHANCEMENT) return null;
  return { cost: price({ ...item, enh: next, ...(kind === 'weapon' ? { mw: true } : {}) }) - price(item), label: `+${next} enhancement` };
}
export function upgrade(st: CampaignState, target: { kind: 'weapon'; index: number } | { kind: 'armor' | 'shield' }) {
  const g = st.gladiator;
  const item = target.kind === 'weapon' ? g.weapons[target.index] : g[target.kind];
  if (!item) fail('Nothing to upgrade.');
  const u = upgradeCost(item!, target.kind === 'weapon' ? 'weapon' : 'armor');
  if (!u) fail(`Already at the arena cap (+${MAX_ENHANCEMENT}).`);
  if (g.gold < u!.cost) fail(`Not enough gold (${u!.cost} gp).`);
  g.gold -= u!.cost;
  if (target.kind === 'weapon' && !item!.enh && !(item as OwnedWeapon).mw) (item as OwnedWeapon).mw = true;
  else item!.enh = (item!.enh ?? 0) + 1;
}

// ---------------- training ----------------

export function takeFeat(st: CampaignState, featId: string) {
  const g = st.gladiator;
  if (pendingFeats(g) <= 0) fail('No feat to choose right now.');
  const base = featBase(featId);
  if (!eligibleFeats(g).some((f) => f.id === base)) fail('Prerequisites not met.');
  g.feats.push(featId);
  if (pendingFeats(g) === 0) closeChoice(g, 'feats');
}
/** Retraining (rules thread: 50 gp per character level). */
export const RETRAIN_FEAT_COST = (level: number) => 50 * level;
/** What retraining a feat costs now: free until the first bout (creator choices), then 50 gp per level. */
export const retrainCost = (st: CampaignState) => (freeChanges(st) ? 0 : RETRAIN_FEAT_COST(st.gladiator.level));
export function retrainFeat(st: CampaignState, index: number) {
  const g = st.gladiator;
  const cost = retrainCost(st);
  if (g.gold < cost) fail(`Retraining costs ${cost} gp.`);
  g.gold -= cost;
  g.feats.splice(index, 1);
}

// ---------------- retraining after the first bout (rules thread, "Normal retraining rules") ----------------
// Skill: 50 gp per level, moving as many ranks as your Int bonus (min 1). The game trains whole skills (ranks = level),
// so moving one skill's ranks to another takes ceil(level / Int bonus) retrains. Favored class selection: 25 gp per
// level changed (the game's choice covers every level). Class choice (domains, favored enemy, curse, mutagen, arcane
// school): 50 gp per level. A familiar is not retrained (replacing one is a ritual, not in the game).

const intBonus = (g: CharacterSheet) => Math.max(1, abilityMod(finalAbilities(g).int));
/** gp to move one trained skill's ranks to another skill. */
export const skillRetrainCost = (g: CharacterSheet) => 50 * g.level * Math.ceil(g.level / intBonus(g));
export const favoredRetrainCost = (g: CharacterSheet) => 25 * g.level;
export const classChoiceRetrainCost = (g: CharacterSheet) => 50 * g.level;
function pay(st: CampaignState, cost: number, what: string) {
  const g = st.gladiator;
  if (freeChanges(st)) return;
  if (g.gold < cost) fail(`Retraining ${what} costs ${cost} gp; you have ${g.gold} gp.`);
  g.gold -= cost;
}
/** Moves a trained skill's ranks to an untrained one. */
export function retrainSkill(st: CampaignState, from: SkillId, to: SkillId) {
  const g = st.gladiator;
  // older heroes have no list: they train the class's first skills (as character.ts does)
  const trained = g.trainedSkills ?? (CLASS_SKILLS[g.classId]?.priority ?? []).slice(0, skillChoices(g).usable);
  if (!trained.includes(from)) fail('That skill isn\'t trained.');
  if (trained.includes(to) || !SKILL_IDS.includes(to)) fail('Pick a skill you don\'t train yet.');
  pay(st, skillRetrainCost(g), 'a skill');
  g.trainedSkills = trained.map((s) => (s === from ? to : s));
}
/** Changes the favored class bonus (+1 hp or +1 skill rank per level). */
export function retrainFavored(st: CampaignState, v: 'hp' | 'skill') {
  const g = st.gladiator;
  if ((g.favoredBonus ?? 'hp') === v) return;
  pay(st, favoredRetrainCost(g), 'the favored class bonus');
  setFavoredBonus(g, v);
  // a new skill slot gets the next skill in the class's priority list
  const { usable } = skillChoices(g);
  if (v === 'skill' && g.trainedSkills && g.trainedSkills.length < usable) {
    const next = SKILL_IDS.find((s) => !g.trainedSkills!.includes(s));
    if (next) g.trainedSkills = [...g.trainedSkills, next];
  }
}
/** Pays for one class-choice change (free before the first bout), then applies it and re-prepares spells. */
export function retrainClassChoice(st: CampaignState, apply: (g: CharacterSheet) => void) {
  const g = st.gladiator;
  const before = JSON.stringify([g.domains, g.favoredEnemies, g.curse, g.mutagen, g.school, g.opposition, g.schoolOption]);
  const copy: CharacterSheet = JSON.parse(JSON.stringify(g));
  apply(copy);
  const after = JSON.stringify([copy.domains, copy.favoredEnemies, copy.curse, copy.mutagen, copy.school, copy.opposition, copy.schoolOption]);
  if (before === after) return;
  pay(st, classChoiceRetrainCost(g), 'a class choice');
  apply(g);
  reprepare(st);
}

// ---------------- traits: lock, beginner help and retraining (A3, user's decision 2026-12-14) ----------------
// - Before the first bout every creator choice is free (freeChanges) and a popup warns before the first bout locks them.
// - Beginner help (the beginner aids: on in Normal/Auto, off in harder modes) gives ONE free trait change after the
//   first bout, offered by a popup once.
// - After that, changing traits is retraining at the rules thread's price (50 gp per level). Ultimate Campaign has no
//   rule for character traits; see planning/RULES_REVIEW.md.

/** Beginner help for traits follows the beginner aids. */
export const beginnerTraitHelp = (st: CampaignState) => aidsOn(st);
/** The one free trait change after the first bout is still unused (beginner help only). */
export const freeTraitChange = (st: CampaignState) => !freeChanges(st) && beginnerTraitHelp(st) && st.traitChange !== 'used';
/** Show "Do you want to change your traits?" after the first bout (once). */
export const traitChangeOffer = (st: CampaignState) => freeTraitChange(st) && st.traitChange === undefined;
/** Show the lock warning before a bout that would lock the traits (the first real bout, any difficulty). */
export const traitLockWarning = (st: CampaignState, o: BoutOffer) => freeChanges(st) && !o.practice;
/** What changing traits costs right now, in gp (0 = free). */
export const traitChangeCost = (st: CampaignState) => (freeChanges(st) || isOpen(st.gladiator, 'traits') || freeTraitChange(st) ? 0 : RETRAIN_FEAT_COST(st.gladiator.level));
/** Why "Change traits" is unavailable, or null. */
export function traitChangeBlocked(st: CampaignState): string | null {
  const cost = traitChangeCost(st);
  return st.gladiator.gold < cost ? `Retraining traits costs ${cost} gp; you have ${st.gladiator.gold} gp.` : null;
}
/** Change the hero's traits, paying what it costs now (free before the first bout, or with the beginner's free change). */
export function changeTraits(st: CampaignState, ids: string[]) {
  const g = st.gladiator;
  const same = [...(g.traits ?? [])].sort().join() === [...ids].sort().join();
  if (same) return;
  const p = traitProblem(ids);
  if (p) fail(p);
  const wasFree = freeChanges(st);
  const usesBeginner = !wasFree && !isOpen(g, 'traits') && freeTraitChange(st); // a choice left for later is free anyway
  const why = traitChangeBlocked(st);
  if (why) fail(why);
  g.gold -= traitChangeCost(st);
  g.traits = [...ids];
  closeChoice(g, 'traits');
  if (usesBeginner) st.traitChange = 'used';
}
/** The player saw the after-first-bout popup and said no (the free change stays available in Training). */
export function declineTraitOffer(st: CampaignState) { if (st.traitChange === undefined) st.traitChange = 'offered'; }
export function raiseAbility(st: CampaignState, a: Ability) {
  const g = st.gladiator;
  if (!pendingAbility(g)) fail('No ability increase pending.');
  g.levelUps = [a];
}

// ---------------- player-wide unlocks (across all saved heroes) ----------------

/** Races open to new heroes: the core races plus forum races unlocked one at a time by total wins. */
export function unlockedRaces(totalWins: number, expert = false): string[] {
  return [...CORE_RACES, ...FORUM_RACE_UNLOCKS.filter((u) => expert || totalWins >= u.wins).map((u) => u.raceId)];
}
export function nextRaceUnlock(totalWins: number): { raceId: string; wins: number } | undefined {
  return FORUM_RACE_UNLOCKS.find((u) => totalWins < u.wins);
}
/** Classes a new hero may take: the four starters, then one more at a time by total wins. */
export function unlockedClasses(totalWins: number, expert = false): string[] {
  return [...STARTER_CLASSES, ...CLASS_UNLOCKS.filter((u) => CLASSES[u.classId].playable && (expert || totalWins >= u.wins)).map((u) => u.classId)];
}
export function nextClassUnlock(totalWins: number): { classId: string; wins: number } | undefined {
  return CLASS_UNLOCKS.find((u) => CLASSES[u.classId].playable && totalWins < u.wins);
}
/** Lines announcing anything a new total of wins just unlocked. */
export function profileUnlockLines(before: number, after: number): string[] {
  const hit = (w: number) => before < w && after >= w;
  return [
    ...CLASS_UNLOCKS.filter((u) => CLASSES[u.classId].playable && hit(u.wins)).map((u) => `New class unlocked for your next hero: ${CLASSES[u.classId].name}!`),
    ...FORUM_RACE_UNLOCKS.filter((u) => hit(u.wins)).map((u) => `New race unlocked for your next hero: ${RACES[u.raceId].name}!`),
  ];
}

export function saveCampaign(st: CampaignState): string { return JSON.stringify(st); }
export function loadCampaign(raw: string | null): CampaignState | null {
  if (!raw) return null;
  try { return migrateCampaign(JSON.parse(raw)); } catch { return null; }
}
