import { describe, expect, it } from 'vitest';
import { newGladiator, newCampaign, buy, sellWorn, shopCatalog } from './campaign';
import { buildStatBlock } from './character';
import { gearRows, previewPurchase, weaponMath } from './gearPreview';
import { WORN } from './data/worn';

const fighter = () => newGladiator({ name: 'Test', styleId: 'brute', raceId: 'human', seed: 2 });

describe('market preview and worn magic items', () => {
  it('weapon math: hit chance, threat chance and crit damage follow PF1 (nat 1 misses, nat 20 hits, ×mult)', () => {
    const p = { ...buildStatBlock(fighter()).weapons[0], bonus: 5, critRange: 19, critMult: 2, dmg: { terms: [{ count: 1, sides: 8 }], bonus: 3 } };
    const m = weaponMath(p, 15); // need 10+: 11 faces
    expect(m.hitChance).toBeCloseTo(11 / 20);
    expect(m.threatChance).toBeCloseTo(2 / 20);
    expect(m.avgDamage).toBeCloseTo(7.5);
    expect(m.critDamage).toBeCloseTo(15);
    expect(m.dpr).toBeCloseTo((11 / 20) * 7.5 + (2 / 20) * (11 / 20) * 7.5);
    expect(weaponMath({ ...p, bonus: -10 }, 30).hitChance).toBeCloseTo(1 / 20);
    expect(weaponMath({ ...p, bonus: 40 }, 10).hitChance).toBeCloseTo(19 / 20);
    expect(m.critText).toMatch(/19–20/);
  });

  it('buying better armor shows AC up (green) and the check penalty / speed going down (red)', () => {
    const g = { ...fighter(), armor: { id: 'leather' } };
    const pv = previewPurchase(g, { kind: 'armor', id: 'full_plate', name: 'Full plate', price: 1500 });
    const ac = pv.rows.find((r) => r.key === 'ac')!;
    expect(ac.delta).toBeGreaterThan(0);
    expect(ac.good).toBe(true);
    const acp = pv.rows.find((r) => r.key === 'acp')!;
    expect(acp.delta).toBeLessThan(0);
    expect(acp.good).toBe(false);
    expect(pv.rows.find((r) => r.key === 'speed')?.good).toBe(false);
  });

  it('ring of protection, amulet, cloak and belts change the stat block; one item per slot; sell at half', () => {
    const st = newCampaign(fighter(), 'gladiator', 5);
    st.gladiator.gold = 100000;
    const before = buildStatBlock(st.gladiator);
    const line = (id: string) => shopCatalog(st.gladiator).find((l) => l.kind === 'worn' && l.id === id)!;
    buy(st, line('ring_of_protection_2'));
    buy(st, line('amulet_of_natural_armor_1'));
    buy(st, line('cloak_of_resistance_3'));
    buy(st, line('belt_of_mighty_constitution_2'));
    const after = buildStatBlock(st.gladiator);
    const ac = (s: typeof before) => s.ac.base + s.ac.dex + s.ac.dodge;
    expect(ac(after) - ac(before)).toBe(3); // +2 deflection, +1 natural
    expect(after.ac.touchBase - before.ac.touchBase).toBe(2); // deflection counts vs touch, natural armor doesn't
    expect(after.saves.will - before.saves.will).toBe(3);
    expect(after.hpMax - before.hpMax).toBe(st.gladiator.level);
    // a second ring replaces the first and refunds half
    const gold = st.gladiator.gold;
    buy(st, line('ring_of_protection_1'));
    expect(st.gladiator.worn!.filter((id) => WORN[id].slot === 'ring')).toEqual(['ring_of_protection_1']);
    expect(st.gladiator.gold).toBe(gold - 2000 + 4000);
    sellWorn(st, 'ring_of_protection_1');
    expect(st.gladiator.worn).not.toContain('ring_of_protection_1');
  });

  it('the stat rows explain ACP and critical hits in words', () => {
    const rows = gearRows({ ...fighter(), armor: { id: 'chainmail' } });
    expect(rows.find((r) => r.key === 'acp')!.explain).toMatch(/Acrobatics/);
    expect(rows.find((r) => r.key === 'crit')!.explain).toMatch(/confirm/);
  });
});
