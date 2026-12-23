import { ARENAS, cageSquares, squareLabel, type ArenaDef } from './data/arenas';
import { SCHOOLS, bondedWeaponOf, oppositionOf, schoolOf, schoolPowerUses, energyAbsorption, schoolResist, type SchoolPowerId } from './data/schools';
import { buildStatBlock, iterativeOffsets, monsterStatBlock } from './character';
import { diceAvg, diceMax, fmtDice, rollDice } from './dice';
import { scaleLion } from './data/monsters';
import { RACES } from './data/races';
import { hasTrait } from './data/traits';
import { ARMORS, WEAPONS } from './data/items';
import { FAMILIARS, familiarMonster, hasFamiliar } from './data/familiars';
import { COMPANIONS, companionMonster } from './data/companions';
import { CLASSES, rageRounds, ragePowersAt, saveFor } from './data/classes';
import { COMPETENCE_SKILLS, fascinateTargets, hasPerformance, inspireCompetenceBonus, inspireCourageBonus, isArchaeologist, luckBonus, luckRounds, performanceDC, performanceRounds, PERFORMANCES, performBonus, SUGGESTIONS, type PerformanceId, type SuggestionId } from './data/bard';
import {
  chargeCorridor, distanceFt, footprint, hasLineOfSight, inReach, inside, isFlanking, key, lineSquares, pathCostFt, rangedCover,
  reachable, squaresOf, terrainAt, canStand, type Body, type MoveCtx,
} from './grid';
import { Rng } from './rng';
import type { AttackProfile, CharacterSheet, Modifier, MonsterDef, Pos, StatBlock } from './types';
import { narr } from './narrate';
import { hasFlag, maxFlag, type ActiveEffect } from './effects';
import { reservoirStart } from './data/archetypes';
import { liberationStartTurn, readScroll, spellItemRoute, useWand, tickLiberated } from './magic';
import { adorationReaction, buildSlots, findSlot, castSpell, castPreBuffs, channelEnergy, channelInfo, domainPowers, domainPowerUses, planSpell, removeEffect, rollSave, spiritualWeaponAttack, useDomainPower, type Slot } from './magic';
import { SPELLS, parsePrepared, spellLevelFor, spellsPerDay, type SpellDef } from './data/spells';
import { parseDice } from './dice';
import { createZone, escapeWeb, fogMiss, terrainArena, zonesAt, zonesStartTurn, zoneTouch, type Zone } from './zones';
import { canHide, revealExposed, search, tryHide } from './stealth';
import { CONSUMABLES } from './data/consumables';
import { addEffect as addEffectRaw, removeOne, planHex, useHex } from './magic';
import { condition as effCondition } from './effects';
import { MANEUVERS, droppedNearby, resolveManeuver, type ManeuverAction, type ManeuverId } from './maneuvers';
import { bombProfile, canBomb, throwBomb } from './alchemy';
import { bombsPerDay, hasMutagen, type BombVariant } from './data/alchemy';
import { dischargeHeld, drinkMutagen } from './magic';
import { arcaneEnhance, canSpellCombat, spellCombat, spellRecall } from './magus';
import { FLEX_FEATS, arcanePoolSize, charmedLifeUses, kiPoolSize, martialFlexUses, panacheMax } from './data/classes';
import { preciseStrike, regainPanache, resolveParry, riposte, swashWeapon, willParry } from './swash';
import { canFlurry, flurryOfBlows, kiDodge, martialFlex, readyKnockout, readyStunningFist, resolveKnockout, resolveStunningFist, stunningFistUses } from './monk';
import { FEATS, meetsPrereq } from './data/feats';
import { flickerUses, hasRevelation } from './data/oracle';
import { creatureTypes, favoredBonus } from './data/ranger';
import { conjureIceArmor } from './magic';

// ======================= state =======================

export type Team = 'A' | 'B' | 'beast';
export type AiIntel = 'novice' | 'beast' | 'brute' | 'tactician' | 'mastermind';

export type CondId = 'prone' | 'totalDefense' | 'charging' | 'fightingDefensively' | 'stable' | 'dead' | 'ferocity' | 'withdrawing' | 'running';
export interface Cond { id: CondId; expiresAtTurnOf?: string; expiresAtRound?: number }

export interface Combatant {
  id: string;
  /** Weapons knocked from its hands this bout (the AI stops disarming a foe that keeps picking them up). */
  disarmedTimes?: number;
  /** Scrolls this fighter rolled a natural 1 on with Use Magic Device: no more tries this bout (Core p.108: 24 hours). */
  umdLocked?: string[];
  team: Team;
  sb: StatBlock;
  sheet?: CharacterSheet;
  pos: Pos;
  hp: number;
  conditions: Cond[];
  controller: 'human' | 'ai';
  ai: AiIntel;
  initiative: number;
  aooLeft: number;
  /** Ready (Core p.203; forum council rulings): an attack or a spell held for a foe who moves into reach or range. */
  readied?: ReadiedAction;
  /** Readiers waiting for this (invisible) mover: their readied actions go off after its move (council ruling). */
  readiedLate?: string[];
  /** Delay (Core p.203): the round in which this creature delayed; its start-of-turn upkeep has already run. */
  delayedRound?: number;
  /** round in which this creature last took a movement AoO against each mover */
  aooVs: Record<string, number>;
  wielded: string; // attack profile key currently in hand
  toggles: { powerAttack: boolean; combatExpertise: boolean; fightingDefensively: boolean; castDefensively: boolean; spellstrike?: boolean; parry?: boolean; reservoir?: boolean; aooTrip?: boolean; aooDisarm?: boolean; aooSunder?: boolean };
  monster?: MonsterDef;
  /** Grapple link (both creatures carry it). */
  grapple?: { with: string; role: 'grappler' | 'target'; pinned: boolean };
  effects: ActiveEffect[];
  slots: Slot[];
  channelLeft: number;
  /** Uses left of per-day abilities (domain powers), keyed by power id. */
  powerUses?: Record<string, number>;
  /** Liberation domain: magic that would impede this cleric's movement, held off while Liberation rounds last (they
   *  still count down), and whether a Liberation round is paid for until the start of the cleric's next turn. */
  liberated?: ActiveEffect[];
  /** Exploiter wizard: arcane reservoir points left today. */
  reservoir?: number;
  /** Wizard school power uses left today (3 + Int), and abjuration Energy Absorption points left. */
  schoolUses?: number;
  absorbLeft?: number;
  /** Arcane bond (bonded object): the bonded weapon's attack-profile key, and the once-a-bout unprepared casting left. */
  bondKey?: string;
  bondUses?: number;
  liberationOn?: boolean;
  /** Witch hexes used on this creature: key "casterId:hex" → no more today, or one Accursed Hex retry in that round. */
  hexMarks?: Record<string, { day?: true; retryRound?: number }>;
  /** Oracle revelations with daily uses (Moonbeam). */
  revelationUses?: Record<string, number>;
  /** Consumables still carried. */
  items?: string[];
  aiHesitate?: number;
  heroPoints?: number;
  /** Racial spell-like abilities left today (spell id → uses). */
  sla?: Record<string, number>;
  /** Barbarian: rage rounds left today, and rounds raged in the current rage (fatigue lasts twice that). */
  rageLeft?: number;
  rageRun?: number;
  /** Bard: bardic performance rounds left today. */
  perfLeft?: number;
  /** Bard: this creature was attacked or hit by a hostile spell this bout (fascinate can't catch it: D3), and bards whose fascinate it resisted. */
  engaged?: boolean;
  fascSaved?: string[];
  /** Alchemist: bombs left today; whether today's mutagen has been drunk. */
  bombsLeft?: number;
  mutagenUsed?: boolean;
  /** Magus: arcane pool points left. */
  arcanePool?: number;
  /** Spontaneous casters: spells known per spell level (slots are open: spell '*'). */
  known?: string[][];
  /** Swashbuckler: panache points; charmed life uses left; the round its immediate action was used. */
  panache?: number;
  charmedLeft?: number;
  immediateRound?: number;
  /** Monk: ki points left; Stunning Fist uses left. */
  ki?: number;
  stunsLeft?: number;
  /** Brawler: martial flexibility and knockout uses left. */
  flexLeft?: number;
  knockoutsLeft?: number;
  /** Fooled by a feint: denied Dex against `by`'s next melee attack until the end of its turn in `untilRound`. */
  feint?: { by: string; untilRound: number };
  tempHp: number;
  /** Nonlethal damage taken. Unconscious when it exceeds current HP (staggered when equal). */
  nonlethal?: number;
  lastAttackedBy?: string;
  ferocityUsed?: boolean;
  fellAt?: number;
  dormantUntilRound?: number; // beasts: inactive before this round
  /** Familiar / companion: the master's id. Companions act on the master's initiative and don't decide the bout. */
  companionOf?: string;
}

export interface TurnState {
  actorId: string;
  standard: boolean;
  move: boolean;
  swift: boolean;
  movedFt: number;
  stepped: boolean;
  diagParity: number;
  limited: boolean; // disabled/staggered: only one move OR standard
  attackedRanged?: boolean; // for sniping (hide again at −20)
  hideTried?: boolean; // one Stealth attempt per turn
  bombThrown?: boolean; // alchemists: one bomb per round (forum ruling; Fast Bombs is past E6)
  /** BAB +1: a weapon was drawn as part of a move action this turn (once per move action). */
  drewWithMove?: boolean;
  /** BAB +1: a draw already paid the move action; a regular move may still be taken with it. */
  moveAfterDraw?: boolean;
  /** A regular move was taken with the move action (a BAB +1 draw can still be combined with it). */
  movedWithMove?: boolean;
  /** Charged this turn: no 5-foot step in the same round (PF1 Charge). */
  charged?: boolean;
  /** Free actions taken this turn (shown on the action tracker). */
  free?: string[];
}

export interface LogEntry {
  id: number;
  round: number;
  actor?: string;
  kind: 'narration' | 'system' | 'say' | 'round' | 'result';
  text: string;
  mech?: string[];
  sfx?: Sfx;
}
export type Sfx = 'hit' | 'crit' | 'miss' | 'swing' | 'down' | 'crowd' | 'step' | 'victory' | 'roar' | 'trip' | 'shield' | 'gate';

export interface BattleSettings {
  lion: boolean;
  autoAoO: boolean;
  /** House-rule variant: coup de grace is an automatic crit at full (maximum) damage instead of rolled dice. */
  cdgMaxDamage?: boolean;
  /** Round limit before a draw when a human is playing (0 = none). AI-only bouts always stop at MAX_ROUNDS. */
  humanRoundCap?: number;
  /** Harder campaign settings: AI opponents' HP shows only as words to the human player. */
  hideEnemyHp?: boolean;
}

/** HP as the human player may see it: exact, or words (unhurt / wounded / badly wounded…) for hidden enemies. */
export function hpForViewer(st: BattleState, c: Combatant): string {
  if (!st.settings.hideEnemyHp || c.controller === 'human' || isDead(c) || c.hp < 0 || knockedOut(c)) return describeHp(c);
  const f = c.hp / c.sb.hpMax;
  return f >= 1 ? 'unhurt' : f > 0.75 ? 'scratched' : f > 0.5 ? 'wounded' : f > 0.25 ? 'badly wounded' : f > 0 ? 'barely standing' : 'disabled';
}
/** HP-bar fraction for the viewer (coarse quarters when enemy HP is hidden). */
export function hpBarForViewer(st: BattleState, c: Combatant): number {
  const f = Math.max(0, c.hp) / c.sb.hpMax;
  return st.settings.hideEnemyHp && c.controller !== 'human' ? Math.ceil(f * 4) / 4 : f;
}

export interface BattleState {
  seed: number;
  rng: number;
  arenaId: string;
  combatants: Record<string, Combatant>;
  order: string[];
  round: number;
  turnIdx: number;
  turn: TurnState;
  log: LogEntry[];
  over?: { winner: Team | null; reason: string };
  settings: BattleSettings;
  /** Order in which creatures fell (for the "who fell first" council ruling). Area effects share one number. */
  fallSeq?: number;
  batchSeq?: number;
  /** Lingering spell areas (grease, web, fog, stinking cloud). */
  zones?: Zone[];
  /** Short battle messages ("12 DMG", "Missed!", "Asleep") for the message window and map pop-ups. */
  pops?: Pop[];
  popSeq?: number;
  /** Animation cues for the map (VISUAL_PLAN P2): who swung, shot or cast, at whom. Display only, never read by the rules. */
  cues?: Cue[];
  cueSeq?: number;
  /** Rewinds the player has spent this bout (src/ui/rewind.ts). The rules never read it; it travels with the save. */
  rewindsUsed?: number;
}

export const arenaOf = (s: BattleState): ArenaDef => ARENAS[s.arenaId];

// ======================= setup =======================

export interface FighterSetup {
  sheet: CharacterSheet; team: 'A' | 'B'; controller: 'human' | 'ai'; ai: AiIntel; pos?: Pos;
  /** Novice AI: chance per turn to hesitate (campaign difficulty). */
  hesitate?: number;
  /** Hero points for this bout (PF1 APG optional rule; campaign beginner aid). */
  heroPoints?: number;
}

export function createBattle(opts: { arenaId: string; fighters: FighterSetup[]; seed: number; settings: BattleSettings }): BattleState {
  const arena = ARENAS[opts.arenaId];
  const st: BattleState = {
    seed: opts.seed, rng: opts.seed, arenaId: arena.id, combatants: {}, order: [], round: 1, turnIdx: 0,
    turn: blankTurn(''), log: [], settings: opts.settings,
  };
  const used = new Set<string>();
  const place = (team: 'A' | 'B' | 'beast', size: StatBlock['size']): Pos => {
    const zone = team === 'A' ? arena.starts.A : team === 'B' ? arena.starts.B : arena.starts.beast;
    const all = [...zone, ...allFloor(arena)];
    for (const p of all) {
      const sq = squaresOf({ pos: p, size });
      if (sq.every((s) => terrainAt(arena, s) !== 'wall' && terrainAt(arena, s) !== 'pit' && !used.has(key(s)))) {
        sq.forEach((s) => used.add(key(s)));
        return p;
      }
    }
    return { x: 0, y: 0 };
  };
  opts.fighters.forEach((f, i) => {
    const sb = buildStatBlock(f.sheet);
    const c: Combatant = {
      id: `g${i + 1}`, team: f.team, sb, sheet: f.sheet, pos: f.pos ?? place(f.team, sb.size), hp: sb.hpMax, conditions: [],
      controller: f.controller, ai: f.ai, initiative: 0, aooLeft: 1, aooVs: {}, wielded: sb.weapons[0]?.key ?? '',
      toggles: { powerAttack: false, combatExpertise: false, fightingDefensively: false, castDefensively: true },
      effects: [], slots: [], channelLeft: 0, tempHp: 0, items: [...(f.sheet.items ?? [])],
      aiHesitate: f.hesitate, heroPoints: f.heroPoints,
      sla: RACES[f.sheet.raceId]?.spellLike ? Object.fromEntries(RACES[f.sheet.raceId].spellLike!.map((s) => [s, 1])) : undefined,
      rageLeft: f.sheet.classId === 'barbarian' ? rageRounds(f.sheet.level, sb.mod.con) : undefined,
      perfLeft: hasPerformance(f.sheet) ? performanceRounds(f.sheet.level, sb.mod.cha) : isArchaeologist(f.sheet) ? luckRounds(sb.mod.cha) : undefined,
      bombsLeft: f.sheet.classId === 'alchemist' ? bombsPerDay(f.sheet.level, sb.mod.int) : undefined,
      arcanePool: f.sheet.classId === 'magus' ? arcanePoolSize(f.sheet.level, sb.mod.int) : undefined,
      ki: f.sheet.classId === 'monk' ? kiPoolSize(f.sheet.level, sb.mod.wis) : undefined,
    };
    c.stunsLeft = stunningFistUses(c) || undefined;
    if (f.sheet.classId === 'swashbuckler') {
      c.panache = panacheMax(sb.mod.cha);
      c.charmedLeft = charmedLifeUses(f.sheet.level) || undefined;
    }
    if (f.sheet.classId === 'brawler') {
      c.flexLeft = f.sheet.archetype === 'mutagenic_mauler' ? undefined : martialFlexUses(f.sheet.level);
      c.knockoutsLeft = f.sheet.level >= 4 ? 1 : undefined;
    }
    // Light sensitivity (duergar…): dazzled in bright light — sunlit arenas.
    if (RACES[f.sheet.raceId]?.lightSensitive && /natural/i.test(arena.lighting)) {
      c.effects.push({ ...effCondition('dazzled', Infinity, 'light sensitivity'), name: 'Dazzled (light sensitivity)' });
      c.sb = buildStatBlock(f.sheet, c.effects);
    }
    c.slots = buildSlots(c);
    c.channelLeft = channelInfo(c)?.uses ?? 0;
    if (f.sheet.classId === 'wizard' && f.sheet.archetype === 'exploiter') c.reservoir = reservoirStart(f.sheet.level);
    if (schoolOf(f.sheet)) { c.schoolUses = schoolPowerUses(sb.mod.int); const ab = energyAbsorption(f.sheet); if (ab) c.absorbLeft = ab; }
    // the bonded object starts in hand (else every spell needs concentration DC 20 + level)
    { const bw = bondedWeaponOf(f.sheet); if (bw !== undefined) { c.bondKey = `w${bw}`; c.bondUses = 1; if (sb.weapons.some((w) => w.key === c.bondKey)) c.wielded = c.bondKey; } }
    const powers = domainPowers(c);
    if (powers.length) c.powerUses = Object.fromEntries(powers.map((p) => [p.id, p.kind === 'liberation' ? f.sheet.level : domainPowerUses(c)]));
    if (hasRevelation(f.sheet, 'moonbeam')) c.revelationUses = { ...c.revelationUses, moonbeam: Math.max(1, sb.mod.cha) };
    if (hasRevelation(f.sheet, 'flicker')) c.revelationUses = { ...c.revelationUses, flicker: flickerUses(f.sheet) };
    st.combatants[c.id] = c;
    // Wizard familiar or oracle animal companion: on the field next to its master (forum arena practice; one extra creature at most).
    const fam = hasFamiliar(f.sheet) ? FAMILIARS[f.sheet.familiar!] : undefined;
    const comp = hasRevelation(f.sheet, 'primal_companion') && f.sheet.companion ? COMPANIONS[f.sheet.companion.id] : undefined;
    if (fam || comp) {
      const cls = CLASSES[f.sheet.classId];
      const monster = comp ? companionMonster(comp, { name: f.sheet.name, level: f.sheet.level }, { armor: f.sheet.companion!.armor, name: f.sheet.companion!.name }) : familiarMonster(fam!, {
        name: f.sheet.name, level: f.sheet.level, hpMax: sb.hpMax, bab: sb.bab,
        baseSaves: { fort: saveFor(cls, 'fort', f.sheet.level), ref: saveFor(cls, 'ref', f.sheet.level), will: saveFor(cls, 'will', f.sheet.level) },
      });
      const fsb = monsterStatBlock(monster);
      const near = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: -1 }]
        .map((d) => ({ x: c.pos.x + d.x, y: c.pos.y + d.y }))
        .find((p) => terrainAt(arena, p) !== 'wall' && terrainAt(arena, p) !== 'pit' && !used.has(key(p)) && !Object.values(st.combatants).some((o) => squaresOf(bodyOf(o)).some((s) => s.x === p.x && s.y === p.y)));
      const pos = near ?? place(f.team, fsb.size);
      used.add(key(pos));
      st.combatants[`${c.id}f`] = {
        // Familiars run on the companion AI (wake the master, stay close, defend) even for a human master.
        id: `${c.id}f`, team: f.team, sb: fsb, monster, pos, hp: fsb.hpMax, conditions: [], controller: 'ai', ai: 'tactician',
        initiative: 0, aooLeft: 1, aooVs: {}, wielded: fsb.naturals[0]?.key ?? '',
        toggles: { powerAttack: false, combatExpertise: false, fightingDefensively: false, castDefensively: false },
        effects: [], slots: [], channelLeft: 0, tempHp: 0, companionOf: c.id,
      };
    }
  });
  const maxLevel = Math.max(...opts.fighters.map((f) => f.sheet.level));
  if (opts.settings.lion && arena.beast === 'lion') {
    const monster = scaleLion(maxLevel);
    const sb = monsterStatBlock(monster);
    st.combatants.lion = {
      id: 'lion', team: 'beast', sb, monster, pos: place('beast', sb.size), hp: sb.hpMax, conditions: [], controller: 'ai', ai: 'beast',
      initiative: 17, aooLeft: 1, aooVs: {}, wielded: sb.naturals[0].key,
      toggles: { powerAttack: false, combatExpertise: false, fightingDefensively: false, castDefensively: false }, dormantUntilRound: 2,
      effects: [], slots: [], channelLeft: 0, tempHp: 0,
    };
  }

  const rng = new Rng(st.rng);
  pushLog(st, { kind: 'system', text: `${arena.name}. ${arena.description}`, sfx: 'gate' });
  for (const c of Object.values(st.combatants)) {
    if (c.sheet?.entrance) pushLog(st, { kind: 'narration', actor: c.id, text: c.sheet.entrance });
  }
  // Pre-buff rounds (−4 … 0), before initiative is rolled (arena rule).
  st.round = 0;
  for (const c of Object.values(st.combatants)) if (c.sheet?.preBuffs?.length) castPreBuffs(st, rng, c);
  st.round = 1;

  // Initiative (no surprise round, nobody flat-footed: arena council ruling).
  const lines: string[] = [];
  for (const c of Object.values(st.combatants)) {
    if (c.id === 'lion') { lines.push(`${c.sb.name}: fixed initiative 17`); continue; }
    if (c.companionOf) continue; // acts on its master's initiative
    const r = rng.die(20);
    c.initiative = r + c.sb.init;
    lines.push(`${c.sb.name}: d20${fmtB(c.sb.init)} → (${r})${fmtB(c.sb.init)} = ${c.initiative}`);
  }
  st.rng = rng.state;
  st.order = Object.values(st.combatants)
    .filter((c) => !c.companionOf)
    .sort((a, b) => b.initiative - a.initiative || b.sb.init - a.sb.init || a.id.localeCompare(b.id))
    .flatMap((c) => [c.id, ...Object.values(st.combatants).filter((o) => o.companionOf === c.id).map((o) => { o.initiative = c.initiative; return o.id; })]);
  pushLog(st, { kind: 'system', text: 'Initiative', mech: lines, sfx: 'crowd' });
  pushLog(st, { kind: 'round', text: 'Round 1' });
  startTurn(st);
  return st;
}

function allFloor(a: ArenaDef): Pos[] {
  const out: Pos[] = [];
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) if (a.cells[y][x] === 'floor') out.push({ x, y });
  return out;
}

