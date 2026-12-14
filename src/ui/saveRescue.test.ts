import { describe, expect, it } from 'vitest';
import { newCampaign, newGladiator, CAMPAIGN_KEY } from '../engine/campaign';
import { SAVE_VERSION } from '../engine/saveFormat';
import { PLAYERS_STORAGE_KEY, SAVES_KEY, bookKey, type PlayerList, type SaveBook } from './saves';
import { adoptHero, findOldSaves, heroSig, type ScanStore } from './saveRescue';

function fakeStore(init: Record<string, string> = {}): ScanStore & { map: Map<string, string> } {
  const map = new Map(Object.entries(init));
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, String(v)); },
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
}

const camp = (name: string) => newCampaign(newGladiator({ name, styleId: 'brute', raceId: 'human', seed: 11 }), 'gladiator', 5);
/** v1-looking save (version 1, no later fields). */
const v1 = (name: string) => {
  const s = JSON.parse(JSON.stringify(camp(name))) as Record<string, unknown>;
  s.version = 1;
  for (const k of ['news', 'hall', 'rookies', 'traitChange']) delete s[k];
  return s;
};
const bookOf = (...names: string[]) => ({
  version: 1, active: null, profile: { totalWins: 0 },
  slots: Object.fromEntries(names.map((n, i) => [`s${i}`, v1(n)])),
});
const players = (...ids: string[]): PlayerList => ({ version: 1, active: ids[0] ?? null, players: ids.map((id) => ({ id, name: id, icon: '🦁' })) });
const put = (st: ScanStore, k: string, v: unknown) => st.setItem(k, JSON.stringify(v));

describe('findOldSaves', () => {
  it('finds the legacy shared book', () => {
    const st = fakeStore(); put(st, SAVES_KEY, bookOf('Old One', 'Old Two'));
    const f = findOldSaves(st, players());
    expect(f.map((h) => h.state.gladiator.name).sort()).toEqual(['Old One', 'Old Two']);
    expect(f[0].key).toBe(SAVES_KEY);
    expect(f[0].where).toMatch(/before players/);
  });
  it('finds the single oldest hero save', () => {
    const st = fakeStore(); put(st, CAMPAIGN_KEY, v1('Lonely'));
    const f = findOldSaves(st, players());
    expect(f).toHaveLength(1);
    expect(f[0].key).toBe(CAMPAIGN_KEY);
    expect(f[0].state.gladiator.name).toBe('Lonely');
    expect(f[0].state.version).toBe(SAVE_VERSION);
  });
  it('finds the book of a player id that is not in the list', () => {
    const st = fakeStore(); put(st, bookKey('p-gone'), bookOf('Orphan'));
    const f = findOldSaves(st, players('p-here'));
    expect(f.map((h) => h.state.gladiator.name)).toEqual(['Orphan']);
    expect(f[0].where).toMatch(/no longer listed/);
  });
  it('does not list a listed player\'s own book, nor a hero they already own', () => {
    const st = fakeStore();
    put(st, bookKey('p1'), bookOf('Mine'));
    put(st, SAVES_KEY, bookOf('Mine', 'Other'));
    const f = findOldSaves(st, players('p1'));
    expect(f.map((h) => h.state.gladiator.name)).toEqual(['Other']);
  });
  it('lists the same hero found in two places once', () => {
    const st = fakeStore();
    put(st, SAVES_KEY, bookOf('Twin'));
    put(st, bookKey('p-gone'), bookOf('Twin'));
    expect(findOldSaves(st, players('p1')).filter((h) => h.state.gladiator.name === 'Twin')).toHaveLength(1);
  });
  it('ignores non-save keys and unreadable values', () => {
    const st = fakeStore({ 'pfarena.settings.v1': '{"a":1}', 'pfarena.bout.v1': '{"b":2}', other: 'x' });
    put(st, PLAYERS_STORAGE_KEY, players('p1'));
    st.setItem(bookKey('p-bad'), 'not json{');
    st.setItem(SAVES_KEY + ':p-null', 'null');
    expect(findOldSaves(st, players('p1'))).toEqual([]);
  });
  it('finds heroes in backup copies', () => {
    const st = fakeStore(); put(st, 'pfarena.backup.pfarena.saves.v1:p9.2026-01-01T00-00-00-000Z', bookOf('Backed'));
    const f = findOldSaves(st, players());
    expect(f).toHaveLength(1);
    expect(f[0].where).toMatch(/^Backup copy/);
  });
  it('does not change the store', () => {
    const st = fakeStore(); put(st, SAVES_KEY, bookOf('X'));
    const before = JSON.stringify([...st.map]);
    findOldSaves(st, players());
    expect(JSON.stringify([...st.map])).toBe(before);
  });
});

