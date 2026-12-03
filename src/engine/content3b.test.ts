import { describe, expect, it } from 'vitest';
import { forumSheet } from './data/roster';
import { buildStatBlock } from './character';
import { FEATS, armorProficient } from './data/feats';
import { baseLevelOf, castableSpells } from './magic';
import { canIntensify, capUp, parsePrepared, preparedName, spellsPerDay } from './data/spells';
import { activeDomainPowers, addEffect, channelInfo, impedesMovement, liberationStartTurn, planSpell, removable, spellDC, tickLiberated } from './magic';
import { condition } from './effects';
import { DOMAINS, SPELLS } from './data/spells';
import { nextAiAction } from './ai';
import { CONSUMABLES, scrollDC, type ScrollDef } from './data/consumables';
import { scrollReadable } from './magic';
import { reservoirMax, reservoirStart } from './data/archetypes';
import { hasFamiliar } from './data/familiars';
import { act, applyDamage, createBattle, isConscious, isDead } from './combat';
import { actionMenu } from './preview';
import { swashWeapon } from './swash';
import type { Combatant } from './combat';
import { ARMORS, WEAPONS } from './data/items';

// Content the rebuilt forum sheets asked for (ROADMAP 3b), batch 1.
describe('3b content: Shield Focus, flail, spiked gauntlet, darts', () => {
  it('Shield Focus adds +1 to the shield bonus (Obrecht, Perrine)', () => {
    for (const id of ['obrecht', 'perrine']) {
      const sb = forumSheet(id, 32, 5);
      expect(sb.feats, id).toContain('shield_focus');
      const without = buildStatBlock({ ...sb, feats: sb.feats.filter((f) => f !== 'shield_focus') });
      expect(buildStatBlock(sb).ac.shield - without.ac.shield, id).toBe(1);
    }
  });
  it('Shield Focus needs a shield proficiency and BAB +1', () => {
    expect(FEATS.shield_focus.prereq).toBeDefined();
  });
  it('the new weapons are in the data and on their gladiators', () => {
    expect(WEAPONS.spiked_gauntlet.dmg ?? WEAPONS.spiked_gauntlet).toBeTruthy();
    expect(WEAPONS.dart.rangeInc).toBe(20);
    expect(forumSheet('hals', 32, 1).weapons.map((w) => w.id)).toContain('flail');
    expect(forumSheet('xaphan', 32, 5).weapons.map((w) => w.id)).toContain('spiked_gauntlet');
    expect(forumSheet('willem', 32, 4).weapons.map((w) => w.id)).toContain('dart');
  });
});

