import { addBonus, parseDice, scaleWeaponDice } from './dice';
import { schoolMods } from './data/schools';
import { ARMORS, WEAPONS } from './data/items';
import { wornMods } from './data/worn';
import { sneakSidesFor } from './data/archetypes';
import { CLASSES, babFor, casterStatFor, graceWeapon, isProficient, isSwashWeapon, monkAcBonus, monkUnarmedDice, saveFor } from './data/classes';
import { MYSTERIES, hasRevelation } from './data/oracle';
import { RACES, raceProficient } from './data/races';
import { FEATS, featBase } from './data/feats';
import { spellsPerDay } from './data/spells';
import { FAMILIARS, hasFamiliar } from './data/familiars';
import { CLASS_SKILLS, SKILLS, SKILL_IDS } from './data/skills';
import { hasTrait, traitClassSkills, traitMods } from './data/traits';
import { sumModifiers } from './modifiers';
import { effectMods, shiftSize, type ActiveEffect } from './effects';
import {
  ABILITIES, SIZE_CMB, SIZE_MOD,
  type Ability, type AttackProfile, type CharacterSheet, type Modifier, type MonsterDef, type OwnedWeapon, type StatBlock, type Size,
} from './types';

export const abilityMod = (score: number) => Math.floor((score - 10) / 2);

const METAL_ARMOR = new Set(['chain_shirt', 'scale_mail', 'chainmail', 'breastplate', 'splint_mail', 'banded_mail', 'half_plate', 'full_plate']);

/** Ability scores after race, level-ups and (optionally) temporary effects. */
export function finalAbilities(sheet: CharacterSheet, mods: Modifier[] = []): Record<Ability, number> {
  const race = RACES[sheet.raceId];
  const out = { ...sheet.baseAbilities };
  for (const a of ABILITIES) out[a] += (race.abilityMods[a] ?? 0) + sumModifiers(mods, `ability:${a}`);
  if (race.flexibleBonus && sheet.flexibleAbility) out[sheet.flexibleAbility] += 2;
  for (const a of sheet.levelUps.slice(0, Math.floor(sheet.level / 4))) out[a] += 1;
  return out;
}

function fighterFeatures(level: number) {
  return { armorTraining: level >= 3 ? 1 : 0, weaponTraining: level >= 5 ? 1 : 0, bravery: level >= 2 ? Math.floor((level + 2) / 4) : 0 };
}

/**
 * Sheet (+ active effects) → stat block. Called again whenever effects change, so buffs like
 * Bull's Strength or Enlarge Person flow into every number automatically.
 */