function blankTurn(actorId: string): TurnState {
  return { actorId, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
}

const fmtB = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function pushLog(st: BattleState, e: Omit<LogEntry, 'id' | 'round'>) {
  st.log.push({ id: st.log.length, round: st.round, ...e });
}
/** Inserts an entry at a given index (so an attack's narration precedes the "falls" lines it caused). */
export function insertLog(st: BattleState, at: number, e: Omit<LogEntry, 'id' | 'round'>) {
  st.log.splice(at, 0, { id: at, round: st.round, ...e });
  for (let i = at; i < st.log.length; i++) st.log[i].id = i;
}

// ======================= queries =======================

export const has = (c: Combatant, id: CondId) => c.conditions.some((k) => k.id === id);
export const isDead = (c: Combatant) => has(c, 'dead');
/** Standing and able to act (disabled at 0 HP still counts as standing — "we fight until one falls"). */
export const isConscious = (c: Combatant) => !isDead(c) && (c.hp >= 0 || has(c, 'ferocity') || !!c.sb.flags.diehard) && !knockedOut(c);
/**
 * Knocked out by nonlethal damage (nonlethal > current HP). Council ruling: a creature with Ferocity, Orc Ferocity,
 * Diehard or similar isn't knocked out at 0 — "instead use negative Con".
 */
export const knockedOut = (c: Combatant) => {
  const nl = c.nonlethal ?? 0;
  if (nl <= 0) return false;
  return c.sb.flags.ferocity || c.sb.flags.diehard ? c.hp - nl <= -c.sb.conScore : nl > c.hp;
};
/** Staggered by nonlethal damage exactly equal to current HP. */
export const nonlethalStaggered = (c: Combatant) => (c.nonlethal ?? 0) > 0 && (c.nonlethal ?? 0) === c.hp && !knockedOut(c);
/** Heals lethal and nonlethal damage by the same amount (PF1). Returns HP actually restored. */
export function healHp(c: Combatant, amount: number, st?: BattleState): number {
  const before = c.hp;
  c.hp = Math.min(c.sb.hpMax, c.hp + amount);
  if (c.nonlethal) c.nonlethal = Math.max(0, c.nonlethal - amount);
  if (st) pop(st, c, c.hp > before ? `+${c.hp - before} HP up!` : 'Ineffective', c.hp > before ? 'heal' : 'info');
  return c.hp - before;
}

// ---------- battle messages (the short "12 DMG" / "Missed!" pop-ups for the message window and the map) ----------

/** 'action': the name of what a figure does (FFT's ability-name box); 'aoo': an attack of opportunity, shown on the
 *  attacker before its roll (B2, playtest 2026-12-17). */
export type PopKind = 'dmg' | 'heal' | 'miss' | 'crit' | 'status' | 'down' | 'info' | 'action' | 'aoo';
export interface Pop { id: number; at: number; round: number; target: string; by?: string; text: string; kind: PopKind }
/** Records a short result message on a creature. `at` is the log length at the time (groups pops with their action). */
export function pop(st: BattleState, tgt: Combatant, text: string, kind: PopKind, by?: Combatant) {
  const list = (st.pops ??= []);
  st.popSeq = (st.popSeq ?? 0) + 1;
  list.push({ id: st.popSeq, at: st.log.length, round: st.round, target: tgt.id, by: by?.id, text, kind });
  if (list.length > 600) st.pops = list.slice(-500);
}
/** 'item': drinking a potion or lighting a smokestick (no attack or cast animation). */
export type CueKind = 'melee' | 'ranged' | 'cast' | 'item';
/** What a cue used, for the map's effects (BATTLE_VISUALS_PLAN B1): display only, the rules never read it. */
export interface CueExtra {
  /** The attack's weapon id (profile weaponId: 'longsword', 'bomb', 'thrown' …); bombs: 'bomb:<variant>'. */
  use?: string;
  /** The spell cast, with the squares it covers (area spells) and its aim point. */
  spell?: string; squares?: Pos[]; point?: Pos;
  /** The consumable used (potion, flask, smokestick). */
  item?: string;
}
export interface Cue extends CueExtra { id: number; by: string; kind: CueKind; target?: string }
/** Records that `c` attacks or casts now, so the map can play its figure's animation (P2) and the effect (B1). */
export function cue(st: BattleState, c: Combatant, kind: CueKind, target?: string, extra?: CueExtra) {
  const list = (st.cues ??= []);
  st.cueSeq = (st.cueSeq ?? 0) + 1;
  list.push({ id: st.cueSeq, by: c.id, kind, target, ...extra });
  if (list.length > 60) st.cues = list.slice(-40);
}
/** Adds to the cue `c` made last (if it is the newest cue), e.g. the item behind a cast or a throw. */
export function tagCue(st: BattleState, c: Combatant, extra: CueExtra & { kind?: CueKind }) {
  const last = st.cues?.[st.cues.length - 1];
  if (last && last.by === c.id) Object.assign(last, extra);
}
export const isHelpless = (c: Combatant) => (!isConscious(c) && !isDead(c)) || (!isDead(c) && hasFlag(c.effects, 'helpless'));
export const fx = (c: Combatant, f: Parameters<typeof hasFlag>[1]) => hasFlag(c.effects, f);
/** Magically asleep (Sleep, etc.): a slap or shake wakes them. */
export const canBeWoken = (c: Combatant) => !isDead(c) && c.effects.some((e) => e.flags?.wakeOnDamage);

/** Rebuilds the stat block after effects change (buffs, conditions). Con changes adjust current HP. */
export function refreshStats(_st: BattleState, c: Combatant) {
  const old = c.sb.hpMax;
  c.sb = c.sheet ? buildStatBlock(c.sheet, c.effects) : c.monster ? monsterStatBlock(c.monster, c.effects) : c.sb;
  c.hp += c.sb.hpMax - old;
  if (!c.sb.weapons.some((w) => w.key === c.wielded) && !c.sb.naturals.length) c.wielded = c.sb.weapons[0]?.key ?? '';
}
export const isActive = (st: BattleState, c: Combatant) => isConscious(c) && !(c.dormantUntilRound && st.round < c.dormantUntilRound);
export const current = (st: BattleState) => st.combatants[st.turn.actorId];
export const bodyOf = (c: Combatant): Body => ({ id: c.id, pos: c.pos, size: c.sb.size, team: c.team });
export const hostile = (a: Combatant, b: Combatant) => a.id !== b.id && (a.team !== b.team || a.team === 'beast');

/** Coup de grace (PF1 Core): a melee weapon, or a bow or crossbow when adjacent to the target. */
export const cdgWeaponOk = (p: AttackProfile | undefined) => !!p && (p.kind === 'melee' || WEAPONS[p.weaponId]?.group === 'bows' || !!WEAPONS[p.weaponId]?.crossbow);
/** Can this weapon deliver a coup de grace to that target from here? (melee: in reach; bow or crossbow: adjacent) */
export function cdgInReach(c: Combatant, tgt: Combatant, p: AttackProfile): boolean {
  return p.kind === 'melee' ? inReach(c.pos, c.sb.size, tgt.pos, tgt.sb.size, p.reach, p.reachOnly) : inReach(c.pos, c.sb.size, tgt.pos, tgt.sb.size, 5, false);
}

export function profileOf(c: Combatant, k: string): AttackProfile | undefined {
  return c.sb.weapons.find((w) => w.key === k) ?? c.sb.naturals.find((w) => w.key === k) ?? (c.sb.offHand?.key === k ? c.sb.offHand : undefined);
}
/** Melee attack used for AoOs: the wielded weapon if it's melee, else the first natural attack. */
export function aooProfile(c: Combatant): AttackProfile | undefined {
  const w = profileOf(c, c.wielded);
  // Unarmed strikes only threaten with Improved Unarmed Strike.
  if (w && w.kind === 'melee' && !(w.weaponId === 'unarmed' && !c.sb.feats.includes('improved_unarmed_strike'))) return w;
  return c.sb.naturals[0];
}

export function threatens(c: Combatant, target: Combatant, at?: Pos): boolean {
  if (!isConscious(c) || fx(c, 'noAoO') || fx(c, 'helpless')) return false;
  if (c.sb.size === 'tiny') return false; // 0-ft reach: Tiny creatures don't threaten adjacent squares
  if (fx(target, 'invisible')) return false; // no AoOs against an unseen foe (total concealment)
  const p = aooProfile(c);
  if (!p) return false;
  return inReach(c.pos, c.sb.size, at ?? target.pos, target.sb.size, p.reach, p.reachOnly);
}

/** Enemies that would get an AoO on `mover` standing at `at`. */
export function threateners(st: BattleState, mover: Combatant, at: Pos, forMovement: boolean): Combatant[] {
  return Object.values(st.combatants).filter(
    (e) => hostile(e, mover) && isActive(st, e) && e.aooLeft > 0 && !has(e, 'totalDefense') &&
      !(forMovement && e.aooVs[mover.id] === st.round) && threatens(e, mover, at),
  );
}

export function flankedBy(st: BattleState, attacker: Combatant, target: Combatant): Combatant | undefined {
  if (!threatens(attacker, target)) return undefined;
  // Improved uncanny dodge: can't be flanked (except by a rogue of 4+ levels more than the barbarian).
  if (target.sb.flags.improvedUncannyDodge && !(attacker.sheet?.classId === 'rogue' && attacker.sheet.level >= (target.sheet?.level ?? 0) + 4)) return undefined;
  return Object.values(st.combatants).find(
    (ally) => ally.id !== attacker.id && ally.id !== target.id && hostile(ally, target) && !hostile(ally, attacker) &&
      threatens(ally, target) && isFlanking(bodyOf(attacker), bodyOf(ally), bodyOf(target)),
  );
}

export function moveCtx(st: BattleState, c: Combatant): MoveCtx {
  return {
    arena: terrainArena(st),
    mover: bodyOf(c),
    others: Object.values(st.combatants).filter((o) => o.id !== c.id).map(bodyOf),
    threat: (p) => threateners(st, c, p, true).map((e) => e.id),
    startDiagParity: st.turn.actorId === c.id ? st.turn.diagParity : 0,
  };
}

// ======================= attack math (shared by resolution and preview) =======================

export interface Part { label: string; value: number }
export interface AttackCtx {
  ok: boolean;
  reason?: string;
  bonus: number;
  parts: Part[];
  ac: number;
  acParts: Part[];
  flanked: boolean;
  sneak: boolean;
  touch: boolean;
  distance: number;
  provokes: boolean; // ranged attack while threatened
  dmgBonus: number; // situational static damage (power attack, point blank)
}

export interface AttackOpts { offset?: number; charge?: boolean; vsMovement?: boolean; aoo?: boolean; rapid?: boolean; ignoreRange?: boolean; touch?: boolean; twf?: number }

/** Two-weapon fighting penalties (PF1 Core table): [primary, off hand]. */
export function twfPenalties(c: Combatant): [number, number] | null {
  const off = c.sb.offHand;
  const main = profileOf(c, c.wielded);
  // the main-hand weapon must be a different, one-handed melee weapon than the off-hand one
  if (!off || !main || main.kind !== 'melee' || main.twoHanded || main.natural || main.key === `w${c.sheet?.offHand}`) return null;
  const feat = c.sb.feats.includes('two_weapon_fighting');
  let p: [number, number] = feat ? [-4, -4] : [-6, -10];
  if (off.light) p = [p[0] + 2, p[1] + 2];
  return p;
}

export function targetAC(st: BattleState, att: Combatant | null, tgt: Combatant, p: AttackProfile | null, o: AttackOpts = {}, touch = false): { ac: number; parts: Part[]; deniedDex: boolean } {
  const parts: Part[] = [];
  const sb = tgt.sb;
  const helpless = isHelpless(tgt);
  // An invisible attacker denies the target its Dex bonus — unless the target has uncanny dodge (barbarian 2nd).
  const unseen = !!att && fx(att, 'invisible') && !tgt.sb.flags.uncannyDodge;
  const feinted = !!att && tgt.feint?.by === att.id && p?.kind === 'melee';
  // Run (Core p.188): a runner loses its Dex bonus to AC until its next turn, unless it has the Run feat.
  const deniedDex = helpless || fx(tgt, 'deniedDex') || unseen || feinted || has(tgt, 'running');
  const base = touch ? sb.ac.touchBase : sb.ac.base;
  parts.push({ label: touch ? 'touch base' : 'base (10+armor+shield+size+natural)', value: base });
  if (!deniedDex) {
    if (sb.ac.dex) parts.push({ label: 'Dex', value: sb.ac.dex });
    if (sb.ac.dodge) parts.push({ label: 'dodge', value: sb.ac.dodge });
    if (has(tgt, 'totalDefense')) parts.push({ label: 'total defense', value: 4 });
    if (has(tgt, 'fightingDefensively')) parts.push({ label: 'fighting defensively', value: 2 });
    if (tgt.toggles.combatExpertise && tgt.sb.feats.includes('combat_expertise')) parts.push({ label: 'Combat Expertise', value: 1 + Math.floor(sb.bab / 4) });
    if (o.vsMovement && sb.flags.mobility) parts.push({ label: 'Mobility', value: 4 });
  } else if (helpless) {
    parts.push({ label: 'helpless (Dex 0)', value: -5 });
  } else {
    parts.push({ label: unseen ? 'denied Dex (invisible attacker)' : feinted ? 'denied Dex (feinted)' : 'denied Dex', value: 0 });
  }
  if (has(tgt, 'charging')) parts.push({ label: 'charging', value: -2 });
  if (has(tgt, 'prone') && p) parts.push({ label: p.kind === 'melee' ? 'prone vs melee' : 'prone vs ranged', value: p.kind === 'melee' ? -4 : 4 });
  if (att && p && p.kind !== 'melee') {
    const cov = rangedCover(arenaOf(st), bodyOf(att), bodyOf(tgt), Object.values(st.combatants).filter((c) => !isDead(c)).map(bodyOf));
    if (cov.cover) parts.push({ label: cov.reason ?? 'cover', value: cov.cover });
  }
  return { ac: parts.reduce((s, x) => s + x.value, 0), parts, deniedDex };
}

export function attackContext(st: BattleState, att: Combatant, tgt: Combatant, p: AttackProfile, o: AttackOpts = {}): AttackCtx {
  const parts: Part[] = [{ label: `${p.name} (BAB+ability+size+feats)`, value: p.bonus }];
  const arena = arenaOf(st);
  const dist = distanceFt(att.pos, att.sb.size, tgt.pos, tgt.sb.size);
  const fail = (reason: string): AttackCtx => ({ ok: false, reason, bonus: 0, parts, ac: 0, acParts: [], flanked: false, sneak: false, touch: false, distance: dist, provokes: false, dmgBonus: 0 });
  if (!isConscious(att)) return fail('You are down.');
  if (isDead(tgt)) return fail('Target is dead.');
  let dmgBonus = 0;
  let provokes = false;
  if (o.offset) parts.push({ label: 'iterative', value: o.offset });
  if (o.twf) parts.push({ label: 'two-weapon fighting', value: o.twf });

  if (p.kind === 'melee') {
    if (!inReach(att.pos, att.sb.size, tgt.pos, tgt.sb.size, p.reach, p.reachOnly)) return fail(p.reachOnly && dist <= 5 ? 'Too close for a reach weapon.' : 'Out of reach.');
    if (has(att, 'prone')) parts.push({ label: 'attacker prone', value: -4 });
    if (isHelpless(tgt)) parts.push({ label: 'helpless target', value: 4 });
  } else {
    if (has(att, 'prone') && !p.crossbow) return fail('Prone: only crossbows can be fired.');
    if (!hasLineOfSight(arena, bodyOf(att), bodyOf(tgt))) return fail('No line of sight.');
    const cov = rangedCover(arena, bodyOf(att), bodyOf(tgt), []);
    if (cov.total) return fail('Target has total cover.');
    const maxInc = p.kind === 'thrown' ? 5 : 10;
    if (!o.ignoreRange && dist > p.rangeInc * maxInc) return fail('Beyond maximum range.');
    const inc = Math.max(0, Math.ceil(dist / p.rangeInc) - 1);
    if (inc) parts.push({ label: `range (${inc} increment${inc > 1 ? 's' : ''})`, value: -2 * inc });
    if (att.sb.flags.pointBlank && dist <= 30) { parts.push({ label: 'Point-Blank Shot', value: 1 }); dmgBonus += 1; }
    // shooting into melee: target is threatened by one of the attacker's allies
    const engaged = Object.values(st.combatants).some((a) => a.id !== att.id && !hostile(a, att) && hostile(a, tgt) && threatens(a, tgt));
    if (engaged && !att.sb.flags.precise) parts.push({ label: 'shooting into melee', value: -4 });
    provokes = threateners(st, att, att.pos, false).length > 0;
    if (o.rapid) parts.push({ label: 'Rapid Shot', value: -2 });
  }

  if (fx(att, 'invisible') && !fx(tgt, 'blind')) parts.push({ label: 'invisible attacker', value: 2 });
  const flanker = p.kind === 'melee' ? flankedBy(st, att, tgt) : undefined;
  if (flanker) parts.push({ label: `flanking (with ${flanker.sb.name})`, value: 2 });
  // Dirty Fighter (trait): +1 damage when you hit a foe you flank (multiplied on a crit).
  if (flanker && hasTrait(att.sheet, 'dirty_fighter')) dmgBonus += 1;
  if (o.charge) parts.push({ label: 'charge', value: 2 });
  // Ranger favored enemy: + bonus to weapon attack and damage rolls against that kind of creature.
  const weaponAtk = p.weaponId !== 'spell' && p.weaponId !== 'thrown' && p.weaponId !== 'bomb';
  const shared = weaponAtk ? Math.max(0, ...att.effects.filter((e) => e.favoredShare?.target === tgt.id).map((e) => e.favoredShare!.bonus)) : 0;
  const fe = weaponAtk ? Math.max(favoredBonus(att.sheet, creatureTypes(tgt.sheet, tgt.monster)), shared) : 0;
  if (fe) { parts.push({ label: 'favored enemy', value: fe }); dmgBonus += fe; }
  // Racial Hatred (dwarf: orcs and goblinoids; gnome: reptilians and goblinoids): +1 on attack rolls.
  const hate = att.sheet ? RACES[att.sheet.raceId]?.hatred : undefined;
  if (hate && creatureTypes(tgt.sheet, tgt.monster).some((t) => hate.includes(t))) parts.push({ label: 'Hatred', value: 1 });
  if (p.kind === 'melee' && att.pos && terrainAt(arena, att.pos) === 'stairs' && terrainAt(arena, tgt.pos) !== 'stairs') parts.push({ label: 'high ground', value: 1 });
  if (att.toggles.fightingDefensively) parts.push({ label: 'fighting defensively', value: -4 });
  if (att.toggles.combatExpertise && att.sb.feats.includes('combat_expertise')) parts.push({ label: 'Combat Expertise', value: -(1 + Math.floor(att.sb.bab / 4)) });
  if (att.toggles.powerAttack && att.sb.feats.includes('power_attack') && p.kind === 'melee' && p.paDamagePerStep > 0) {
    const steps = 1 + Math.floor(att.sb.bab / 4);
    parts.push({ label: 'Power Attack', value: -steps });
    dmgBonus += steps * p.paDamagePerStep;
  }

  const { ac, parts: acParts, deniedDex } = targetAC(st, att, tgt, p, o, !!o.touch);
  const sneak = att.sb.sneakDice > 0 && (deniedDex || !!flanker) && (p.kind === 'melee' || dist <= 30);
  return { ok: true, bonus: parts.reduce((s, x) => s + x.value, 0), parts, ac, acParts, flanked: !!flanker, sneak, touch: !!o.touch, distance: dist, provokes, dmgBonus };
}

/** Exact odds for one attack: hit, crit, expected damage. */
export function attackOdds(ctx: AttackCtx, p: AttackProfile, sneakDice: number) {
  const needed = ctx.ac - ctx.bonus; // natural roll needed
  const pHitRoll = (r: number) => r === 20 || (r !== 1 && r >= needed);
  let hits = 0, threats = 0;
  for (let r = 1; r <= 20; r++) {
    if (pHitRoll(r)) { hits++; if (r >= p.critRange) threats++; }
  }
  const pHit = hits / 20;
  const pConfirm = hits / 20; // confirmation uses the same bonus vs same AC
  const pCrit = (threats / 20) * pConfirm;
  const avgBase = diceAvg(p.dmg) + ctx.dmgBonus;
  const avgSneak = ctx.sneak ? sneakDice * ((p.sneakSides ?? 6) + 1) / 2 : 0;
  const avgHit = Math.max(1, avgBase) + avgSneak;
  const avgCrit = Math.max(1, avgBase) * p.critMult + avgSneak;
  const expected = (pHit - pCrit) * avgHit + pCrit * avgCrit;
  const minDmg = Math.max(1, p.dmg.terms.reduce((s, t) => s + t.count, 0) + p.dmg.bonus + ctx.dmgBonus) + (ctx.sneak ? sneakDice : 0);
  const maxDmg = Math.max(1, p.dmg.terms.reduce((s, t) => s + t.count * t.sides, 0) + p.dmg.bonus + ctx.dmgBonus) + (ctx.sneak ? sneakDice * (p.sneakSides ?? 6) : 0);
  return { needed: Math.min(20, Math.max(2, needed)), pHit, pCrit, avgHit, avgCrit, expected, minDmg, maxDmg };
}

// ======================= resolution =======================

interface AttackResult { hit: boolean; crit: boolean; damage: number; mech: string[]; dropped: boolean }

export interface RollResult { ok: boolean; hit: boolean; crit: boolean; mech: string[]; ctx: AttackCtx }

/** The d20 part of an attack: hit, crit confirmation, concealment, mirror images, discharging buffs. */
export function attackRoll(st: BattleState, rng: Rng, att: Combatant, tgt: Combatant, p: AttackProfile, o: AttackOpts, label: string): RollResult {
  const ctx = attackContext(st, att, tgt, p, o);
  const mech: string[] = [];
  if (ctx.ok && hostile(att, tgt)) hostileAct(st, tgt);
  if (!ctx.ok) return { ok: false, hit: false, crit: false, ctx, mech: [`${label}: not possible (${ctx.reason})`] };
  cue(st, att, p.kind === 'ranged' || p.kind === 'thrown' ? 'ranged' : 'melee', tgt.id, { use: p.weaponId });
  // Love domain Adoration: the cleric may thwart this attack before it is rolled (immediate action, Will negates).
  if (adorationReaction(st, rng, att, tgt, mech)) { pop(st, tgt, 'Ineffective', 'miss', att); return { ok: true, hit: false, crit: false, ctx, mech }; }
  const trueStrike = fx(att, 'trueStrike');
  const r = rng.die(20);
  const total = r + ctx.bonus;
  let hit = r === 20 || (r !== 1 && total >= ctx.ac);
  mech.push(`${label}: d20${fmtB(ctx.bonus)} → (${r}${r === 20 ? ' natural 20' : r === 1 ? ' natural 1' : ''})${fmtB(ctx.bonus)} = ${total} vs ${ctx.touch ? 'touch ' : ''}AC ${ctx.ac} ${hit ? '✔' : '✘'}`);
  // Swashbuckler opportune parry: declared before the roll is known (forum ruling), resolved against its total.
  let parried = false;
  if (willParry(st, att, tgt, p)) { parried = resolveParry(st, rng, att, tgt, total, mech); if (parried) { hit = false; pop(st, tgt, 'Parried!', 'miss', att); } }
  const threat = hit && r >= p.critRange;
  // a feint is used up by the next melee attack against that foe
  if (p.kind === 'melee' && tgt.feint?.by === att.id) tgt.feint = undefined;
  if (p.kind !== 'melee') st.turn.attackedRanged = true;
  // discharge "next attack" buffs (True Strike, Guidance); attacking ends invisibility and hiding
  if (att.effects.some((e) => e.flags?.dischargeOnAttack || e.flags?.invisible)) {
    if (fx(att, 'invisible')) mech.push(`  ↳ ${att.sb.name} ${fx(att, 'hidden') ? 'is revealed' : 'becomes visible'}`);
    att.effects = att.effects.filter((e) => !e.flags?.dischargeOnAttack && !e.flags?.invisible);
    refreshStats(st, att);
  }
  let crit = false;
  if (threat) {
    const c = rng.die(20);
    // Fluid Nature: −4 to confirm critical hits against the oracle.
    // Anatomist (trait): +1 on rolls to confirm critical hits.
    const anat = hasTrait(att.sheet, 'anatomist') ? 1 : 0;
    const ct = c + ctx.bonus + anat - (hasRevelation(tgt.sheet, 'fluid_nature') ? 4 : 0);
    crit = c === 20 || (c !== 1 && ct >= ctx.ac);
    mech.push(`  ↳ crit confirm: (${c})${fmtB(ctx.bonus)} = ${ct} ${crit ? '✔ CRITICAL' : '✘'}`);
  }
  if (hit && !trueStrike) {
    // Mirror image: the attack may strike a figment instead (blind attackers aren't fooled).
    const imgFx = tgt.effects.find((e) => (e.images ?? 0) > 0);
    if (imgFx && !fx(att, 'blind')) {
      const pick = rng.die(imgFx.images! + 1);
      mech.push(`  ↳ mirror image: d${imgFx.images! + 1} → ${pick} ${pick === 1 ? '(the real one)' : '(an image!)'}`);
      if (pick !== 1) {
        imgFx.images! -= 1;
        mech.push(`  ↳ an image pops (${imgFx.images} left)`);
        pop(st, tgt, 'Hit an image!', 'miss', att);
        return { ok: true, hit: false, crit: false, ctx, mech };
      }
    }
    // Concealment never stacks: take the largest (forum council ruling).
    const miss = Math.max(maxFlag(tgt.effects, 'concealment'), fx(att, 'blind') ? 50 : 0, fx(tgt, 'invisible') ? 50 : 0, fogMiss(st, att, tgt));
    if (miss > 0) {
      const d = rng.die(100);
      const missed = d <= miss;
      mech.push(`  ↳ ${miss}% miss chance: d100 → ${d} ${missed ? '✘ miss' : '✔'}`);
      if (missed) hit = false;
    }
  }
  if (!hit && !parried) pop(st, tgt, 'Missed!', 'miss', att);
  else if (crit) pop(st, tgt, 'Critical hit!!', 'crit', att);
  // Riposte: a successful parry lets the swashbuckler strike back (immediate action, if the attacker is in reach).
  if (parried) riposte(st, rng, tgt, att);
  return { ok: true, hit, crit: hit && crit, ctx, mech };
}

function rollAttack(st: BattleState, rng: Rng, att: Combatant, tgt: Combatant, p: AttackProfile, o: AttackOpts, label: string): AttackResult {
  const res = attackRoll(st, rng, att, tgt, p, o, label);
  const { ctx, mech, hit, crit } = res;
  // A declared Stunning Fist is used by this unarmed attack, hit or miss.
  const stun = res.ok && p.weaponId === 'unarmed' && att.effects.some((e) => e.id === 'stunning_ready');
  if (stun && !hit) resolveStunningFist(st, rng, att, tgt, false, mech);
  const ko = res.ok && p.kind === 'melee' && att.effects.some((e) => e.id === 'knockout_ready');
  // Channel Smite: used up by the next melee attack roll, hit or miss.
  const smite = res.ok && p.kind === 'melee' && att.effects.some((e) => e.id === 'channel_smite');
  if (smite) att.effects = att.effects.filter((e) => e.id !== 'channel_smite');
  if (smite && !hit) mech.push('  ↳ Channel Smite wasted on the miss');
  if (ko && !hit) resolveKnockout(st, rng, att, tgt, false, mech);
  if (!res.ok || !hit) return { hit: false, crit: false, damage: 0, mech, dropped: false };
  let dmg = 0;
  const mult = crit ? p.critMult : 1;
  for (let i = 0; i < mult; i++) {
    const d = rollDice({ terms: p.dmg.terms, bonus: p.dmg.bonus + ctx.dmgBonus }, rng);
    dmg += d.total;
    mech.push(`  ↳ damage${mult > 1 ? ` ×${i + 1}` : ''}: ${d.text}`);
  }
  // Killer (trait): + the weapon's critical multiplier on a critical hit with a weapon (not multiplied).
  if (crit && p.weaponId !== 'spell' && p.weaponId !== 'bomb' && hasTrait(att.sheet, 'killer')) {
    dmg += p.critMult;
    mech.push(`  ↳ Killer: +${p.critMult}`);
  }
  if (ctx.sneak) {
    const d = rollDice({ terms: [{ count: att.sb.sneakDice, sides: p.sneakSides ?? 6 }], bonus: 0 }, rng);
    dmg += d.total;
    mech.push(`  ↳ sneak attack${p.sneakSides ? ` (knife master, d${p.sneakSides})` : ''}: ${d.text}`);
  }
  // Swashbuckler precise strike: + level precision damage while she has panache (never multiplied on a crit).
  const ps = preciseStrike(att, p);
  if (ps.bonus) {
    dmg += ps.bonus;
    mech.push(`  ↳ precise strike: +${ps.bonus}${ps.doubled ? ' (doubled with 1 panache)' : ''}`);
    if (ps.doubled) att.effects = att.effects.filter((e) => e.id !== 'precise_double');
  }
  dmg = Math.max(1, dmg);
  if (p.nonlethal) mech.push('  ↳ nonlethal damage');
  let dropped = applyDamage(st, tgt, dmg, att, { nonlethal: p.nonlethal, weapon: true });
  // Panache comes back on a confirmed critical hit or a killing blow with a swashbuckler weapon.
  if (swashWeapon(att, p)) {
    if (crit) regainPanache(st, att, 'critical hit', mech);
    if (dropped) regainPanache(st, att, 'killing blow', mech);
  }
  // Spellstrike: a held touch spell goes off through the blade on a hit.
  const held = p.kind === 'melee' && !p.natural ? att.effects.find((e) => e.heldSpell) : undefined;
  if (held && !isDead(tgt)) dropped = dischargeHeld(st, rng, att, tgt, held, crit, mech) || dropped;
  if (smite && !isDead(tgt)) dropped = channelSmiteHit(st, rng, att, tgt, mech) || dropped;
  if (stun) resolveStunningFist(st, rng, att, tgt, true, mech);
  if (ko) resolveKnockout(st, rng, att, tgt, true, mech);
  return { hit, crit, damage: dmg, mech, dropped };
}
export { rollAttack, fullAttack };

/** Channel Smite on a hit: the channel dice as energy damage, Will half (negative hurts the living, positive hurts undead). */
function channelSmiteHit(st: BattleState, rng: Rng, att: Combatant, tgt: Combatant, mech: string[]): boolean {
  const info = channelInfo(att);
  if (!info) return false;
  const undead = tgt.sb.creatureType === 'undead';
  if ((info.kind === 'negative') === undead) { mech.push(`  ↳ Channel Smite: ${info.kind} energy has no effect on ${tgt.sb.name}`); return false; }
  const r = rollDice(parseDice(info.dice), rng);
  const s = rollSave(st, rng, tgt, 'will', info.dc);
  const d = s.ok ? Math.floor(r.total / 2) : r.total;
  mech.push(`  ↳ Channel Smite: ${r.text} ${info.kind} energy; ${s.line}${s.ok ? ' (half)' : ''}`);
  return d > 0 ? applyDamage(st, tgt, d, att, { energy: info.kind }) : false;
}

/** Applies damage and HP-state transitions. Returns true if the target fell (unconscious or dead). */
export function applyDamage(st: BattleState, tgt: Combatant, dmg: number, by?: Combatant, opts: { nonlethal?: boolean; energy?: string; weapon?: boolean } = {}): boolean {
  const wasUp = isConscious(tgt);
  // Damage reduction (racial, e.g. gathlain 1/cold iron) against weapon and natural attacks.
  const dr = opts.weapon && tgt.sheet ? RACES[tgt.sheet.raceId]?.dr : undefined;
  if (dr && dmg > 0) {
    const blocked = Math.min(dr.amount, dmg);
    dmg -= blocked;
    pushLog(st, { kind: 'system', actor: tgt.id, text: `${tgt.sb.name}’s damage reduction stops ${blocked} damage.`, mech: [`DR ${dr.amount}/${dr.by}`] });
    if (dmg <= 0) { pop(st, tgt, 'Ineffective', 'info'); return false; }
  }
  // Energy resistance (racial, e.g. tiefling fire 5; abjurer's Resistance 5): subtracted from each instance of that
  // energy. Resistances don't stack: the highest applies.
  const sr = schoolResist(tgt.sheet);
  const resist = opts.energy && tgt.sheet ? Math.max(RACES[tgt.sheet.raceId]?.resist?.[opts.energy] ?? 0, sr?.energy === opts.energy ? sr.value : 0) : 0;
  if (resist > 0 && dmg > 0) {
    const blocked = Math.min(resist, dmg);
    dmg -= blocked;
    pushLog(st, { kind: 'system', actor: tgt.id, text: `${tgt.sb.name} resists ${blocked} ${opts.energy} damage.`, mech: [`${opts.energy} resistance ${resist}`] });
    if (dmg <= 0) { pop(st, tgt, 'Ineffective', 'info'); return false; }
  }
  // Abjuration Energy Absorption (6th): the rest of the energy damage comes off the day's pool first.
  if (opts.energy && ENERGY_TYPES.has(opts.energy) && (tgt.absorbLeft ?? 0) > 0 && dmg > 0) {
    const soak = Math.min(tgt.absorbLeft!, dmg);
    tgt.absorbLeft! -= soak; dmg -= soak;
    pushLog(st, { kind: 'system', actor: tgt.id, text: `${tgt.sb.name}'s wards absorb ${soak} ${opts.energy} damage.`, mech: [`Energy Absorption: ${tgt.absorbLeft} points left today.`] });
    if (dmg <= 0) { pop(st, tgt, 'Absorbed', 'info'); return false; }
  }
  if (dmg > 0) pop(st, tgt, `${dmg} DMG${opts.nonlethal ? ' (nonlethal)' : ''}`, 'dmg', by);
  if (opts.nonlethal) {
    if (tgt.tempHp > 0) {
      const soak = Math.min(tgt.tempHp, dmg);
      tgt.tempHp -= soak;
      dmg -= soak;
      if (soak) pushLog(st, { kind: 'system', actor: tgt.id, text: `${tgt.sb.name}'s temporary hit points absorb ${soak}.` });
    }
    if (by) tgt.lastAttackedBy = by.id;
    if (dmg <= 0) return false;
    if (tgt.effects.some((e) => e.flags?.wakeOnDamage)) {
      tgt.effects = tgt.effects.filter((e) => !e.flags?.wakeOnDamage);
      refreshStats(st, tgt);
      pushLog(st, { kind: 'result', actor: tgt.id, text: `${tgt.sb.name} jolts awake!` });
      pop(st, tgt, 'Woke up', 'status');
    }
    // Nonlethal beyond max HP becomes lethal damage.
    const total = (tgt.nonlethal ?? 0) + dmg;
    const overflow = Math.max(0, total - tgt.sb.hpMax);
    tgt.nonlethal = total - overflow;
    if (overflow > 0) return applyDamage(st, tgt, overflow, by) || (wasUp && !isConscious(tgt));
    if (wasUp && knockedOut(tgt)) {
      tgt.fellAt = st.batchSeq ?? (st.fallSeq = (st.fallSeq ?? 0) + 1);
      if (!has(tgt, 'prone')) tgt.conditions.push({ id: 'prone' });
      pop(st, tgt, 'Knocked out', 'down');
      pushLog(st, { kind: 'result', actor: tgt.id, text: `${tgt.sb.name} crumples, knocked senseless.`, mech: [`Nonlethal ${tgt.nonlethal} > ${tgt.hp} HP${tgt.sb.flags.ferocity ? ` + ${tgt.sb.conScore} Con (ferocity ruling)` : ''} — unconscious (not dying).`], sfx: 'down' });
      return true;
    }
    if (wasUp && nonlethalStaggered(tgt)) {
      pushLog(st, { kind: 'result', actor: tgt.id, text: `${tgt.sb.name} reels, seeing stars.`, mech: [`Nonlethal damage equals current HP (${tgt.hp}): staggered.`] });
    }
    return false;
  }
  if (tgt.tempHp > 0) {
    const soak = Math.min(tgt.tempHp, dmg);
    tgt.tempHp -= soak;
    dmg -= soak;
    if (soak) pushLog(st, { kind: 'system', actor: tgt.id, text: `${tgt.sb.name}'s temporary hit points absorb ${soak}.` });
  }
  if (tgt.effects.some((e) => e.flags?.wakeOnDamage) && dmg > 0) {
    tgt.effects = tgt.effects.filter((e) => !e.flags?.wakeOnDamage);
    refreshStats(st, tgt);
    pushLog(st, { kind: 'result', actor: tgt.id, text: `${tgt.sb.name} jolts awake!` });
    pop(st, tgt, 'Woke up', 'status');
  }
  tgt.hp -= dmg;
  if (by) tgt.lastAttackedBy = by.id;
  if (wasUp && tgt.hp < 0 && !(tgt.sb.flags.ferocity && !tgt.ferocityUsed) && !tgt.sb.flags.diehard) tgt.fellAt = st.batchSeq ?? (st.fallSeq = (st.fallSeq ?? 0) + 1);
  if (tgt.hp <= -tgt.sb.conScore && !isDead(tgt)) {
    tgt.conditions = tgt.conditions.filter((c) => c.id !== 'ferocity');
    tgt.conditions.push({ id: 'dead' });
    pop(st, tgt, 'Terminated', 'down');
    pushLog(st, { kind: 'result', actor: tgt.id, text: narr.dead(tgt.sb.name, st.log.length), mech: [`${tgt.sb.name}: ${tgt.hp} HP ≤ −${tgt.sb.conScore} (Con) — dead. Athena will raise them after the bout.`], sfx: 'down' });
    return wasUp;
  }
  if (tgt.hp < 0 && wasUp && tgt.sb.flags.diehard) {
    if (!has(tgt, 'stable')) {
      tgt.conditions.push({ id: 'stable' });
      pop(st, tgt, 'Diehard!', 'status');
      pushLog(st, { kind: 'result', actor: tgt.id, text: `${tgt.sb.name} should be down, but refuses to fall.`, mech: [`Diehard: ${tgt.hp} HP, stable, fights on as disabled (one move or standard action a turn; a standard action costs 1 HP) until −${tgt.sb.conScore}.`], sfx: 'crowd' });
    }
    return false;
  }
  if (tgt.hp < 0 && wasUp && !has(tgt, 'ferocity')) {
    if (tgt.sb.flags.ferocity && !tgt.ferocityUsed) {
      tgt.ferocityUsed = true;
      // "fight on for one more round": until the end of this creature's next turn
      const actsLaterThisRound = st.order.indexOf(tgt.id) > st.turnIdx;
      tgt.conditions.push({ id: 'ferocity', expiresAtTurnOf: tgt.id, expiresAtRound: actsLaterThisRound ? st.round : st.round + 1 });
      pop(st, tgt, 'Ferocity!', 'status');
      pushLog(st, { kind: 'result', actor: tgt.id, text: `${tgt.sb.name} refuses to fall — orc ferocity!`, mech: [`Orc ferocity: fights on as disabled until the end of their next turn.`], sfx: 'crowd' });
      return false;
    }
    if (!has(tgt, 'prone')) tgt.conditions.push({ id: 'prone' });
    pop(st, tgt, 'Down! (dying)', 'down');
    pushLog(st, { kind: 'result', actor: tgt.id, text: narr.down(tgt.sb.name, st.log.length), mech: [`${tgt.sb.name} is at ${tgt.hp} HP — unconscious and dying.`], sfx: 'down' });
    return true;
  }
  if (wasUp && tgt.hp >= 0 && knockedOut(tgt)) {
    tgt.fellAt = st.batchSeq ?? (st.fallSeq = (st.fallSeq ?? 0) + 1);
    if (!has(tgt, 'prone')) tgt.conditions.push({ id: 'prone' });
    pushLog(st, { kind: 'result', actor: tgt.id, text: `${tgt.sb.name} crumples, knocked senseless.`, mech: [`Nonlethal ${tgt.nonlethal} > ${tgt.hp} HP — unconscious (not dying).`], sfx: 'down' });
    return true;
  }
  if (tgt.hp === 0 && wasUp) {
    pushLog(st, { kind: 'result', actor: tgt.id, text: `${tgt.sb.name} staggers, barely standing.`, mech: [`${tgt.sb.name} is disabled (0 HP): one move or standard action per turn; a standard action costs 1 HP.`] });
  }
  return false;
}

/** Run (Core p.188): ×4 speed, ×3 in heavy armour; the Run feat makes it ×5 / ×4. Heavy loads aren't tracked. */
export function runSpeed(c: Combatant): number {
  const heavy = !!c.sheet?.armor && ARMORS[c.sheet.armor.id]?.weight === 'heavy';
  const feat = !!c.sheet?.feats.includes('run');
  return c.sb.speed * ((heavy ? 3 : 4) + (feat ? 1 : 0));
}

/** Why an attack of opportunity happened, in words (B2): "Kessa left a square Bram threatens (10-ft reach)". */
export function aooWhy(e: Combatant, mover: Combatant, p: AttackProfile, reason: string, forMovement: boolean): string {
  const reach = p.reach > 5 ? ` (${p.reach}-ft reach${e.sb.size === 'large' ? ', Large' : ''})` : '';
  return forMovement
    ? `${mover.sb.name} left a square ${e.sb.name} threatens${reach}`
    : `${mover.sb.name} was ${reason} within ${e.sb.name}'s reach${reach}`;
}

/** Spells the bonded object can cast now: spellbook spells of 1st level and up that the wizard can cast (has slots of
 *  that level and Int 10 + level), not from an opposition school. Empty when it's used or there is no bond. */
export function bondSpells(c: Combatant): { spell: SpellDef; level: number; left: number; atWill: boolean }[] {
  if (!c.bondKey || !c.sheet || (c.bondUses ?? 0) <= 0) return [];
  const book = c.sheet.spellbook ?? c.sheet.spells ?? [];
  const perDay = spellsPerDay('wizard', c.sheet.level, c.sheet.archetype);
  const int = c.sb.abilities?.int ?? 10;
  const opp = oppositionOf(c.sheet);
  const out: { spell: SpellDef; level: number; left: number; atWill: boolean }[] = [];
  const seen = new Set<string>();
  book.forEach((ids, L) => {
    if (L === 0 || !(perDay[L] > 0) || int < 10 + L) return;
    for (const id of ids) {
      const s = SPELLS[parsePrepared(id).spell];
      if (!s || seen.has(s.id) || opp.includes(s.school) || spellLevelFor(s, 'wizard') !== L) continue;
      seen.add(s.id);
      out.push({ spell: s, level: L, left: c.bondUses ?? 0, atWill: false });
    }
  });
  return out;
}
/** The bonded object is worn or in hand: the bonded weapon is wielded (or in the off hand). */
export const bondInHand = (c: Combatant) => !c.bondKey || c.wielded === c.bondKey || (c.sheet?.offHand !== undefined && `w${c.sheet.offHand}` === c.bondKey);

const ENERGY_TYPES = new Set(['acid', 'cold', 'electricity', 'fire', 'sonic']);

/** Hand of the Apprentice: the wielded melee weapon as a thrown attack, Int instead of Str on the roll (Core p.82). */
export function apprenticeProfile(c: Combatant): AttackProfile | undefined {
  const w = c.sb.weapons.find((p) => p.key === c.wielded && p.kind === 'melee' && p.weaponId !== 'unarmed' && !p.natural);
  if (!w) return undefined;
  return { ...w, key: `apprentice:${w.key}`, kind: 'thrown', bonus: w.bonus - c.sb.mod.str + c.sb.mod.int, reach: 0, reachOnly: false, rangeInc: 30 };
}
/** The hidden spell entry a school power casts (variants by the target's state: Grave Touch on a shaken foe,
 *  Blinding Ray on a bigger one). Undefined: no effect on this target (Dazing Touch on more HD than your level). */
export function schoolPowerSpell(c: Combatant, power: SchoolPowerId, tgt: Combatant): string | undefined {
  const lvl = c.sheet?.level ?? 1;
  switch (power) {
    case 'acid_dart': return 'school_acid_dart';
    case 'force_missile': return 'school_force_missile';
    case 'telekinetic_fist': return 'school_telekinetic_fist';
    case 'diviners_fortune': return 'school_diviners_fortune';
    case 'blinding_ray': return tgt.sb.hd > lvl ? 'school_blinding_ray_dazzle' : 'school_blinding_ray';
    case 'dazing_touch': return tgt.sb.hd > lvl ? undefined : 'school_dazing_touch';
    case 'grave_touch': return tgt.effects.some((e) => e.id === 'shaken') && tgt.sb.hd < lvl ? 'school_grave_touch_fear' : 'school_grave_touch';
    default: return undefined;
  }
}

/** Who the acting creature would delay behind: the next creature in the order this round that is in the fight.
 *  Undefined when it already acts last. Name it with delayName (a hidden foe is never named). */
export function delayTarget(st: BattleState): Combatant | undefined {
  for (const id of st.order.slice(st.turnIdx + 1)) {
    const o = st.combatants[id];
    if (!o || isDead(o) || (o.dormantUntilRound && st.round < o.dormantUntilRound)) continue;
    return o;
  }
  return undefined;
}
/** How the delayer sees the creature it waits for: a hidden foe stays "the next fighter". */
export function delayName(c: Combatant, o: Combatant): string {
  return hostile(c, o) && fx(o, 'invisible') ? 'the next fighter' : o.sb.name;
}

/** A banner over a figure for what the map's action caption can't show (B2/A1, playtest 2026-12-17): a Beginner
 *  opponent's wasted turn ("Hesitates…"). Action names come from the caption (captionFor in ui/turnOrder.ts). */
export function actionBanner(_st: BattleState, a: Action): string | undefined {
  if (a.type === 'say' && /^\*(hesitates|circles warily|fumbles|takes a deep breath|shouts a boast)/.test(a.text)) return 'Hesitates…';
  return undefined;
}

/** Whether a readied action of `r` would go off at `mover` where it stands now. */
export function readiedReaches(st: BattleState, r: Combatant, mover: Combatant): boolean {
  const rd = r.readied;
  if (!rd || !hostile(r, mover) || !isConscious(r) || !isConscious(mover) || fx(r, 'noActions') || fx(r, 'helpless')) return false;
  if (rd.kind === 'attack') {
    const p = profileOf(r, rd.weapon);
    if (!p || r.wielded !== rd.weapon && !p.natural) return false;
    if (!attackContext(st, r, mover, p).ok) return false;
    return p.kind === 'melee' || distanceFt(r.pos, r.sb.size, mover.pos, mover.sb.size) <= p.rangeInc;
  }
  return !!findSlot(r, rd.spell, rd.level) && planSpell(st, r, rd.spell, mover.id).ok;
}

/** A mover reached a new square: readied actions of foes go off first (forum council: a readied action resolves
 *  before the trigger and can provoke; the mover then goes on with its move or stops). Against an invisible mover they
 *  go off after its move (`lateReadied`). Returns true when the mover can't go on (down, prone or stuck). */
export function fireReadied(st: BattleState, rng: Rng, mover: Combatant): boolean {
  for (const r of Object.values(st.combatants)) {
    if (r === mover || !readiedReaches(st, r, mover)) continue;
    if (fx(mover, 'invisible')) { if (!(mover.readiedLate ?? []).includes(r.id)) mover.readiedLate = [...(mover.readiedLate ?? []), r.id]; continue; }
    resolveReadied(st, rng, r, mover);
    if (!isConscious(mover) || has(mover, 'prone') || fx(mover, 'stuck')) return true;
  }
  return false;
}
/** After an invisible fighter's move: the readied actions it set off go off now, if it's still in reach or range. */
export function lateReadied(st: BattleState, rng: Rng, mover: Combatant) {
  const late = mover.readiedLate ?? [];
  mover.readiedLate = undefined;
  for (const id of late) {
    const r = st.combatants[id];
    if (r && isConscious(mover) && readiedReaches(st, r, mover)) resolveReadied(st, rng, r, mover, true);
  }
}
function resolveReadied(st: BattleState, rng: Rng, r: Combatant, mover: Combatant, late = false) {
  const rd = r.readied!;
  r.readied = undefined;
  pop(st, r, 'Readied!', 'action');
  const why = late ? `Readied action, after the invisible ${mover.sb.name}'s move (forum council).` : `Readied action: it goes off before ${mover.sb.name}'s move goes on (forum council).`;
  if (rd.kind === 'attack') {
    const p = profileOf(r, rd.weapon)!;
    if (p.kind !== 'melee' && threateners(st, r, r.pos, false).length) {
      const pr = provoke(st, rng, r, r.pos, 'shooting while threatened', false);
      if (pr.fell) return;
    }
    const at = st.log.length;
    const res = rollAttack(st, rng, r, mover, p, {}, `Readied attack (${p.name})`);
    res.mech.unshift(`⏱ ${why}`);
    insertLog(st, at, { kind: 'narration', actor: r.id, text: `${r.sb.name} was waiting for ${mover.sb.name}! ${narr.attack(r.sb.name, mover.sb.name, p.name, res, st.log.length, p.kind !== 'melee')}`, mech: res.mech, sfx: res.crit ? 'crit' : res.hit ? 'hit' : 'miss' });
    return;
  }
  pushLog(st, { kind: 'narration', actor: r.id, text: `${r.sb.name} was waiting for ${mover.sb.name} with ${SPELLS[rd.spell].name}!`, mech: [`⏱ ${why}`] });
  try { castSpell(st, rng, r, rd.spell, rd.level, mover.id); } catch { /* no longer possible: the spell is kept */ }
}

/** Resolves AoOs against `mover`. Returns true if the mover fell. */
export function provoke(st: BattleState, rng: Rng, mover: Combatant, at: Pos, reason: string, forMovement: boolean): { fell: boolean; damage: number } {
  let damage = 0, tripped = false;
  for (const e of threateners(st, mover, at, forMovement)) {
    if (!st.settings.autoAoO && e.controller === 'human') continue;
    const p = aooProfile(e)!;
    e.aooLeft--;
    if (forMovement) e.aooVs[mover.id] = st.round;
    // "AoOs: trip" stance: the AoO is a trip instead (forum council: trip, disarm and sunder may replace any melee
    // attack, AoOs included). A foe knocked prone while moving stops there.
    let canTrip = !!e.toggles.aooTrip;
    if (canTrip) { try { tripCheck(e, mover); } catch { canTrip = false; } }
    // "AoOs: disarm / sunder" (rules gap closed 2026-12-23): the same council ruling covers both. The AI stops
    // disarming a foe it has disarmed twice (bot playtest), as it does with its own disarms.
    const swap: AttackManeuver | undefined = e.toggles.aooDisarm && !(e.controller !== 'human' && (mover.disarmedTimes ?? 0) >= 2) ? 'disarm' : e.toggles.aooSunder ? 'sunder' : undefined;
    if (!canTrip && swap) {
      const lead = st.log.length;
      try {
        resolveManeuver(st, rng, e, { type: 'maneuver', maneuver: swap, target: mover.id });
        pop(st, e, swap === 'disarm' ? 'Disarm!' : 'Sunder!', 'aoo');
        insertLog(st, lead, { kind: 'result', actor: e.id, text: `${e.sb.name} answers with a ${swap} instead of a blow.`, mech: [`⚡ Attack of opportunity as a ${swap}: ${aooWhy(e, mover, p, reason, forMovement)}.`] });
        if (!isConscious(mover)) return { fell: true, damage };
        continue;
      } catch (err) {
        if (!(err instanceof IllegalAction)) throw err;
        st.log.length = lead; // nothing to disarm or sunder: a normal attack instead
      }
    }
    if (canTrip) {
      pop(st, e, 'Trip!', 'aoo');
      const down = tripAttempt(st, rng, e, mover, 0, `⚡ Attack of opportunity as a trip: ${aooWhy(e, mover, p, reason, forMovement)}.`);
      if (!isConscious(mover)) return { fell: true, damage };
      if (down && forMovement) tripped = true;
      continue;
    }
    const at = st.log.length;
    pop(st, e, 'Attack of opportunity!', 'aoo');
    const res = rollAttack(st, rng, e, mover, p, { vsMovement: forMovement, aoo: true }, `AoO (${p.name})`);
    res.mech.unshift(`⚡ Attack of opportunity: ${aooWhy(e, mover, p, reason, forMovement)}.`);
    damage += res.damage;
    insertLog(st, at, {
      kind: 'narration', actor: e.id, text: narr.aoo(e.sb.name, mover.sb.name, reason, res.hit, res.crit, st.log.length),
      mech: res.mech, sfx: res.crit ? 'crit' : res.hit ? 'hit' : 'miss',
    });
    if (!isConscious(mover)) return { fell: true, damage };
  }
  return { fell: tripped, damage };
}

// ======================= actions =======================

/** What a fighter has readied: an attack with a weapon (fires when a foe moves within reach, or within the first range
 *  increment of a ranged weapon), or a single-target spell (fires when a foe moves within its range). */
export type ReadiedAction = { kind: 'attack'; weapon: string; round: number } | { kind: 'spell'; spell: string; level: number; round: number };

/** Battle toggles. The three "AoOs:" stances (trip, disarm, sunder) exclude each other. */
export type ToggleKey = 'powerAttack' | 'combatExpertise' | 'fightingDefensively' | 'castDefensively' | 'parry' | 'reservoir' | 'aooTrip' | 'aooDisarm' | 'aooSunder';
export const AOO_STANCES = ['aooTrip', 'aooDisarm', 'aooSunder'] as const;

export type Action =
  | { type: 'move'; path: Pos[] }
  | { type: 'step'; to: Pos }
  | { type: 'withdraw'; path: Pos[] }
  /** M2 (playtest 2026-12-17): two move actions as one path, up to twice your speed (your whole turn). */
  | { type: 'doubleMove'; path: Pos[] }
  /** M3: Run (Core p.188), full-round: up to ×4 speed (×3 in heavy armour) in a straight line to `to`. */
  | { type: 'run'; to: Pos }
  | { type: 'attack'; target: string; weapon: string }
  /** `maneuvers`: attacks of the sequence (0 = the first, best bonus) made as a trip, disarm or sunder instead
   *  (PF1 Core: "in place of a melee attack"; forum council: these three only). */
  | { type: 'fullAttack'; target: string; weapon: string; twf?: boolean; maneuvers?: { at: number; maneuver: AttackManeuver }[] }
  | { type: 'charge'; target: string; weapon: string }
  | { type: 'trip'; target: string }
  | { type: 'totalDefense' }
  | { type: 'standUp' }
  | { type: 'draw'; weapon: string }
  /** Drop a held weapon (free action, no AoO): it lands in your square. */
  | { type: 'drop'; weapon: string }
  | { type: 'coupDeGrace'; target: string; weapon: string }
  | { type: 'toggle'; key: ToggleKey; value: boolean }
  /** bonded: cast through the wizard's bonded object (once a bout, any spellbook spell, no prepared slot). */
  | { type: 'cast'; spell: string; level: number; target?: string; point?: Pos; bonded?: boolean }
  | { type: 'channel' }
  | { type: 'domainPower'; power: string; target: string }
  | { type: 'moonbeam'; target: string }
  /** Wizard arcane school power (data/schools.ts): Acid Dart, Force Missile, Dazing Touch… Protective Ward needs no target. */
  | { type: 'schoolPower'; target?: string }
  | { type: 'flicker' }
  | { type: 'hex'; hex: string; target: string; option?: 'ac' | 'attack' | 'saves' }
  | { type: 'wake'; target: string }
  | { type: 'feint'; target: string }
  | ManeuverAction
  | { type: 'shakeOff'; effect: string }
  | { type: 'heroPoint'; use: 'bonus' | 'action' }
  | { type: 'sla'; spell: string }
  | { type: 'crossEdge'; to: Pos }
  | { type: 'rage'; on: boolean }
  /** Bardic performance: start one (standard action at 1st-6th level) or end the running one (free). */
  | { type: 'perform'; id: PerformanceId; /** Fascinate: first target (more are picked automatically). Inspire Competence: the ally and the skill. */ target?: string; skill?: string }
  /** Suggestion (6th): standard action on a creature you are fascinating; no performance round. */
  | { type: 'suggest'; target: string; suggestion: SuggestionId }
  | { type: 'endPerformance' }
  /** Archaeologist's luck: start (swift action) or end (free). */
  | { type: 'luck'; on: boolean }
  | { type: 'bomb'; target: string; variant?: BombVariant }
  | { type: 'mutagen' }
  | { type: 'arcaneEnhance' }
  /** Magus spell combat: full attack at −2 plus a spell (cast first; a touch spell is spellstruck). */
  | { type: 'spellCombat'; target: string; weapon: string; spell: string; level: number; spellTarget?: string; point?: Pos }
  | { type: 'spellRecall'; spell: string; level: number }
  /** Monk flurry of blows (full-round); `ki` spends a point for one more attack. */
  | { type: 'flurry'; target: string; weapon: string; ki?: boolean }
  | { type: 'stunningFist' }
  | { type: 'channelSmite' }
  | { type: 'kiDodge' }
  | { type: 'knockout' }
  /** Ranger hunter's bond (companions, 4th): allies within 30 ft get half your favored enemy bonus against this foe. */
  | { type: 'huntersBond'; target: string }
  /** Swashbuckler: spend 1 panache (swift) to double precise strike on the next hit this turn. */
  | { type: 'preciseDouble' }
  /** Oracle revelations used as actions (Ice Armor). */
  | { type: 'revelation'; id: string }
  | { type: 'martialFlex'; feat: string }
  | { type: 'pickUp'; kind: 'weapon' | 'shield'; index: number }
  | { type: 'hide' }
  | { type: 'search' }
  | { type: 'useItem'; item: string; target?: string; point?: Pos }
  | { type: 'grapple'; target: string }
  | { type: 'grappleAction'; mode: 'damage' | 'pin' | 'release' }
  | { type: 'escape' }
  /** Delay (Core p.203): take no action now and act right after `after` in the order, this round and from now on. */
  | { type: 'delay'; after: string }
  /** Ready (standard action): hold an attack or a single-target spell for the first foe who moves within reach/range. */
  | { type: 'ready'; what: 'attack' } | { type: 'ready'; what: 'spell'; spell: string; level: number }
  | { type: 'say'; text: string }
  | { type: 'endTurn' }
  | { type: 'concede' };

export class IllegalAction extends Error {}

/** Applies an action for the current actor. Returns a new state (input is not mutated). */
export function act(prev: BattleState, a: Action): BattleState {
  if (prev.over && a.type !== 'say') throw new IllegalAction('The bout is over.');
  const st: BattleState = structuredClone(prev);
  const rng = new Rng(st.rng);
  const c = current(st);
  const t = st.turn;
  const arena = arenaOf(st);
  const need = (cond: boolean, msg: string) => { if (!cond) throw new IllegalAction(msg); };
  const useStandard = () => {
    need(t.standard, 'No standard action left.');
    t.standard = false;
    if (t.limited) t.move = false;
  };
  const useMove = () => {
    if (t.move) { t.move = false; if (t.limited) t.standard = false; return; }
    need(t.standard && !t.limited, 'No move action left.');
    t.standard = false;
  };
  const useFull = () => {
    need(t.standard && t.move && t.movedFt === 0 && !t.limited, 'A full-round action needs your whole turn (a 5-ft step is fine).');
    t.standard = false; t.move = false;
  };
  const disabledCost = () => {
    if ((c.hp === 0 || (c.hp < 0 && c.sb.flags.diehard)) && !has(c, 'ferocity')) {
      pushLog(st, { kind: 'result', actor: c.id, text: `The effort tears ${c.sb.name}'s wounds open.`, mech: ['Disabled: standard action costs 1 HP.'] });
      applyDamage(st, c, 1);
    }
  };
  const tgtOf = (id: string) => {
    const x = st.combatants[id];
    need(!!x, 'Unknown target.');
    return x;
  };
  if (c.grapple && ['move', 'withdraw', 'step', 'charge'].includes(a.type)) throw new IllegalAction("You can't move while grappling.");
  if (c.grapple?.pinned && c.grapple.role === 'target' && !['escape', 'say', 'endTurn', 'concede', 'toggle'].includes(a.type)) throw new IllegalAction('You are pinned: you can only try to escape.');

  { const banner = actionBanner(st, a); if (banner && !(c.controller !== 'human' && fx(c, 'invisible'))) pop(st, c, banner, 'action'); }
  switch (a.type) {
    case 'say':
      pushLog(st, { kind: 'say', actor: c.id, text: a.text });
      break;

    case 'toggle': {
      need(a.key !== 'powerAttack' || c.sb.feats.includes('power_attack'), 'You need Power Attack.');
      need(a.key !== 'combatExpertise' || c.sb.feats.includes('combat_expertise'), 'You need Combat Expertise.');
      need(a.key !== 'aooTrip' || !!aooProfile(c), 'You need a melee weapon or natural attack to trip.');
      need((a.key !== 'aooDisarm' && a.key !== 'aooSunder') || !!aooProfile(c), 'You need a melee weapon or natural attack.');
      if (a.value && (AOO_STANCES as readonly string[]).includes(a.key)) for (const k of AOO_STANCES) c.toggles[k] = false;
      c.toggles[a.key] = a.value;
      break;
    }

    case 'run': {
      need(!has(c, 'prone'), 'You are prone — stand up first.');
      need(!t.stepped, "You can't run after a 5-foot step.");
      need(!fx(c, 'stuck'), "You're stuck fast — break free first.");
      need(!fx(c, 'blind'), "You can't run when you can't see where you're going.");
      useFull();
      const budget = runSpeed(c);
      const path = [c.pos, ...lineSquares(c.pos, a.to)];
      need(path.length >= 2, 'Pick a square to run to.');
      const ctx = moveCtx(st, c);
      for (let i = 1; i < path.length; i++) {
        need(canStand(ctx, path[i], i === path.length - 1), `Can't run through ${squareLabel(arena, path[i])}.`);
        need(squaresOf({ pos: path[i], size: c.sb.size }).every((s) => terrainAt(ctx.arena, s) !== 'difficult'), "You can't run across difficult terrain.");
      }
      const cost = pathCostFt(path, t.diagParity);
      need(cost <= budget, `That run is ${cost} ft; you can run ${budget} ft.`);
      const keepsDex = c.sheet?.feats.includes('run');
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} breaks into a run.`, mech: [`Run (full-round, up to ${budget} ft in a straight line): ${squareLabel(arena, path[0])} → ${squareLabel(arena, path[path.length - 1])} (${cost} ft)${keepsDex ? '' : '; loses Dex to AC until next turn'}`], sfx: 'step' });
      for (let i = 1; i < path.length; i++) {
        const r = provoke(st, rng, c, c.pos, 'moving away', true);
        if (r.fell) break;
        c.pos = path[i];
        if (fireReadied(st, rng, c)) break;
      }
      lateReadied(st, rng, c);
      if (!keepsDex) addCond(c, 'running', c.id, st.round + 1);
      t.movedFt += cost;
      break;
    }

    case 'doubleMove':
    case 'move':
    case 'withdraw': {
      need(!has(c, 'prone'), 'You are prone — stand up first.');
      need(!t.stepped, 'You already took a 5-foot step this turn.');
      const viaDraw = a.type === 'move' && !!t.moveAfterDraw;
      if (a.type === 'doubleMove') { need(t.move && t.standard && !t.limited && t.movedFt === 0, 'A double move needs both your move and standard actions.'); t.move = false; t.standard = false; }
      else if (a.type === 'withdraw') useFull(); else if (!viaDraw) useMove();
      if (a.type === 'move') { t.moveAfterDraw = false; t.movedWithMove = !viaDraw; }
      const budget = a.type === 'move' ? c.sb.speed : c.sb.speed * 2;
      const path = a.path;
      need(path.length >= 2 && key(path[0]) === key(c.pos), 'Path must start at your square.');
      need(!fx(c, 'stuck'), "You're stuck fast — break free first.");
      const ctx = moveCtx(st, c);
      for (let i = 1; i < path.length; i++) {
        const d = Math.max(Math.abs(path[i].x - path[i - 1].x), Math.abs(path[i].y - path[i - 1].y));
        need(d === 1, 'Path must be contiguous.');
        need(canStand(ctx, path[i], i === path.length - 1), `Can't move through ${squareLabel(arena, path[i])}.`);
      }
      const cost = pathCostFt(path, t.diagParity) + path.slice(1).filter((p) => terrainAt(ctx.arena, p) === 'difficult').length * 5;
      need(cost <= budget, `That path costs ${cost} ft; you have ${budget} ft.`);
      pushLog(st, { kind: 'narration', actor: c.id, text: narr.move(c.sb.name, squareLabel(arena, path[path.length - 1]), a.type === 'withdraw', st.log.length), mech: [`${a.type === 'withdraw' ? 'Withdraw (full-round)' : a.type === 'doubleMove' ? 'Double move (move + standard)' : 'Move'}: ${squareLabel(arena, path[0])} → ${squareLabel(arena, path[path.length - 1])} (${cost} ft)`], sfx: 'step' });
      for (let i = 1; i < path.length; i++) {
        const leaving = c.pos;
        if (!(a.type === 'withdraw' && i === 1)) {
          const r = provoke(st, rng, c, leaving, 'moving away', true);
          if (r.fell) break;
        }
        c.pos = path[i];
        if (fireReadied(st, rng, c)) break;
        // Entering grease or web: save or the movement ends here (prone / stuck).
        const before = new Set(zonesAt(st, leaving).map((z) => z.id));
        const entered = zonesAt(st, c.pos).filter((z) => !before.has(z.id) && (z.kind === 'grease' || z.kind === 'web' || z.kind === 'stinking'));
        let stop = false;
        for (const z of entered) stop = zoneTouch(st, rng, c, z, 'enter') || stop;
        if (stop) break;
      }
      t.movedFt += cost;
      t.diagParity = (t.diagParity + path.slice(1).filter((p, i) => p.x !== path[i].x && p.y !== path[i].y).length) % 2;
      lateReadied(st, rng, c);
      break;
    }

    case 'step': {
      need(!t.charged, "You can't take a 5-foot step in the same round as a charge.");
      need(!t.stepped && t.movedFt === 0, 'A 5-foot step is only possible if you have not otherwise moved.');
      need(!has(c, 'prone'), 'You are prone.');
      need(!fx(c, 'stuck'), "You're stuck fast — break free first.");
      need(terrainAt(terrainArena(st), a.to) !== 'difficult', 'No 5-foot steps in difficult terrain.');
      need(Math.max(Math.abs(a.to.x - c.pos.x), Math.abs(a.to.y - c.pos.y)) === 1, 'A 5-foot step moves exactly one square.');
      need(canStand(moveCtx(st, c), a.to, true), 'That square is blocked.');
      if (a.to.x !== c.pos.x && a.to.y !== c.pos.y) {
        need(canStand(moveCtx(st, c), { x: a.to.x, y: c.pos.y }, false) && canStand(moveCtx(st, c), { x: c.pos.x, y: a.to.y }, false), "Can't cut a corner.");
      }
      c.pos = a.to;
      t.stepped = true;
      pushLog(st, { kind: 'narration', actor: c.id, text: narr.step(c.sb.name, st.log.length), mech: [`5-foot step to ${squareLabel(arena, a.to)} (no AoO)`], sfx: 'step' });
      fireReadied(st, rng, c);
      lateReadied(st, rng, c);
      break;
    }

    case 'attack': {
      const tgt = tgtOf(a.target);
      const p = profileOf(c, a.weapon);
      need(!!p, 'Unknown weapon.');
      need(p!.key === c.wielded || !!p!.natural, `Draw your ${p!.name} first (move action).`);
      const ctx = attackContext(st, c, tgt, p!);
      need(ctx.ok, ctx.reason ?? 'Illegal attack.');
      useStandard();
      if (c.toggles.fightingDefensively) addCond(c, 'fightingDefensively', c.id, st.round + 1);
      if (ctx.provokes) {
        const r = provoke(st, rng, c, c.pos, `shooting while threatened`, false);
        if (r.fell) break;
      }
      const at = st.log.length;
      const res = rollAttack(st, rng, c, tgt, p!, {}, `Attack (${p!.name})`);
      insertLog(st, at, { kind: 'narration', actor: c.id, text: narr.attack(c.sb.name, tgt.sb.name, p!.name, res, st.log.length, p!.kind !== 'melee'), mech: res.mech, sfx: res.crit ? 'crit' : res.hit ? 'hit' : 'miss' });
      disabledCost();
      break;
    }

    case 'fullAttack': {
      const tgt = tgtOf(a.target);
      const p = profileOf(c, a.weapon);
      need(!!p, 'Unknown weapon.');
      need(p!.key === c.wielded || !!p!.natural, `Draw your ${p!.name} first (move action).`);
      const first = attackContext(st, c, tgt, p!);
      need(first.ok, first.reason ?? 'Illegal attack.');
      need(!a.twf || !!twfPenalties(c), 'You need a melee weapon in each hand (not two-handed) to fight with two weapons.');
      need(!a.maneuvers?.length || (p!.kind === 'melee' && !a.twf), 'Only a melee full attack (one weapon) can swap attacks for maneuvers.');
      for (const m of a.maneuvers ?? []) need(ATTACK_MANEUVERS.includes(m.maneuver) && Number.isInteger(m.at) && m.at >= 0, 'Only trip, disarm and sunder can replace an attack.');
      useFull();
      if (c.toggles.fightingDefensively) addCond(c, 'fightingDefensively', c.id, st.round + 1);
      fullAttack(st, rng, c, tgt, p!, false, !!a.twf, a.maneuvers);
      break;
    }

    case 'charge': {
      const tgt = tgtOf(a.target);
      const p = profileOf(c, a.weapon);
      need(!!p && p.kind === 'melee', 'Charge needs a melee attack.');
      need(!fx(c, 'noCharge'), "You're fatigued — you can't charge.");
      need(!has(c, 'prone'), 'You are prone.');
      need(!t.stepped, "You can't charge after a 5-foot step (no 5-foot step in the same round as a charge).");
      const plan = chargePlan(st, c, tgt, p!);
      need(plan.ok, plan.reason ?? 'Cannot charge.');
      const drawing = p!.key !== c.wielded && !p!.natural && p!.weaponId !== 'unarmed'; // an unarmed strike is never drawn
      if (drawing) { const why = chargeDrawProblem(c, plan.dist!, t.limited); need(!why, why ?? ''); }
      // A restricted charge (only a standard action this turn: staggered, disabled) spends what's left of the turn.
      if (t.limited) { need(t.standard && t.move && t.movedFt === 0, 'A restricted charge needs your one action.'); need(plan.dist! <= c.sb.speed, `A restricted charge moves at most your speed (${c.sb.speed} ft; this one is ${plan.dist} ft).`); t.standard = false; t.move = false; } else useFull();
      t.charged = true;
      t.movedFt += plan.dist!;
      if (p!.key !== c.wielded && !p!.natural) c.wielded = p!.key; // drawn on the way (or the unarmed strike)
      pushLog(st, { kind: 'narration', actor: c.id, text: narr.charge(c.sb.name, tgt.sb.name, st.log.length), mech: [`${t.limited ? 'Restricted charge' : 'Charge'}: ${squareLabel(arena, c.pos)} → ${squareLabel(arena, plan.dest!)} (${plan.dist} ft, straight line). +2 attack, −2 AC until your next turn.${drawing ? ` Draws the ${p!.name.toLowerCase()} while charging (BAB +1, charge no longer than speed).` : ''}`], sfx: 'swing' });
      let fell = false;
      for (const sq of plan.path!) {
        const r = provoke(st, rng, c, c.pos, 'charging past', true);
        if (r.fell) { fell = true; break; }
        c.pos = sq;
        if (fireReadied(st, rng, c)) { fell = true; break; }
      }
      lateReadied(st, rng, c);
      if (fell) break;
      addCond(c, 'charging', c.id, st.round + 1);
      if (c.sb.flags.pounce) {
        fullAttack(st, rng, c, tgt, p!, true);
      } else {
        const at = st.log.length;
        const res = rollAttack(st, rng, c, tgt, p!, { charge: true }, `Charge attack (${p!.name})`);
        insertLog(st, at, { kind: 'narration', actor: c.id, text: narr.attack(c.sb.name, tgt.sb.name, p!.name, res, st.log.length, p!.kind !== 'melee'), mech: res.mech, sfx: res.crit ? 'crit' : res.hit ? 'hit' : 'miss' });
      }
      break;
    }

    case 'trip': {
      const tgt = tgtOf(a.target);
      tripCheck(c, tgt);
      useStandard();
      tripAttempt(st, rng, c, tgt);
      disabledCost();
      break;
    }
    case 'totalDefense': {
      useStandard();
      addCond(c, 'totalDefense', c.id, st.round + 1);
      pushLog(st, { kind: 'narration', actor: c.id, text: narr.totalDefense(c.sb.name, st.log.length), mech: ['Total defense: +4 dodge AC until your next turn; you cannot make attacks of opportunity.'], sfx: 'shield' });
      disabledCost();
      break;
    }

    case 'wake': {
      const tgt = tgtOf(a.target);
      need(!hostile(c, tgt), 'Wake an ally, not a foe.');
      need(canBeWoken(tgt), `${tgt.sb.name} isn't asleep.`);
      need(distanceFt(c.pos, c.sb.size, tgt.pos, tgt.sb.size) <= 5, 'You must be adjacent to shake them awake.');
      useStandard();
      tgt.effects = tgt.effects.filter((e) => !e.flags?.wakeOnDamage);
      refreshStats(st, tgt);
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} ${c.companionOf ? 'nips and claws at' : 'shakes'} ${tgt.sb.name} until they wake!`, mech: ['Wake a sleeping ally (standard action).'], sfx: 'step' });
      disabledCost();
      break;
    }

    case 'standUp': {
      need(has(c, 'prone'), 'You are not prone.');
      useMove();
      // Swashbuckler kip-up (3rd): stand up as a move action without provoking.
      const kipUp = c.sheet?.classId === 'swashbuckler' && c.sheet.level >= 3 && (c.panache ?? 0) >= 1;
      const r = kipUp ? { fell: false, damage: 0 } : provoke(st, rng, c, c.pos, 'standing up', false);
      if (kipUp) pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} kips up in one fluid motion.`, mech: ['Kip-up (deed): stand up without provoking.'] });
      if (!r.fell) {
        c.conditions = c.conditions.filter((k) => k.id !== 'prone');
        pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} scrambles back to their feet.`, mech: ['Stand up (move action, provokes).'] });
      }
      break;
    }

    case 'draw': {
      const p = profileOf(c, a.weapon);
      need(!!p && !p.natural, 'Unknown weapon.');
      need(c.wielded !== a.weapon, 'Already in hand.');
      const how = drawCost(c, t);
      if (how === 'withMove') t.drewWithMove = true;
      else if (how === 'moveThenWalk') { useMove(); t.moveAfterDraw = true; t.drewWithMove = true; }
      else useMove();
      c.wielded = a.weapon;
      const note = how === 'withMove' ? 'free: combined with your move (BAB +1 or higher)' : how === 'moveThenWalk' ? 'move action; with BAB +1 or higher you can still move with it' : 'move action';
      if (how === 'withMove') (t.free ??= []).push(`Draw ${p!.name}`);
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} readies their ${p!.name.toLowerCase()}.`, mech: [`Draw ${p!.name} (${note}).`] });
      break;
    }

    case 'drop': {
      const p = profileOf(c, a.weapon);
      need(!!p && !p.natural && /^w\d+$/.test(a.weapon), 'You can only drop a weapon you carry.');
      need(c.wielded === a.weapon, 'That weapon is not in your hands.');
      const idx = +a.weapon.slice(1);
      need(!!c.sheet?.weapons[idx] && !c.sheet.weapons[idx].dropped, 'Nothing to drop.');
      c.sheet!.weapons[idx].dropped = { ...c.pos };
      refreshStats(st, c);
      c.wielded = ''; // empty hands: refreshStats would otherwise put the next weapon in hand for free
      (t.free ??= []).push(`Drop ${p!.name}`);
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} drops their ${p!.name.toLowerCase()}.`, mech: [`Drop ${p!.name} (free action, no attack of opportunity). It lies in ${squareLabel(arena, c.pos)}; picking it up is a move action.`] });
      break;
    }

    case 'coupDeGrace': {
      const tgt = tgtOf(a.target);
      const p = profileOf(c, a.weapon);
      need(cdgWeaponOk(p), 'Coup de grace needs a melee weapon, or a bow or crossbow.');
      need(isHelpless(tgt), 'Only a helpless foe can be finished with a coup de grace.');
      need(cdgInReach(c, tgt, p!), p!.kind === 'melee' ? 'Target out of reach.' : 'With a bow or crossbow you must be next to the target.');
      useFull();
      const r = provoke(st, rng, c, c.pos, 'delivering a coup de grace', false);
      if (r.fell) break;
      let dmg = 0;
      const maxed = !!st.settings.cdgMaxDamage;
      const mech: string[] = [maxed ? 'Coup de grace: automatic critical hit at full damage (house rule).' : 'Coup de grace: automatic critical hit.'];
      const sneak = c.sb.sneakDice ? { terms: [{ count: c.sb.sneakDice, sides: p?.sneakSides ?? 6 }], bonus: 0 } : null;
      if (maxed) {
        const per = Math.max(1, diceMax(p!.dmg));
        dmg = per * p!.critMult;
        mech.push(`  ↳ damage: ${fmtDice(p!.dmg)} max ${per} ×${p!.critMult} = ${dmg}`);
        if (sneak) { const s = diceMax(sneak); dmg += s; mech.push(`  ↳ sneak attack: ${c.sb.sneakDice}d${p?.sneakSides ?? 6} max = ${s}`); }
      } else {
        for (let i = 0; i < p!.critMult; i++) { const d = rollDice(p!.dmg, rng); dmg += d.total; mech.push(`  ↳ damage ×${i + 1}: ${d.text}`); }
        if (sneak) { const d = rollDice(sneak, rng); dmg += d.total; mech.push(`  ↳ sneak attack: ${d.text}`); }
      }
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} stands over ${tgt.sb.name} and strikes without mercy.`, mech, sfx: 'crit' });
      if (p!.nonlethal) mech.push('  ↳ nonlethal: no death save');
      applyDamage(st, tgt, dmg, c, { nonlethal: p!.nonlethal, weapon: true });
      if (!isDead(tgt) && !p!.nonlethal) {
        const dc = 10 + dmg, s = rng.die(20), tot = s + tgt.sb.saves.fort;
        const ok = s !== 1 && (s === 20 || tot >= dc);
        pushLog(st, { kind: 'result', actor: tgt.id, text: ok ? `${tgt.sb.name} somehow clings to life.` : `${tgt.sb.name} does not survive.`, mech: [`Fort save DC ${dc}: (${s})${fmtB(tgt.sb.saves.fort)} = ${tot} ${ok ? '✔' : '✘'}`] });
        if (!ok) { tgt.conditions.push({ id: 'dead' }); }
      }
      break;
    }

    case 'cast': {
      const spell = SPELLS[a.spell];
      need(!!spell, 'Unknown spell.');
      need(!fx(c, 'raging'), "You can't cast while raging.");
      let bondSlot: { spell: string; level: number; used: boolean } | undefined;
      if (a.bonded) {
        // Arcane bond (Core p.78): once a day (a bout), any spellbook spell the wizard can cast, unprepared, no metamagic,
        // not from an opposition school. It gets a one-use slot of its own.
        need((c.bondUses ?? 0) > 0, 'Your bonded object has been used this bout.');
        need(bondSpells(c).some((k) => k.spell.id === a.spell && k.level === a.level), 'That spell isn\'t in your spellbook, is too high, or is from an opposition school.');
        const plan0 = planSpell(st, c, a.spell, a.target, a.point);
        need(plan0.ok, plan0.reason ?? 'Invalid target.');
        c.bondUses = 0;
        bondSlot = { spell: a.spell, level: a.level, used: false };
        c.slots.unshift(bondSlot); // first, so this cast takes it and not a prepared copy
        pushLog(st, { kind: 'system', actor: c.id, text: `${c.sb.name} draws ${SPELLS[a.spell].name} from their bonded object.`, mech: ['Arcane bond: once a bout, a spellbook spell without a prepared slot.'] });
      }
      need(!!findSlot(c, a.spell, a.level), c.known ? 'No spell slot of that level left.' : 'No prepared slot left for that spell.');
      const castTarget = a.target ?? (c.sb.caster?.classId === 'alchemist' ? c.id : undefined);
      const plan = planSpell(st, c, a.spell, castTarget, a.point);
      need(plan.ok, plan.reason ?? 'Invalid target.');
      if (spell.cast === 'full') useFull(); else useStandard();
      if (c.sb.caster?.classId === 'alchemist') {
        // Drinking an extract: provokes like a potion; no concentration (council: fine while grappled).
        if (!c.grapple) { const r = provoke(st, rng, c, c.pos, `drinking a ${spell.name.toLowerCase()} extract`, false); if (r.fell) break; }
      }
      castSpell(st, rng, c, a.spell, a.level, castTarget, a.point);
      if (bondSlot) c.slots = c.slots.filter((s) => s !== bondSlot);
      disabledCost();
      break;
    }

    case 'bomb': {
      const can = canBomb(st, c);
      need(can.ok, can.reason ?? "Can't throw a bomb.");
      const tgt = tgtOf(a.target);
      const ctx = attackContext(st, c, tgt, bombProfile(c), { touch: true });
      need(ctx.ok, ctx.reason ?? 'Illegal throw.');
      useStandard();
      throwBomb(st, rng, c, tgt, a.variant ?? 'fire');
      disabledCost();
      break;
    }

    case 'arcaneEnhance': {
      need(c.sheet?.classId === 'magus', 'Only a magus has an arcane pool.');
      need((c.arcanePool ?? 0) > 0, 'Your arcane pool is empty.');
      need(t.swift, 'No swift action left.');
      need(!c.effects.some((e) => e.id === 'arcane_enhance'), 'Your weapon is already enhanced.');
      t.swift = false;
      arcaneEnhance(st, c);
      break;
    }

    case 'spellRecall': {
      need(t.swift, 'No swift action left.');
      t.swift = false;
      spellRecall(st, c, a.spell, a.level);
      break;
    }

    case 'spellCombat': {
      const tgt = tgtOf(a.target);
      const p = profileOf(c, a.weapon);
      const ok = canSpellCombat(st, c, tgt, p, a.spell, a.level);
      need(ok.ok, ok.reason ?? "You can't use spell combat now.");
      need(t.standard && t.move && t.movedFt === 0 && !t.stepped && !t.limited, 'Spell combat takes a full-round action.');
      t.standard = false; t.move = false;
      c.wielded = p!.key;
      spellCombat(st, rng, c, tgt, p!, a.spell, a.level, a.spellTarget, a.point);
      disabledCost();
      break;
    }

    case 'flurry': {
      const tgt = tgtOf(a.target);
      const p = profileOf(c, a.weapon);
      const ok = canFlurry(c, tgt, p);
      need(ok.ok, ok.reason ?? "You can't flurry now.");
      need(t.standard && t.move && t.movedFt === 0 && !t.limited, 'Flurry of blows takes a full-round action (you may 5-ft step).');
      if (a.ki) need((c.ki ?? 0) > 0, 'No ki left.');
      t.standard = false; t.move = false;
      c.wielded = p!.key;
      flurryOfBlows(st, rng, c, tgt, p!, !!a.ki);
      disabledCost();
      break;
    }

    case 'channelSmite': {
      const info = channelInfo(c);
      need(!!info && c.sb.feats.includes('channel_smite'), 'Only a cleric with Channel Smite can do that.');
      need(c.channelLeft > 0, 'No channel energy uses left.');
      need(t.swift, 'No swift action left.');
      need(!c.effects.some((e) => e.id === 'channel_smite'), 'Channel Smite is already readied.');
      t.swift = false;
      c.channelLeft--;
      addEffectRaw(st, c, { id: 'channel_smite', name: 'Channel Smite (next melee attack)', source: c.sb.name, rounds: 1, total: 1, untilTurnOf: c.id, mods: [] });
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name}’s weapon darkens with ${info!.kind} energy…`, mech: [`Channel Smite (swift): the next melee attack, if it hits, adds ${info!.dice} ${info!.kind} energy, Will DC ${info!.dc} half. ${c.channelLeft} channel use${c.channelLeft === 1 ? '' : 's'} left.`] });
      break;
    }

    case 'stunningFist': {
      need((c.stunsLeft ?? 0) > 0, 'No Stunning Fist uses left.');
      need(!c.effects.some((e) => e.id === 'stunning_ready'), 'Stunning Fist is already declared.');
      readyStunningFist(st, c);
      break;
    }

    case 'huntersBond': {
      const tgt = tgtOf(a.target);
      need(c.sheet?.classId === 'ranger' && c.sheet.level >= 4, "Hunter's bond is a 4th-level ranger ability.");
      const fb = favoredBonus(c.sheet, creatureTypes(tgt.sheet, tgt.monster));
      need(fb > 0 && hostile(c, tgt), 'Mark a foe that is one of your favored enemies.');
      const allies = Object.values(st.combatants).filter((o) => o.id !== c.id && !hostile(c, o) && isConscious(o) && distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= 30);
      need(allies.length > 0, 'No ally within 30 ft to share it with.');
      useMove();
      const rounds = Math.max(1, c.sb.mod.wis);
      const bonus = Math.max(1, Math.floor(fb / 2));
      for (const o of allies) addEffectRaw(st, o, { id: `hunters_bond_${c.id}`, name: `Hunter's bond vs ${tgt.sb.name} (+${bonus})`, source: c.sb.name, rounds, total: rounds, mods: [], favoredShare: { target: tgt.id, bonus } });
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} points out ${tgt.sb.name}'s weak spots to the team.`, mech: [`Hunter's bond (move action): allies within 30 ft get +${bonus} attack and damage vs ${tgt.sb.name} for ${rounds} round${rounds === 1 ? '' : 's'}.`] });
      break;
    }

    case 'preciseDouble': {
      need(c.sheet?.classId === 'swashbuckler' && c.sheet.level >= 3, 'Precise strike is a 3rd-level swashbuckler deed.');
      need((c.panache ?? 0) >= 2, 'You need 2 panache (1 to spend, 1 to keep precise strike going).');
      need(t.swift, 'No swift action left.');
      need(!c.effects.some((e) => e.id === 'precise_double'), 'Already doubled.');
      t.swift = false;
      c.panache = (c.panache ?? 0) - 1;
      addEffectRaw(st, c, { id: 'precise_double', name: 'Precise strike ×2 (next hit)', source: c.sb.name, rounds: Infinity, total: 1, untilTurnOf: c.id, mods: [] });
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} picks the perfect target for the next thrust.`, mech: [`Precise strike (swift, 1 panache): double precise-strike damage on the next hit this turn. ${c.panache} panache left.`] });
      break;
    }

    case 'revelation': {
      need(a.id === 'ice_armor' && hasRevelation(c.sheet, 'ice_armor'), "You don't have that revelation.");
      need(!c.effects.some((e) => e.id === 'ice_armor'), 'Your ice armor is already up.');
      useStandard();
      conjureIceArmor(st, c);
      break;
    }

    case 'knockout': {
      need((c.knockoutsLeft ?? 0) > 0, 'No knockout left today.');
      need(!c.effects.some((e) => e.id === 'knockout_ready'), 'Knockout is already declared.');
      readyKnockout(st, c);
      break;
    }

    case 'martialFlex': {
      need((c.flexLeft ?? 0) > 0, 'No martial flexibility uses left.');
      need(FLEX_FEATS.includes(a.feat) && !!FEATS[a.feat], 'Pick a combat feat from the list.');
      need(!c.sb.feats.includes(a.feat), 'You already have that feat.');
      const sheet = c.sheet!;
      need(meetsPrereq(FEATS[a.feat], { abilities: c.sb.abilities, bab: c.sb.bab, feats: c.sb.feats, fighterLevel: 0, level: sheet.level, classId: sheet.classId }), "You don't meet that feat's prerequisites.");
      // A move action; from 6th, one feat takes only a swift action (ACG).
      const swift = sheet.level >= 6 && t.swift;
      if (swift) t.swift = false; else useMove();
      martialFlex(st, c, a.feat, FEATS[a.feat].name, swift);
      break;
    }

    case 'kiDodge': {
      need((c.ki ?? 0) > 0, 'No ki left.');
      need(t.swift, 'No swift action left.');
      need(!c.effects.some((e) => e.id === 'ki_dodge'), 'Already using ki for defense.');
      t.swift = false;
      kiDodge(st, c);
      break;
    }

    case 'mutagen': {
      need(hasMutagen(c.sheet), 'Only alchemists and mutagenic maulers brew mutagens.');
      need(!c.mutagenUsed, "You've already drunk today's mutagen.");
      useStandard();
      if (!c.grapple) { const r = provoke(st, rng, c, c.pos, 'drinking a mutagen', false); if (r.fell) { c.mutagenUsed = true; break; } }
      drinkMutagen(st, c);
      disabledCost();
      break;
    }

    case 'channel': {
      const info = channelInfo(c);
      need(!!info, 'Only clerics channel energy.');
      need(c.channelLeft > 0, 'No channel energy uses left.');
      useStandard();
      c.channelLeft--;
      channelEnergy(st, rng, c);
      disabledCost();
      break;
    }

    case 'domainPower': {
      const power = domainPowers(c).find((p) => p.id === a.power);
      need(!!power, 'You have no such domain power.');
      need((c.powerUses?.[a.power] ?? 0) > 0, 'No uses left today.');
      need(power!.kind !== 'adoration', 'Adoration is used automatically when a foe attacks you.');
      const tgt = tgtOf(a.target);
      if (power!.kind === 'copycat') { need(tgt.id === c.id, 'Copycat only makes a double of yourself.'); useMove(); }
      else {
        need(!hostile(c, tgt) && isConscious(tgt), 'Touch a conscious ally or yourself.');
        need(tgt.id === c.id || distanceFt(c.pos, c.sb.size, tgt.pos, tgt.sb.size) <= (c.sb.size === 'large' ? 10 : 5), 'You must touch the ally (adjacent).');
        useStandard();
      }
      c.powerUses![a.power] -= 1;
      useDomainPower(st, c, power!, tgt);
      disabledCost();
      break;
    }

    case 'grapple': {
      const tgt = tgtOf(a.target);
      need(!c.grapple, 'You are already in a grapple.');
      need(!tgt.grapple, 'Target is already grappling (multi-creature grapples arrive later).');
      need(isConscious(tgt), 'Target is down.');
      const reach = c.sb.size === 'large' ? 10 : 5;
      need(distanceFt(c.pos, c.sb.size, tgt.pos, tgt.sb.size) <= reach, 'Grapple needs the target within your natural reach.');
      need(sizeRank(tgt.sb.size) - sizeRank(c.sb.size) <= 1, 'Target is too large to grapple.');
      useStandard();
      let penalty = 0;
      if (!c.sb.feats.includes('improved_grapple')) {
        const r = provoke(st, rng, c, c.pos, 'attempting a grapple', false);
        if (r.fell) break;
        penalty = r.damage;
      }
      grappleCheck(st, rng, c, tgt, 'start', penalty);
      disabledCost();
      break;
    }

    case 'grappleAction': {
      need(c.grapple?.role === 'grappler', 'You are not the one holding the grapple.');
      const tgt = st.combatants[c.grapple!.with];
      if (a.mode === 'release') { endGrapple(st, c, `${c.sb.name} lets go of ${tgt.sb.name}.`); break; }
      useStandard();
      grappleCheck(st, rng, c, tgt, a.mode, 0);
      disabledCost();
      break;
    }

    case 'escape': {
      if (!c.grapple && fx(c, 'stuck')) {
        useStandard();
        escapeWeb(st, rng, c);
        break;
      }
      need(c.grapple?.role === 'target', 'You are not being grappled.');
      useStandard();
      const holder = st.combatants[c.grapple!.with];
      const { cmb, parts } = cmbFor(c, 'grapple');
      const { cmd } = cmdFor(holder, 'grapple');
      const roll = rng.die(20);
      const ok = roll === 20 || (roll !== 1 && roll + cmb >= cmd);
      pushLog(st, { kind: 'narration', actor: c.id, text: ok ? `${c.sb.name} twists free of ${holder.sb.name}'s grip!` : `${c.sb.name} strains against ${holder.sb.name}'s hold.`, mech: [`Escape grapple: d20${fmtB(cmb)} → (${roll}) = ${roll + cmb} vs CMD ${cmd} ${ok ? '✔' : '✘'}`, `  CMB: ${parts.map((x) => `${x.label} ${fmtB(x.value)}`).join(', ')}`], sfx: ok ? 'step' : 'miss' });
      if (ok) endGrapple(st, c);
      disabledCost();
      break;
    }

    case 'maneuver': {
      // Forum ruling: sunder/disarm (like trip) replace a melee attack; the rest are standard actions.
      useStandard();
      resolveManeuver(st, rng, c, a);
      disabledCost();
      break;
    }

    case 'rage': {
      if (a.on) {
        need(c.sheet?.classId === 'barbarian', 'Only barbarians rage.');
        need(!fx(c, 'raging'), 'Already raging.');
        need((c.rageLeft ?? 0) > 0, 'No rage left today.');
        need(!c.effects.some((e) => e.id === 'fatigued'), "You can't rage while fatigued.");
        startRage(st, c);
      } else {
        need(fx(c, 'raging'), 'You are not raging.');
        endRage(st, c);
      }
      break;
    }

    case 'perform': {
      const def = PERFORMANCES[a.id];
      need(!!def && hasPerformance(c.sheet), 'Only bards perform.');
      need((c.sheet?.level ?? 0) >= def.minLevel, `${def.name} needs bard level ${def.minLevel}.`);
      need((c.perfLeft ?? 0) > 0, 'No bardic performance left today.');
      need(performanceOf(c) !== a.id, `Already performing ${def.name}.`);
      need(a.id !== 'suggestion', 'Suggestion is used on a creature you are fascinating, not started as a performance.');
      let picks: string[] = [];
      if (a.id === 'fascinate') {
        const first = tgtOf(a.target ?? '');
        const why = fascinateBlock(st, c, first);
        need(!why, why ?? '');
        // More targets (1 per 3 levels after 1st): the nearest foes that can be fascinated.
        const more = Object.values(st.combatants).filter((o) => o.id !== first.id && !fascinateBlock(st, c, o)).sort((x, y) => distanceFt(c.pos, c.sb.size, x.pos, x.sb.size) - distanceFt(c.pos, c.sb.size, y.pos, y.sb.size));
        picks = [first.id, ...more.map((o) => o.id)].slice(0, fascinateTargets(c.sheet?.level ?? 1));
      }
      if (a.id === 'inspire_competence') {
        const ally = tgtOf(a.target ?? '');
        need(ally.id !== c.id, 'Inspire Competence never works on the bard himself.');
        need(!hostile(c, ally) && isConscious(ally), 'Pick a conscious ally.');
        need(distanceFt(c.pos, c.sb.size, ally.pos, ally.sb.size) <= def.range, 'The ally must be within 30 ft.');
        need((COMPETENCE_SKILLS as readonly string[]).includes(a.skill ?? ''), 'Pick Acrobatics, Bluff, Perception or Sense Motive (Stealth is not feasible).');
      }
      useStandard();
      if (performanceOf(c)) endPerformance(st, c, true);
      startPerformance(st, c, a.id, rng, { targets: picks, ally: a.id === 'inspire_competence' ? a.target : undefined, skill: a.skill });
      break;
    }
    case 'suggest': {
      const sug = SUGGESTIONS[a.suggestion];
      need(!!sug && hasPerformance(c.sheet) && (c.sheet?.level ?? 0) >= PERFORMANCES.suggestion.minLevel, 'Suggestion needs bard level 6.');
      need(performanceOf(c) === 'fascinate', 'You must be performing Fascinate.');
      const tgt = tgtOf(a.target);
      need(tgt.effects.some((e) => e.id === `fasc_${c.id}`), `${tgt.sb.name} is not fascinated by you.`);
      need(tgt.sb.mod.int > -4, `${tgt.sb.name} can't understand you (Intelligence 2 or less): language-dependent.`);
      useStandard();
      const dc = performanceDC(c.sheet?.level ?? 1, c.sb.mod.cha);
      const sv = rollSave(st, rng, tgt, 'will', dc, { spell: true, school: 'enchantment', language: true, performance: true });
      if (sv.ok) {
        pushLog(st, { kind: 'result', actor: tgt.id, text: `${tgt.sb.name} shakes their head at ${c.sb.name}'s suggestion.`, mech: [`Suggestion (${sug.name}), Will DC ${dc}: ${sv.line}`] });
      } else {
        addEffectRaw(st, tgt, { id: `sug_${c.id}`, name: `Suggestion: ${sug.name.toLowerCase()}`, source: c.sb.name, rounds: 600 * (c.sheet?.level ?? 1), total: 600 * (c.sheet?.level ?? 1), harmful: true, mods: [], flags: { noActions: true, wakeOnDamage: true, breaksOnThreat: true } });
        pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} murmurs a gentle suggestion to ${tgt.sb.name}: "${sug.name}." ${tgt.sb.name} lowers their guard.`, mech: [`Suggestion (${sug.name}), Will DC ${dc}: ${sv.line}`, sug.desc], sfx: 'shield' });
      }
      disabledCost();
      break;
    }
    case 'endPerformance': {
      need(!!performanceOf(c), 'You are not performing.');
      endPerformance(st, c);
      break;
    }
    case 'luck': {
      need(isArchaeologist(c.sheet), "Only archaeologists have Archaeologist's luck.");
      if (a.on) {
        need(!luckOn(c), 'Your luck is already running.');
        need((c.perfLeft ?? 0) > 0, "No Archaeologist's luck left today.");
        need(st.turn.swift, 'No swift action left.');
        st.turn.swift = false;
        startLuck(st, c);
      } else {
        need(luckOn(c), 'Your luck is not running.');
        endLuck(st, c);
      }
      break;
    }

    case 'crossEdge': {
      // Forum rule: crossing the death-ward cage voluntarily dispels your magic and deals 100 damage per round.
      need(cageSquares(arena).has(key(a.to)), 'That square is not the arena edge.');
      need(Math.max(Math.abs(a.to.x - c.pos.x), Math.abs(a.to.y - c.pos.y)) === 1, 'The edge must be next to you.');
      need(!fx(c, 'stuck') && !c.grapple && !has(c, 'prone'), "You can't move right now.");
      useMove();
      const magic = c.effects.filter((e) => e.spellLevel !== undefined || e.id === 'hero_bonus');
      c.effects = c.effects.filter((e) => !magic.includes(e));
      refreshStats(st, c);
      c.pos = a.to;
      pushLog(st, { kind: 'result', actor: c.id, text: `${c.sb.name} throws themselves into the death-ward cage! The wards flare white-hot.`, mech: [`Arena edge (forum rule): magic dispelled${magic.length ? ` (${magic.map((e) => e.name).join(', ')})` : ''}; 100 damage now and every round spent in the cage.`], sfx: 'down' });
      applyDamage(st, c, 100);
      break;
    }

    case 'hex': {
      const tgt = st.combatants[a.target];
      need(!!tgt, 'No such target.');
      const plan = planHex(st, c, a.hex, tgt);
      need(plan.ok, plan.ok ? '' : plan.reason);
      useStandard();
      useHex(st, rng, c, a.hex, tgt, a.option);
      disabledCost();
      break;
    }

    case 'flicker': {
      // Whimsy oracle, Flicker (Sp): swift action, invisible for 1 round per oracle level (ends when you attack).
      need(hasRevelation(c.sheet, 'flicker'), 'You don’t have that revelation.');
      need((c.revelationUses?.flicker ?? 0) > 0, 'Flicker is used up for today.');
      need(t.swift, 'No swift action left.');
      need(!fx(c, 'invisible'), 'You are already invisible.');
      t.swift = false;
      c.revelationUses!.flicker -= 1;
      const lvl = c.sheet!.level;
      addEffectRaw(st, c, { id: 'flicker', name: 'Invisible (Flicker)', source: c.sb.name, mods: [], flags: { invisible: true }, rounds: lvl, total: lvl });
      pushLog(st, { kind: 'narration', actor: c.id, sfx: 'shield', text: `${c.sb.name} flickers — and is gone.`,
        mech: [`Flicker (Whimsy revelation, Sp, swift action): invisible for ${lvl} round${lvl === 1 ? '' : 's'}; ends when ${c.sb.name} attacks. ${c.revelationUses!.flicker} use(s) left today.`] });
      pop(st, c, 'Vanished', 'status');
      break;
    }

    case 'schoolPower': {
      // Wizard arcane school power (Core pp. 79-82): standard action, 3 + Int uses a day. The Sp ones provoke like
      // casting; Protective Ward (Su) doesn't; Hand of the Apprentice is a thrown-weapon attack.
      const school = schoolOf(c.sheet);
      need(!!school, 'You have no arcane school.');
      need((c.schoolUses ?? 0) > 0, 'Your school power is used up for today.');
      const def = SCHOOLS[school!];
      const lvl = c.sheet!.level;
      if (def.power === 'protective_ward') {
        useStandard();
        c.schoolUses! -= 1;
        const rounds = Math.max(1, c.sb.mod.int), bonus = 1 + Math.floor(lvl / 5);
        const near = Object.values(st.combatants).filter((o) => !hostile(c, o) && isConscious(o) && (o.id === c.id || distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= 10));
        for (const o of near) {
          o.effects = o.effects.filter((e) => e.id !== 'protective_ward');
          addEffectRaw(st, o, { id: 'protective_ward', name: 'Protective Ward', source: c.sb.name, rounds, total: rounds, mods: [{ target: 'ac', value: bonus, type: 'deflection', source: 'Protective Ward' }] });
        }
        pushLog(st, { kind: 'narration', actor: c.id, sfx: 'shield', text: `A shimmering ward spreads from ${c.sb.name}${near.length > 1 ? `, covering ${near.filter((o) => o.id !== c.id).map((o) => o.sb.name).join(', ')}` : ''}.`,
          mech: [`Protective Ward (abjuration, Su): +${bonus} deflection to AC for ${rounds} round${rounds === 1 ? '' : 's'}, you and allies within 10 ft. ${c.schoolUses} use(s) left.`] });
        disabledCost();
        break;
      }
      const tgt = tgtOf(a.target ?? '');
      if (def.power === 'hand_of_the_apprentice') {
        const p = apprenticeProfile(c);
        need(!!p, 'Wield a melee weapon to send it flying.');
        need(hostile(c, tgt), 'Target a foe.');
        need(distanceFt(c.pos, c.sb.size, tgt.pos, tgt.sb.size) <= 30, 'Hand of the Apprentice reaches 30 ft.');
        const ctx = attackContext(st, c, tgt, p!);
        need(ctx.ok, ctx.reason ?? 'Illegal attack.');
        useStandard();
        c.schoolUses! -= 1;
        if (ctx.provokes) { const r = provoke(st, rng, c, c.pos, 'making a ranged attack while threatened', false); if (r.fell) break; }
        t.attackedRanged = true;
        const at = st.log.length;
        const res = rollAttack(st, rng, c, tgt, p!, {}, `Hand of the Apprentice (${p!.name})`);
        insertLog(st, at, { kind: 'narration', actor: c.id, text: `${c.sb.name}'s ${p!.name.toLowerCase()} leaps from their hand toward ${tgt.sb.name}${res.hit ? ` and strikes${res.crit ? ' — a critical hit!' : '!'}` : ' but misses'}, then flies back.`,
          mech: [...res.mech, `Hand of the Apprentice (universalist, Su): Int instead of Dex on the attack. ${c.schoolUses} use(s) left.`], sfx: res.crit ? 'crit' : res.hit ? 'hit' : 'miss' });
        disabledCost();
        break;
      }
      if (def.power === 'diviners_fortune') {
        // "For 1 round": until the start of the diviner's next turn (like the cleric's touch powers).
        need(!hostile(c, tgt) && isConscious(tgt), 'Touch a conscious ally or yourself.');
        need(tgt.id === c.id || distanceFt(c.pos, c.sb.size, tgt.pos, tgt.sb.size) <= (c.sb.size === 'large' ? 10 : 5), 'You must touch the ally (adjacent).');
        useStandard();
        c.schoolUses! -= 1;
        const r = provoke(st, rng, c, c.pos, 'using a spell-like ability', false);
        if (r.fell) break;
        const eff = SPELLS.school_diviners_fortune.effect;
        const mods = eff.kind === 'buff' && eff.mods ? eff.mods(lvl) : [];
        tgt.effects = tgt.effects.filter((e) => e.id !== 'diviners_fortune');
        addEffectRaw(st, tgt, { id: 'diviners_fortune', name: "Diviner's Fortune", source: c.sb.name, mods, rounds: Infinity, total: 1, untilTurnOf: c.id });
        pushLog(st, { kind: 'narration', actor: c.id, sfx: 'shield', text: tgt.id === c.id ? `${c.sb.name} glimpses the next moments before they happen.` : `${c.sb.name} touches ${tgt.sb.name}, whispering what is about to happen.`,
          mech: [`Diviner's Fortune (divination, Sp): +${mods[0]?.value ?? 1} insight on attacks, saves and skill checks until ${c.sb.name}'s next turn. ${c.schoolUses} use(s) left.`] });
        disabledCost();
        break;
      }
      const spellId = schoolPowerSpell(c, def.power, tgt);
      need(!!spellId, `${tgt.sb.name} has more Hit Dice than your wizard level: Dazing Touch has no effect.`);
      const plan = planSpell(st, c, spellId!, tgt.id);
      need(plan.ok, plan.reason ?? 'Illegal target.');
      useStandard();
      c.schoolUses! -= 1;
      const r = provoke(st, rng, c, c.pos, 'using a spell-like ability', false);
      if (r.fell) break;
      castSpell(st, rng, c, spellId!, 1, tgt.id, undefined, undefined, { name: `${SPELLS[spellId!].name} (${def.name.toLowerCase()} school)`, cl: lvl, sla: true });
      pushLog(st, { kind: 'system', actor: c.id, text: `${c.schoolUses} ${SPELLS[spellId!].name} use(s) left today.` });
      disabledCost();
      break;
    }

    case 'moonbeam': {
      // Lunar oracle, Moonbeam (Su): standard action, no AoO (supernatural), DC 10 + ½ oracle level + Cha (spellDC with
      // "spell level" ½ oracle level, since the oracle's casting stat is Cha).
      need(hasRevelation(c.sheet, 'moonbeam'), 'You don’t have that revelation.');
      need((c.revelationUses?.moonbeam ?? 0) > 0, 'That revelation is used up for today.');
      useStandard();
      c.revelationUses!.moonbeam -= 1;
      const lvl = c.sheet!.level;
      castSpell(st, rng, c, 'moonbeam', Math.floor(lvl / 2), a.target, undefined, undefined, { name: 'Moonbeam (revelation)', cl: lvl, sla: true });
      disabledCost();
      break;
    }

    case 'sla': {
      // Racial spell-like ability: standard action, provokes like casting (no concentration in this simplification).
      need((c.sla?.[a.spell] ?? 0) > 0, 'That ability is used up for today.');
      useStandard();
      c.sla![a.spell] -= 1;
      const r = provoke(st, rng, c, c.pos, `using a spell-like ability`, false);
      if (r.fell) break;
      castSpell(st, rng, c, a.spell, 0, c.id, undefined, undefined, { name: `${SPELLS[a.spell].name} (spell-like ability)`, cl: c.sb.hd, sla: true });
      disabledCost();
      break;
    }

    case 'heroPoint': {
      // PF1 Advanced Player's Guide hero points (optional rule; a campaign beginner aid, not a forum rule).
      need((c.heroPoints ?? 0) > 0, 'No hero points left.');
      if (a.use === 'bonus') {
        need(!c.effects.some((e) => e.id === 'hero_bonus'), 'Your hero bonus is already waiting for your next roll.');
        c.heroPoints! -= 1;
        addEffectRaw(st, c, { id: 'hero_bonus', name: 'Hero point (+8)', source: 'hero point', rounds: Infinity, total: Infinity,
          mods: ['attack', 'cmb', 'fort', 'ref', 'will'].map((target) => ({ target: target as 'attack', value: 8, type: 'untyped' as const, source: 'hero point' })),
          flags: { dischargeOnAttack: true, dischargeOnSave: true } });
        pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} digs deep — a heroic effort!`, mech: [`Hero point: +8 on your next attack roll or saving throw. (${c.heroPoints} left)`], sfx: 'crowd' });
      } else {
        need(!t.standard, 'You still have your standard action — use it first.');
        c.heroPoints! -= 1;
        t.standard = true;
        pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} finds a burst of energy!`, mech: [`Hero point: an extra standard action this turn. (${c.heroPoints} left)`], sfx: 'crowd' });
      }
      break;
    }

    case 'shakeOff': {
      const e = c.effects.find((x) => x.id === a.effect && x.flags?.removableByMove);
      need(!!e, 'Nothing to shake off.');
      useMove();
      removeEffect(st, c, e!);
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} shakes off the ${e!.name.toLowerCase()}.`, mech: ['Remove a dirty trick (move action).'] });
      break;
    }

    case 'pickUp': {
      const here = droppedNearby(c).find((x) => x.kind === a.kind && x.index === a.index);
      need(!!here && !!c.sheet, 'Nothing to pick up there.');
      useMove();
      const r = provoke(st, rng, c, c.pos, `picking up a ${here!.name.toLowerCase()}`, false);
      if (r.fell) break;
      if (a.kind === 'shield') c.sheet!.shield!.dropped = undefined;
      else c.sheet!.weapons[a.index].dropped = undefined;
      refreshStats(st, c);
      if (a.kind === 'weapon') c.wielded = `w${a.index}`;
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} snatches up their ${here!.name.toLowerCase()}.`, mech: ['Pick up an item (move action, provokes).'] });
      break;
    }

    case 'feint': {
      const tgt = tgtOf(a.target);
      const p = aooProfile(c);
      need(!!p && profileOf(c, c.wielded)?.kind === 'melee', 'Feinting needs a melee weapon in hand.');
      need(hostile(c, tgt) && isConscious(tgt), 'Feint a conscious foe.');
      need(inReach(c.pos, c.sb.size, tgt.pos, tgt.sb.size, p!.reach, p!.reachOnly), 'The foe must be within your reach.');
      const improved = c.sb.feats.includes('improved_feint');
      if (improved) useMove(); else useStandard();
      const f = feintOdds(c, tgt);
      const r = rng.die(20), total = r + c.sb.skills.bluff + f.penalty;
      const ok = total >= f.dc;
      if (ok) tgt.feint = { by: c.id, untilRound: st.round + 1 };
      pushLog(st, {
        kind: 'narration', actor: c.id, sfx: ok ? 'swing' : 'miss',
        text: ok ? `${c.sb.name} feints — ${tgt.sb.name} bites on the false opening!` : `${c.sb.name} feints, but ${tgt.sb.name} isn't fooled.`,
        mech: [`Feint (${improved ? 'move action, Improved Feint' : 'standard action'}): Bluff d20${fmtB(c.sb.skills.bluff)}${f.penalty ? fmtB(f.penalty) : ''} → (${r}) = ${total} vs DC ${f.dc} (${f.why}) ${ok ? '✔ denied Dex vs your next melee attack' : '✘'}`],
      });
      disabledCost();
      break;
    }

    case 'hide': {
      need(!fx(c, 'hidden'), 'You are already hidden.');
      need(!t.hideTried, 'You already tried to hide this turn.');
      const can = canHide(st, c);
      need(can.ok, can.reason ?? "You can't hide here.");
      // Stealth is part of movement; standing still it takes a move action. Sniping (after a ranged attack): −20.
      if (t.movedFt === 0 && !t.stepped) useMove();
      t.hideTried = true;
      tryHide(st, rng, c, !!t.attackedRanged);
      break;
    }

    case 'search': {
      useMove();
      search(st, rng, c);
      break;
    }

    case 'useItem': {
      const it = CONSUMABLES[a.item];
      need(!!it && (c.items ?? []).includes(a.item), "You don't have that item.");
      if (it!.kind === 'scroll' || it!.kind === 'wand') {
        const sc = it!;
        const read = spellItemRoute(c, sc);
        need(read.ok, read.reason ?? `You can't use that ${sc.kind}.`);
        const spell = SPELLS[sc.spell];
        need(!fx(c, 'raging'), `You can't use a ${sc.kind} while raging.`);
        const target = a.target ?? (spell.who === 'enemy' ? undefined : c.id);
        const plan = planSpell(st, c, sc.spell, target, a.point);
        need(plan.ok, plan.reason ?? 'Invalid target.');
        if (spell.cast === 'full') useFull(); else useStandard();
        if (sc.kind === 'wand') useWand(st, rng, c, sc, target, a.point); else readScroll(st, rng, c, sc, target, a.point);
        disabledCost();
        break;
      }
      useStandard();
      c.items = removeOne(c.items ?? [], a.item);
      if (it!.kind === 'potion') {
        const r = provoke(st, rng, c, c.pos, `drinking a ${it!.name.toLowerCase()}`, false);
        if (r.fell) break;
        const seq = st.cueSeq;
        castSpell(st, rng, c, it!.spell, 0, c.id, undefined, undefined, { name: it!.name, cl: it!.cl });
        if (st.cueSeq !== seq) tagCue(st, c, { kind: 'item', item: a.item });
      } else if (it!.kind === 'smoke') {
        const sq = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }].map((d) => ({ x: (a.point ?? c.pos).x + d.x, y: (a.point ?? c.pos).y + d.y }))
          .filter((p) => terrainAt(arena, p) !== 'wall');
        need(distanceFt(c.pos, c.sb.size, a.point ?? c.pos, 'medium') <= 10, 'Light it within 10 ft of you.');
        cue(st, c, 'item', undefined, { item: a.item, point: a.point ?? c.pos, squares: sq });
        pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} cracks a smokestick — thick grey smoke billows up.`, mech: ['Smokestick: 10-ft cube of smoke (concealment) for 10 rounds.'], sfx: 'step' });
        createZone(st, rng, c, { id: 'smokestick', name: 'Smoke' }, 'fog', sq, 10, 0, 1, 0);
      } else {
        const tgt = tgtOf(a.target ?? '');
        const p = thrownProfile(c, it!);
        const ctx = attackContext(st, c, tgt, p, { touch: true });
        need(ctx.ok, ctx.reason ?? 'Illegal throw.');
        if (ctx.provokes) { const r = provoke(st, rng, c, c.pos, 'throwing while threatened', false); if (r.fell) break; }
        t.attackedRanged = true;
        const at = st.log.length;
        const res = attackRoll(st, rng, c, tgt, p, { touch: true }, `${it!.name} (ranged touch)`);
        tagCue(st, c, { item: a.item });
        const mech = [...res.mech];
        let text = `${c.sb.name} hurls a ${it!.name.toLowerCase()} at ${tgt.sb.name}`;
        if (!res.hit) { insertLog(st, at, { kind: 'narration', actor: c.id, text: `${text} — it splatters harmlessly.`, mech, sfx: 'miss' }); break; }
        if (it!.effect === 'fire') {
          const d = rollDice(parseDice('1d6'), rng);
          // Throw Anything (alchemist 1st): + Int modifier to splash weapon damage.
          const ta = c.sheet?.classId === 'alchemist' ? Math.max(0, c.sb.mod.int) : 0;
          mech.push(`  ↳ fire damage: ${d.text}${ta ? ` +${ta} (Throw Anything) = ${d.total + ta}` : ''}`);
          insertLog(st, at, { kind: 'narration', actor: c.id, text: `${text} — it bursts into flame! (${d.total + ta})`, mech, sfx: 'hit' });
          addEffectRaw(st, tgt, { id: 'alchemists_fire', name: "Alchemist's fire", source: c.sb.name, mods: [], rounds: 1, total: 1, dot: { dice: '1d6', energy: 'fire' }, harmful: true });
          applyDamage(st, tgt, d.total + ta, c, { energy: 'fire' });
        } else {
          const rounds = rng.die(4) + rng.die(4);
          const s = rollSave(st, rng, tgt, 'ref', 15);
          mech.push(`  ↳ entangled ${rounds} rounds`, `  ${s.line}${s.ok ? '' : ' — glued to the floor'}`);
          insertLog(st, at, { kind: 'narration', actor: c.id, text: `${text} — sticky goo explodes over them!${s.ok ? '' : ' They\'re stuck to the sand!'}`, mech, sfx: 'hit' });
          addEffectRaw(st, tgt, { ...effCondition('entangled', rounds, it!.name) });
          if (!s.ok) addEffectRaw(st, tgt, { id: 'webbed', name: 'Glued to the floor', source: 'Tanglefoot bag', mods: [], rounds, total: rounds, harmful: true, flags: { stuck: true } });
        }
      }
      disabledCost();
      break;
    }

    case 'concede': {
      need(c.team === 'A' || c.team === 'B', 'Beasts do not concede.');
      st.over = { winner: c.team === 'A' ? 'B' : 'A', reason: `${c.sb.name} concedes. GG!` };
      pushLog(st, { kind: 'result', text: `${c.sb.name} raises a hand and yields. The crowd jeers — then cheers the victor.`, sfx: 'crowd' });
      break;
    }

    case 'ready': {
      need(!fx(c, 'raging') || a.what === 'attack', "You can't cast while raging.");
      if (a.what === 'attack') {
        const p = profileOf(c, c.wielded) ?? aooProfile(c);
        need(!!p, 'You need a weapon or natural attack in hand to ready an attack.');
        useStandard();
        c.readied = { kind: 'attack', weapon: p!.key, round: st.round };
        pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} readies ${p!.kind === 'melee' ? 'a blow' : 'a shot'}, waiting for a foe to come ${p!.kind === 'melee' ? 'within reach' : 'closer'}.`,
          mech: [`Ready (standard action): an attack with the ${p!.name.toLowerCase()} on the first foe who moves ${p!.kind === 'melee' ? 'within your reach' : `within ${p!.rangeInc} ft`}, before that foe's move goes on (forum council). Lasts until your next turn.`] });
      } else {
        const spell = SPELLS[a.spell];
        need(!!spell && spell.who === 'enemy' && !spell.area, 'Only a spell aimed at one foe can be readied.');
        need(spell.cast !== 'full', 'A full-round spell can\'t be readied.');
        need(c.sb.caster?.classId !== 'alchemist', 'Extracts are drunk, not readied.');
        need(!!findSlot(c, a.spell, a.level), 'No spell slot for that spell.');
        useStandard();
        c.readied = { kind: 'spell', spell: a.spell, level: a.level, round: st.round };
        pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} holds ${spell.name} ready, waiting for a foe to move.`,
          mech: [`Ready (standard action): ${spell.name} at the first foe who moves within its range, before that foe's move goes on (forum council). Lasts until your next turn.`] });
      }
      break;
    }

    case 'delay': {
      need(t.standard && t.move && t.swift && t.movedFt === 0 && !t.stepped, 'You can only delay before you do anything this turn.');
      const next = delayTarget(st);
      need(!!next && next.id === a.after, 'You can delay until after the next fighter in the order.');
      const i = st.order.indexOf(c.id), j = st.order.indexOf(a.after);
      need(j > i, 'You can only delay until later in this round.');
      st.order.splice(i, 1);
      st.order.splice(j, 0, c.id); // j already shifted down by one: lands right after `after`
      c.initiative = next!.initiative;
      c.delayedRound = st.round;
      pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} holds back, waiting for ${delayName(c, next!)} to move first.`, mech: [`Delay: acts after ${delayName(c, next!)} (initiative ${next!.initiative}) this round and from now on.`] });
      st.rng = rng.state;
      startTurn(st);
      checkVictory(st);
      return st;
    }

    case 'endTurn':
      endTurn(st, rng);
      st.rng = rng.state;
      return st;
  }
  st.rng = rng.state;
  revealExposed(st);
  checkGrapples(st);
  checkVictory(st);
  return st;
}

/** The bardic performance this creature is running, if any. */
export const performanceOf = (c: Combatant): PerformanceId | undefined => c.effects.find((e) => e.id === 'performance')?.flags?.performing ? (c.effects.find((e) => e.id === 'performance')!.source as PerformanceId) : undefined;

/** Starts a performance: the bard's own marker effect, then the aura on everyone in range. */
export function startPerformance(st: BattleState, c: Combatant, id: PerformanceId, rng: Rng, o: { targets?: string[]; ally?: string; skill?: string } = {}) {
  const def = PERFORMANCES[id];
  addEffectRaw(st, c, { id: 'performance', name: `Performing: ${def.name}`, source: id, mods: [], rounds: Infinity, total: Infinity, flags: { performing: true }, perf: { target: o.ally, skill: o.skill } });
  pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} strikes up a stirring song: ${def.name}!`, mech: [`Bardic performance (standard action): ${def.name}. ${c.perfLeft} round${c.perfLeft === 1 ? '' : 's'} left today (this round counts).`] });
  applyPerformance(st, c, rng);
  if (id === 'fascinate') fascinate(st, rng, c, o.targets ?? []);
}

