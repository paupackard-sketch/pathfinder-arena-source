// Card Codex: every spell, feat, weapon, armor, consumable, creature, class, race, arena and core rule as a game card.
// Cards are built from the engine's data tables, so new content shows up here automatically.
import { SPELLS, DOMAINS } from '../engine/data/spells';
import { SCHOOLS } from '../engine/data/schools';
import { ARCHETYPES } from '../engine/data/archetypes';
import { FEATS } from '../engine/data/feats';
import { WEAPONS, ARMORS } from '../engine/data/items';
import { CONSUMABLES } from '../engine/data/consumables';
import { MONSTERS } from '../engine/data/monsters';
import { FAMILIARS } from '../engine/data/familiars';
import { COMPANIONS } from '../engine/data/companions';
import { CLASSES } from '../engine/data/classes';
import { RACES } from '../engine/data/races';
import { ARENAS } from '../engine/data/arenas';
import { MYSTERIES, CURSES } from '../engine/data/oracle';
import { DISCOVERIES } from '../engine/data/alchemy';
import { HEXES, PATRONS } from '../engine/data/witch';
import { SLOT_LABEL, WORN } from '../engine/data/worn';
import type { CharacterSheet } from '../engine/types';

export type CardKind = 'lore' | 'spell' | 'feat' | 'weapon' | 'armor' | 'item' | 'creature' | 'class' | 'race' | 'arena' | 'rule';

export interface CardData {
  id: string;
  kind: CardKind;
  title: string;
  /** Kenney Tiny Dungeon tile index (pixel icon), or a glyph when no tile fits. */
  tile?: number;
  glyph?: string;
  /** Small line under the title: "Evocation · Wizard 1". */
  typeLine: string;
  stats: [string, string][];
  text: string;
  /** Extra footnote (forum ruling, "not in the game yet"). */
  note?: string;
  /** Searchable tags. */
  tags: string[];
}

export const KIND_LABEL: Record<CardKind, string> = {
  lore: 'Lore',
  spell: 'Spells', feat: 'Feats', weapon: 'Weapons', armor: 'Armor', item: 'Items', creature: 'Creatures',
  class: 'Classes', race: 'Races', arena: 'Arenas', rule: 'Rules',
};