export function buildStatBlock(sheet: CharacterSheet, effects: ActiveEffect[] = []): StatBlock {
  const race = RACES[sheet.raceId];
  const cls = CLASSES[sheet.classId];
  const level = sheet.level;
  const fx = [...effectMods(effects), ...wornMods(sheet.worn), ...schoolMods(sheet)];
  const abilities = finalAbilities(sheet, fx);
  const mod = Object.fromEntries(ABILITIES.map((a) => [a, abilityMod(abilities[a])])) as Record<Ability, number>;
  const size = shiftSize(race.size, effects);
  const bab = babFor(cls, level);
  // Feats on the sheet, plus any borrowed for now (brawler martial flexibility).
  const feats = [...new Set([...sheet.feats, ...effects.flatMap((e) => e.grantFeats ?? [])])];
  // Monk: Improved Unarmed Strike and Stunning Fist are class features; brawler: Improved Unarmed Strike.
  if (cls.id === 'monk') for (const f of ['improved_unarmed_strike', 'stunning_fist']) if (!feats.includes(f)) feats.push(f);
  if (cls.id === 'brawler' && !feats.includes('improved_unarmed_strike')) feats.push('improved_unarmed_strike');
  // Oracle, Fluid Nature revelation: Dodge as a bonus feat at 5th.
  if (cls.id === 'oracle' && level >= 5 && hasRevelation(sheet, 'fluid_nature') && !feats.includes('dodge')) feats.push('dodge');
  const has = (f: string) => feats.some((x) => featBase(x) === f);
  const ff = cls.id === 'fighter' ? fighterFeatures(level) : { armorTraining: 0, weaponTraining: 0, bravery: 0 };

  const mods: Modifier[] = [...(race.modifiers ?? []), ...fx];
  // Swashbuckler initiative (3rd): +2 initiative while she has panache (a bout always starts with a full pool).
  if (cls.id === 'swashbuckler' && level >= 3) mods.push({ target: 'init', value: 2, type: 'untyped', source: 'Swashbuckler initiative' });
  for (const f of feats) mods.push(...(FEATS[featBase(f)]?.modifiers ?? []));
  if (hasFamiliar(sheet)) mods.push(...(FAMILIARS[sheet.familiar!]?.masterMods ?? []));
  mods.push(...traitMods(sheet.traits));

  // Armor & shield become typed modifiers so Mage Armor / Shield spell stack correctly (highest wins).
  // Sundered (destroyed) or disarmed (dropped) gear doesn't count; broken gear gives half its bonus (PF1 broken condition).
  const armor = sheet.armor && !sheet.armor.destroyed ? ARMORS[sheet.armor.id] : undefined;
  const shield = sheet.shield && !sheet.shield.destroyed && !sheet.shield.dropped ? ARMORS[sheet.shield.id] : undefined;
  // Tower shield: −2 on attack rolls (PF1 Core).
  if (shield?.tower) mods.push({ target: 'attack', value: -2, type: 'untyped', source: 'Tower shield' });
  const armorEnh = Math.max(sheet.armor?.enh ?? 0, armor ? sumModifiers(mods, 'armorEnh') : 0);
  const acMods: Modifier[] = [...mods.filter((m) => m.target === 'ac')];
  // Monk AC bonus: Wis + 1 per 4 levels, with no armor and no shield (applies to touch and flat-footed AC, and CMD).
  const unarmoredMonk = cls.id === 'monk' && !armor && !shield;
  const monkAc = unarmoredMonk ? monkAcBonus(level, mod.wis) : 0;
  if (monkAc) acMods.push({ target: 'ac', value: monkAc, type: 'untyped', source: 'Monk AC bonus' });
  // Swashbuckler nimble (3rd): +1 dodge AC in light or no armor.
  if (cls.id === 'swashbuckler' && level >= 3 && (!armor || armor.weight === 'light')) acMods.push({ target: 'ac', value: 1, type: 'dodge', source: 'Nimble' });
  // Brawler AC bonus (4th): +1 dodge in light or no armor (a mutagenic mauler trades it for beastmorph).
  if (cls.id === 'brawler' && level >= 4 && sheet.archetype !== 'mutagenic_mauler' && (!armor || armor.weight === 'light')) acMods.push({ target: 'ac', value: 1, type: 'dodge', source: 'Brawler AC bonus' });
  const half = (v: number, broken?: boolean) => (broken ? Math.floor(v / 2) : v);
  if (armor) acMods.push({ target: 'ac', value: half(armor.bonus + armorEnh, sheet.armor!.broken), type: 'armor', source: `${armor.name}${sheet.armor!.broken ? ' (broken)' : ''}` });
  if (shield) acMods.push({ target: 'ac', value: half(shield.bonus + (sheet.shield!.enh ?? 0), sheet.shield!.broken) + (sheet.feats.includes('shield_focus') ? 1 : 0), type: 'shield', source: `${shield.name}${sheet.shield!.broken ? ' (broken)' : ''}${sheet.feats.includes('shield_focus') ? ' + Shield Focus' : ''}` });
  const byType = (t: string) => sumModifiers(acMods.filter((m) => m.type === t), 'ac');
  const armorBonus = byType('armor'), shieldBonus = byType('shield'), natural = byType('natural') + byType('naturalEnh'), dodge = byType('dodge');
  const other = sumModifiers(acMods.filter((m) => !['armor', 'shield', 'natural', 'naturalEnh', 'dodge'].includes(m.type)), 'ac');
  const maxDex = Math.min(armor ? armor.maxDex + ff.armorTraining : 99, shield ? shield.maxDex : 99);
  const dexToAc = Math.min(mod.dex, maxDex);
  let speed = race.speed;
  if (armor && (armor.weight === 'medium' || armor.weight === 'heavy') && !race.flags?.noArmorSlow) speed = race.speed === 30 ? 20 : 15;
  speed += sumModifiers(mods, 'speed');
  // Barbarian fast movement: +10 ft unless in heavy armor.
  if (cls.id === 'barbarian' && armor?.weight !== 'heavy') speed += 10;
  // Oracle's curse, Lame: base speed −10 ft (−5 ft if the base speed is 20 ft or less).
  if (cls.id === 'oracle' && sheet.curse === 'lame') speed -= race.speed <= 20 ? 5 : 10;
  if (cls.id === 'oracle' && sheet.curse === 'deep_one') speed -= 5;
  // Monk fast movement: +10 ft at 3rd, +20 ft at 6th (no armor).
  if (unarmoredMonk && level >= 3) speed += level >= 6 ? 20 : 10;

  const sizeMod = SIZE_MOD[size];
  const base = 10 + armorBonus + shieldBonus + natural + sizeMod + other;
  const touchBase = 10 + sizeMod + other;

  // Hit points: max at every level (arena house rule), Con per level, favored class +1/level (unless taken as skill ranks).
  let hpMax = level * (cls.hd + mod.con) + (sheet.favoredBonus === 'skill' ? 0 : level);
  if (has('toughness')) hpMax += Math.max(3, level);
  hpMax += sumModifiers(mods, 'hp');
  hpMax = Math.max(hpMax, level);

  const saves = {
    fort: saveFor(cls, 'fort', level) + mod.con + sumModifiers(mods, 'fort'),
    ref: saveFor(cls, 'ref', level) + mod.dex + sumModifiers(mods, 'ref'),
    will: saveFor(cls, 'will', level) + mod.wis + sumModifiers(mods, 'will'),
  };

  const flags: StatBlock['flags'] = {
    ferocity: race.flags?.ferocity,
    diehard: has('diehard') || undefined,
    combatReflexes: has('combat_reflexes'),
    mobility: has('mobility'),
    precise: has('precise_shot'),
    pointBlank: has('point_blank_shot'),
    improvedTrip: has('improved_trip'),
    rapidShot: has('rapid_shot'),
    // Barbarian: uncanny dodge (2nd) — not denied Dex for being flat-footed or by unseen attackers; improved (5th) — can't be flanked.
    // Archaeologist bard: uncanny dodge at 2nd (replaces well-versed), evasion at 6th.
    uncannyDodge: (cls.id === 'barbarian' || (cls.id === 'bard' && sheet.archetype === 'archaeologist')) && level >= 2,
    improvedUncannyDodge: cls.id === 'barbarian' && level >= 5,
    // Evasion (rogue 2nd, monk 2nd): no damage on a successful Reflex save for half — in light or no armor.
    evasion: ((cls.id === 'rogue' || cls.id === 'monk') && level >= 2 || (cls.id === 'bard' && sheet.archetype === 'archaeologist' && level >= 6)) && (!armor || armor.weight === 'light'),
  };

  const atkAll = sumModifiers(mods, 'attack');
  const ctx: WeaponCtx = { sheet, mod, bab, size, feats, weaponTraining: ff.weaponTraining, mods, atkAll };
  // Keys stay tied to the sheet index (w0, w1…) so a disarmed or sundered weapon doesn't shift the others.
  const weapons = sheet.weapons.map((w, i) => ({ w, p: weaponProfile(w, i, ctx) })).filter((x) => !x.w.dropped && !x.w.destroyed).map((x) => x.p);
  // Everyone can always punch (PF1: unarmed strike needs no hands free to draw).
  if (!weapons.some((w) => w.weaponId === 'unarmed')) weapons.push(weaponProfile({ id: 'unarmed' }, sheet.weapons.length, ctx));
  const ohw = sheet.offHand !== undefined ? sheet.weapons[sheet.offHand] : undefined;
  const offHand = ohw && !ohw.dropped && !ohw.destroyed && WEAPONS[ohw.id].kind === 'melee' && WEAPONS[ohw.id].hands !== 'two'
    ? weaponProfile(ohw, sheet.offHand!, ctx, true) : undefined;

  // Skills (auto-assigned ranks; see data/skills.ts)
  const cs = CLASS_SKILLS[cls.id];
  const perLevel = Math.max(1, (cs?.points ?? 2) + mod.int) + (race.id === 'human' ? 1 : 0) + (sheet.favoredBonus === 'skill' ? 1 : 0);
  // Skills the player trained (creator / Training), else the class's priority list.
  const ranked = new Set(sheet.trainedSkills ? sheet.trainedSkills.slice(0, perLevel) : (cs?.priority ?? []).slice(0, perLevel));
  // Class skills: the class's, an oracle's mystery's, and those a trait adds.
  const mystery = cls.id === 'oracle' && sheet.mystery ? (MYSTERIES[sheet.mystery]?.classSkills ?? []) : [];
  const classSkills: string[] = [...(cs?.classSkills ?? []), ...mystery, ...traitClassSkills(sheet.traits)];
  // Armor Expert (trait): the armor suit's check penalty is 1 lower.
  const expert = armor && hasTrait(sheet, 'armor_expert') ? 1 : 0;
  const acp = (Math.min(0, (armor?.acp ?? 0) + ff.armorTraining + expert) * (sheet.armor?.broken ? 2 : 1)) + (shield?.acp ?? 0) * (sheet.shield?.broken ? 2 : 1);
  const sizeSteps = ({ tiny: 2, small: 1, medium: 0, large: -1 } as const)[size];
  const arch = cls.id === 'bard' && sheet.archetype === 'archaeologist';
  const skills = Object.fromEntries(SKILL_IDS.map((s) => {
    const def = SKILLS[s];
    const ranks = ranked.has(s) ? level : 0;
    const classBonus = ranks && classSkills.includes(s) ? 3 : 0;
    const v = ranks + classBonus + mod[def.ability] + (def.acp ? acp : 0) + (def.size ? def.size * sizeSteps : 0) + sumModifiers(mods, `skill:${s}`)
      // Archaeologist (bard) Clever Explorer, 2nd level: + half bard level on Perception (and Disable Device, not in the game).
      + (s === 'perception' && arch && level >= 2 ? Math.floor(level / 2) : 0);
    return [s, v];
  })) as StatBlock['skills'];

  const finesse = has('weapon_finesse');
  const casterStat: Ability | undefined = casterStatFor(cls.id);
  const perDay = casterStat ? spellsPerDay(cls.id, level, sheet.archetype) : [];

  return {
    name: sheet.name,
    size,
    speed: Math.max(5, speed),
    hpMax,
    abilities,
    mod,
    bab,
    ac: { base, dex: dexToAc, dodge, touchBase, armor: armorBonus, shield: shieldBonus, natural },
    // Monk maneuver training (3rd): monk level in place of BAB for CMB. Monk AC bonus also adds to CMD.
    cmb: (cls.id === 'monk' && level >= 3 ? level : bab) + mod.str + SIZE_CMB[size] + sumModifiers(mods, 'cmb'),
    cmdBase: 10 + bab + mod.str + SIZE_CMB[size] + sumModifiers(mods, 'cmd') + monkAc,
    cmdTripBonus: sumModifiers(mods, 'cmdTrip') + (flags.improvedTrip ? 2 : 0),
    saves,
    init: mod.dex + sumModifiers(mods, 'init'),
    weapons,
    naturals: [],
    offHand,
    feats,
    sneakDice: cls.id === 'rogue' ? Math.ceil(level / 2) : 0,
    skills,
    trainedSkills: SKILL_IDS.filter((s) => ranked.has(s)),
    flags,
    summary: `${race.name} ${cls.name} ${level}`,
    portrait: sheet.portrait,
    conScore: abilities.con,
    hd: level,
    creatureType: race.creatureType ?? 'humanoid',
    touch: {
      melee: bab + (finesse ? Math.max(mod.str, mod.dex) : mod.str) + sizeMod + atkAll + sumModifiers(mods, 'meleeAttack') + sumModifiers(mods, 'touchAttack'),
      ranged: bab + mod.dex + sizeMod + atkAll + sumModifiers(mods, 'rangedAttack') + sumModifiers(mods, 'touchAttack'),
    },
    // Rangers cast from 4th level at caster level (ranger level − 3).
    caster: casterStat && perDay.length ? { classId: cls.id, cl: cls.id === 'ranger' ? Math.max(1, level - 3) : level, stat: casterStat, statMod: mod[casterStat], maxLevel: perDay.length - 1 } : undefined,
    metalArmor: !!armor && METAL_ARMOR.has(armor.id),
  };
}

