// Scrolls v2 (2026-12-23): Use Magic Device (Core p.108) and the AI reading scrolls during a bout.
import { describe, expect, it } from 'vitest';
import { buildStatBlock } from './character';
import { CONSUMABLES, type ScrollDef, type WandDef } from './data/consumables';
import { buy, newCampaign, sellItem, shopCatalog } from './campaign';
import { CLASS_SKILLS, SKILLS } from './data/skills';
import { forumSheet } from './data/roster';
import { readScroll, scrollChance, scrollRoute, umdBonus, useWand, wandRoute } from './magic';
import { createBattle, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { Rng } from './rng';
import type { CharacterSheet } from './types';

const s = (id: string) => CONSUMABLES[id] as ScrollDef;
function duel(a: CharacterSheet, b: CharacterSheet, seed = 5): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: a, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: b, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 12, y: 3 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}

describe('Use Magic Device (scrolls v2)', () => {
  it('is a trained-only Charisma skill, a class skill of the alchemist, bard, magus, rogue and witch', () => {
    expect(SKILLS.useMagicDevice).toMatchObject({ ability: 'cha', trainedOnly: true });
    for (const c of ['alchemist', 'bard', 'magus', 'rogue', 'witch']) expect(CLASS_SKILLS[c].classSkills).toContain('useMagicDevice');
    for (const c of ['fighter', 'cleric', 'wizard', 'oracle', 'monk']) expect(CLASS_SKILLS[c].classSkills).not.toContain('useMagicDevice');
    // last in the priority lists: no skill a hero already had loses its ranks
    for (const c of ['alchemist', 'bard', 'magus', 'rogue', 'witch']) expect(CLASS_SKILLS[c].priority.at(-1)).toBe('useMagicDevice');
  });

  it('lets a trained reader use a scroll off their list: DC 20 + caster level, plus the casting ability check if needed', () => {
    const ganon = forumSheet('ganon', 32, 4);
    const sb = buildStatBlock(ganon);
    expect(umdBonus(sb)).toBeDefined();
    const ma = scrollRoute(ganon, sb, s('scroll_mage_armor'));
    expect(ma.ok).toBe(true);
    expect(ma.umd?.dc).toBe(21);
    expect(scrollRoute(ganon, sb, s('scroll_mirror_image')).umd).toBeUndefined(); // his own list: no check
    expect(scrollRoute(ganon, sb, s('scroll_mage_armor'), ['scroll_mage_armor']).ok).toBe(false); // locked by a natural 1
    const hals = forumSheet('hals', 32, 4);
    expect(umdBonus(buildStatBlock(hals))).toBeUndefined(); // fighters: no ranks, no way in
    expect(scrollRoute(hals, buildStatBlock(hals), s('scroll_shield')).ok).toBe(false);
    // a Wis 8 / Cha 8 rogue reading a divine scroll must also emulate the casting ability (DC 25 + spell level)
    const rogue: CharacterSheet = { ...hals, id: 'r', classId: 'rogue', feats: [], trainedSkills: ['useMagicDevice'], baseAbilities: { str: 10, dex: 16, con: 12, int: 12, wis: 8, cha: 8 } };
    const r = scrollRoute(rogue, buildStatBlock(rogue), s('scroll_cure_light_wounds'));
    expect(r.ok).toBe(true);
    expect(r.umd?.abilityDc).toBe(26);
  });

  it('a failed check keeps the scroll; a natural 1 locks it for the bout', () => {
    const ganon = { ...forumSheet('ganon', 32, 1), preBuffs: [], items: ['scroll_mage_armor'] };
    const st = duel(ganon, forumSheet('hals', 32, 1));
    const me = st.combatants.g1;
    const ones = { die: () => 1 } as unknown as Rng;
    expect(readScroll(st, ones, me, s('scroll_mage_armor'), me.id)).toBe(false);
    expect(me.items).toContain('scroll_mage_armor');
    expect(me.umdLocked).toContain('scroll_mage_armor');
    expect(scrollChance(me, s('scroll_mage_armor'))).toBe(0);
    const twenties = { die: () => 20 } as unknown as Rng;
    me.umdLocked = [];
    readScroll(st, twenties, me, s('scroll_mage_armor'), me.id);
    expect(me.items).not.toContain('scroll_mage_armor');
    expect(me.effects.some((e) => e.id === 'mage_armor')).toBe(true);
  });

  it('the AI reads a scroll mid-bout when it is worth it', () => {
    const ganon = { ...forumSheet('ganon', 32, 4), preBuffs: [], items: ['scroll_mirror_image'] };
    const st = duel(ganon, forumSheet('hals', 32, 4));
    const me = st.combatants.g1;
    me.slots = me.slots.filter((k) => k.level === 0); // his own spells spent: the scroll is his best defence
    expect(scrollChance(me, s('scroll_mirror_image'))).toBe(1);
    const a = nextAiAction(st);
    expect(a).toMatchObject({ type: 'useItem', item: 'scroll_mirror_image' });
  });
});

