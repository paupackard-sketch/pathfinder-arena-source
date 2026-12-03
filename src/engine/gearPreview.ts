// Market helpers: plain-words stat rows, weapon averages (hit, damage, crits, damage per round) and a before/after
// preview of a purchase. Pure functions over buildStatBlock, so the numbers are the same ones the battle uses.
import { buildStatBlock } from './character';
import { CLASSES, isProficient } from './data/classes';
import { armorProficient } from './data/feats';
import { SLOT_LABEL, WORN } from './data/worn';
import { ARMORS, WEAPONS } from './data/items';
import type { AttackProfile, CharacterSheet, StatBlock } from './types';
import { raceProficient } from './data/races';
import type { ShopLine } from './campaign';

export const ACP_TEXT =
  'ACP (armor check penalty): heavier armor and shields get in the way. The number is subtracted from Strength- and ' +
  'Dexterity-based skill checks such as Acrobatics and Stealth (so Acrobatics to tumble past foes gets harder).';
export const MAX_DEX_TEXT = 'Max Dex: the most of your Dexterity bonus that still counts toward AC while wearing this armor.';

const avgDice = (p: AttackProfile) => p.dmg.terms.reduce((s, t) => s + (t.count * (t.sides + 1)) / 2, 0) + p.dmg.bonus;

/** A typical arena foe's AC at this level (used for the averages; about what the NPC ladder wears). */
export const typicalAC = (level: number) => 14 + level;

export interface WeaponMath {
  avgDamage: number; // one hit
  hitChance: number; // vs targetAC, 0..1 (natural 1 misses, natural 20 hits)
  threatChance: number; // a roll in the threat range that also hits
  critDamage: number; // average damage of a confirmed crit
  dpr: number; // average damage per attack, crits included
  targetAC: number;
  critText: string; // plain words
}