interface WeaponCtx {
  sheet: CharacterSheet;
  mod: Record<Ability, number>;
  bab: number;
  size: Size;
  feats: string[];
  weaponTraining: number;
  mods: Modifier[];
  atkAll: number;
}

function weaponProfile(w: OwnedWeapon, index: number, ctx: WeaponCtx, offHand = false): AttackProfile {
  const def = WEAPONS[w.id];
  const cls = CLASSES[ctx.sheet.classId];
  const { mod, bab, size, feats, mods } = ctx;
  const featFor = (f: string) => feats.includes(`${f}:${w.id}`);
  // Swashbuckler finesse (1st): Weapon Finesse with light or one-handed piercing melee weapons.
  // Slashing Grace: one-handed, no off-hand weapon, no shield but a buckler.
  const shieldIn = ctx.sheet.shield && !ctx.sheet.shield.dropped && !ctx.sheet.shield.destroyed ? ctx.sheet.shield.id : undefined;
  const grace = graceWeapon(feats, def) && !offHand && !w.twoHand && (!shieldIn || shieldIn === 'buckler');
  const swashW = ctx.sheet.classId === 'swashbuckler' && (isSwashWeapon(def) || grace);
  const finesse = ((feats.includes('weapon_finesse') && (def.hands === 'light' || def.finesse || grace)) || swashW) && def.kind === 'melee';
  const atkAbility = def.kind === 'melee' && !finesse ? mod.str : def.kind === 'melee' ? Math.max(mod.str, mod.dex) : mod.dex;
  const prof = isProficient(cls, w.id, def.prof) || raceProficient(ctx.sheet.raceId, w.id) || ctx.sheet.favoredWeapon === w.id || ctx.sheet.martialWeapon === w.id ? 0 : -4;
  const pool = WEAPONS[w.id]?.kind === 'melee' && w.id !== 'unarmed' ? sumModifiers(mods, 'weaponEnhPool') : 0;
  const enh = Math.min(5, Math.max(w.enh ?? 0, sumModifiers(mods, 'weaponEnh')) + pool);
  const mw = !enh && w.mw ? 1 : 0;
  // Swashbuckler weapon training (5th): +1 attack and damage with light/one-handed piercing weapons (crit range doubled below).
  const swt = swashW && ctx.sheet.level >= 5 ? 1 : 0;
  const wt = (ctx.weaponTraining && def.group ? ctx.weaponTraining : 0) + swt;
  const situ = ctx.atkAll + sumModifiers(mods, def.kind === 'melee' ? 'meleeAttack' : 'rangedAttack');
  const broken = w.broken ? -2 : 0; // broken condition: −2 attack and damage, crits only on 20 for ×2
  const bonus = bab + atkAbility + SIZE_MOD[size] + prof + enh + mw + (featFor('weapon_focus') ? 1 : 0) + wt + situ + broken;

  const twoHanded = def.kind === 'melee' && (def.hands === 'two' || (def.hands === 'one' && !!w.twoHand && !ctx.sheet.shield));
  let strDmg = 0;
  if (def.kind === 'melee' || def.kind === 'thrown') strDmg = twoHanded && mod.str > 0 ? Math.floor(mod.str * 1.5) : mod.str;
  if (offHand && strDmg > 0) strDmg = Math.floor(mod.str / 2); // off hand: half Str bonus
  else if (def.strToDamage === 'full') strDmg = mod.str;
  else if (def.strToDamage === 'composite') strDmg = Math.min(mod.str, w.compositeRating ?? 0);
  if (grace && mod.dex > strDmg) strDmg = mod.dex; // Slashing Grace: Dex instead of Str to damage
  const dmgMods = sumModifiers(mods, 'damage') + (def.kind === 'melee' ? sumModifiers(mods, 'meleeDamage') : 0);
  const flat = strDmg + enh + (featFor('weapon_specialization') ? 2 : 0) + wt + dmgMods + broken;
  // Monks and brawlers share the unarmed strike damage table (1d6, 1d8 at 4th for Medium).
  const baseDice = def.id === 'unarmed' && (ctx.sheet.classId === 'monk' || ctx.sheet.classId === 'brawler') ? monkUnarmedDice(ctx.sheet.level) : def.dmg;
  // Gravity Bow / Lead Blades: damage as if the weapon were one size larger.
  const bigger = sumModifiers(mods, def.kind === 'melee' ? 'weaponSizeMelee' : 'weaponSizeRanged') > 0 && def.id !== 'unarmed';
  const SIZE_ORDER: Size[] = ['tiny', 'small', 'medium', 'large'];
  const dmgSize = bigger ? SIZE_ORDER[Math.min(SIZE_ORDER.length - 1, SIZE_ORDER.indexOf(size) + 1)] : size;
  const dice = parseDice(scaleWeaponDice(baseDice, dmgSize));
  const reach = def.reach ? (size === 'large' ? 20 : 10) : size === 'large' ? 10 : 5;

  return {
    key: offHand ? 'oh' : `w${index}`,
    name: `${enh ? `+${enh} ` : mw ? 'Masterwork ' : ''}${def.name}${w.broken ? ' (broken)' : ''}${offHand ? ' (off hand)' : ''}`,
    weaponId: def.id,
    bonus,
    dmg: addBonus(dice, flat),
    critRange: w.broken ? 20 : swt ? 21 - 2 * (21 - def.critRange) : def.critRange,
    critMult: w.broken ? 2 : def.critMult,
    kind: def.kind,
    reach: def.kind === 'melee' ? reach : 0,
    reachOnly: !!def.reach,
    rangeInc: def.rangeInc && def.kind !== 'melee' ? def.rangeInc : def.kind === 'melee' ? 0 : 10,
    twoHanded,
    light: def.hands === 'light',
    trip: !!def.trip,
    crossbow: !!def.crossbow,
    paDamagePerStep: def.kind === 'melee' ? (twoHanded ? 3 : offHand ? 1 : 2) : 0,
    sneakSides: ctx.sheet.classId === 'rogue' ? sneakSidesFor(ctx.sheet.archetype, def.id) : undefined,
    // Unarmed strikes deal nonlethal damage unless you have Improved Unarmed Strike.
    nonlethal: def.id === 'unarmed' && !feats.includes('improved_unarmed_strike') ? true : undefined,
  };
}