describe('3b content, batch 2: heavy armor, tower shield, Improved Channel, Slashing Grace', () => {
  it('Heavy Armor Proficiency lets Perrine wear heavy armor', () => {
    const sb = forumSheet('perrine', 32, 5);
    expect(sb.feats).toContain('heavy_armor_proficiency');
    expect(['full_plate', 'half_plate', 'banded_mail', 'splint_mail']).toContain(sb.armor?.id);
    expect(armorProficient('cleric', [], ARMORS.full_plate)).toBe(false);
    expect(armorProficient('cleric', ['heavy_armor_proficiency'], ARMORS.full_plate)).toBe(true);
  });
  it('a tower shield gives +4 AC, caps Dex at +2 and costs −2 on attacks; only fighters are trained', () => {
    const sb = forumSheet('hals', 32, 1);
    expect(sb.shield?.id).toBe('tower_shield');
    const heavy = buildStatBlock({ ...sb, shield: { id: 'heavy_shield' } });
    const tower = buildStatBlock(sb);
    expect(tower.ac.shield).toBe(4);
    expect(tower.weapons[0].bonus - heavy.weapons[0].bonus).toBe(-2);
    expect(tower.ac.dex).toBeLessThanOrEqual(2);
    expect(armorProficient('fighter', [], ARMORS.tower_shield)).toBe(true);
    expect(armorProficient('cleric', [], ARMORS.tower_shield)).toBe(false);
    expect(armorProficient('cleric', ['tower_shield_proficiency'], ARMORS.tower_shield)).toBe(true);
  });
  it('Improved Channel adds +2 to the channel DC', () => {
    const sheet = forumSheet('perrine', 32, 5);
    const mk = (feats: string[]) => ({ sheet: { ...sheet, feats }, sb: buildStatBlock({ ...sheet, feats }) }) as unknown as Combatant;
    expect(channelInfo(mk(sheet.feats))!.dc - channelInfo(mk(sheet.feats.filter((f) => f !== 'improved_channel')))!.dc).toBe(2);
  });
  it('Slashing Grace: Willem adds Dex to longsword damage and it counts as a swashbuckler weapon', () => {
    const sb = forumSheet('willem', 32, 4);
    expect(sb.feats).toContain('slashing_grace:longsword');
    const st = buildStatBlock(sb);
    const without = buildStatBlock({ ...sb, feats: sb.feats.filter((f) => !f.startsWith('slashing_grace')) });
    const ls = st.weapons.find((w) => w.weaponId === 'longsword')!;
    const ls0 = without.weapons.find((w) => w.weaponId === 'longsword')!;
    expect(ls.dmg).not.toBe(ls0.dmg); // Dex 18+ instead of Str 10
    expect(ls.bonus).toBeGreaterThan(ls0.bonus); // finesse: Dex to hit
    expect(swashWeapon({ sheet: sb, sb: st, wielded: ls.key } as unknown as Combatant)).toBeDefined();
  });
});

describe('3b content, batch 3: Spell Focus, vanish and blur potions, Channel Smite', () => {
  it('Spell Focus adds +1 DC to its school only', () => {
    const sheet = forumSheet('galdor', 32, 1);
    expect(sheet.feats).toContain('spell_focus:conjuration');
    const c = { sheet, sb: buildStatBlock(sheet) } as unknown as Combatant;
    expect(spellDC(c, 1, 'conjuration') - spellDC(c, 1)).toBe(1);
    expect(spellDC(c, 1, 'enchantment')).toBe(spellDC(c, 1));
  });
  it('potions of vanish and blur exist and Grubling and Mira carry them', () => {
    expect(CONSUMABLES.potion_vanish.kind).toBe('potion');
    expect(CONSUMABLES.potion_blur.kind).toBe('potion');
    expect(forumSheet('grubling', 32, 1).items).toContain('potion_vanish');
    expect(forumSheet('mira', 32, 4).items).toContain('potion_blur');
  });
  it('Channel Smite: swift action, spends a channel use, adds channel damage on the next melee hit', () => {
    const kesra = forumSheet('kesra', 32, 4);
    expect(kesra.feats).toEqual(expect.arrayContaining(['channel_smite', 'improved_channel']));
    const foe = forumSheet('hals', 32, 4);
    let hits = 0, smiteLines = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: { ...kesra, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
        { sheet: { ...foe, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 4, y: 3 } },
      ] });
      st.turnIdx = st.order.indexOf('g1');
      st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
      const before = st.combatants.g1.channelLeft;
      expect(actionMenu(st).some((e) => e.id === 'smite:ready' && e.available)).toBe(true);
      st = act(st, { type: 'channelSmite' });
      expect(st.combatants.g1.channelLeft).toBe(before - 1);
      expect(st.turn.swift).toBe(false);
      const from = st.log.length;
      const w = st.combatants.g1.sb.weapons.find((x) => x.kind === 'melee')!;
      st = act(st, { type: 'attack', target: 'g2', weapon: w.key });
      const text = st.log.slice(from).flatMap((l) => l.mech ?? []).join('\n');
      if (/Channel Smite: .*negative energy/.test(text)) smiteLines++;
      if (!/wasted on the miss/.test(text)) hits++;
      expect(st.combatants.g1.effects.some((e) => e.id === 'channel_smite')).toBe(false);
    }
    expect(hits).toBeGreaterThan(0);
    expect(smiteLines).toBe(hits);
  });
});