/** Re-applies the running performance's effect (auras, Perform check, fascinate upkeep); called when it starts and at the start of each of the bard's turns. */
export function applyPerformance(st: BattleState, c: Combatant, rng: Rng) {
  const id = performanceOf(c);
  clearPerformanceAura(st, c);
  if (!id) return;
  const def = PERFORMANCES[id];
  const marker = c.effects.find((x) => x.id === 'performance')!;
  const lvl = c.sheet?.level ?? 1;
  if (id === 'countersong' || id === 'distraction') {
    // One Perform check per round (D5); everyone in 30 ft, foes included, may use it in place of a save (see songCheck in magic.ts).
    const r = rng.die(20), b = performBonus(lvl, c.sb.mod.cha);
    marker.perf = { ...marker.perf, check: r + b };
    pushLog(st, { kind: 'system', actor: c.id, text: `${c.sb.name}'s ${def.name}: Perform check ${r + b}.`, mech: [`${def.name}: Perform d20 (${r}) +${b} (level ${lvl} ranks, Cha, class skill +3) = ${r + b}. Creatures within ${def.range} ft may use it instead of a save against ${id === 'countersong' ? 'sonic and language-dependent' : 'pattern and figment'} effects if it is higher.`] });
    songRetry(st, rng, c, id);
    return;
  }
  if (id === 'inspire_competence') {
    const ally = st.combatants[marker.perf?.target ?? ''], skill = marker.perf?.skill;
    if (!ally || !skill || ally.id === c.id || isDead(ally) || !isConscious(ally) || distanceFt(c.pos, c.sb.size, ally.pos, ally.sb.size) > def.range) return;
    const n = inspireCompetenceBonus(lvl), src = `Inspire Competence (${c.sb.name})`;
    addEffectRaw(st, ally, { id: `perf_${c.id}`, name: `Inspire Competence +${n} (${skill})`, source: c.sb.name, rounds: Infinity, total: Infinity, mods: [{ target: `skill:${skill}` as Modifier['target'], value: n, type: 'competence', source: src }] });
    return;
  }
  if (id === 'fascinate') {
    // Upkeep: a fascinated creature the bard can no longer reach, or who can no longer see the bard, is freed.
    for (const o of Object.values(st.combatants)) {
      const e = o.effects.find((x) => x.id === `fasc_${c.id}`);
      if (!e) continue;
      if (isDead(o) || !isConscious(o) || distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) > def.range || fx(o, 'blind') || !hasLineOfSight(arenaOf(st), bodyOf(c), bodyOf(o))) {
        removeEffect(st, o, e);
        pushLog(st, { kind: 'system', actor: o.id, text: `${o.sb.name} is no longer fascinated.` });
      }
    }
    return;
  }
  if (id !== 'inspire_courage') return;
  const n = inspireCourageBonus(lvl);
  for (const o of Object.values(st.combatants)) {
    if (o.team !== c.team || isDead(o) || !isConscious(o)) continue;
    if (o.id !== c.id && distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) > def.range) continue;
    const src = `Inspire Courage (${c.sb.name})`;
    addEffectRaw(st, o, { id: `perf_${c.id}`, name: `Inspire Courage +${n}`, source: c.sb.name, rounds: Infinity, total: Infinity,
      mods: [{ target: 'attack', value: n, type: 'competence', source: src }, { target: 'damage', value: n, type: 'competence', source: src }],
      saveBonusVs: { fear: true, charm: true, value: n, source: src } });
  }
}
function clearPerformanceAura(st: BattleState, c: Combatant) {
  for (const o of Object.values(st.combatants)) {
    const e = o.effects.find((x) => x.id === `perf_${c.id}`);
    if (e) removeEffect(st, o, e);
  }
}
export function endPerformance(st: BattleState, c: Combatant, quiet = false) {
  const e = c.effects.find((x) => x.id === 'performance');
  clearPerformanceAura(st, c);
  // Fascination lasts only while the performance does (a Suggestion already given stays).
  for (const o of Object.values(st.combatants)) { const f = o.effects.find((x) => x.id === `fasc_${c.id}`); if (f) removeEffect(st, o, f); }
  if (!e) return;
  removeEffect(st, c, e);
  if (!quiet) pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name}'s performance ends.`, mech: [`${c.perfLeft ?? 0} round${c.perfLeft === 1 ? '' : 's'} of bardic performance left today.`] });
}

