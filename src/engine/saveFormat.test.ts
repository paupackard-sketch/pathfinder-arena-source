import { describe, expect, it } from 'vitest';
import { newCampaign, newGladiator, type CampaignState } from './campaign';
import { SAVE_VERSION, campaignProblem, migrateBook, migrateCampaign } from './saveFormat';

const hero = (name = 'Rook', styleId = 'brute') => newGladiator({ name, styleId, raceId: 'human', seed: 11 });

/** A save as the v1 build wrote it: version 1, none of the fields added later. */
function v1Save(name = 'Rook'): Record<string, unknown> {
  const st = structuredClone(newCampaign(hero(name), 'gladiator', 5)) as unknown as Record<string, unknown>;
  const g = st.gladiator as Record<string, unknown>;
  for (const k of ['traits', 'alignment', 'trainedSkills', 'open', 'recommended', 'worn', 'hexes', 'companion', 'exploits']) delete g[k];
  for (const k of ['news', 'hall', 'rookies', 'traitChange']) delete st[k];
  st.version = 1;
  return JSON.parse(JSON.stringify(st));
}

describe('campaignProblem', () => {
  it('accepts a current save and a v1 save', () => {
    expect(campaignProblem(newCampaign(hero(), 'gladiator', 5))).toBeNull();
    expect(campaignProblem(v1Save())).toBeNull();
  });
  it('rejects non-objects and missing gladiators', () => {
    expect(campaignProblem(null)).toMatch(/Not a save/);
    expect(campaignProblem([])).toMatch(/Not a save/);
    expect(campaignProblem({ version: 1 })).toMatch(/No gladiator/);
  });
  it('rejects a newer version with a "newer version" reason', () => {
    expect(campaignProblem({ ...v1Save(), version: 99 })).toMatch(/newer version/);
    expect(migrateCampaign({ ...v1Save(), version: 99 })).toBeNull();
  });
  it('names an unknown class or race', () => {
    const s = v1Save(); (s.gladiator as Record<string, unknown>).classId = 'nope';
    expect(campaignProblem(s)).toMatch(/Unknown class "nope"/);
    const r = v1Save(); (r.gladiator as Record<string, unknown>).raceId = 'zzz';
    expect(campaignProblem(r)).toMatch(/Unknown race "zzz"/);
  });
  it('rejects a gladiator without ability scores', () => {
    const s = v1Save(); delete (s.gladiator as Record<string, unknown>).baseAbilities;
    expect(campaignProblem(s)).toMatch(/ability scores/);
  });
});

describe('migrateCampaign', () => {
  it('upgrades a v1 save to the current version and keeps the hero', () => {
    const old = v1Save('Old Hero');
    const m = migrateCampaign(old)!;
    expect(SAVE_VERSION).toBe(2);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.gladiator.name).toBe('Old Hero');
    expect(m.gladiator.classId).toBe((old.gladiator as { classId: string }).classId);
    expect(m.ladder.length).toBeGreaterThan(0);
    expect(m.difficulty).toBe('gladiator');
  });
  it('leaves a current save equivalent', () => {
    const cur = newCampaign(hero(), 'veteran', 7);
    const m = migrateCampaign(JSON.parse(JSON.stringify(cur)))!;
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.difficulty).toBe('veteran');
    expect(m.ladder).toEqual(JSON.parse(JSON.stringify(cur.ladder)));
    expect(m.unlocked).toEqual(cur.unlocked);
  });
  it('does not mutate its input', () => {
    const old = v1Save();
    delete old.ladder;
    const before = JSON.stringify(old);
    migrateCampaign(old);
    expect(JSON.stringify(old)).toBe(before);
  });
  it('regenerates a missing ladder, and an empty one', () => {
    const a = v1Save(); delete a.ladder;
    expect(migrateCampaign(a)!.ladder.length).toBeGreaterThan(0);
    const b = v1Save(); b.ladder = [];
    expect(migrateCampaign(b)!.ladder.length).toBeGreaterThan(0);
  });
  it('defaults a missing unlocked to the colosseum, and drops unknown arenas', () => {
    const a = v1Save(); delete a.unlocked;
    expect(migrateCampaign(a)!.unlocked).toEqual({ arenas: ['colosseum'], lion: false });
    const b = v1Save(); b.unlocked = { arenas: ['colosseum', 'atlantis_nope'], lion: true };
    expect(migrateCampaign(b)!.unlocked).toEqual({ arenas: ['colosseum'], lion: true });
    const c = v1Save(); c.unlocked = { arenas: ['atlantis_nope'] };
    expect(migrateCampaign(c)!.unlocked.arenas).toEqual(['colosseum']);
  });
  it('gives missing record / levelUps / feats / history defaults', () => {
    const s = v1Save();
    const g = s.gladiator as Record<string, unknown>;
    delete g.record; delete g.levelUps; delete g.feats;
    delete s.history; delete s.offers;
    const m = migrateCampaign(s)!;
    expect(m.gladiator.record.wins).toBe(0);
    expect(m.gladiator.record.losses).toBe(0);
    expect(m.gladiator.levelUps).toEqual([]);
    expect(m.gladiator.feats).toEqual([]);
    expect(m.history).toEqual([]);
    expect(m.offers).toEqual([]);
    expect(m.bouts).toBe(0);
  });
  it('keeps an existing record and fixes bad numbers', () => {
    const s = v1Save();
    (s.gladiator as Record<string, unknown>).record = { wins: 4, losses: 'x' };
    const m = migrateCampaign(s)!;
    expect(m.gladiator.record).toMatchObject({ wins: 4, losses: 0 });
  });
  it('falls back to the beginner difficulty for an unknown one', () => {
    const s = v1Save(); s.difficulty = 'impossible';
    expect(migrateCampaign(s)!.difficulty).toBe('beginner');
  });
  it('fills in a missing name and id', () => {
    const s = v1Save();
    const g = s.gladiator as Record<string, unknown>;
    g.name = '  '; delete g.id;
    const m = migrateCampaign(s)!;
    expect(m.gladiator.name).toBe('Gladiator');
    expect(typeof m.gladiator.id).toBe('string');
  });
  it('returns null for an unusable save', () => {
    expect(migrateCampaign('hello')).toBeNull();
    expect(migrateCampaign({ gladiator: { classId: 'nope' } })).toBeNull();
  });
});