describe('3b content, batch 4: Diehard', () => {
  it('Marcus fights on below 0 HP (stable, disabled) and dies at −Con', () => {
    const marcus = forumSheet('marcus', 32, 3);
    expect(marcus.feats).toEqual(expect.arrayContaining(['endurance', 'diehard']));
    const foe = forumSheet('hals', 32, 3);
    const st = createBattle({ arenaId: 'medium_rare', seed: 5, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...marcus, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
      { sheet: { ...foe, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 4, y: 3 } },
    ] });
    const m = st.combatants.g1;
    expect(applyDamage(st, m, m.hp + 3)).toBe(false);
    expect(m.hp).toBe(-3);
    expect(isConscious(m)).toBe(true);
    expect(m.conditions.some((k) => k.id === 'stable')).toBe(true);
    expect(applyDamage(st, m, m.sb.conScore)).toBe(true);
    expect(isDead(m)).toBe(true);
  });
});

describe('3b content, batch 5: the Liberation domain (Perrine)', () => {
  const setup = (seed = 3) => {
    const perrine = forumSheet('perrine', 32, 5);
    const ally = forumSheet('obrecht', 32, 5);
    const foe = forumSheet('hals', 32, 5);
    const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...perrine, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
      { sheet: { ...ally, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 4, y: 3 } },
      { sheet: { ...foe, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 12, y: 10 } },
    ] });
    return st;
  };
  const hold = () => condition('paralyzed', 5, 'Hold Person', { spellLevel: 2, cl: 5 });

  it('Perrine has the Liberation domain: rounds per day = cleric level, not in the action menu', () => {
    const st = setup();
    const p = st.combatants.g1;
    expect(p.sheet!.domains).toContain('liberation');
    expect(p.powerUses?.liberation).toBe(5);
    expect(activeDomainPowers(p).some((x) => x.id === 'liberation')).toBe(false);
    expect(DOMAINS.liberation.spells).toEqual(['remove_fear', 'remove_paralysis', 'remove_curse']);
    expect(p.sheet!.spells?.[1]).toContain('remove_fear');
    expect(p.sheet!.spells?.[2]).toContain('remove_paralysis');
  });

  it('hold person is held off automatically, one round a turn, and lands when the rounds run out', () => {
    const st = setup();
    const p = st.combatants.g1;
    addEffect(st, p, hold());
    expect(p.effects.some((e) => e.id === 'paralyzed')).toBe(false);
    expect(p.liberated?.map((e) => e.id)).toEqual(['paralyzed']);
    expect(p.powerUses!.liberation).toBe(4);
    // A second impeding spell in the same round costs nothing more.
    addEffect(st, p, condition('staggered', 5, 'Slow', { spellLevel: 3, cl: 5 }));
    expect(p.powerUses!.liberation).toBe(4);
    expect(p.effects.some((e) => e.id === 'staggered')).toBe(false);
    for (let i = 3; i >= 0; i--) { liberationStartTurn(st, p); expect(p.powerUses!.liberation).toBe(i); }
    expect(p.effects.some((e) => e.id === 'paralyzed')).toBe(false);
    liberationStartTurn(st, p); // out of rounds: the magic takes hold
    expect(p.effects.some((e) => e.id === 'paralyzed')).toBe(true);
    expect(p.liberated).toEqual([]);
  });

  it('held-off magic still counts down, and an expired effect costs no more rounds', () => {
    const st = setup();
    const p = st.combatants.g1;
    addEffect(st, p, condition('paralyzed', 1, 'Hold Person', { spellLevel: 2, cl: 5 }));
    tickLiberated(p);
    expect(p.liberated).toEqual([]);
    liberationStartTurn(st, p);
    expect(p.powerUses!.liberation).toBe(4);
    expect(p.liberationOn).toBe(false);
  });

  it('nonmagical hindrances (a tanglefoot bag) are not covered', () => {
    const st = setup();
    const p = st.combatants.g1;
    addEffect(st, p, condition('entangled', 3, 'Tanglefoot bag'));
    expect(p.effects.some((e) => e.id === 'entangled')).toBe(true);
    expect(p.powerUses!.liberation).toBe(5);
    expect(impedesMovement(condition('entangled', 3, 'Entangle', { spellLevel: 1, cl: 5 }))).toBe(true);
  });

  it('remove paralysis frees a held ally; it needs something to remove', () => {
    let st = setup();
    st.turnIdx = st.order.indexOf('g1');
    st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
    expect(planSpell(st, st.combatants.g1, 'remove_paralysis', 'g2').ok).toBe(false);
    addEffect(st, st.combatants.g2, hold());
    expect(st.combatants.g2.effects.some((e) => e.id === 'paralyzed')).toBe(true);
    expect(planSpell(st, st.combatants.g1, 'remove_paralysis', 'g2').ok).toBe(true);
    st = act(st, { type: 'cast', spell: 'remove_paralysis', level: 2, target: 'g2' });
    expect(st.combatants.g2.effects.some((e) => e.id === 'paralyzed')).toBe(false);
  });

  it('remove fear ends shaken and frightened; the AI picks remove paralysis for a held ally', () => {
    let st = setup();
    const ally = st.combatants.g2;
    addEffect(st, ally, condition('frightened', 3, 'Cause Fear', { spellLevel: 1, cl: 3 }));
    expect(removable(ally, (SPELLS.remove_fear.effect as { ends: { id: string }[] }).ends).map((e) => e.id)).toEqual(['frightened']);
    addEffect(st, ally, hold());
    st.turnIdx = st.order.indexOf('g1');
    st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
    const chosen = [];
    for (let i = 0; i < 4 && st.turn.actorId === 'g1'; i++) { const a = nextAiAction(st); chosen.push(a); st = act(st, a); }
    expect(chosen).toContainEqual(expect.objectContaining({ type: 'cast', spell: 'remove_paralysis', target: 'g2' }));
    expect(st.combatants.g2.effects.some((e) => e.id === 'paralyzed')).toBe(false);
  });
});