/** Archaeologist's luck is running (it counts as a bardic performance: rounds per day, ends when the bard can't act). */
export const luckOn = (c: Combatant) => c.effects.some((e) => e.id === 'arch_luck');
export function startLuck(st: BattleState, c: Combatant) {
  const n = luckBonus(c.sheet!);
  const src = "Archaeologist's luck";
  const m = (target: Modifier['target']): Modifier => ({ target, value: n, type: 'luck', source: src });
  const mods: Modifier[] = [m('attack'), m('damage'), m('fort'), m('ref'), m('will'),
    m('skill:acrobatics'), m('skill:bluff'), m('skill:perception'), m('skill:senseMotive'), m('skill:stealth'), m('skill:useMagicDevice')];
  addEffectRaw(st, c, { id: 'arch_luck', name: `Archaeologist's luck +${n}`, source: c.sb.name, mods, rounds: Infinity, total: Infinity, flags: { performing: true } });
  pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} grins: fortune favours the bold.`, mech: [`Archaeologist's luck (swift action): +${n} luck on attack rolls, saves, skill checks and weapon damage. ${c.perfLeft} round${c.perfLeft === 1 ? '' : 's'} left today (this round counts).`] });
}
export function endLuck(st: BattleState, c: Combatant, quiet = false) {
  const e = c.effects.find((x) => x.id === 'arch_luck');
  if (!e) return;
  removeEffect(st, c, e);
  if (!quiet) pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name}'s luck runs out.`, mech: [`${c.perfLeft ?? 0} round${c.perfLeft === 1 ? '' : 's'} of Archaeologist's luck left today.`] });
}

/** Countersong / Distraction: a creature within 30 ft that is under a lasting sonic or language-dependent (pattern or figment) effect gets a new save each round, using the Perform check. */
function songRetry(st: BattleState, rng: Rng, c: Combatant, id: 'countersong' | 'distraction') {
  const match = (e: ActiveEffect) => !!e.flags?.songSave && !!e.flags.saveVs && (id === 'countersong' ? (e.flags.saveVs.sonic || e.flags.saveVs.language) : (e.flags.saveVs.pattern || e.flags.saveVs.figment));
  for (const o of Object.values(st.combatants)) {
    if (isDead(o) || (o.id !== c.id && distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) > PERFORMANCES[id].range)) continue;
    if (id === 'distraction' && fx(o, 'blind')) continue;
    for (const source of new Set(o.effects.filter(match).map((e) => e.source))) {
      const group = o.effects.filter((e) => match(e) && e.source === source), first = group[0];
      const sv = rollSave(st, rng, o, first.flags!.songSave!, first.flags!.saveDC!, first.flags!.saveVs);
      pushLog(st, { kind: 'result', actor: o.id, text: sv.ok ? `${o.sb.name} shakes off ${first.name.toLowerCase()} to the sound of ${c.sb.name}'s ${PERFORMANCES[id].name}!` : `${o.sb.name} cannot shake off ${first.name.toLowerCase()}.`, mech: [`${PERFORMANCES[id].name} gives a new save: ${sv.line}`] });
      if (sv.ok) for (const e of group) removeEffect(st, o, e);
    }
  }
}