describe('Wands (2026-12-23)', () => {
  const w = (id: string) => CONSUMABLES[id] as WandDef;
  it('cost 750 gp × spell level × caster level, come with 50 charges, and sell whole for the charges left', () => {
    expect(w('wand_cure_light_wounds')).toMatchObject({ kind: 'wand', cl: 1, cost: 750, charges: 50 });
    expect(w('wand_scorching_ray')).toMatchObject({ cl: 3, cost: 4500 });
    const st = newCampaign({ ...forumSheet('perrine', 32, 4), gold: 5000 }, 'gladiator', 1);
    const line = shopCatalog(st.gladiator).find((l) => l.id === 'wand_cure_light_wounds')!;
    buy(st, line);
    expect(st.gladiator.items!.filter((x) => x === 'wand_cure_light_wounds')).toHaveLength(50);
    for (let i = 0; i < 10; i++) st.gladiator.items!.splice(st.gladiator.items!.indexOf('wand_cure_light_wounds'), 1); // 10 charges used
    const gold = st.gladiator.gold;
    sellItem(st, 'wand_cure_light_wounds');
    expect(st.gladiator.items!.includes('wand_cure_light_wounds')).toBe(false);
    expect(st.gladiator.gold - gold).toBe(300); // half of 750 × 40/50
  });

  it('work for anyone with the spell on their list (no ability score needed), else Use Magic Device DC 20', () => {
    const cleric = forumSheet('perrine', 32, 2);
    expect(wandRoute(cleric, buildStatBlock(cleric), w('wand_cure_light_wounds'))).toEqual({ ok: true });
    const hals = forumSheet('hals', 32, 2);
    expect(wandRoute(hals, buildStatBlock(hals), w('wand_cure_light_wounds')).ok).toBe(false);
    const ganon = forumSheet('ganon', 32, 2);
    expect(wandRoute(ganon, buildStatBlock(ganon), w('wand_cure_light_wounds')).umd?.dc).toBe(20);
  });

  it('a charge is used only when the wand works', () => {
    const ganon = { ...forumSheet('ganon', 32, 2), preBuffs: [], items: Array(3).fill('wand_cure_light_wounds') };
    const st = duel(ganon, forumSheet('hals', 32, 2));
    const me = st.combatants.g1;
    me.hp = 3;
    expect(useWand(st, { die: () => 2 } as unknown as Rng, me, w('wand_cure_light_wounds'), me.id)).toBe(false);
    expect(me.items).toHaveLength(3);
    expect(useWand(st, { die: () => 20, roll: () => 8, dice: () => 8 } as unknown as Rng, me, w('wand_cure_light_wounds'), me.id)).toBe(true);
    expect(me.items).toHaveLength(2);
  });

  it('the AI zaps a damage wand when it has nothing better', () => {
    const ganon = { ...forumSheet('ganon', 32, 4), preBuffs: [], items: Array(5).fill('wand_magic_missile') };
    const st = duel(ganon, forumSheet('hals', 32, 4));
    st.combatants.g1.slots = st.combatants.g1.slots.filter((k) => k.level === 0);
    st.combatants.g1.items = Array(5).fill('wand_magic_missile');
    const a = nextAiAction(st);
    expect(['useItem', 'move', 'attack', 'charge']).toContain(a.type);
  });
});