/** Default pixel icon per kind (Kenney tile indices). */
export const KIND_TILE: Record<CardKind, number> = {
  lore: 4,
  spell: 130, feat: 29, weapon: 104, armor: 102, item: 115, creature: 111, class: 96, race: 99, arena: 41, rule: 66,
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const gp = (n: number) => `${n.toLocaleString()} gp`;

function weaponTile(id: string, kind: string, hands: string): number {
  if (/dagger|kukri|sickle|kama|sai/.test(id)) return 103;
  if (/rapier|short_sword|scimitar|falchion|katana|wakizashi/.test(id)) return 105;
  if (/sword|blade/.test(id)) return hands === 'two' ? 106 : 104;
  if (/greataxe|double|halberd|glaive/.test(id)) return 119;
  if (/axe/.test(id)) return 118;
  if (/hammer|maul|mace|flail|morningstar/.test(id)) return 117;
  if (/club|quarterstaff|staff/.test(id)) return 107;
  if (/spear|lance|trident|pike|javelin|longspear/.test(id)) return 131;
  if (kind === 'ranged') return 131;
  return 104;
}

const CLASS_TILE: Record<string, number> = {
  fighter: 96, barbarian: 87, wizard: 84, cleric: 100, rogue: 85, alchemist: 98, magus: 97, monk: 88, brawler: 86,
  oracle: 99, swashbuckler: 112, ranger: 99, warrior: 96, commoner: 85,
};

function spellCards(): CardData[] {
  return Object.values(SPELLS).map((s) => {
    const lv = Object.entries(s.levels).filter(([, v]) => v != null).map(([c, v]) => `${cap(c)} ${v}`).join(', ');
    const stats: [string, string][] = [['Cast', s.cast === 'full' ? 'Full round' : 'Standard'], ['Range', cap(s.range)]];
    if (s.attack) stats.push(['Attack', s.attack === 'meleeTouch' ? 'Melee touch' : 'Ranged touch']);
    if (s.save) stats.push(['Save', `${cap(s.save.type)} ${s.save.on}`]);
    if (s.area) stats.push(['Area', `${s.area.ft}-ft ${s.area.shape}`]);
    if (s.duration) {
      const d = s.duration;
      stats.push(['Duration', `${d.base ?? 0 ? d.base + (d.perLevel ? '+' : '') : ''}${d.perLevel ? `${d.perLevel}/lvl` : ''} ${d.unit}${(d.base ?? 0) + (d.perLevel ?? 0) > 1 || d.perLevel ? 's' : ''}`.trim()]);
    }
    const tile = s.tags.includes('heal') ? 115 : s.tags.includes('damage') ? 129 : s.tags.includes('buff') ? 116 : 130;
    return { id: `spell:${s.id}`, kind: 'spell' as const, title: s.name, tile, typeLine: `${cap(s.school)} · ${lv}`, stats, text: s.desc, tags: [s.school, ...s.tags, ...Object.keys(s.levels)] };
  });
}

function featCards(): CardData[] {
  return Object.values(FEATS).map((f) => ({
    id: `feat:${f.id}`, kind: 'feat' as const, title: f.name, tile: f.combat ? 29 : 66,
    typeLine: `${f.combat ? 'Combat feat' : 'General feat'}${f.param === 'weapon' ? ' · choose a weapon' : f.param === 'school' ? ' · choose a school' : ''}`,
    stats: [], text: f.desc, note: f.implemented ? undefined : 'Listed only: no effect in the game yet.',
    tags: [f.combat ? 'combat' : 'general', f.implemented ? 'implemented' : 'planned'],
  }));
}

function weaponCards(): CardData[] {
  return Object.values(WEAPONS).filter((w) => w.prof !== 'natural' && w.id !== 'unarmed').map((w) => {
    const crit = w.critRange < 20 ? `${w.critRange}–20/×${w.critMult}` : `×${w.critMult}`;
    const stats: [string, string][] = [['Damage', w.dmg], ['Critical', crit], ['Type', w.dtype], ['Cost', gp(w.cost)]];
    if (w.rangeInc) stats.push(['Range', `${w.rangeInc} ft`]);
    const props = [w.reach && 'reach', w.finesse && 'finesse', w.trip && 'trip'].filter(Boolean) as string[];
    const critWords = `Critical hit: a natural ${w.critRange < 20 ? `${w.critRange}–20` : '20'} threatens (${21 - w.critRange} in 20); confirm with a second roll for ×${w.critMult} damage.`;
    const propWords = props.map((x) => PROP_WORDS[x]).join(' ');
    const handLabel = w.hands === 'light' ? 'Light' : w.hands === 'one' ? 'One-handed' : 'Two-handed';
    return {
      id: `weapon:${w.id}`, kind: 'weapon' as const, title: w.name, tile: weaponTile(w.id, w.kind, w.hands),
      typeLine: `${cap(w.prof)} ${w.kind} · ${handLabel}`, stats,
      text: `${critWords}${propWords ? ` ${propWords}` : ''}${w.rangeInc ? ` Range increment ${w.rangeInc} ft: −2 to hit for each full increment of distance.` : ''}`, tags: [w.prof, w.kind, w.hands, ...props],
    };
  });
}

const PROP_WORDS: Record<string, string> = {
  reach: 'Reach: hits foes 10 ft away, but not adjacent ones.',
  finesse: 'Finesse: can use Dexterity instead of Strength to hit (with Weapon Finesse).',
  trip: 'Trip: you can trip with it, and drop it instead of falling if the trip fails.',
};

function wornCards(): CardData[] {
  return Object.values(WORN).map((w) => ({
    id: `item:worn_${w.id}`, kind: 'item' as const, title: w.name, tile: w.tile,
    typeLine: `Magic item · ${SLOT_LABEL[w.slot]} slot`, stats: [['Cost', gp(w.cost)], ['Slot', SLOT_LABEL[w.slot]]], text: w.desc,
    note: /protection|natural|resistance/.test(w.id) ? 'Arena rule: limited to +3.' : undefined, tags: ['magic', 'worn', w.slot],
  }));
}

function armorCards(): CardData[] {
  return Object.values(ARMORS).map((a) => ({
    id: `armor:${a.id}`, kind: 'armor' as const, title: a.name, tile: a.weight === 'shield' ? 101 : a.weight === 'heavy' ? 97 : 102,
    typeLine: a.weight === 'shield' ? 'Shield' : `${cap(a.weight)} armor`,
    stats: [['AC', signed(a.bonus)], ['Max Dex', a.maxDex >= 99 ? '—' : signed(a.maxDex)], ['Check penalty', a.acp ? `${a.acp}` : '0'], ['Cost', gp(a.cost)]],
    text: `${a.weight === 'shield' ? 'Adds its shield bonus to AC.' : `${cap(a.weight)} armor${a.weight === 'light' ? '.' : ': slows you to 20 ft (most races).'} Max Dex is the most of your Dexterity bonus that still counts toward AC.`}${a.acp ? ` Check penalty ${a.acp}: subtracted from Acrobatics, Stealth and other Strength/Dexterity skills.` : ''}`,
    tags: [a.weight],
  }));
}

function itemCards(): CardData[] {
  const out: CardData[] = Object.values(CONSUMABLES).map((c) => ({
    id: `item:${c.id}`, kind: 'item' as const, title: c.name,
    tile: c.kind === 'potion' ? (/cure/.test(c.id) ? 115 : /invis/.test(c.id) ? 128 : /bull|enlarge/.test(c.id) ? 127 : 116) : c.kind === 'thrown' ? (c.effect === 'fire' ? 127 : 126) : 113,
    typeLine: c.kind === 'potion' ? `Potion · CL ${c.cl}` : c.kind === 'thrown' ? `Thrown alchemical · ${c.rangeInc} ft` : c.kind === 'scroll' ? `Scroll · CL ${c.cl}` : c.kind === 'wand' ? `Wand · CL ${c.cl} · ${c.charges} charges` : 'Alchemical',
    stats: [['Cost', gp(c.cost)]], text: c.desc, tags: [c.kind],
  }));
  for (const [id, d] of Object.entries(DISCOVERIES)) {
    out.push({ id: `item:discovery_${id}`, kind: 'item', title: d.name, tile: 125, typeLine: 'Alchemist discovery', stats: [], text: d.desc, tags: ['alchemist', 'discovery'] });
  }
  return out;
}

const CREATURE_TILE: Record<string, number> = { lion: 111, toad: 108, rat: 123, weasel: 123, cat: 111, viper: 124, bat: 120, spider: 122 };

function creatureCards(): CardData[] {
  const out: CardData[] = Object.values(MONSTERS).map((m) => ({
    id: `creature:${m.id}`, kind: 'creature' as const, title: m.name, tile: CREATURE_TILE[m.id] ?? 111, glyph: m.portrait.glyph,
    typeLine: `${cap(m.size)} ${m.creatureType} · HD ${m.hd}`,
    stats: [['HP', `${m.hp}`], ['Speed', `${m.speed} ft`], ['BAB', signed(m.bab)], ['Saves', `F${signed(m.saves.fort)} R${signed(m.saves.ref)} W${signed(m.saves.will)}`],
      ['Str/Dex/Con', `${m.abilities.str}/${m.abilities.dex}/${m.abilities.con}`]],
    text: `${m.blurb} Attacks: ${m.attacks.map((a) => `${a.name}${a.dmgOverride ? ` ${a.dmgOverride}` : ''}`).join(', ')}.`,
    note: [m.flags?.pounce && 'Pounce', m.flags?.grab && 'Grab', m.flags?.rake && 'Rake'].filter(Boolean).join(' · ') || undefined,
    tags: [m.creatureType, m.size],
  }));
  for (const f of Object.values(FAMILIARS)) {
    out.push({
      id: `creature:familiar_${f.id}`, kind: 'creature', title: `${f.name} (familiar)`, tile: CREATURE_TILE[f.id] ?? 123, glyph: f.base.portrait.glyph,
      typeLine: 'Tiny animal · wizard familiar',
      stats: [['Speed', `${f.base.speed} ft`], ['Master', f.masterBonus], ['Saves', `F${signed(f.baseSaves.fort)} R${signed(f.baseSaves.ref)} W${signed(f.baseSaves.will)}`]],
      text: `Fights at its master's side and acts on the master's turn. It can wake a sleeping master. ${f.base.attacks.length ? `Attacks: ${f.base.attacks.map((a) => a.name).join(', ')}.` : 'It has no attacks.'}`,
      note: 'Forum rule: the bout is decided by the gladiators alone; the familiar may still be targeted.', tags: ['familiar', 'animal'],
    });
  }
  for (const c of Object.values(COMPANIONS)) {
    const ab = c.abilities;
    out.push({
      id: `creature:companion_${c.id}`, kind: 'creature', title: `${c.name} (animal companion)`, tile: 120, glyph: c.glyph,
      typeLine: `${c.size === 'small' ? 'Small' : 'Medium'} animal · oracle Primal Companion`,
      stats: [['Speed', `${c.speed} ft`], ['Attacks', c.attacks.map((a) => `${a.name.toLowerCase()} ${a.dmg}`).join(', ')], ['Abilities', `Str ${ab.str} Dex ${ab.dex} Con ${ab.con}`]],
      text: `Fights beside a Lunar oracle as a druid’s animal companion of the oracle’s level. At 4th level it grows to ${c.adv4.size}: ${c.adv4.attacks.map((a) => `${a.name.toLowerCase()} ${a.dmg}`).join(', ')}.`,
      note: 'Acts on its master’s initiative; the bout is decided by the gladiators alone.', tags: ['companion', 'animal'],
    });
  }
  return out;
}

function classCards(): CardData[] {
  const bab = { full: 'Full (+1/lvl)', threeQuarter: '¾', half: '½' } as const;
  const out: CardData[] = Object.values(CLASSES).map((c) => ({
    id: `class:${c.id}`, kind: 'class' as const, title: c.name, tile: CLASS_TILE[c.id] ?? 96,
    typeLine: `${c.npc ? 'NPC class' : 'Class'} · d${c.hd} · ${c.role}`,
    stats: [['BAB', bab[c.bab]], ['Good saves', c.goodSaves.map(cap).join(', ') || '—'], ['Armor', c.armorProf.map((p) => (p === 'tower' ? 'Tower shield' : cap(p))).join(', ') || 'None'],
      ['Unlock', c.npc ? 'Opponents only' : c.unlockWins ? `${c.unlockWins} wins` : 'Starter']],
    text: c.blurb, tags: [c.role, c.npc ? 'npc' : c.unlockWins ? 'unlock' : 'starter'],
  }));
  for (const m of Object.values(MYSTERIES)) {
    out.push({ id: `class:mystery_${m.id}`, kind: 'class', title: `${m.name} mystery`, tile: 99, typeLine: 'Oracle mystery', stats: [['Revelations', `${Object.keys(m.revelations).length}`]],
      text: `${m.desc} Revelations: ${Object.values(m.revelations).map((r) => r.name).join(', ')}.`, tags: ['oracle', 'mystery'] });
  }
  for (const h of Object.values(HEXES)) {
    out.push({ id: `class:hex_${h.id}`, kind: 'class', title: `${h.name} hex`, tile: 66, typeLine: h.major ? 'Witch major hex' : 'Witch hex',
      stats: [['Range', h.range ? `${h.range} ft` : '—'], ['Save', h.save ? (h.save === 'fort' ? 'Fortitude' : 'Will') : '—']],
      text: h.desc, note: h.major ? 'Major hexes come at 10th level by RAW; allowed here for a forum sheet.' : undefined, tags: ['witch', 'hex'] });
  }
  for (const p of Object.values(PATRONS)) {
    out.push({ id: `class:patron_${p.id}`, kind: 'class', title: `${p.name} patron`, tile: 66, typeLine: 'Witch patron', stats: [],
      text: `Patron spells: ${Object.entries(p.spells).map(([l, id]) => `${SPELLS[id]?.name ?? id} (witch ${l})`).join(', ')}.`, tags: ['witch', 'patron'] });
  }
  for (const c of Object.values(CURSES)) {
    out.push({ id: `class:curse_${c.id}`, kind: 'class', title: `${c.name} curse`, tile: 121, typeLine: 'Oracle curse', stats: [], text: c.desc, tags: ['oracle', 'curse'] });
  }
  for (const a of Object.values(ARCHETYPES)) {
    out.push({ id: `class:archetype_${a.id}`, kind: 'class', title: a.name, tile: 100, typeLine: `${a.classId[0].toUpperCase()}${a.classId.slice(1)} archetype`, stats: [], text: a.desc, tags: [a.classId, 'archetype'] });
  }
  for (const s of Object.values(SCHOOLS)) {
    out.push({ id: `class:school_${s.id}`, kind: 'class', title: s.id === 'universalist' ? 'Universalist wizard' : `${s.name} school`, tile: 100, typeLine: 'Wizard arcane school',
      stats: s.id === 'universalist' ? [] : [['Extra slot', 'one per spell level, for a school spell'], ['Opposition', 'two schools; their spells take two slots']],
      text: `${s.blurb} ${s.powers.map((p) => `${p.name}: ${p.desc}`).join(' ')}`, tags: ['wizard', 'school'] });
  }
  for (const [id, d] of Object.entries(DOMAINS)) {
    out.push({ id: `class:domain_${id}`, kind: 'class', title: `${d.name} domain`, tile: 100, typeLine: 'Cleric domain',
      stats: [['Spells', d.spells.map((s) => SPELLS[s]?.name ?? `${s.replace(/_/g, ' ')} (not in the game)`).join(', ')]], text: d.blurb + (d.power ? ` Power: ${d.power.name}. ${d.power.desc}` : ''), tags: ['cleric', 'domain'] });
  }
  return out;
}

const TRAIT_STATUS: Record<string, string> = { in: 'In the game', flavour: 'No effect in an arena bout', later: 'Not in the game yet' };
const slug = (s: string) => s.toLowerCase().replace(/(alternate)/, '').trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
/** Card id of one racial trait: shared by races whose trait has the same name and rule text. */
export function raceTraitCardId(raceId: string, traitName: string): string {
  const t = RACES[raceId]?.traits.find((x) => x.name === traitName);
  if (!t) return `race:${raceId}`;
  const twins = Object.values(RACES).filter((r) => r.traits.some((x) => x.name === t.name && x.text !== t.text));
  return twins.length ? `race:trait_${slug(t.name)}_${raceId}` : `race:trait_${slug(t.name)}`;
}

function raceCards(): CardData[] {
  const out: CardData[] = Object.values(RACES).map((r) => {
    const mods = Object.entries(r.abilityMods).map(([a, v]) => `${signed(v!)} ${a.toUpperCase()}`).join(', ') || (r.flexibleBonus ? '+2 to one' : '—');
    const kind = r.creatureType === 'outsider' ? 'native outsider' : r.creatureType ?? 'humanoid';
    return {
      id: `race:${r.id}`, kind: 'race' as const, title: r.name, tile: 99,
      typeLine: `${cap(r.size)} ${kind} · speed ${r.speed} ft`,
      stats: [['Abilities', mods], ...(r.weaponFamiliarity ? [['Weapons', r.weaponFamiliarity.map((w) => WEAPONS[w]?.name ?? w.replace(/_/g, ' ')).join(', ')] as [string, string]] : []),
        ['Unlock', r.unlockWins ? `${r.unlockWins} wins` : 'Core race']],
      text: r.traits.filter((t) => !t.name.startsWith('+')).map((t) => t.name).join(' · '), tags: [r.unlockWins ? 'forum' : 'core', r.size],
    };
  });
  // One card per racial trait (ability modifiers are on the race card itself).
  const seen = new Map<string, CardData>();
  for (const r of Object.values(RACES)) for (const t of r.traits) {
    if (t.name.startsWith('+')) continue;
    const id = raceTraitCardId(r.id, t.name);
    const have = seen.get(id);
    if (have) { have.tags.push(r.name.toLowerCase()); have.typeLine += `, ${r.name}`; continue; }
    seen.set(id, { id, kind: 'race', title: t.name, tile: 99, typeLine: `Racial trait · ${r.name}`, stats: [['Status', TRAIT_STATUS[t.status]]],
      text: t.text, note: t.note, tags: ['racial trait', t.status, r.name.toLowerCase()] });
  }
  return [...out, ...seen.values()];
}

function arenaCards(): CardData[] {
  return Object.values(ARENAS).sort((a, b) => a.number - b.number).map((a) => ({
    id: `arena:${a.id}`, kind: 'arena' as const, title: `${a.number}. ${a.name}`, tile: a.style === 'sand' ? 48 : 41,
    typeLine: `${a.width}×${a.height} squares · ${a.lighting}`,
    stats: [['Size', `${a.width * 5}×${a.height * 5} ft`], ...(a.beast ? [['Beast', 'Arena lion'] as [string, string]] : [])],
    text: a.description, note: a.rules.length ? a.rules.join(' ') : undefined, tags: [a.style, a.beast ? 'lion' : 'duel'],
  }));
}

/** Core combat rules as cards (PF1 Core Rulebook plus the forum's council rulings used by this game). */
export const RULE_CARDS: Omit<CardData, 'kind' | 'tags'>[] = [
  { id: 'rule:turn', title: 'Your turn', tile: 66, typeLine: 'Action economy', stats: [['Standard', '1'], ['Move', '1'], ['Swift', '1'], ['Free', 'any']],
    text: 'Each turn you get a standard action, a move action and a swift action, or one full-round action instead of the standard and move. You can trade the standard action for a second move action.' },
  { id: 'rule:initiative', title: 'Initiative', tile: 66, typeLine: 'Start of combat', stats: [['Roll', 'd20 + Dex + misc']],
    text: 'Everyone rolls initiative; the highest acts first. Until you act you are flat-footed: no Dex bonus to AC and no attacks of opportunity.' },
  { id: 'rule:attack', title: 'Attack roll', tile: 104, typeLine: 'Standard action', stats: [['Melee', 'd20 + BAB + Str'], ['Ranged', 'd20 + BAB + Dex']],
    text: 'Meet or beat the target\'s AC to hit. A natural 20 always hits and a natural 1 always misses.' },
  { id: 'rule:full_attack', title: 'Full attack', tile: 104, typeLine: 'Full-round action', stats: [['Iteratives', 'at BAB +6']],
    text: 'Use your whole turn to make every attack you are entitled to: extra attacks from a high BAB, two-weapon fighting, flurry. You may still take a 5-foot step.' },
  { id: 'rule:critical', title: 'Critical hits', tile: 105, typeLine: 'Threat and confirm', stats: [['Threat', 'weapon range'], ['Confirm', 'second attack roll']],
    text: 'Roll in the weapon\'s threat range, then roll again against the same AC. If the second roll hits, multiply the weapon damage. Sneak attack and other extra dice are not multiplied.' },
  { id: 'rule:aoo', title: 'Attack of opportunity', tile: 103, typeLine: 'Free attack, 1 per round', stats: [['Triggers', 'leave a threatened square, ranged attacks, casting, drinking']],
    text: 'Moving out of a square an enemy threatens, or doing something distracting next to them, lets them make one melee attack against you. A 5-foot step or the withdraw action avoids it.' },
  { id: 'rule:charge', title: 'Charge', tile: 106, typeLine: 'Full-round action', stats: [['Bonus', '+2 attack'], ['Penalty', '−2 AC'], ['Move', 'up to 2× speed']],
    text: 'Move in a straight line to the closest square from which you can attack, then make one melee attack. You need line of sight to the target at the start, and the path must be clear: no walls, corners, creatures or difficult terrain on it. You must move at least 10 ft, and you can’t take a 5-foot step in the same round. With base attack bonus +1 you can draw a weapon on the way if the charge is no longer than your speed. If you can only take a standard action (staggered), you charge up to your speed only.',
    note: 'A wall corner between you and the foe blocks the charge: you cannot cut corners.' },
  { id: 'rule:five_foot', title: '5-foot step', tile: 66, typeLine: 'No action', stats: [['Distance', '5 ft']],
    text: 'Once per round, if you have not otherwise moved, step one square. It does not provoke attacks of opportunity. Not into difficult terrain.' },
  { id: 'rule:flanking', title: 'Flanking', tile: 85, typeLine: 'Teamwork', stats: [['Bonus', '+2 attack']],
    text: 'When you and an ally threaten the same foe from opposite sides, you both get +2 on melee attacks against it, and a rogue can sneak attack.' },
  { id: 'rule:defensive', title: 'Fight defensively', tile: 102, typeLine: 'With an attack', stats: [['Attack', '−4'], ['AC', '+2 dodge']],
    text: 'Take −4 on attack rolls this turn to gain +2 dodge AC until your next turn. Total defense instead gives +4 dodge AC and no attacks.' },
  { id: 'rule:cast_defensive', title: 'Casting defensively', tile: 130, typeLine: 'Concentration check', stats: [['DC', '15 + 2× spell level']],
    text: 'Cast without provoking an attack of opportunity by passing a concentration check (d20 + caster level + casting stat). Fail and the spell is lost.' },
  { id: 'rule:cover', title: 'Cover and concealment', tile: 40, typeLine: 'Defense', stats: [['Cover', '+4 AC'], ['Concealment', '20% miss']],
    text: 'A wall corner or creature between you and the attacker gives cover. Fog, darkness or smoke gives concealment: each attack has a 20% chance to miss (50% for total concealment).' },
  { id: 'rule:maneuvers', title: 'Combat maneuvers', tile: 86, typeLine: 'CMB vs CMD', stats: [['CMB', 'BAB + Str + size'], ['CMD', '10 + BAB + Str + Dex + size']],
    text: 'Trip, disarm, sunder, bull rush, grapple and dirty trick are attack rolls against the target\'s CMD. Without the Improved feat they provoke an attack of opportunity.' },
  { id: 'rule:grapple', title: 'Grapple', tile: 86, typeLine: 'Combat maneuver', stats: [['Grappled', '−4 Dex, −2 attack'], ['Escape', 'CMB or Escape Artist']],
    text: 'A successful grapple holds both creatures in place. Each round the grappler may move, damage or pin the foe; the grappled creature can try to break free.' },
  { id: 'rule:dying', title: 'Dying and defeat', tile: 121, typeLine: 'Hit points', stats: [['0 HP', 'disabled'], ['Below 0', 'dying'], ['Dead', '−Con']],
    text: 'At 0 HP you can take only one move or standard action. Below 0 you fall unconscious and dying. The gladiator left standing wins the bout.' },
  { id: 'rule:cdg', title: 'Coup de grace', tile: 103, typeLine: 'Full-round action', stats: [['Hit', 'automatic critical'], ['Save', 'Fort DC 10 + damage']],
    text: 'Against a helpless foe (asleep, paralyzed, unconscious), an adjacent attacker automatically scores a critical hit. The target must make a Fortitude save or die.',
    note: 'House-rule toggle in Settings: maximized dice × crit multiplier.' },
  { id: 'rule:cage', title: 'The arena cage', tile: 76, typeLine: 'Forum arena rule', stats: [['Edge', 'death ward cage']],
    text: 'The arena edge is a magical cage. Stepping into it is deadly, so the AI never does it on purpose; the coach warns beginners.' },
  { id: 'rule:hero_points', title: 'Hero points', tile: 29, typeLine: 'Optional (APG)', stats: [['Per bout', '1–3']],
    text: 'Spend a hero point to reroll a d20 or get +8 before rolling. On in the campaign\'s gentle modes; off by default in Sandbox (forum rules).' },
  { id: 'rule:e6', title: 'E6: level 6 cap', tile: 66, typeLine: 'Arena rule', stats: [['Max level', '6'], ['After 6', 'a feat per 5,000 XP']],
    text: 'Gladiators stop at 6th level. After that, every 5,000 XP gives a new feat instead of a level (Scoreboard rule).' },
  { id: 'rule:rewards', title: 'Bout rewards', tile: 91, typeLine: 'Scoreboard rule', stats: [['Win', '1,000 XP + 500 gp × level'], ['Loss', '500 XP + 200 gp × level']],
    text: 'After each bout both gladiators earn XP and gold based on the level they started at. Winners earn more.' },
  { id: 'rule:move', title: 'Move', tile: 66, typeLine: 'Move action', stats: [['Distance', 'your speed'], ['Double move', 'trade your standard action']],
    text: 'Move up to your speed. Leaving a square an enemy threatens provokes an attack of opportunity. Standing up, drawing a weapon and picking up an item are move actions too.' },
  { id: 'rule:weapons-in-hand', title: 'Drop or draw a weapon', tile: 104, typeLine: 'Free action / move action', stats: [['Drop', 'free, no AoO'], ['Draw', 'move action'], ['BAB +1', 'draw as part of a move']],
    text: 'Dropping what you hold is a free action and provokes no attack of opportunity; it lands in your square, and picking it up again is a move action that provokes. Drawing a weapon is a move action; with base attack bonus +1 or more you can draw it as part of a regular move. With BAB +1 you can also draw while charging, if the charge is no longer than your speed.' },
  { id: 'rule:double_move', title: 'Double move', tile: 66, typeLine: 'Move action + standard action', stats: [['Distance', 'up to 2× speed']],
    text: 'Use your standard action as a second move action and move up to double your speed in one go. Leaving threatened squares provokes, but each foe gets at most one attack of opportunity for your movement in a round.' },
  { id: 'rule:run', title: 'Run', tile: 66, typeLine: 'Full-round action', stats: [['Distance', '4× speed (3× in heavy armour)'], ['AC', 'lose Dex bonus until your next turn']],
    text: 'Move up to four times your speed in a straight line (three times in heavy armour). No 5-foot step, no difficult terrain, and you must see where you are going. You lose your Dexterity bonus to AC until your next turn unless you have the Run feat. Leaving threatened squares provokes.' },
  { id: 'rule:delay', title: 'Delay', tile: 102, typeLine: 'No action', stats: [['When', 'before you act this turn'], ['Effect', 'act after the next fighter']],
    text: 'Take no action now and act right after the next fighter in the order instead. Your initiative stays at that new place for the rest of the bout. You can delay again to wait longer, but you can\'t interrupt anyone.' },
  { id: 'rule:ready', title: 'Ready', tile: 102, typeLine: 'Standard action', stats: [['Trigger', 'a foe moves within reach or range'], ['Lasts', 'until your next turn']],
    text: 'Hold an attack, or a spell aimed at one foe, for the first foe who moves within your reach (or your weapon\'s first range increment, or the spell\'s range). Arena council rulings: it goes off before the foe\'s move goes on, and the foe may then finish moving or stop; against an invisible foe it goes off after their move; an attack can\'t set it off, only movement; your place in the initiative order stays the same. Readied spells and shots can still provoke.' },
  { id: 'rule:withdraw', title: 'Withdraw', tile: 66, typeLine: 'Full-round action', stats: [['Distance', 'up to 2× speed']],
    text: 'Move up to double your speed. Leaving the square you start in does not provoke from foes you can see; leaving any later threatened square still does.' },
  { id: 'rule:feint', title: 'Feint', tile: 85, typeLine: 'Standard action (move with Improved Feint)', stats: [['Check', 'Bluff vs 10 + BAB + Wis'], ['Or', '10 + Sense Motive, if higher']],
    text: 'Fool a foe you are fighting in melee. On a success they lose their Dexterity bonus to AC against your next melee attack, made before the end of your next turn.' },
  { id: 'rule:stealth', title: 'Hide and search', tile: 85, typeLine: 'Stealth vs Perception', stats: [['Hide', 'needs cover or concealment'], ['Search', 'move action']],
    text: 'You can hide only where cover or concealment hides you from your foes. Attacking unseen gives +2 to hit and the target loses its Dexterity bonus to AC. Searching (Perception) can spot a hidden foe.' },
];

/** The Codex card that explains a battle-menu entry (right-click on an action card opens it). */
export function cardIdForMenu(menuId: string): string {
  const [head, a = ''] = menuId.split(':');
  const domainOf = (power: string) => Object.entries(DOMAINS).find(([, d]) => d.power?.id === power)?.[0];
  switch (head) {
    case 'attack': return 'rule:attack';
    case 'full': case 'twf': return 'rule:full_attack';
    case 'charge': return 'rule:charge';
    case 'cdg': return 'rule:cdg';
    case 'step': return 'rule:five_foot';
    case 'move': case 'standUp': case 'pick': return 'rule:move';
    case 'draw': case 'drop': return 'rule:weapons-in-hand';
    case 'withdraw': return 'rule:withdraw';
    case 'delay': return 'rule:delay';
    case 'ready': return 'rule:ready';
    case 'doubleMove': return 'rule:double_move';
    case 'run': return 'rule:run';
    case 'totalDefense': return 'rule:defensive';
    case 'feint': return 'rule:feint';
    case 'hide': case 'search': return 'rule:stealth';
    case 'grapple': case 'escape': return 'rule:grapple';
    case 'trip': case 'mnv': case 'shake': case 'flex': return 'rule:maneuvers';
    case 'edge': return 'rule:cage';
    case 'wake': return 'rule:dying';
    case 'cast': case 'sla': case 'sc': case 'recall': return SPELLS[a] ? `spell:${a}` : 'rule:cast_defensive';
    case 'item': return CONSUMABLES[a] ? `item:${a}` : 'rule:move';
    case 'bomb': case 'mutagen': return 'class:alchemist';
    case 'rage': return 'class:barbarian';
    case 'perf': case 'sug': return 'class:bard';
    case 'luck': return 'class:archetype_archaeologist';
    case 'flurry': case 'stun': case 'ko': case 'ki': return 'class:monk';
    case 'arcane': return 'class:magus';
    case 'swash': return 'class:swashbuckler';
    case 'bond': return 'class:ranger';
    case 'channel': return 'class:cleric';
    case 'smite': return 'feat:channel_smite';
    case 'rev': return 'class:mystery_waves';
    case 'flicker': return 'class:mystery_whimsy';
    case 'moon': return 'class:mystery_lunar';
    case 'school': { const s = Object.values(SCHOOLS).find((x) => x.power === a); return s ? `class:school_${s.id}` : 'class:wizard'; }
    case 'hex': return HEXES[a] ? `class:hex_${a}` : 'class:witch';
    case 'power': { const d = domainOf(a); return d ? `class:domain_${d}` : 'class:cleric'; }
    default: return 'rule:turn';
  }
}

/** The card itself (or the "Your turn" card when the id is unknown). */
export function cardForMenu(menuId: string): CardData {
  const all = allCards();
  const id = cardIdForMenu(menuId);
  return all.find((c) => c.id === id) ?? all.find((c) => c.id === 'rule:turn')!;
}


/** The arena’s story, paraphrased from the forum’s Colosseum introduction (see planning/LORE.md). */
export const LORE_CARDS: Omit<CardData, 'kind' | 'tags'>[] = [
  { id: 'lore:colosseum', title: 'The Colosseum of Sparn', tile: 4, typeLine: 'Place', stats: [['Height', 'nearly 200 m'], ['Storeys', '3']],
    text: 'A vast amphitheatre ringed by arches and columns, where merchants, fans, politicians and gladiators mingle. Bronze statues of honoured champions watch from the upper arches. Under the sand floor, tunnels and cages hold beasts and waiting fighters.' },
  { id: 'lore:temple', title: 'Temple of Athena', tile: 41, typeLine: 'Place', stats: [['Arenas', 'one pocket each']],
    text: 'Beside the Colosseum stands Athena’s temple. The goddess of war made a pocket world for every special arena: a campsite, a shifting labyrinth, ice, a pit of blades, the treetops. Only gladiators may step inside.' },
  { id: 'lore:pact', title: "Athena’s pact", tile: 29, typeLine: 'Legend', stats: [['Fallen', 'reborn'], ['Victors', 'glory and rewards']],
    text: 'The emperor promised Athena a spectacle of war, but champions would soon run out. So Athena decreed that the slain are reborn to try again, while victors keep their glory and climb to stronger foes.' },
  { id: 'lore:cage', title: 'The edge of the world', tile: 76, typeLine: 'Legend', stats: [],
    text: 'Each pocket arena ends in a wall of Athena’s magic. Gladiators who touch it die on the spot, so fighters keep well away from the edge.' },
  { id: 'lore:oil_brothers', title: 'Socket and Gearing', tile: 98, typeLine: 'The Oil brothers · gnomes', stats: [['Post', 'front arch']],
    text: 'Two gnomes sell tickets and keep the books and the gladiator registry. New fighters are sent round to the east door.' },
  { id: 'lore:fonjo', title: 'Fonjo the imp', tile: 110, typeLine: 'Gatekeeper · fey', stats: [['Post', 'east door']],
    text: 'A chubby red imp with hummingbird wings checks every gladiator’s gear and purpose. He is grumpy but funny. Don’t touch the lion-ring handles on his door without asking: they bite.' },
  { id: 'lore:goblins', title: 'The feywild goblins', tile: 108, typeLine: 'Arena staff', stats: [['Jobs', 'sweep, serve, tend beasts']],
    text: 'Athena hired a band of goblins to run the place: they sweep the arcade, serve food and drink, feed the beasts and rebuild the arena between bouts. One sad goblin is always sweeping the main gate, lost in thought.' },
  { id: 'lore:divination', title: 'Divination stations', tile: 31, typeLine: 'Watching the games', stats: [['Ways', 'tablet, wall, hologram']],
    text: 'Fans watch every arena on magic tablets, wall pictures or life-size holograms. The rule for spectators: talk about what a gladiator did, never about what they should do next.' },
  { id: 'lore:pelican_post', title: 'The Pelican Post', tile: 72, typeLine: 'Newspaper', stats: [],
    text: 'The arena’s gossip paper prints gladiator stories, interviews and bout reports.' },
];

let cache: CardData[] | null = null;
export function allCards(): CardData[] {
  if (cache) return cache;
  cache = [
    ...LORE_CARDS.map((r) => ({ ...r, kind: 'lore' as const, tags: ['lore'] })),
    ...RULE_CARDS.map((r) => ({ ...r, kind: 'rule' as const, tags: ['rule'] })),
    ...classCards(), ...raceCards(), ...spellCards(), ...featCards(), ...weaponCards(), ...armorCards(), ...itemCards(), ...wornCards(), ...creatureCards(), ...arenaCards(),
  ];
  return cache;
}

export function searchCards(cards: CardData[], kind: CardKind | 'all', q: string): CardData[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return cards.filter((c) => (kind === 'all' || c.kind === kind) && words.every((w) =>
    c.title.toLowerCase().includes(w) || c.typeLine.toLowerCase().includes(w) || c.text.toLowerCase().includes(w) || c.tags.some((t) => t.toLowerCase().includes(w))));
}

/** Pixel icon (Kenney tile) for a battle-menu entry, so actions read at a glance. */
export function menuIcon(id: string, group?: string): number {
  const [head, rest = ''] = id.split(':');
  const spellIcon = () => { const s = SPELLS[rest]; return !s ? 130 : s.tags.includes('heal') ? 115 : s.tags.includes('damage') ? 129 : s.tags.includes('buff') ? 116 : 130; };
  switch (head) {
    case 'moon': return 66;
    case 'school': return 130;
    case 'flicker': return 115;
    case 'hex': return 66;
    case 'attack': case 'full': case 'twf': case 'power': case 'draw': case 'drop': case 'pick': return WEAPONS[rest] ? weaponTile(rest, WEAPONS[rest].kind, WEAPONS[rest].hands) : 104;
    case 'charge': return 106;
    case 'flurry': case 'ki': case 'stun': case 'ko': return 88;
    case 'cdg': return 103;
    case 'move': case 'withdraw': case 'doubleMove': case 'run': case 'step': case 'stand': case 'edge': return 66;
    case 'total': case 'shake': return 102;
    case 'cast': case 'sla': case 'recall': case 'sc': return spellIcon();
    case 'channel': case 'smite': return 115;
    case 'rev': case 'arcane': case 'bond': return 130;
    case 'bomb': return 127;
    case 'item': return CONSUMABLES[rest]?.kind === 'potion' ? 115 : 126;
    case 'mutagen': return 125;
    case 'rage': return 87;
    case 'perf': case 'sug': return 105;
    case 'luck': return 105;
    case 'hide': case 'search': case 'feint': return 85;
    case 'wake': return 121;
    case 'swash': return 105;
    default: return group === 'maneuver' || /grapple|trip|escape|mnv|flex/.test(head) ? 86 : group === 'spell' ? 130 : group === 'item' ? 115 : 66;
  }
}

/** A gladiator's own deck: every Codex card their build uses (class, race, powers, feats, spells, gear), in that order. */
export function gladiatorDeck(sb: CharacterSheet): CardData[] {
  const ids: string[] = [`class:${sb.classId}`, `race:${sb.raceId}`];
  if (sb.mystery) ids.push(`class:mystery_${sb.mystery}`);
  if (sb.curse) ids.push(`class:curse_${sb.curse}`);
  if (sb.patron) ids.push(`class:patron_${sb.patron}`);
  if (sb.archetype && ARCHETYPES[sb.archetype]) ids.push(`class:archetype_${sb.archetype}`);
  for (const d of sb.domains ?? []) ids.push(`class:domain_${d}`);
  for (const h of sb.hexes ?? []) ids.push(`class:hex_${h}`);
  for (const d of sb.discoveries ?? []) ids.push(`item:discovery_${d}`);
  if (sb.familiar) ids.push(`creature:familiar_${sb.familiar}`);
  if (sb.companion) ids.push(`creature:companion_${sb.companion.id}`);
  for (const f of sb.feats) ids.push(`feat:${f.split(':')[0]}`);
  for (const s of [...(sb.spells ?? []).flat(), ...(sb.spellsKnown ?? []).flat()]) ids.push(`spell:${s.split('+')[0]}`);
  for (const w of sb.weapons) ids.push(`weapon:${w.id}`);
  if (sb.armor) ids.push(`armor:${sb.armor.id}`);
  if (sb.shield) ids.push(`armor:${sb.shield.id}`);
  for (const w of sb.worn ?? []) ids.push(`item:worn_${w}`);
  for (const i of sb.items ?? []) ids.push(`item:${i}`);
  const byId = new Map(allCards().map((c) => [c.id, c]));
  const out: CardData[] = [];
  for (const id of new Set(ids)) { const c = byId.get(id); if (c) out.push(c); }
  return out;
}