/** Why `o` can't be fascinated by `c` right now (BARD_PLAN D3: not once it has been attacked, targeted by a hostile spell or has an enemy next to it this bout). */
export function fascinateBlock(st: BattleState, c: Combatant, o: Combatant): string | undefined {
  if (!hostile(c, o)) return 'Only foes can be fascinated.';
  if (isDead(o) || !isConscious(o)) return 'Not standing.';
  if (o.effects.some((e) => e.flags?.fascinated)) return 'Already fascinated.';
  if (o.sb.creatureType === 'undead') return 'Undead are immune to mind-affecting effects.';
  if (o.fascSaved?.includes(c.id)) return 'Resisted this bout already.';
  if (distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) > PERFORMANCES.fascinate.range) return 'Beyond 90 ft.';
  if (fx(o, 'blind')) return "Can't see you.";
  if (!hasLineOfSight(arenaOf(st), bodyOf(c), bodyOf(o))) return 'No line of sight.';
  if (o.engaged || Object.values(st.combatants).some((f) => f.id !== o.id && hostile(o, f) && !isDead(f) && isConscious(f) && distanceFt(o.pos, o.sb.size, f.pos, f.sb.size) <= 5)) return 'Too caught up in the fight (attacked, or a foe next to it).';
  return undefined;
}