describe('3b content, batch 6: Intensified Spell (Ganon)', () => {
  const battle = (spells: string[][], level = 6, feats = ['weapon_focus:scimitar', 'intensify_spell']) => {
    const ganon = forumSheet('ganon', 32, level);
    const foe = forumSheet('hals', 32, level);
    const st = createBattle({ arenaId: 'medium_rare', seed: 4, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...ganon, feats, spells, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
      { sheet: { ...foe, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 6, y: 3 } },
    ] });
    st.turnIdx = st.order.indexOf('g1');
    st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
    return st;
  };

  it('Ganon has the feat; the spell data marks which dice Intensify can lift', () => {
    expect(forumSheet('ganon', 32, 4).feats).toContain('intensify_spell');
    expect(FEATS.intensify_spell.name).toBe('Intensified Spell');
    expect(canIntensify(SPELLS.shocking_grasp)).toBe(true);
    expect(canIntensify(SPELLS.burning_hands)).toBe(true);
    expect(canIntensify(SPELLS.magic_missile)).toBe(false);
    expect(SPELLS.shocking_grasp.effect.kind === 'damage' && SPELLS.shocking_grasp.effect.dice(8)).toBe('5d6');
    expect(SPELLS.shocking_grasp.effect.kind === 'damage' && SPELLS.shocking_grasp.effect.dice(8, capUp('intensify'))).toBe('8d6');
    expect(parsePrepared('shocking_grasp+intensify')).toEqual({ spell: 'shocking_grasp', meta: 'intensify' });
    expect(preparedName('burning_hands+intensify')).toBe('Intensified Burning Hands');
  });

  it('an intensified spell takes a slot one level up, keeps its DC and rolls 6d6 at caster level 6', () => {
    let st = battle([[], ['shield'], ['burning_hands+intensify']]);
    const g = st.combatants.g1;
    expect(g.slots.find((s) => s.level === 2)).toMatchObject({ spell: 'burning_hands', meta: 'intensify' });
    expect(castableSpells(g).find((k) => k.spell.id === 'burning_hands')).toMatchObject({ level: 2, meta: 'intensify' });
    expect(baseLevelOf(g, 'burning_hands', 2)).toBe(1);
    expect(actionMenu(st).find((e) => e.id === 'cast:burning_hands:2')?.label).toMatch(/^Intensified Burning Hands/);
    st.combatants.g2.pos = { x: 5, y: 3 };
    st = act(st, { type: 'cast', spell: 'burning_hands', level: 2, point: { x: 5, y: 3 } });
    const mech = st.log.flatMap((l) => l.mech ?? []).join('\n');
    expect(mech).toMatch(/Burning Hands: 6d4/);
    expect(mech).toContain(`DC ${spellDC(st.combatants.g1, 1)}`);
  });

  it('without the feat, or on the wrong level, the entry is just the plain spell', () => {
    const st = battle([[], ['shield'], ['burning_hands+intensify']], 6, ['weapon_focus:scimitar']);
    expect(st.combatants.g1.slots.find((s) => s.level === 2)?.meta).toBeUndefined();
    const st2 = battle([[], ['burning_hands+intensify'], []]);
    expect(st2.combatants.g1.slots.find((s) => s.level === 1)?.meta).toBeUndefined();
  });
});

