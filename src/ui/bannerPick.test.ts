import { describe, expect, it } from 'vitest';
import { createBattle, type LogEntry } from '../engine/combat';
import { generateGladiator } from '../engine/generator';
import { bannerFor, introLine, joltFor, latestBanner } from './bannerPick';
import { buffIcons } from './statusWords';

const st = createBattle({ arenaId: 'colosseum', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
  { sheet: generateGladiator({ level: 3, styleId: 'evoker', seed: 1, name: 'Ana' }), team: 'A', controller: 'human', ai: 'tactician' },
  { sheet: generateGladiator({ level: 3, styleId: 'brute', seed: 2, name: 'Bo' }), team: 'B', controller: 'ai', ai: 'tactician' },
] });
const line = (text: string, mech: string[], actor = 'g1'): LogEntry => ({ id: 900 + mech.length + text.length, round: 2, actor, kind: 'narration', text, mech });

describe('ability banners (BATTLE_VISUALS_PLAN B6.1)', () => {
  it('names a spell, with its id for the icon, in the caster\'s team colour', () => {
    const b = bannerFor(line('Ana casts Magic Missile on Bo.', ['Magic Missile: 2 missiles']), st);
    expect(b).toMatchObject({ text: 'Magic Missile', spell: 'magic_missile', team: 'A' });
    // also when the first mechanics line is a concentration check
    expect(bannerFor(line('Ana casts Glitterdust at K7.', ['Cast defensively: d20+7 → 18 vs DC 19 ✘']), st)?.spell).toBe('glitterdust');
  });
  it('names special actions; plain attacks, moves, draws and healing get none', () => {
    expect(bannerFor(line('Bo roars and charges Ana!', ['Charge: S8 → B8 (85 ft, straight line).'], 'g2'), st)).toMatchObject({ text: 'Charge', team: 'B' });
    expect(bannerFor(line('Bo hurls a bomb.', ['Stink bomb (ranged touch): d20+3'], 'g2'), st)?.text).toBe('Stink bomb');
    expect(bannerFor(line('Bo declares it.', ['Stunning Fist declared: the next hit'], 'g2'), st)?.text).toBe('Stunning Fist');
    for (const m of ['Attack (Greatsword): d20+9', 'Move: A8 → G7 (30 ft)', 'Draw Javelin (move action)', 'Full attack (2 attacks)', 'Healing: 1d8+1 → 5'])
      expect(bannerFor(line('Bo does it.', [m], 'g2'), st)).toBeNull();
  });
  it('the newest banner of a burst wins; the intro names both sides', () => {
    const b = latestBanner([line('Ana casts Shield.', ['Shield: 3/3 rounds']), line('Ana moves.', ['Move: A1 → A2 (5 ft)']), line('Ana casts Blur.', ['Blur: 3/3 rounds'])], st);
    expect(b?.text).toBe('Blur');
    expect(introLine(st)).toEqual({ a: 'Ana', b: 'Bo' });
  });
});

describe('jolts and buff icons (B6.3, B6.5)', () => {
  it('a crit jolts hard; a hit of a third of the target\'s HP jolts; a scratch does not', () => {
    const hp = st.combatants.g2.sb.hpMax;
    expect(joltFor([{ target: 'g2', text: 'Critical hit!!', tone: 'crit' }], st)).toBe('crit');
    expect(joltFor([{ target: 'g2', text: `${Math.ceil(hp / 3)} DMG`, tone: 'dmg' }], st)).toBe('heavy');
    expect(joltFor([{ target: 'g2', text: '1 DMG', tone: 'dmg' }], st)).toBeNull();
  });
  it('helpful spell effects show as icons, shortest first; harmful ones and immunities never', () => {
    const c = structuredClone(st.combatants.g1);
    c.effects = [
      { id: 'mage_armor', name: 'Mage Armor', source: 'Mage Armor', mods: [], rounds: 180, total: 180 },
      { id: 'shield', name: 'Shield', source: 'Shield', mods: [], rounds: 3, total: 3 },
      { id: 'daze_immune', name: 'Immune to Daze', source: 'Daze', mods: [], rounds: 10, total: 10 },
      { id: 'slow', name: 'Slow', source: 'Slow', mods: [], rounds: 4, total: 4, harmful: true },
    ];
    const b = buffIcons(c);
    expect(b.icons.map((i) => i.id)).toEqual(['shield', 'mage_armor']);
    expect(b.icons[0].rounds).toBe(3);
    expect(b.more).toBe(0);
  });
});