export function monsterStatBlock(m: MonsterDef, effects: ActiveEffect[] = []): StatBlock {
  const fx = effectMods(effects);
  const abilities = { ...m.abilities };
  for (const a of ABILITIES) abilities[a] += sumModifiers(fx, `ability:${a}`);
  const mod = Object.fromEntries(ABILITIES.map((a) => [a, abilityMod(abilities[a])])) as Record<Ability, number>;
  const sizeMod = SIZE_MOD[m.size];
  const atk = sumModifiers(fx, 'attack') + sumModifiers(fx, 'meleeAttack');
  const dmg = sumModifiers(fx, 'damage') + sumModifiers(fx, 'meleeDamage');
  const naturals: AttackProfile[] = m.attacks.map((a, i) => {
    const def = WEAPONS[a.weaponId];
    const secondary = def.natural === 'secondary';
    const onlyOne = m.attacks.length === 1;
    const strDmg = secondary ? Math.floor(mod.str / 2) : onlyOne ? Math.floor(mod.str * 1.5) : mod.str;
    const dice = parseDice(a.dmgOverride ?? scaleWeaponDice(def.dmg, m.size));
    return {
      key: `n${i}`, name: a.name, weaponId: def.id,
      bonus: (a.bonusOverride ?? m.bab + mod.str + sizeMod + (secondary ? -5 : 0)) + atk,
      dmg: addBonus(dice, strDmg + dmg), critRange: def.critRange, critMult: def.critMult, kind: 'melee',
      reach: 5, reachOnly: false, rangeInc: 0, twoHanded: false, light: true, natural: def.natural, trip: false, crossbow: false,
      paDamagePerStep: secondary ? 1 : 2,
    };
  });
  const acFx = fx.filter((x) => x.target === 'ac');
  const dodge = sumModifiers(acFx.filter((x) => x.type === 'dodge'), 'ac');
  const other = sumModifiers(acFx.filter((x) => x.type !== 'dodge'), 'ac');
  return {
    name: m.name, size: m.size, speed: m.speed + sumModifiers(fx, 'speed'), hpMax: m.hp, abilities, mod, bab: m.bab,
    ac: { base: 10 + (m.ac.armor ?? 0) + m.ac.natural + (m.ac.deflection ?? 0) + sizeMod + other, dex: mod.dex, dodge, touchBase: 10 + sizeMod + (m.ac.deflection ?? 0) + other, armor: m.ac.armor ?? 0, shield: 0, natural: m.ac.natural },
    cmb: m.bab + mod.str + SIZE_CMB[m.size],
    cmdBase: 10 + m.bab + mod.str + SIZE_CMB[m.size],
    cmdTripBonus: m.flags?.cmdTripBonus ?? 0,
    saves: { fort: m.saves.fort + sumModifiers(fx, 'fort'), ref: m.saves.ref + sumModifiers(fx, 'ref'), will: m.saves.will + sumModifiers(fx, 'will') },
    init: mod.dex + (m.feats.includes('improved_initiative') ? 4 : 0),
    weapons: [], naturals, feats: m.feats, sneakDice: 0, flags: { pounce: m.flags?.pounce },
    // Beasts: ranks ≈ HD in Perception and Stealth (close to their Bestiary numbers).
    skills: {
      acrobatics: mod.dex, bluff: mod.cha, senseMotive: mod.wis,
      perception: (parseInt(m.hd, 10) || 1) + mod.wis,
      stealth: (parseInt(m.hd, 10) || 1) + mod.dex + 4 * ({ tiny: 2, small: 1, medium: 0, large: -1 } as const)[m.size],
      useMagicDevice: mod.cha,
    },
    summary: `${m.name} (${m.hd} HD)`, portrait: m.portrait, conScore: abilities.con,
    hd: parseInt(m.hd, 10) || 1, creatureType: m.creatureType,
    touch: { melee: m.bab + mod.str + sizeMod + atk, ranged: m.bab + mod.dex + sizeMod },
    metalArmor: false,
  };
}