/** The Will saves of a fresh Fascinate; failures stand and watch (no actions, -4 Perception) while the performance lasts. */
function fascinate(st: BattleState, rng: Rng, c: Combatant, ids: string[]) {
  const dc = performanceDC(c.sheet?.level ?? 1, c.sb.mod.cha);
  const lines: string[] = [], mech: string[] = [];
  for (const id of ids) {
    const o = st.combatants[id];
    if (!o) continue;
    const sv = rollSave(st, rng, o, 'will', dc, { school: 'enchantment', performance: true });
    mech.push(`  ${sv.line}`);
    if (sv.ok) { (o.fascSaved ??= []).push(c.id); lines.push(`${o.sb.name} looks away.`); continue; }
    addEffectRaw(st, o, { id: `fasc_${c.id}`, name: 'Fascinated', source: c.sb.name, rounds: Infinity, total: Infinity, harmful: true,
      mods: [{ target: 'skill:perception', value: -4, type: 'untyped', source: 'Fascinated' }], flags: { noActions: true, fascinated: true, wakeOnDamage: true, breaksOnThreat: true } });
    lines.push(`${o.sb.name} stands entranced!`);
  }
  pushLog(st, { kind: 'result', actor: c.id, text: lines.join(' ') || 'Nobody is close enough to be fascinated.', mech: [`Fascinate, Will DC ${dc} (up to ${fascinateTargets(c.sheet?.level ?? 1)} target${fascinateTargets(c.sheet?.level ?? 1) === 1 ? '' : 's'}):`, ...mech], sfx: 'shield' });
}