/** Averages for one attack with this profile against `targetAC`. */
export function weaponMath(p: AttackProfile, targetAC: number): WeaponMath {
  const need = targetAC - p.bonus; // d20 roll needed
  const hitFaces = Math.max(1, Math.min(19, 21 - need)); // nat 20 always hits, nat 1 always misses
  const hitChance = hitFaces / 20;
  const threatFaces = Math.min(21 - p.critRange, hitFaces);
  const threatChance = threatFaces / 20;
  const avg = avgDice(p);
  const critDamage = avg * p.critMult; // PF1: dice and static bonuses are multiplied
  const dpr = hitChance * avg + threatChance * hitChance * (critDamage - avg);
  const range = p.critRange < 20 ? `${p.critRange}–20` : '20';
  const critText = `Critical hit: a natural ${range} on the attack roll${p.critRange < 20 ? ` (${21 - p.critRange} chances in 20)` : ' (1 chance in 20)'} threatens a critical; ` +
    `roll again to confirm and it deals ×${p.critMult} damage (about ${round1(critDamage)} instead of ${round1(avg)}).`;
  return { avgDamage: avg, hitChance, threatChance, critDamage, dpr, targetAC, critText };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export interface StatRow {
  key: string;
  icon: string;
  label: string;
  value: number;
  text: string; // formatted value
  /** +1: higher is better; −1: lower is better (none so far); 0: neutral. */
  better: 1 | -1 | 0;
  explain: string;
}

/** The stats the market can change, in plain words. */
export function gearRows(sheet: CharacterSheet, sb: StatBlock = buildStatBlock(sheet)): StatRow[] {
  const ac = sb.ac.base + sb.ac.dex + sb.ac.dodge;
  const touch = sb.ac.touchBase + sb.ac.dex + sb.ac.dodge;
  const main = sb.weapons[0];
  const acp = acpOf(sheet);
  const rows: StatRow[] = [
    { key: 'ac', icon: '🛡️', label: 'Armor Class', value: ac, text: `${ac}`, better: 1, explain: 'What a foe must roll (d20 + attack bonus) to hit you. Armor, shield and Dexterity raise it.' },
    { key: 'touch', icon: '✋', label: 'Touch AC', value: touch, text: `${touch}`, better: 1, explain: 'AC against touch spells and rays: armor and shields don’t count, Dexterity does.' },
    { key: 'ff', icon: '😵', label: 'Flat-footed AC', value: sb.ac.base, text: `${sb.ac.base}`, better: 1, explain: 'AC when caught off guard (before you act, or against an unseen foe): no Dexterity bonus.' },
    { key: 'hp', icon: '❤️', label: 'Hit points', value: sb.hpMax, text: `${sb.hpMax}`, better: 1, explain: 'How much damage you can take before you fall. Constitution adds 1 per level for each +1 modifier.' },
    { key: 'fort', icon: '💪', label: 'Fortitude save', value: sb.saves.fort, text: sgn(sb.saves.fort), better: 1, explain: 'Resists poison, disease and body-wrecking magic (stinking cloud, Agony).' },
    { key: 'ref', icon: '🏃', label: 'Reflex save', value: sb.saves.ref, text: sgn(sb.saves.ref), better: 1, explain: 'Dodges area effects such as fireballs, webs and alchemist bombs.' },
    { key: 'will', icon: '🧠', label: 'Will save', value: sb.saves.will, text: sgn(sb.saves.will), better: 1, explain: 'Resists mind magic: sleep, Slumber, hold person, command, fear.' },
    { key: 'cmd', icon: '🤼', label: 'CMD', value: sb.cmdBase + sb.mod.dex + sb.ac.dodge, text: `${sb.cmdBase + sb.mod.dex + sb.ac.dodge}`, better: 1, explain: 'Combat Maneuver Defense: what a foe must beat to trip, disarm, grapple or bull rush you.' },
    { key: 'init', icon: '⏱️', label: 'Initiative', value: sb.init, text: sgn(sb.init), better: 1, explain: 'Added to a d20 at the start of the bout: higher acts first.' },
    { key: 'speed', icon: '👣', label: 'Speed', value: sb.speed, text: `${sb.speed} ft`, better: 1, explain: 'How far one move action takes you. Medium and heavy armor slow most races to 20 ft.' },
    { key: 'acp', icon: '🤸', label: 'Armor check penalty', value: acp, text: acp ? `${acp}` : '0', better: 1, explain: ACP_TEXT },
    { key: 'acrobatics', icon: '🌀', label: 'Acrobatics', value: sb.skills.acrobatics, text: sgn(sb.skills.acrobatics), better: 1, explain: 'Tumble past foes without provoking attacks of opportunity. Armor check penalty applies.' },
    { key: 'stealth', icon: '🥷', label: 'Stealth', value: sb.skills.stealth, text: sgn(sb.skills.stealth), better: 1, explain: 'Hide from foes. Armor check penalty applies.' },
  ];
  if (main) {
    const m = weaponMath(main, typicalAC(sheet.level));
    rows.push(
      { key: 'attack', icon: '🎯', label: `Attack (${main.name})`, value: main.bonus, text: sgn(main.bonus), better: 1, explain: `Added to your d20 roll to hit. Against AC ${m.targetAC} you hit ${Math.round(m.hitChance * 100)}% of the time.` },
      { key: 'damage', icon: '💥', label: 'Average damage per hit', value: round1(m.avgDamage), text: `${round1(m.avgDamage)}`, better: 1, explain: `Average of the damage dice plus bonuses (Strength, enhancement…).` },
      { key: 'crit', icon: '⚡', label: 'Average critical hit', value: round1(m.critDamage), text: `${round1(m.critDamage)}`, better: 1, explain: m.critText },
      { key: 'dpr', icon: '📈', label: `Damage per attack vs AC ${m.targetAC}`, value: round1(m.dpr), text: `${round1(m.dpr)}`, better: 1, explain: 'Average damage of one attack against a typical foe at your level, counting misses and critical hits.' },
    );
  }
  return rows;
}

export function acpOf(sheet: CharacterSheet): number {
  const a = sheet.armor ? ARMORS[sheet.armor.id]?.acp ?? 0 : 0;
  const s = sheet.shield ? ARMORS[sheet.shield.id]?.acp ?? 0 : 0;
  // masterwork / magic armor reduces ACP by 1 (never below 0)
  const fix = (v: number, enh?: number) => (enh ? Math.min(0, v + 1) : v);
  return fix(a, sheet.armor?.enh) + fix(s, sheet.shield?.enh);
}

/** The sheet as it would be after buying `line` (a new weapon is put in hand to compare). */
export function sheetAfter(sheet: CharacterSheet, line: ShopLine): CharacterSheet {
  const s: CharacterSheet = structuredClone(sheet);
  if (line.kind === 'weapon') s.weapons = [{ id: line.id, ...(line.enh ? { enh: line.enh, mw: true } : {}) }, ...s.weapons];
  else if (line.kind === 'armor') s.armor = { id: line.id, ...(line.enh ? { enh: line.enh } : {}) };
  else if (line.kind === 'shield') s.shield = { id: line.id, ...(line.enh ? { enh: line.enh } : {}) };
  else if (line.kind === 'worn') { const slot = WORN[line.id].slot; s.worn = [...(s.worn ?? []).filter((id) => WORN[id]?.slot !== slot), line.id]; }
  return s;
}

export interface PreviewRow extends StatRow { before: number; beforeText: string; delta: number; good: boolean | null }
export interface Preview { rows: PreviewRow[]; warnings: string[]; notes: string[] }

/** Before/after rows for a purchase, only the stats that change (plus the weapon rows for weapons). */
export function previewPurchase(sheet: CharacterSheet, line: ShopLine): Preview {
  const warnings: string[] = [];
  const notes: string[] = [];
  if (line.kind === 'item') return { rows: [], warnings, notes };
  const before = gearRows(sheet);
  const after = gearRows(sheetAfter(sheet, line));
  const rows: PreviewRow[] = [];
  for (const a of after) {
    const b = before.find((x) => x.key === a.key);
    const delta = round1(a.value - (b?.value ?? 0));
    const weaponRow = ['attack', 'damage', 'crit', 'dpr'].includes(a.key);
    if (!delta && !(line.kind === 'weapon' && weaponRow)) continue;
    rows.push({ ...a, label: a.key === 'attack' ? 'Attack bonus' : a.label, before: b?.value ?? 0, beforeText: b?.text ?? '—', delta, good: delta === 0 ? null : delta * (a.better || 1) > 0 });
  }
  const cls = CLASSES[sheet.classId];
  if (line.kind === 'armor' || line.kind === 'shield') {
    const def = ARMORS[line.id];
    const prof = armorProficient(cls.id, sheet.feats, def);
    if (!prof) warnings.push(`A ${cls.name.toLowerCase()} isn't trained in ${def.tower ? 'tower shields' : def.weight === 'shield' ? 'shields' : `${def.weight} armor`}.`);
    if (def.tower) warnings.push('Tower shield: −2 on attack rolls and max Dex +2 while you carry it.');
    if (def.weight !== 'shield') {
      const dex = buildStatBlock(sheet).mod.dex;
      if (def.maxDex < dex) warnings.push(`Max Dex ${def.maxDex}: ${dex - def.maxDex} point${dex - def.maxDex === 1 ? '' : 's'} of your Dexterity bonus (+${dex}) won't count toward AC.`);
      if (sheet.armor) notes.push(`Replaces your ${ARMORS[sheet.armor.id].name.toLowerCase()} (sold back at half price).`);
    } else if (sheet.shield) notes.push(`Replaces your ${ARMORS[sheet.shield.id].name.toLowerCase()} (sold back at half price).`);
    if (['wizard', 'witch'].includes(cls.id) && def.weight !== 'shield') notes.push('Arcane casters in armor risk spell failure by the rules (not modelled yet).');
  } else if (line.kind === 'worn') {
    const def = WORN[line.id];
    const old = (sheet.worn ?? []).find((id) => WORN[id]?.slot === def.slot);
    if (old === line.id) warnings.push('You already wear this.');
    else if (old) notes.push(`${SLOT_LABEL[def.slot]} slot: replaces your ${WORN[old].name} (sold back at half price).`);
    if (!rows.length && old !== line.id) notes.push('No change to the stats shown here (it may still help your spells or skills).');
  } else if (line.kind === 'weapon') {
    const w = WEAPONS[line.id];
    if (!(w.prof === 'natural' || isProficient(cls, w.id, w.prof) || raceProficient(sheet.raceId, w.id) || sheet.favoredWeapon === w.id || sheet.martialWeapon === w.id)) warnings.push(`Not proficient: −4 to attack rolls with a ${w.name.toLowerCase()}.`);
    notes.push('Compared as if you wield it instead of your current weapon. It is added to your gear; choose what is in hand at the start of a bout under Your gear.');
  }
  return { rows, warnings, notes };
}