describe('heroSig', () => {
  it('differs by name; the same hero later in its career matches', () => {
    expect(heroSig(camp('A'))).not.toBe(heroSig(camp('B')));
    const a = camp('A'), b = camp('A');
    b.gladiator.record.wins = 3;
    expect(heroSig(a)).toBe(heroSig(b)); // same hero, more wins: still the same hero
    expect(heroSig(a)).not.toBe(heroSig({ ...a, gladiator: { ...a.gladiator, name: 'B' } }));
    expect(heroSig(a)).toBe(heroSig(camp('A')));
  });
});

describe('adoptHero', () => {
  it('backs up the player\'s book, leaves the source byte-identical, and makes the hero active', () => {
    const st = fakeStore();
    put(st, SAVES_KEY, bookOf('Rescued'));
    put(st, bookKey('p1'), bookOf('Existing'));
    const srcBefore = st.map.get(SAVES_KEY)!;
    const playerBefore = st.map.get(bookKey('p1'))!;
    const found = findOldSaves(st, players('p1'))[0];
    const next = adoptHero(st, 'p1', found);

    const backups = [...st.map.keys()].filter((k) => k.startsWith(`pfarena.backup.pfarena.saves.v1:p1.`));
    expect(backups).toHaveLength(1);
    expect(st.map.get(backups[0])).toBe(playerBefore);
    expect(st.map.get(SAVES_KEY)).toBe(srcBefore);

    expect(next.version).toBe(SAVE_VERSION);
    expect(next.active).not.toBeNull();
    expect(next.slots[next.active!].gladiator.name).toBe('Rescued');
    expect(Object.keys(next.slots)).toHaveLength(2);
    const stored = JSON.parse(st.map.get(bookKey('p1'))!) as SaveBook;
    expect(stored).toEqual(next);
  });
  it('works for a player with no book yet (no backup needed)', () => {
    const st = fakeStore(); put(st, CAMPAIGN_KEY, v1('Solo'));
    const found = findOldSaves(st, players('p1'))[0];
    const next = adoptHero(st, 'p1', found);
    expect(Object.keys(next.slots)).toHaveLength(1);
    expect(next.slots[next.active!].gladiator.name).toBe('Solo');
    expect([...st.map.keys()].some((k) => k.startsWith('pfarena.backup.'))).toBe(false);
  });
  it('adds the hero\'s wins to the profile', () => {
    const st = fakeStore();
    const b = bookOf('Winner'); (b.slots.s0 as { gladiator: { record: { wins: number } } }).gladiator.record.wins = 4;
    put(st, SAVES_KEY, b);
    const next = adoptHero(st, 'p1', findOldSaves(st, players('p1'))[0]);
    expect(next.profile.totalWins).toBe(4);
  });
  it('after adopting, the hero is no longer listed', () => {
    const st = fakeStore(); put(st, SAVES_KEY, bookOf('Once'));
    adoptHero(st, 'p1', findOldSaves(st, players('p1'))[0]);
    expect(findOldSaves(st, players('p1'))).toEqual([]);
  });
});

describe('findOldSaves with backups of a listed player', () => {
  it('does not offer an older backup copy of a hero the player still has, but does offer a hero only the backup holds', () => {
    const store = fakeStore();
    const players = { version: 1 as const, active: 'p1', players: [{ id: 'p1', name: 'Eli', icon: '🦁' }] };
    const hero = camp('Kept'), lost = camp('Lost');
    const later = structuredClone(hero); later.bouts = 5; later.gladiator.record.wins = 4;
    store.setItem('pfarena.saves.v1:p1', JSON.stringify({ version: 2, active: null, slots: { a: later }, profile: { totalWins: 4 } }));
    store.setItem('pfarena.backup.pfarena.saves.v1:p1.2026-12-14', JSON.stringify({ version: 1, active: null, slots: { a: hero, b: lost }, profile: { totalWins: 0 } }));
    const found = findOldSaves(store, players);
    expect(found.map((f) => f.state.gladiator.name)).toEqual(['Lost']);
  });
});