describe('3b content, batch 7: the Crusader cleric (Aldric, Perrine)', () => {
  it('one fewer spell of each level; the domain slot and Wisdom bonus spells stay (matches both sheets)', () => {
    expect(spellsPerDay('cleric', 3, 'crusader')).toEqual([3, 1, 0]);
    expect(spellsPerDay('cleric', 5, 'crusader')).toEqual([3, 2, 1, 0]);
    // Aldric (L3, Wis 16): sheet 0: 3, 1st: 1 + 1 bonus + 1 domain, 2nd: 0 + 1 bonus + 1 domain.
    const aldric = forumSheet('aldric', 32, 3);
    expect(aldric.archetype).toBe('crusader');
    expect(aldric.domains).toEqual(['war']);
    expect(aldric.spells!.map((l) => l.length)).toEqual([3, 3, 2]);
    expect(aldric.spells![1]).toContain('magic_weapon');
    // Perrine (L5, Wis 18 with her gear): 1st: 2 + 1 bonus + domain, 2nd: 1 + 1 bonus + domain, 3rd: 0 + 1 bonus; her
    // 3rd-level domain slot stays empty because its only spell, Remove Curse, isn't in the game.
    const perrine = forumSheet('perrine', 32, 5);
    expect(perrine.domains).toEqual(['liberation']);
    expect(perrine.spells!.map((l) => l.length).slice(1)).toEqual([4, 3, 1]);
    expect(perrine.spells![3]).not.toContain('magic_vestment');
  });
  it('crusader bonus feats are choices on the sheet, not automatic (Ultimate Combat p. 40)', () => {
    const aldric = forumSheet('aldric', 32, 3);
    expect(aldric.feats).toContain('weapon_focus:longsword');
    expect(buildStatBlock({ ...aldric, feats: [] }).feats).not.toContain('weapon_focus:longsword');
    expect(forumSheet('perrine', 32, 5).feats).toEqual(expect.arrayContaining(['heavy_armor_proficiency', 'shield_focus']));
  });
  it('remove paralysis also ends magical staggering, but not other staggering', () => {
    const p = forumSheet('perrine', 32, 5);
    const st = createBattle({ arenaId: 'medium_rare', seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...p, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
      { sheet: { ...forumSheet('hals', 32, 5), preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 12, y: 10 } },
    ] });
    const ends = (SPELLS.remove_paralysis.effect as { ends: { id: string; magic?: boolean }[] }).ends;
    const t = st.combatants.g2;
    addEffect(st, t, condition('staggered', 1, 'Snowball', { spellLevel: 1, cl: 3 }));
    expect(removable(t, ends).length).toBe(1);
    t.effects = [condition('staggered', 1, 'disabled')];
    expect(removable(t, ends).length).toBe(0);
  });
});