export function iterativeOffsets(bab: number): number[] {
  const out = [0];
  for (let b = bab - 5; b > 0; b -= 5) out.push(b - bab);
  return out;
}

export const POINT_BUY_COST: Record<number, number> = { 7: -4, 8: -2, 9: -1, 10: 0, 11: 1, 12: 2, 13: 3, 14: 5, 15: 7, 16: 10, 17: 13, 18: 17 };

/** Arena rule (thread 155802): "you cannot lower a score below 10 to gain points for use in another ability (feel free
 *  to do it for flavor, however)". A score below 10 costs what a 10 costs: it never refunds points. */
export const pointCost = (score: number) => Math.max(0, POINT_BUY_COST[score] ?? 99);

export function pointBuyTotal(base: Record<Ability, number>): number {
  return ABILITIES.reduce((s, a) => s + pointCost(base[a]), 0);
}

export function validateSheet(sheet: CharacterSheet, opts = { pointBuy: 32 }): string[] {
  const problems: string[] = [];
  if (!RACES[sheet.raceId]?.playable) problems.push('Race is not available.');
  if (!CLASSES[sheet.classId]?.playable) problems.push('Class is locked.');
  for (const a of ABILITIES) {
    if (sheet.baseAbilities[a] < 7) problems.push(`${a.toUpperCase()} below 7 (point buy minimum).`);
    if (sheet.baseAbilities[a] > 18) problems.push(`${a.toUpperCase()} above 18 before racial modifiers.`);
  }
  const pb = pointBuyTotal(sheet.baseAbilities);
  if (pb > opts.pointBuy) problems.push(`Point buy ${pb} exceeds ${opts.pointBuy}.`);
  if (sheet.level < 1 || sheet.level > 6) problems.push('Level must be 1–6 (E6).');
  if ((sheet.preBuffs?.length ?? 0) > 5) problems.push('At most 5 pre-buff rounds (arena rule).');
  return problems;
}