/** A hostile act against `tgt` (an attack, or a hostile spell cast at it): it is now in the fight, and fascination or a suggestion ends. */
export function hostileAct(st: BattleState, tgt: Combatant) {
  tgt.engaged = true;
  for (const e of tgt.effects.filter((x) => x.flags?.breaksOnThreat)) {
    removeEffect(st, tgt, e);
    pushLog(st, { kind: 'system', actor: tgt.id, text: `${e.name} ends on ${tgt.sb.name}: they are under threat!` });
  }
}

/** Barbarian rage (PF1 Core): +4 morale Str and Con, +2 morale Will, −2 AC; no spells or concentration. Rage powers apply. */
export function startRage(st: BattleState, c: Combatant) {
  const lvl = c.sheet?.level ?? 1;
  const powers = ragePowersAt(lvl);
  const m = (target: Modifier['target'], value: number, type: Modifier['type'], source: string): Modifier => ({ target, value, type, source });
  const mods: Modifier[] = [m('ability:str', 4, 'morale', 'Rage'), m('ability:con', 4, 'morale', 'Rage'), m('will', 2, 'morale', 'Rage'), m('ac', -2, 'untyped', 'Rage')];
  if (powers.includes('superstition')) { const b = 2 + Math.floor(lvl / 4); mods.push(m('fort', b, 'morale', 'Superstition'), m('ref', b, 'morale', 'Superstition'), m('will', b, 'morale', 'Superstition')); }
  if (powers.includes('guarded_stance')) mods.push(m('ac', 1 + Math.floor(lvl / 6), 'dodge', 'Guarded Stance'));
  addEffectRaw(st, c, { id: 'rage', name: 'Raging', source: 'rage', mods, rounds: Infinity, total: Infinity, flags: { raging: true, knockback: powers.includes('knockback') } });
  c.rageRun = 0;
  pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} roars and flies into a rage!`, mech: [`Rage (free action): +4 Str, +4 Con, +2 Will, −2 AC; no spellcasting. ${c.rageLeft} round${c.rageLeft === 1 ? '' : 's'} left today.${powers.length ? ` Rage powers: ${powers.join(', ').replace(/_/g, ' ')}.` : ''}`], sfx: 'roar' });
}
export function endRage(st: BattleState, c: Combatant) {
  const e = c.effects.find((x) => x.id === 'rage');
  if (!e) return;
  removeEffect(st, c, e);
  const rounds = Math.max(1, 2 * (c.rageRun ?? 1));
  addEffectRaw(st, c, { id: 'fatigued', name: 'Fatigued', source: 'end of rage', rounds, total: rounds, harmful: false,
    mods: [{ target: 'ability:str', value: -2, type: 'untyped', source: 'fatigued' }, { target: 'ability:dex', value: -2, type: 'untyped', source: 'fatigued' }], flags: { noCharge: true } });
  pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name}'s rage fades, leaving them gasping.`, mech: [`Rage ends: fatigued for ${rounds} rounds (−2 Str, −2 Dex, can't charge). The lost Con also lowers HP.`] });
}

/** Feint DC: 10 + the higher of BAB + Wis or Sense Motive; −4 vs non-humanoids, −8 vs animals (Int < 3). */
export function feintOdds(c: Combatant, tgt: Combatant) {
  const viaBab = tgt.sb.bab + tgt.sb.mod.wis, viaSm = tgt.sb.skills.senseMotive;
  const dc = 10 + Math.max(viaBab, viaSm);
  const penalty = tgt.sb.abilities.int < 3 ? -8 : !['humanoid', 'outsider', 'fey'].includes(tgt.sb.creatureType) ? -4 : 0; // humanoid-shaped outsiders and fey aren't "nonhumanoid"
  const chance = Math.min(1, Math.max(0.05, (21 - (dc - c.sb.skills.bluff - penalty)) / 20));
  return { dc, penalty, chance, why: viaSm > viaBab ? `10 + Sense Motive ${fmtB(viaSm)}` : `10 + BAB + Wis ${fmtB(viaBab)}` };
}

/** Thrown splash weapons: ranged touch, 10-ft increments, Dex to hit. */
export function thrownProfile(c: Combatant, it: { name: string; rangeInc?: number }): AttackProfile {
  return {
    key: 'thrown', name: it.name, weaponId: 'thrown', bonus: c.sb.touch.ranged, dmg: parseDice('0'), critRange: 21, critMult: 1,
    kind: 'thrown', reach: 0, reachOnly: false, rangeInc: it.rangeInc ?? 10, twoHanded: false, light: true, trip: false, crossbow: true, paDamagePerStep: 0,
  };
}

function fullAttack(st: BattleState, rng: Rng, c: Combatant, tgt: Combatant, p: AttackProfile, charge: boolean, twf = false, swaps: { at: number; maneuver: AttackManeuver }[] = []) {
  const mech: string[] = [];
  let anyHit = false, anyCrit = false, total = 0;
  const seq: { prof: AttackProfile; offset: number; rapid?: boolean; twf?: number }[] = [];
  if (p.natural) {
    for (const n of c.sb.naturals) seq.push({ prof: n, offset: 0 });
  } else {
    const rapid = p.kind === 'ranged' && c.sb.flags.rapidShot;
    const pen = twf ? twfPenalties(c) : null;
    for (const off of iterativeOffsets(c.sb.bab)) seq.push({ prof: p, offset: off, rapid, twf: pen?.[0] });
    if (rapid) seq.splice(1, 0, { prof: p, offset: 0, rapid });
    if (fx(c, 'haste')) seq.splice(1, 0, { prof: p, offset: 0, rapid, twf: pen?.[0] });
    if (pen && c.sb.offHand) {
      // Off-hand attacks: one, plus a second at −5 with Improved Two-Weapon Fighting.
      seq.push({ prof: c.sb.offHand, offset: 0, twf: pen[1] });
      if (c.sb.feats.includes('improved_two_weapon_fighting')) seq.push({ prof: c.sb.offHand, offset: -5, twf: pen[1] });
    }
    if (p.kind !== 'melee') {
      const prov = threateners(st, c, c.pos, false).length > 0;
      if (prov) {
        const r = provoke(st, rng, c, c.pos, 'shooting while threatened', false);
        if (r.fell) return;
      }
    }
  }
  const at = st.log.length;
  let swapped = 0, unarmedNow = false;
  seq.forEach((s, i) => {
    if (!isConscious(c) || !isConscious(tgt) || unarmedNow) return;
    const swap = swaps.find((m) => m.at === i);
    if (swap && s.prof.kind === 'melee' && !s.twf) {
      try {
        if (swap.maneuver === 'trip') { tripCheck(c, tgt); tripAttempt(st, rng, c, tgt, s.offset); }
        else resolveManeuver(st, rng, c, { type: 'maneuver', maneuver: swap.maneuver, target: tgt.id, iter: s.offset });
        swapped++;
        mech.push(`#${i + 1}: ${swap.maneuver} in place of the attack (see below)`);
        // A failed disarm can cost you your own weapon: the rest of the attacks need it in hand.
        if (!s.prof.natural && c.wielded !== s.prof.key) { unarmedNow = true; mech.push('  No weapon in hand: the remaining attacks are lost.'); }
        return;
      } catch (e) {
        if (!(e instanceof IllegalAction)) throw e;
        mech.push(`#${i + 1}: no ${swap.maneuver} (${e.message.replace(/\.$/, '')}), a normal attack instead`);
      }
    }
    const res = rollAttack(st, rng, c, tgt, s.prof, { offset: s.offset, charge, rapid: s.rapid, ignoreRange: false, twf: s.twf }, `${charge ? 'Pounce ' : ''}#${i + 1} ${s.prof.name}`);
    mech.push(...res.mech);
    anyHit ||= res.hit; anyCrit ||= res.crit; total += res.damage;
    // Grab (universal monster rule): a bite hit allows a free grapple attempt, no AoO.
    if (res.hit && s.prof.weaponId === 'bite' && c.monster?.flags?.grab && !c.grapple && !tgt.grapple && isConscious(tgt)) {
      grappleCheck(st, rng, c, tgt, 'start', 0);
    }
  });
  insertLog(st, at, {
    kind: 'narration', actor: c.id, text: narr.fullAttack(c.sb.name, tgt.sb.name, seq.length, anyHit, total, st.log.length),
    mech: [`${charge ? 'Pounce — full attack on the charge' : 'Full attack'} (${seq.length} attack${seq.length > 1 ? 's' : ''}${swapped ? `, ${swapped} as a maneuver` : ''})`, ...mech],
    sfx: anyCrit ? 'crit' : anyHit ? 'hit' : 'miss',
  });
}

const sizeRank = (s: StatBlock['size']) => ({ tiny: -1, small: 0, medium: 1, large: 2 })[s];

/** Maneuvers that may replace a melee attack (PF1 Core; forum council: sunder, trip and disarm only). */
export type AttackManeuver = 'trip' | 'disarm' | 'sunder';
export const ATTACK_MANEUVERS: AttackManeuver[] = ['trip', 'disarm', 'sunder'];

/** Throws IllegalAction when `c` cannot try to trip `tgt` now. */
export function tripCheck(c: Combatant, tgt: Combatant) {
  const need = (ok: boolean, msg: string) => { if (!ok) throw new IllegalAction(msg); };
  const p = aooProfile(c);
  need(!!p, 'You need a melee weapon or natural attack to trip.');
  need(inReach(c.pos, c.sb.size, tgt.pos, tgt.sb.size, p!.reach, p!.reachOnly), 'Target out of reach.');
  need(!has(tgt, 'prone') && isConscious(tgt), 'Target is already down.');
  need(sizeRank(tgt.sb.size) - sizeRank(c.sb.size) <= 1, 'Target is too large to trip.');
}
/** Rolls a trip (provoking first unless Improved Trip). `iter` is the iterative-attack penalty when it replaces a
 *  later attack of a full attack (the maneuver uses that attack's BAB). Returns whether the foe fell. */
export function tripAttempt(st: BattleState, rng: Rng, c: Combatant, tgt: Combatant, iter = 0, lead?: string): boolean {
  if (!c.sb.flags.improvedTrip) {
    const r = provoke(st, rng, c, c.pos, 'attempting a trip', false);
    if (r.fell) return false;
  }
  const { cmb: base, parts } = cmbFor(c, 'trip');
  if (iter) parts.push({ label: 'iterative attack', value: iter });
  const cmb = base + iter;
  const { cmd } = cmdFor(tgt, 'trip');
  const roll = rng.die(20);
  const total = roll + cmb;
  const success = roll === 20 || (roll !== 1 && total >= cmd);
  const mech = [...(lead ? [lead] : []), `Trip: d20${fmtB(cmb)} → (${roll}) = ${total} vs CMD ${cmd} ${success ? '✔' : '✘'}`, `  CMB: ${parts.map((x) => `${x.label} ${fmtB(x.value)}`).join(', ')}`];
  if (success) addCond(tgt, 'prone');
  else if (cmd - total >= 10) { addCond(c, 'prone'); mech.push('  Failed by 10 or more: you fall prone.'); }
  pushLog(st, { kind: 'narration', actor: c.id, text: narr.trip(c.sb.name, tgt.sb.name, success, st.log.length), mech, sfx: success ? 'trip' : 'miss' });
  return success;
}

const RACES_STABILITY = new Set(['dwarf']);

type AnyManeuver = 'trip' | 'grapple' | ManeuverId;
const improvedFeat = (m: AnyManeuver) => (m === 'trip' || m === 'grapple' ? undefined : MANEUVERS[m].feat);

export function cmbFor(c: Combatant, maneuver: AnyManeuver) {
  const parts: Part[] = [{ label: 'CMB', value: c.sb.cmb }];
  if (maneuver === 'trip' && c.sb.flags.improvedTrip) parts.push({ label: 'Improved Trip', value: 2 });
  const imp = improvedFeat(maneuver);
  if (imp && c.sb.feats.includes(imp)) parts.push({ label: `Improved ${MANEUVERS[maneuver as ManeuverId].name}`, value: 2 });
  if (maneuver === 'grapple') {
    if (c.sb.feats.includes('improved_grapple')) parts.push({ label: 'Improved Grapple', value: 2 });
    if (c.monster?.flags?.grab) parts.push({ label: 'grab', value: 4 });
    if (c.effects.some((e) => e.id === 'grappled' || e.id === 'pinned')) parts.push({ label: 'grappled penalty does not apply to grapple checks', value: 2 });
    const w = profileOf(c, c.wielded);
    if (c.sheet && w && !w.natural && w.weaponId !== 'unarmed') parts.push({ label: 'no two free hands', value: -4 });
  }
  if (has(c, 'prone')) parts.push({ label: 'prone', value: -4 });
  if (c.toggles.fightingDefensively) parts.push({ label: 'fighting defensively', value: -4 });
  if (maneuverTrained(c, maneuver)) parts.push({ label: 'maneuver training', value: 1 });
  return { cmb: parts.reduce((s, x) => s + x.value, 0), parts };
}
export function cmdFor(t: Combatant, maneuver: AnyManeuver) {
  const denied = isHelpless(t) || fx(t, 'deniedDex');
  const dex = isHelpless(t) ? 0 : denied ? Math.min(0, t.sb.mod.dex) : t.sb.mod.dex;
  let cmd = t.sb.cmdBase + dex + (denied ? 0 : t.sb.ac.dodge);
  if (maneuver === 'trip') cmd += t.sb.cmdTripBonus;
  if (maneuver === 'bullRush' && t.sheet && RACES_STABILITY.has(t.sheet.raceId)) cmd += 4; // dwarf stability
  const imp = improvedFeat(maneuver);
  if (imp && t.sb.feats.includes(imp)) cmd += 2; // Improved X: +2 CMD against it
  if (maneuver === 'grapple' && t.sb.feats.includes('improved_grapple')) cmd += 2;
  if (has(t, 'totalDefense')) cmd += 4;
  if (has(t, 'fightingDefensively')) cmd += 2;
  if (maneuverTrained(t, maneuver)) cmd += 1;
  // Fluid Nature (oracle, Waves): +4 CMD against bull rush, drag, grapple, reposition and trip.
  if (['bullRush', 'drag', 'grapple', 'reposition', 'trip'].includes(maneuver) && hasRevelation(t.sheet, 'fluid_nature')) cmd += 4;
  return { cmd };
}
/** Brawler maneuver training (3rd): +1 CMB and CMD with the chosen maneuver. */
const maneuverTrained = (c: Combatant, m: string) => c.sheet?.classId === 'brawler' && c.sheet.level >= 3 && (c.sheet.maneuverTraining ?? 'grapple') === m;

// ---------------- grappling ----------------

const grappledFx = (): ActiveEffect => ({
  id: 'grappled', name: 'Grappled', source: 'grapple', rounds: Infinity, total: Infinity, harmful: true, flags: { noAoO: true },
  mods: [{ target: 'attack', value: -2, type: 'untyped', source: 'grappled' }, { target: 'cmb', value: -2, type: 'untyped', source: 'grappled' }, { target: 'ability:dex', value: -4, type: 'untyped', source: 'grappled' }],
});
// Forum ruling (Rules Discussions p21, RAW): pinned loses positive Dex to AC, −4 AC; does not stack with grappled.
const pinnedFx = (): ActiveEffect => ({
  id: 'pinned', name: 'Pinned', source: 'grapple', rounds: Infinity, total: Infinity, harmful: true, flags: { noAoO: true, deniedDex: true },
  mods: [{ target: 'ac', value: -4, type: 'untyped', source: 'pinned' }, { target: 'cmb', value: -2, type: 'untyped', source: 'pinned' }],
});

function setFx(st: BattleState, c: Combatant, ids: string[], add: ActiveEffect[]) {
  c.effects = c.effects.filter((e) => !ids.includes(e.id)).concat(add);
  refreshStats(st, c);
}