describe('migrateBook', () => {
  const book = (extra: Record<string, unknown> = {}) => ({
    version: 1, active: 'a', slots: { a: v1Save('Alpha'), b: v1Save('Beta') }, profile: { totalWins: 3 }, ...extra,
  });
  it('upgrades every slot and the book version', () => {
    const m = migrateBook(book())!;
    expect(m.book.version).toBe(SAVE_VERSION);
    expect(Object.keys(m.book.slots)).toEqual(['a', 'b']);
    expect(m.book.slots.a.version).toBe(SAVE_VERSION);
    expect(m.book.active).toBe('a');
    expect(m.book.profile.totalWins).toBe(3);
    expect(m.unreadable).toEqual({});
  });
  it('keeps unreadable heroes in `unreadable`, not dropped', () => {
    const b = book();
    (b.slots as Record<string, unknown>).bad = { version: 1, gladiator: { classId: 'nope' } };
    const m = migrateBook(b)!;
    expect(Object.keys(m.book.slots)).toEqual(['a', 'b']);
    expect(m.unreadable.bad.why).toMatch(/Unknown class/);
    expect(m.unreadable.bad.raw).toEqual((b.slots as Record<string, unknown>).bad);
  });
  it('wraps a single bare hero (the oldest format)', () => {
    const m = migrateBook(v1Save('Solo'))!;
    expect(Object.keys(m.book.slots)).toEqual(['hero-legacy']);
    expect(m.book.slots['hero-legacy'].gladiator.name).toBe('Solo');
    expect(m.book.active).toBeNull();
  });
  it('makes active null when it points to a missing slot', () => {
    expect(migrateBook(book({ active: 'gone' }))!.book.active).toBeNull();
    expect(migrateBook(book({ active: 7 }))!.book.active).toBeNull();
  });
  it('active pointing at an unreadable slot becomes null', () => {
    const b = book({ active: 'bad' });
    (b.slots as Record<string, unknown>).bad = { gladiator: null };
    expect(migrateBook(b)!.book.active).toBeNull();
  });
  it('computes totalWins from the heroes when the profile has none', () => {
    const b = book({ profile: undefined });
    (b.slots.a.gladiator as Record<string, unknown>).record = { wins: 2, losses: 0 };
    (b.slots.b.gladiator as Record<string, unknown>).record = { wins: 5, losses: 1 };
    expect(migrateBook(b)!.book.profile.totalWins).toBe(7);
  });
  it('rejects non-books and newer versions', () => {
    expect(migrateBook(null)).toBeNull();
    expect(migrateBook('x')).toBeNull();
    expect(migrateBook({ version: 1 })).toBeNull();
    expect(migrateBook(book({ version: 99 }))).toBeNull();
  });
  it('does not mutate its input', () => {
    const b = book();
    const before = JSON.stringify(b);
    migrateBook(b);
    expect(JSON.stringify(b)).toBe(before);
  });
  it('result slots are CampaignState-shaped', () => {
    const s: CampaignState = migrateBook(book())!.book.slots.a;
    expect(s.gladiator.record.wins).toBeTypeOf('number');
  });
});