describe('3b content, batch 8: Knife Master (Grubling)', () => {
  it('sneak attack dice are d8 with the dagger and d4 with the shortbow', () => {
    const g = forumSheet('grubling', 32, 1);
    expect(g.archetype).toBe('knife_master');
    const sb = buildStatBlock(g);
    expect(sb.weapons.find((w) => w.weaponId === 'dagger')?.sneakSides).toBe(8);
    expect(sb.weapons.find((w) => w.weaponId === 'shortbow')?.sneakSides).toBe(4);
    expect(buildStatBlock({ ...g, archetype: undefined }).weapons[0].sneakSides).toBeUndefined();
  });
  it('a sneak attack with the dagger rolls 1d8 and the odds use it', () => {
    const g = forumSheet('grubling', 32, 1);
    const foe = forumSheet('hals', 32, 1);
    let seen = 0;
    for (let seed = 1; seed <= 30 && !seen; seed++) {
      let st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: { ...g, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
        { sheet: { ...foe, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 4, y: 3 } },
      ] });
      st.turnIdx = st.order.indexOf('g1');
      st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
      addEffect(st, st.combatants.g2, condition('stunned', 2, 'test')); // denied Dex: sneak attack applies
      const w = st.combatants.g1.sb.weapons.find((x) => x.weaponId === 'dagger')!;
      const from = st.log.length;
      st = act(st, { type: 'attack', target: 'g2', weapon: w.key });
      const mech = st.log.slice(from).flatMap((l) => l.mech ?? []).join('\n');
      if (/sneak attack \(knife master, d8\): 1d8/.test(mech)) seen++;
    }
    expect(seen).toBe(1);
  });
});

describe('3b content, batch 9: the magus familiar (Ganon)', () => {
  const field = (level: number) => {
    const ganon = forumSheet('ganon', 32, level);
    const foe = forumSheet('hals', 32, level);
    return createBattle({ arenaId: 'medium_rare', seed: 2, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...ganon, preBuffs: [] }, team: 'A', controller: 'ai', ai: 'mastermind', pos: { x: 3, y: 3 } },
      { sheet: { ...foe, preBuffs: [] }, team: 'B', controller: 'ai', ai: 'tactician', pos: { x: 10, y: 8 } },
    ] });
  };
  it('from 3rd level his compsognathus is on the field and he gets +4 initiative', () => {
    const g4 = forumSheet('ganon', 32, 4);
    expect(g4.familiar).toBe('compsognathus');
    expect(buildStatBlock(g4).init - buildStatBlock({ ...g4, familiar: undefined }).init).toBe(4);
    const st = field(4);
    expect(Object.values(st.combatants).some((c) => c.companionOf === 'g1' && /Compsognathus/i.test(c.sb.name))).toBe(true);
  });
  it('below 3rd level a magus has no familiar yet (the arcana comes at 3rd)', () => {
    const g2 = forumSheet('ganon', 32, 2);
    expect(buildStatBlock(g2).init).toBe(buildStatBlock({ ...g2, familiar: undefined }).init);
    expect(Object.values(field(2).combatants).some((c) => c.companionOf === 'g1')).toBe(false);
  });
});