export function endGrapple(st: BattleState, c: Combatant, msg?: string) {
  const partner = c.grapple ? st.combatants[c.grapple.with] : undefined;
  for (const x of [c, partner]) {
    if (!x) continue;
    x.grapple = undefined;
    setFx(st, x, ['grappled', 'pinned'], []);
  }
  if (msg) pushLog(st, { kind: 'narration', actor: c.id, text: msg });
}

/** Starting (CMB vs CMD) or maintaining (+5) a grapple: damage, pin. Failure to maintain ends it. */
function grappleCheck(st: BattleState, rng: Rng, c: Combatant, tgt: Combatant, mode: 'start' | 'damage' | 'pin', penalty: number) {
  const { cmb, parts } = cmbFor(c, 'grapple');
  const { cmd } = cmdFor(tgt, 'grapple');
  const bonus = cmb + (mode === 'start' ? 0 : 5) - penalty;
  const roll = rng.die(20);
  const ok = roll === 20 || (roll !== 1 && roll + bonus >= cmd);
  const label = mode === 'start' ? 'Grapple' : mode === 'pin' ? 'Maintain grapple (pin)' : 'Maintain grapple (damage)';
  const mech = [`${label}: d20${fmtB(bonus)} → (${roll}) = ${roll + bonus} vs CMD ${cmd} ${ok ? '✔' : '✘'}`, `  CMB: ${parts.map((x) => `${x.label} ${fmtB(x.value)}`).join(', ')}${mode !== 'start' ? ', maintain +5' : ''}${penalty ? `, AoO damage −${penalty}` : ''}`];
  const at = st.log.length;
  if (!ok) {
    insertLog(st, at, { kind: 'narration', actor: c.id, text: mode === 'start' ? `${c.sb.name} grabs for ${tgt.sb.name}, who wrenches away.` : `${tgt.sb.name} slips ${c.sb.name}'s hold!`, mech, sfx: 'miss' });
    if (mode !== 'start') endGrapple(st, c);
    return false;
  }
  if (mode === 'start') {
    c.grapple = { with: tgt.id, role: 'grappler', pinned: false };
    tgt.grapple = { with: c.id, role: 'target', pinned: false };
    setFx(st, c, ['grappled'], [grappledFx()]);
    setFx(st, tgt, ['grappled'], [grappledFx()]);
    insertLog(st, at, { kind: 'narration', actor: c.id, text: `${c.sb.name} seizes ${tgt.sb.name} — they're locked in a grapple!`, mech: [...mech, 'Both grappled: −2 attack and CMB, −4 Dex, no movement, no AoOs; casting needs concentration.'], sfx: 'trip' });
    return true;
  }
  if (mode === 'pin') {
    tgt.grapple!.pinned = true;
    setFx(st, tgt, ['grappled', 'pinned'], [pinnedFx()]);
    insertLog(st, at, { kind: 'narration', actor: c.id, text: `${c.sb.name} pins ${tgt.sb.name} to the sand!`, mech: [...mech, 'Pinned: loses Dex bonus, −4 AC, can only try to escape (or speak).'], sfx: 'trip' });
    return true;
  }
  // damage: natural attack, light weapon or unarmed strike
  const w = profileOf(c, c.wielded);
  const p = c.sb.naturals[0] ?? (w && w.light && w.kind === 'melee' ? w : c.sb.weapons.find((x) => x.weaponId === 'unarmed')) ?? w!;
  const d = rollDice(p.dmg, rng);
  mech.push(`  ↳ ${p.name} damage: ${d.text}${p.nonlethal ? ' (nonlethal)' : ''}`);
  insertLog(st, at, { kind: 'narration', actor: c.id, text: `${c.sb.name} ${p.nonlethal ? 'pummels' : 'crushes'} ${tgt.sb.name} in the grapple for ${Math.max(1, d.total)}${p.nonlethal ? ' nonlethal' : ''}.`, mech, sfx: 'hit' });
  applyDamage(st, tgt, Math.max(1, d.total), c, { nonlethal: p.nonlethal, weapon: true });
  if (c.monster?.flags?.rake && isConscious(tgt)) {
    for (const claw of c.sb.naturals.filter((n) => n.weaponId === 'claw').slice(0, 2)) {
      const at2 = st.log.length;
      const r = rollAttack(st, rng, c, tgt, claw, {}, `Rake (${claw.name})`);
      insertLog(st, at2, { kind: 'narration', actor: c.id, text: r.hit ? `Hind claws rake ${tgt.sb.name} (${r.damage}).` : `A raking claw misses.`, mech: r.mech, sfx: r.hit ? 'hit' : 'miss' });
      if (!isConscious(tgt)) break;
    }
  }
  return true;
}

/** Grapples end when either side drops or is helpless. */
function checkGrapples(st: BattleState) {
  for (const c of Object.values(st.combatants)) {
    if (!c.grapple) continue;
    const p = st.combatants[c.grapple.with];
    if (!p || !p.grapple || !isConscious(c) || !isConscious(p) || (c.grapple.role === 'grappler' && isHelpless(c))) endGrapple(st, c);
  }
}

export interface ChargePlan { ok: boolean; reason?: string; dest?: Pos; path?: Pos[]; dist?: number }

/** PF1 charge: move ≥10 ft and ≤2× speed in a straight, unobstructed line to the closest square from which you can attack. */
/**
 * How a draw is paid (PF1 Draw or Sheathe a Weapon): normally a move action. With BAB +1 or more it can be combined
 * with a regular move: free right after moving with the move action ('withMove'), or it pays the move action and the
 * move can still follow ('moveThenWalk'). Once per move action.
 */
export function drawCost(c: Combatant, t: TurnState): 'withMove' | 'moveThenWalk' | 'move' {
  if (c.sb.bab < 1 || t.drewWithMove) return 'move';
  if (t.movedWithMove) return 'withMove';
  if (t.move) return 'moveThenWalk';
  return 'move';
}
/**
 * Why you can't draw while charging, or null (PF1 Charge): "If you move a distance equal to your speed or less, you
 * can also draw a weapon during a charge attack if your base attack bonus is at least +1." A restricted charge can't
 * draw without Quick Draw (not in the game yet).
 */
export function chargeDrawProblem(c: Combatant, dist: number, restricted: boolean): string | null {
  if (restricted) return 'A restricted charge can\'t include drawing a weapon (only with Quick Draw). Draw it first.';
  if (c.sb.bab < 1) return 'Drawing while charging needs base attack bonus +1. Draw your weapon first (move action).';
  if (dist > c.sb.speed) return `To draw while charging, the charge must be no longer than your speed (${c.sb.speed} ft; this one is ${dist} ft).`;
  return null;
}

export function chargePlan(st: BattleState, c: Combatant, tgt: Combatant, p: AttackProfile): ChargePlan {
  if (!isConscious(tgt)) return { ok: false, reason: 'Target is down.' };
  if (fx(c, 'stuck')) return { ok: false, reason: "You're stuck in a web." };
  if (fx(c, 'noCharge')) return { ok: false, reason: "You're fatigued — no charging." };
  const ctx = moveCtx(st, c);
  const arena = ctx.arena;
  // PF1: "If you don't have line of sight to the opponent at the start of your turn, you can't charge that opponent."
  if (!hasLineOfSight(arena, bodyOf(c), bodyOf(tgt))) return { ok: false, reason: 'No line of sight to the target (a wall or corner is in the way).' };
  if (fx(tgt, 'invisible') || fogMiss(st, c, tgt) >= 50) return { ok: false, reason: "You can't see the target to charge it." };
  // Spaces you could attack from (walls and pits aren't spaces at all). The closest one must be free:
  // "If this space is occupied or otherwise blocked, you can't charge."
  const cands: { pos: Pos; d: number; free: boolean }[] = [];
  for (let y = 0; y < arena.height; y++) for (let x = 0; x < arena.width; x++) {
    const pos = { x, y };
    if (!inReach(pos, c.sb.size, tgt.pos, tgt.sb.size, p.reach, p.reachOnly)) continue;
    const sq = squaresOf({ pos, size: c.sb.size });
    if (sq.some((s) => s.x < 0 || s.y < 0 || s.x >= arena.width || s.y >= arena.height || ['wall', 'pit'].includes(terrainAt(arena, s)))) continue;
    if (key(pos) !== key(c.pos) && squaresOf(bodyOf(tgt)).some((s) => sq.some((q) => q.x === s.x && q.y === s.y))) continue;
    cands.push({ pos, d: distanceFt(c.pos, c.sb.size, pos, c.sb.size), free: key(pos) === key(c.pos) || canStand(ctx, pos, true) });
  }
  if (!cands.length) return { ok: false, reason: 'No square to charge to.' };
  const min = Math.min(...cands.map((k) => k.d));
  if (min < 10) return { ok: false, reason: 'Too close to charge (need at least 10 ft of movement).' };
  if (min > c.sb.speed * 2) return { ok: false, reason: `Too far to charge (${min} ft; max ${c.sb.speed * 2}).` };
  const closest = cands.filter((x) => x.d === min && x.free);
  if (!closest.length) return { ok: false, reason: 'The closest square next to the target is occupied.' };
  const euclid = (p: Pos) => Math.hypot(p.x - c.pos.x, p.y - c.pos.y);
  const others = Object.values(st.combatants).filter((o) => o.id !== c.id && o.id !== tgt.id && !isDead(o) && !isHelpless(o));
  let why = '';
  for (const k of closest.sort((a, b) => euclid(a.pos) - euclid(b.pos))) {
    // "Any line" from start to end space: walls/pits block, difficult terrain/stairs slow, creatures (even allies) block.
    // Helpless creatures don't stop a charge.
    const corridor = chargeCorridor(c.pos, k.pos, c.sb.size).filter((s) => !inside(bodyOf(tgt), s));
    const bad = corridor.find((s) => {
      const tt = terrainAt(arena, s);
      if (tt === 'wall' || tt === 'pit') { why = 'a wall or corner is in the way'; return true; }
      if (tt === 'difficult' || tt === 'stairs') { why = 'difficult terrain or stairs slow the line'; return true; }
      if (others.some((o) => inside(bodyOf(o), s))) { why = 'a creature is in the way'; return true; }
      return false;
    });
    if (!bad) return { ok: true, dest: k.pos, path: lineSquares(c.pos, k.pos), dist: min };
  }
  return { ok: false, reason: `No clear straight line: ${why || 'blocked'}.` };
}

export function addCond(c: Combatant, id: CondId, expiresAtTurnOf?: string, expiresAtRound?: number) {
  c.conditions = c.conditions.filter((k) => k.id !== id);
  c.conditions.push({ id, expiresAtTurnOf, expiresAtRound });
}

// ======================= turn flow =======================

function startTurn(st: BattleState) {
  const rng = new Rng(st.rng);
  for (let guard = 0; guard < 50 && !st.over; guard++) {
    const c = st.combatants[st.order[st.turnIdx]];
    st.turn = blankTurn(c.id);
    // Back from a delay in the same round: the start-of-turn upkeep already ran; only a fresh set of actions.
    if (c.delayedRound === st.round) {
      c.delayedRound = undefined;
      if (isDead(c) || !isConscious(c) || fx(c, 'noActions') || fx(c, 'helpless')) {
        pushLog(st, { kind: 'result', actor: c.id, text: `${c.sb.name} waited too long: no turn this round.` });
        tickEffects(st, c); advance(st); continue;
      }
      if (fx(c, 'moveOnly')) st.turn.standard = false;
      if (fx(c, 'limited') || c.hp <= 0 || has(c, 'ferocity') || nonlethalStaggered(c)) st.turn.limited = true;
      break;
    }
    if (c.readied) {
      pushLog(st, { kind: 'system', actor: c.id, text: `${c.sb.name}'s readied ${c.readied.kind === 'attack' ? 'attack' : SPELLS[c.readied.spell]?.name ?? 'spell'} lapses unused.` });
      c.readied = undefined;
    }
    // expire "until your next turn" effects
    c.conditions = c.conditions.filter((k) => !(k.expiresAtTurnOf === c.id && (k.expiresAtRound ?? 0) <= st.round && k.id !== 'ferocity'));
    for (const o of Object.values(st.combatants)) {
      const ending = o.effects.filter((e) => e.untilTurnOf === c.id);
      for (const e of ending) { removeEffect(st, o, e); pushLog(st, { kind: 'system', actor: o.id, text: `${e.name} ends on ${o.sb.name}.` }); }
    }
    zonesStartTurn(st, rng, c);
    // Bardic performance: kept up for free each round; it ends if the bard can't take free actions
    // (dead, unconscious, paralyzed, stunned, asleep...). The aura is re-applied to whoever is in range now.
    if (performanceOf(c)) {
      if (isDead(c) || !isConscious(c) || fx(c, 'noActions') || fx(c, 'helpless')) endPerformance(st, c);
      else applyPerformance(st, c, rng);
    }
    if (luckOn(c) && (isDead(c) || !isConscious(c) || fx(c, 'noActions') || fx(c, 'helpless'))) endLuck(st, c);
    c.aooLeft = 1 + (c.sb.flags.combatReflexes ? Math.max(0, c.sb.mod.dex) : 0);
    if (isDead(c)) { advance(st); continue; }
    if (c.dormantUntilRound && st.round < c.dormantUntilRound) { advance(st); continue; }
    if (!isConscious(c)) {
      if (c.hp < 0 && !has(c, 'stable')) {
        const r = rng.die(20);
        const total = r + c.sb.mod.con + c.hp; // penalty equal to negative HP
        const ok = r === 20 || total >= 10;
        if (ok) c.conditions.push({ id: 'stable' }); else c.hp -= 1;
        pushLog(st, { kind: 'result', actor: c.id, text: ok ? `${c.sb.name} stops bleeding.` : `${c.sb.name} bleeds on the sand.`, mech: [`Stabilize: DC 10 Con check d20${fmtB(c.sb.mod.con)}${c.hp + (ok ? 0 : 1)} → (${r}) = ${total} ${ok ? '✔ stable' : '✘ −1 HP'}`] });
        if (c.hp <= -c.sb.conScore) c.conditions.push({ id: 'dead' });
      }
      tickEffects(st, c);
      advance(st);
      continue;
    }
    // Still standing in the death-ward cage (arena edge): another 100 damage.
    if (cageSquares(arenaOf(st)).has(key(c.pos))) {
      pushLog(st, { kind: 'result', actor: c.id, text: `The cage's wards burn ${c.sb.name} again!`, mech: ['Arena edge: 100 damage per round.'], sfx: 'hit' });
      applyDamage(st, c, 100);
      checkVictory(st);
      if (st.over) break;
      if (!isConscious(c)) { advance(st); continue; }
    }
    // A spiritual weapon strikes at the start of its caster's turn.
    if (c.effects.some((e) => e.id === 'spiritual_weapon')) { spiritualWeaponAttack(st, rng, c); checkVictory(st); if (st.over) break; }
    // Ongoing effects: damage over time, saves each round, lost turns.
    for (const e of [...c.effects]) {
      if (!e.dot) continue;
      const d = rollDice(parseDice(e.dot.dice), rng);
      pushLog(st, { kind: 'result', actor: c.id, text: `${e.name} keeps eating at ${c.sb.name} (${d.total} ${e.dot.energy}).`, mech: [d.text], sfx: 'hit' });
      applyDamage(st, c, d.total, undefined, { energy: e.dot.energy });
    }
    checkVictory(st);
    if (st.over) break;
    if (!isConscious(c)) { tickEffects(st, c); advance(st); continue; }
    liberationStartTurn(st, c);
    const saver = c.effects.find((e) => e.flags?.saveEachRound && e.flags.saveDC);
    if (saver) {
      const s = rollSave(st, rng, c, saver.flags!.saveEachRound!, saver.flags!.saveDC!, saver.flags!.saveVs);
      pushLog(st, { kind: 'result', actor: c.id, text: s.ok ? `${c.sb.name} breaks free of ${saver.source}!` : `${c.sb.name} strains against ${saver.source}…`, mech: [s.line] });
      if (s.ok) removeEffect(st, c, saver);
      if (saver.flags?.helpless) { tickEffects(st, c); advance(st); continue; } // the save was a full-round action
    }
    if (fx(c, 'noActions')) {
      const why = c.effects.find((e) => e.flags?.noActions)!;
      pushLog(st, { kind: 'result', actor: c.id, text: `${c.sb.name} is ${why.name.toLowerCase()} and can't act.`, mech: [`${why.name} (${why.rounds === Infinity ? '—' : why.rounds} round${why.rounds === 1 ? '' : 's'} left): turn lost.`] });
      tickEffects(st, c);
      advance(st);
      continue;
    }
    if (fx(c, 'moveOnly')) st.turn.standard = false;
    if (fx(c, 'limited')) st.turn.limited = true;
    if (c.hp <= 0 || has(c, 'ferocity') || nonlethalStaggered(c)) st.turn.limited = true;
    break;
  }
  st.rng = rng.state;
}

/** Effect durations count down at the end of the affected creature's turn. */
function tickEffects(st: BattleState, c: Combatant) {
  let changed = false;
  for (const e of c.effects) if (Number.isFinite(e.rounds)) e.rounds -= 1;
  tickLiberated(c);
  const expired = c.effects.filter((e) => e.rounds <= 0);
  for (const e of expired) {
    removeEffect(st, c, e);
    changed = true;
    pushLog(st, { kind: 'system', actor: c.id, text: `${e.name} ends on ${c.sb.name}.` });
  }
  if (changed) refreshStats(st, c);
}

function advance(st: BattleState) {
  st.turnIdx++;
  if (st.turnIdx >= st.order.length) {
    st.turnIdx = 0;
    st.round++;
    pushLog(st, { kind: 'round', text: `Round ${st.round}` });
    const lion = st.combatants.lion;
    if (lion && st.round === lion.dormantUntilRound) {
      pushLog(st, { kind: 'result', actor: 'lion', text: 'The grate at the south end rattles open. The lion pads out, tail lashing.', sfx: 'roar' });
    }
  }
}

function endTurn(st: BattleState, rng: Rng) {
  const c = current(st);
  // Rage counts down once per round (the barbarian's turn); out of rounds = it ends and fatigue sets in.
  if (fx(c, 'raging')) {
    c.rageLeft = Math.max(0, (c.rageLeft ?? 0) - 1);
    c.rageRun = (c.rageRun ?? 0) + 1;
    if (c.rageLeft === 0 && isConscious(c)) endRage(st, c);
  }
  // Bardic performance: one round per round it runs (the starting round counts); at 0 it ends.
  if (performanceOf(c)) {
    c.perfLeft = Math.max(0, (c.perfLeft ?? 0) - 1);
    if (c.perfLeft === 0) endPerformance(st, c);
  }
  if (luckOn(c)) {
    c.perfLeft = Math.max(0, (c.perfLeft ?? 0) - 1);
    if (c.perfLeft === 0) endLuck(st, c);
  }
  // An unused feint lapses at the end of the feinter's next turn.
  for (const o of Object.values(st.combatants)) if (o.feint?.by === c.id && o.feint.untilRound <= st.round) o.feint = undefined;
  // Orc ferocity ends at the end of the next turn
  const fero = c.conditions.find((k) => k.id === 'ferocity');
  if (fero && (fero.expiresAtRound ?? 0) <= st.round && c.hp < 0) {
    c.conditions = c.conditions.filter((k) => k.id !== 'ferocity');
    addCond(c, 'prone');
    pushLog(st, { kind: 'result', actor: c.id, text: `${c.sb.name}'s fury fades; they collapse.`, sfx: 'down' });
  }
  tickEffects(st, c);
  st.rng = rng.state;
  checkGrapples(st);
  checkVictory(st);
  if (st.over) return;
  advance(st);
  startTurn(st);
  checkVictory(st);
}

export const MAX_ROUNDS = 100;
/** AI-only bouts: MAX_ROUNDS. With a human playing: the humanRoundCap setting (0 = no limit). */
export function roundCap(st: BattleState): number {
  const human = Object.values(st.combatants).some((c) => c.controller === 'human');
  return human ? (st.settings.humanRoundCap ?? 0) : MAX_ROUNDS;
}

export function checkVictory(st: BattleState) {
  if (st.over) return;
  const cap = roundCap(st);
  if (cap > 0 && st.round > cap) {
    st.over = { winner: null, reason: `After ${cap} rounds Athena calls the bout a draw.` };
    pushLog(st, { kind: 'result', text: st.over.reason, sfx: 'crowd' });
    return;
  }
  const standing = (team: Team) => Object.values(st.combatants).some((c) => c.team === team && !c.companionOf && isConscious(c));
  const a = standing('A'), b = standing('B');
  if (a && b) return;
  let winner: Team | null = a ? 'A' : b ? 'B' : null;
  if (!a && !b) {
    // Council ruling: if both fall in the same turn, the side that fell first loses; one simultaneous effect = tie.
    const elim = (team: Team) => Math.max(0, ...Object.values(st.combatants).filter((c) => c.team === team).map((c) => c.fellAt ?? 0));
    const ea = elim('A'), eb = elim('B');
    winner = ea > eb ? 'A' : eb > ea ? 'B' : null;
  }
  const names = (team: Team) => Object.values(st.combatants).filter((c) => c.team === team && !c.companionOf).map((c) => c.sb.name).join(' & ');
  st.over = { winner, reason: winner ? `${names(winner)} win${names(winner).includes('&') ? '' : 's'}!` : 'Both sides fall — a tie.' };
  pushLog(st, { kind: 'result', text: winner ? narr.victory(names(winner), st.log.length) : 'Silence, then thunder: both gladiators lie in the sand. A tie!', sfx: 'victory' });
}

// ======================= helpers for UI / AI =======================

export function movementBudget(st: BattleState, c: Combatant): number {
  const t = st.turn;
  if (t.actorId !== c.id || t.stepped || has(c, 'prone') || c.grapple || fx(c, 'stuck')) return 0;
  const speed = fx(c, 'halfSpeed') ? Math.floor(c.sb.speed / 10) * 5 : c.sb.speed;
  if (t.move) return speed;
  if (t.standard && !t.limited) return speed;
  return 0;
}

/** M3: every square a Run can end on (straight line, no difficult terrain, nothing in the way), with its cost and
 *  how many squares on the way provoke. `prev` chains follow each line, so the map works with pathTo for most squares;
 *  use runPath for the exact line. */
export function runSquares(st: BattleState, c: Combatant): Map<string, { cost: number; provokes: number; prev?: string | null }> {
  const ctx = moveCtx(st, c);
  const budget = runSpeed(c);
  const out = new Map<string, { cost: number; provokes: number; prev?: string | null }>();
  const reachSq = Math.floor(budget / 5);
  for (let y = c.pos.y - reachSq; y <= c.pos.y + reachSq; y++) for (let x = c.pos.x - reachSq; x <= c.pos.x + reachSq; x++) {
    if (x === c.pos.x && y === c.pos.y) continue;
    const path = runPath(c, { x, y });
    if (pathCostFt(path, ctx.startDiagParity) > budget) continue;
    let ok = true, provokes = 0;
    for (let i = 1; i < path.length && ok; i++) {
      ok = canStand(ctx, path[i], i === path.length - 1) && squaresOf({ pos: path[i], size: c.sb.size }).every((s) => terrainAt(ctx.arena, s) !== 'difficult');
      if (ctx.threat(path[i - 1]).length) provokes++;
    }
    if (ok) out.set(key({ x, y }), { cost: pathCostFt(path, ctx.startDiagParity), provokes, prev: key(path[path.length - 2]) });
  }
  return out;
}
export const runPath = (c: Combatant, to: Pos): Pos[] => [c.pos, ...lineSquares(c.pos, to)];

export function reachableSquares(st: BattleState, c: Combatant, budget: number, safe = true, withdraw = false) {
  return reachable(moveCtx(st, c), budget, safe, withdraw);
}

export function enemiesOf(st: BattleState, c: Combatant): Combatant[] {
  return Object.values(st.combatants).filter((o) => hostile(c, o) && isActive(st, o));
}

export function describeHp(c: Combatant): string {
  if (isDead(c)) return 'dead';
  if (c.hp < 0) return has(c, 'ferocity') ? 'ferocity' : c.sb.flags.diehard && !knockedOut(c) ? `diehard (${c.hp})` : has(c, 'stable') ? 'stable' : 'dying';
  if (knockedOut(c)) return 'knocked out';
  if (c.hp === 0) return 'disabled';
  const nl = c.nonlethal ? ` (${c.nonlethal} nonlethal)` : '';
  return `${c.hp}/${c.sb.hpMax}${nl}`;
}

export { footprint };