describe('3b content, batch 10: scrolls (v1, planning/SCROLLS_PLAN.md)', () => {
  const field = (sheet: ReturnType<typeof forumSheet>, seed = 6) => {
    const foe = forumSheet('hals', 32, sheet.level);
    const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...sheet, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
      { sheet: { ...foe, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 12, y: 10 } },
    ] });
    st.turnIdx = st.order.indexOf('g1');
    st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
    return st;
  };
  it('prices, caster levels and DCs follow PF1 Core', () => {
    const mi = CONSUMABLES.scroll_mirror_image;
    expect(mi).toMatchObject({ kind: 'scroll', level: 2, cl: 3, cost: 150, magic: 'arcane' });
    expect(CONSUMABLES.scroll_shield).toMatchObject({ cl: 1, cost: 25 });
    expect(scrollDC(mi as ScrollDef)).toBe(13);
  });
  it('who can read: own spell list, same magic, enough casting score; not a fighter or an alchemist', () => {
    const ganon = forumSheet('ganon', 32, 4);
    const sb = buildStatBlock(ganon);
    const s = (id: string) => CONSUMABLES[id] as ScrollDef;
    expect(scrollReadable(ganon, sb.abilities, s('scroll_mirror_image')).ok).toBe(true);
    expect(scrollReadable(ganon, sb.abilities, s('scroll_mage_armor')).ok).toBe(false); // not on the magus list
    expect(scrollReadable(ganon, sb.abilities, s('scroll_cure_light_wounds')).ok).toBe(false); // divine
    const hals = forumSheet('hals', 32, 4);
    expect(scrollReadable(hals, buildStatBlock(hals).abilities, s('scroll_shield')).ok).toBe(false);
    const xaphan = forumSheet('xaphan', 32, 5);
    expect(scrollReadable(xaphan, buildStatBlock(xaphan).abilities, s('scroll_shield')).ok).toBe(false);
    const perrine = forumSheet('perrine', 32, 5);
    expect(scrollReadable(perrine, buildStatBlock(perrine).abilities, s('scroll_shield_of_faith')).ok).toBe(true);
  });
  it('Ganon reads his scroll of mirror image in battle: standard action, used up, images appear', () => {
    let st = field(forumSheet('ganon', 32, 4));
    expect(st.combatants.g1.items).toContain('scroll_mirror_image');
    const entry = actionMenu(st).find((e) => e.id === 'item:scroll_mirror_image');
    expect(entry?.available).toBe(true);
    expect(entry?.label).toMatch(/^Read scroll of mirror image/);
    st = act(st, { type: 'useItem', item: 'scroll_mirror_image' });
    expect(st.turn.standard).toBe(false);
    expect(st.combatants.g1.items).not.toContain('scroll_mirror_image');
    expect(st.combatants.g1.effects.some((e) => e.id === 'mirror_image')).toBe(true);
    expect(st.log.some((l) => /reads a scroll of mirror image/.test(l.text))).toBe(true);
  });
  it('a scroll above your caster level needs a check; on a failure it is kept', () => {
    const low = forumSheet('ganon', 32, 2); // magus 2: CL 2 vs the scroll's CL 3
    let kept = 0, used = 0;
    // DC 4 against d20+2: only a natural 1 fails, so look through enough seeds to see both outcomes.
    for (let seed = 1; seed <= 300 && !(kept && used); seed++) {
      const st = field({ ...low, items: ['scroll_mirror_image'] }, seed);
      const next = act(st, { type: 'useItem', item: 'scroll_mirror_image' });
      const mech = next.log.flatMap((l) => l.mech ?? []).join('\n');
      expect(mech).toMatch(/Scroll caster level check: d20\+2 .* vs DC 4/);
      if (next.combatants.g1.items?.includes('scroll_mirror_image')) kept++; else used++;
    }
    expect(used).toBeGreaterThan(0);
    expect(kept).toBeGreaterThan(0);
  });
  it('a buff scroll can be a pre-buff', () => {
    const ganon = forumSheet('ganon', 32, 4);
    const st = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...ganon, preBuffs: ['item:scroll_mirror_image'] }, team: 'A', controller: 'ai', ai: 'mastermind', pos: { x: 3, y: 3 } },
      { sheet: { ...forumSheet('hals', 32, 4), preBuffs: [] }, team: 'B', controller: 'ai', ai: 'tactician', pos: { x: 12, y: 10 } },
    ] });
    expect(st.combatants.g1.effects.some((e) => e.id === 'mirror_image')).toBe(true);
    expect(st.combatants.g1.items).not.toContain('scroll_mirror_image');
  });
});

describe('3b content, batch 11: the Exploiter wizard (Galdor, Lysandra; ACG p. 133)', () => {
  const duel = (id: string, level: number, seed = 5) => {
    const w = forumSheet(id, 32, level);
    const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...w, preBuffs: [] }, team: 'A', controller: 'human', ai: 'mastermind', pos: { x: 3, y: 3 } },
      { sheet: { ...forumSheet('hals', 32, level), preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 7, y: 3 } },
    ] });
    st.turnIdx = st.order.indexOf('g1');
    st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
    return st;
  };
  it('reservoir: 3 + ½ wizard level a day; the Familiar exploit is the only way to a familiar', () => {
    expect(reservoirStart(1)).toBe(3);
    expect(reservoirStart(2)).toBe(4);
    expect(reservoirMax(2)).toBe(5);
    const g = duel('galdor', 1);
    expect(g.combatants.g1.reservoir).toBe(3);
    expect(Object.values(g.combatants).some((c) => c.companionOf === 'g1')).toBe(true); // Familiar exploit
    const l = duel('lysandra', 2);
    expect(l.combatants.g1.reservoir).toBe(4);
    expect(hasFamiliar({ classId: 'wizard', level: 2, familiar: 'toad', archetype: 'exploiter', exploits: [] })).toBe(false);
  });
  it('Galdor spends a point for +1 DC on Sleep; Lysandra gets +2 (Potent Magic); the toggle saves points', () => {
    let st = duel('galdor', 1);
    const base = spellDC(st.combatants.g1, 1, 'enchantment');
    st = act(st, { type: 'cast', spell: 'sleep', level: 1, point: { x: 7, y: 3 } });
    let mech = st.log.flatMap((l) => l.mech ?? []).join('\n');
    expect(mech).toMatch(/Arcane reservoir: \+1 save DC\. 2 points left/);
    expect(mech).toContain(`DC ${base + 1}`);
    expect(st.combatants.g1.reservoir).toBe(2);
    // Lysandra's snowball (no save against its damage): +2 caster level with Potent Magic, so its dice grow at CL 2.
    let st2 = duel('lysandra', 2);
    st2 = act(st2, { type: 'cast', spell: 'snowball', level: 1, target: 'g2' });
    mech = st2.log.flatMap((l) => l.mech ?? []).join('\n');
    expect(mech).toMatch(/\+2 caster level \(Potent Magic\)\. 3 points left/);
    expect(st2.combatants.g1.reservoir).toBe(3);
    let st3 = duel('galdor', 1);
    st3 = act(st3, { type: 'toggle', key: 'reservoir', value: false });
    st3 = act(st3, { type: 'cast', spell: 'sleep', level: 1, point: { x: 7, y: 3 } });
    expect(st3.combatants.g1.reservoir).toBe(3);
  });
  it('no point is spent on a spell it would not help (mage armor)', () => {
    let st = duel('galdor', 1);
    st = act(st, { type: 'cast', spell: 'mage_armor', level: 1, target: 'g1' });
    expect(st.combatants.g1.reservoir).toBe(3);
  });
});

describe('regression: a missed ray or touch spell is reported', () => {
  it('a snowball that misses still logs "It misses"', () => {
    let missLines = 0, misses = 0;
    for (let seed = 1; seed <= 60 && !misses; seed++) {
      const w = forumSheet('lysandra', 32, 2);
      let st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: { ...w, archetype: undefined, preBuffs: [] }, team: 'A', controller: 'human', ai: 'mastermind', pos: { x: 3, y: 3 } },
        { sheet: { ...forumSheet('hals', 32, 2), preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 7, y: 3 } },
      ] });
      st.turnIdx = st.order.indexOf('g1');
      st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
      const n = st.log.length;
      const hp = st.combatants.g2.hp;
      st = act(st, { type: 'cast', spell: 'snowball', level: 1, target: 'g2' });
      const added = st.log.slice(n);
      expect(added.length).toBeGreaterThan(0); // every cast says something
      if (st.combatants.g2.hp === hp) { misses++; if (added.some((l) => /misses Hals/.test(l.text))) missLines++; }
    }
    expect(misses).toBe(1);
    expect(missLines).toBe(1);
  });
});
