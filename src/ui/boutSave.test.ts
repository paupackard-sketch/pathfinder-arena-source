import { describe, expect, it } from 'vitest';
import { act, createBattle, current, type BattleState } from '../engine/combat';
import { nextAiAction } from '../engine/ai';
import { generateGladiator } from '../engine/generator';
import { applyBout, newCampaign, newGladiator } from '../engine/campaign';
import { ARENAS } from '../engine/data/arenas';
import {
  BOUT_KEY, afterChange, boutRecord, campaignFingerprint, campaignResumable, clearBout, decode, encode, readBout, resumeLabel,
  writeBout, type BoutContext, type KeyValue,
} from './boutSave';

function fakeStorage(init: Record<string, string> = {}): KeyValue & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

/** The AI's next action, with the same "15 tries then end the turn" guard as the game's AI driver. */
function step(st: BattleState, perTurn: number): BattleState {
  const a = perTurn > 15 ? { type: 'endTurn' as const } : nextAiAction(st);
  try { return act(st, a); } catch { return act(st, { type: 'endTurn' }); }
}

const sandbox = (st: BattleState): BoutContext => ({ kind: 'sandbox', setup: { arenaId: st.arenaId, lion: st.settings.lion, fighters: [] } });

function bout(level: number, seed: number, lion = false): BattleState {
  return createBattle({
    arenaId: 'medium_rare', seed, settings: { lion, autoAoO: true },
    fighters: [
      { sheet: generateGladiator({ level, seed: seed * 7 + 1 }), team: 'A', controller: 'ai', ai: 'tactician' },
      { sheet: generateGladiator({ level, seed: seed * 13 + 5 }), team: 'B', controller: 'ai', ai: 'tactician' },
    ],
  });
}

describe('bout autosave (T-O1)', () => {
  it('round trip: at every step of whole bouts, acting on the saved and reloaded bout gives the same result', () => {
    let sawInfinity = false;
    let steps = 0;
    for (const [level, seed, lion] of [[1, 3, false], [3, 11, true], [6, 29, false], [4, 41, false], [2, 57, true]] as const) {
      let st = bout(level, seed, lion);
      let perTurn = 0, last = '';
      for (let n = 0; !st.over && n < 3000; n++) {
        const store = fakeStorage();
        writeBout(boutRecord('p1', sandbox(st), st, null), store);
        if (store.data[BOUT_KEY].includes('"$num":"Infinity"')) sawInfinity = true;
        const back = readBout('p1', store)!;
        expect(back).not.toBeNull();
        expect(back.state).toEqual(st);
        const c = current(st);
        if (c.id !== last) { perTurn = 0; last = c.id; }
        perTurn++;
        const a = step(st, perTurn);
        const b = step(back.state, perTurn);
        expect(encode(b)).toBe(encode(a));
        st = a;
        steps++;
      }
      expect(st.over).toBeTruthy();
      // the finished bout survives too
      const store = fakeStorage();
      writeBout(boutRecord('p1', sandbox(st), st, null), store);
      expect(readBout('p1', store)!.state).toEqual(st);
    }
    expect(steps).toBeGreaterThan(50);
    expect(sawInfinity).toBe(true);
  }, 240_000);

  it('Infinity, -Infinity and NaN survive; plain JSON would have turned them into null', () => {
    const v = { a: Infinity, b: [-Infinity, 1, NaN], c: { rounds: Infinity, total: 3 } };
    expect(JSON.parse(JSON.stringify(v)).a).toBeNull();
    const back = decode(encode(v)) as typeof v;
    expect(back.a).toBe(Infinity);
    expect(back.b[0]).toBe(-Infinity);
    expect(Number.isNaN(back.b[2])).toBe(true);
    expect(back.c).toEqual({ rounds: Infinity, total: 3 });
  });

  it('an effect lasting forever (rounds: Infinity) is still forever after a reload', () => {
    const st = bout(1, 5);
    const c = current(st);
    c.effects.push({ id: 'test_forever', name: 'Forever', source: 'test', rounds: Infinity, total: Infinity, mods: [] });
    const store = fakeStorage();
    writeBout(boutRecord('p1', sandbox(st), st, st), store);
    const back = readBout('p1', store)!;
    const e = back.state.combatants[c.id].effects.find((x) => x.id === 'test_forever')!;
    expect(e.rounds).toBe(Infinity);
    expect(e.total).toBe(Infinity);
    expect(back.start!.combatants[c.id].effects.find((x) => x.id === 'test_forever')!.rounds).toBe(Infinity);
  });

  it('corrupt, old or foreign data is ignored safely', () => {
    const st = bout(1, 7);
    const good = encode({ version: 1, bouts: { p1: boutRecord('p1', sandbox(st), st, null) } });
    for (const raw of ['', '{', 'null', '42', '[]', '{"version":2,"bouts":{}}', '{"version":1}', '{"version":1,"bouts":[]}']) {
      expect(readBout('p1', fakeStorage({ [BOUT_KEY]: raw }))).toBeNull();
    }
    expect(readBout('p1', fakeStorage({ [BOUT_KEY]: good }))).not.toBeNull();
    // another player's bout is not offered
    expect(readBout('p2', fakeStorage({ [BOUT_KEY]: good }))).toBeNull();
    // a record filed under the wrong player
    expect(readBout('p1', fakeStorage({ [BOUT_KEY]: encode({ version: 1, bouts: { p1: boutRecord('p2', sandbox(st), st, null) } }) }))).toBeNull();
    const broken = (f: (r: ReturnType<typeof boutRecord>) => void) => {
      const r = structuredClone(boutRecord('p1', sandbox(st), st, null));
      f(r);
      return readBout('p1', fakeStorage({ [BOUT_KEY]: encode({ version: 1, bouts: { p1: r } }) }));
    };
    expect(broken((r) => { (r as { version: number }).version = 2; })).toBeNull();
    expect(broken((r) => { r.state.arenaId = 'test-room-gone'; })).toBeNull();
    expect(broken((r) => { r.state.order = ['nobody']; })).toBeNull();
    expect(broken((r) => { r.state.turnIdx = 99; })).toBeNull();
    expect(broken((r) => { (r.state as { log: unknown }).log = null; })).toBeNull();
    expect(broken((r) => { (r.context as { kind: string }).kind = 'family'; })).toBeNull();
    expect(broken((r) => { r.start = { nonsense: true } as unknown as BattleState; })).toBeNull();
    // a test room added at run time is gone after a reload
    ARENAS['boutsave-room'] = { ...ARENAS.tiny, id: 'boutsave-room' };
    const roomBout = createBattle({ arenaId: 'boutsave-room', seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: generateGladiator({ level: 1, seed: 1 }), team: 'A', controller: 'ai', ai: 'tactician' },
      { sheet: generateGladiator({ level: 1, seed: 2 }), team: 'B', controller: 'ai', ai: 'tactician' },
    ] });
    const s = fakeStorage();
    writeBout(boutRecord('p1', { kind: 'campaign', slotId: 'h', offer: { npcIds: [], arenaId: 'tiny', lion: false, level: 1 }, fingerprint: 'x' }, roomBout, null), s);
    expect(readBout('p1', s)).not.toBeNull();
    delete ARENAS['boutsave-room'];
    expect(readBout('p1', s)).toBeNull();
  });

  it('write and clear are per player; clearing the last bout removes the key', () => {
    const st = bout(1, 9);
    const s = fakeStorage({ 'pfarena.saves.v1:p1': 'BOOK', 'pfarena.players.v1': 'PLAYERS' });
    writeBout(boutRecord('p1', sandbox(st), st, null), s);
    writeBout(boutRecord('p2', sandbox(st), st, null), s);
    expect(readBout('p1', s)).not.toBeNull();
    expect(readBout('p2', s)).not.toBeNull();
    clearBout('p1', s);
    expect(readBout('p1', s)).toBeNull();
    expect(readBout('p2', s)).not.toBeNull();
    clearBout('p2', s);
    expect(s.data[BOUT_KEY]).toBeUndefined();
    // the other pfarena keys are never touched
    expect(s.data['pfarena.saves.v1:p1']).toBe('BOOK');
    expect(s.data['pfarena.players.v1']).toBe('PLAYERS');
    // clearing nothing is harmless; clearing corrupt data removes it
    clearBout('p9', s);
    const bad = fakeStorage({ [BOUT_KEY]: '{' });
    clearBout('p1', bad);
    expect(readBout('p1', bad)).toBeNull();
  });

  it('a new bout replaces the old one; a failed write leaves no stale (older) turn to resume', () => {
    const one = bout(1, 13);
    const two = bout(2, 17);
    const s = fakeStorage();
    writeBout(boutRecord('p1', sandbox(one), one, one), s);
    writeBout(boutRecord('p1', sandbox(two), two, two), s);
    expect(readBout('p1', s)!.state.seed).toBe(two.seed);
    const full: KeyValue & { data: Record<string, string> } = { ...s, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(writeBout(boutRecord('p1', sandbox(two), act(two, { type: 'endTurn' }), null), full)).toBe(false);
    expect(readBout('p1', s)).toBeNull();
  });

  it('bout end: a finished Sandbox bout (including Concede) is cleared; a campaign one waits for its rewards', () => {
    const st = bout(1, 19);
    expect(afterChange(sandbox(st), st)).toBe('save');
    const conceded = act(st, { type: 'concede' });
    expect(conceded.over).toBeTruthy();
    expect(afterChange(sandbox(st), conceded)).toBe('clear');
    const camp: BoutContext = { kind: 'campaign', slotId: 'h', offer: { npcIds: [], arenaId: 'tiny', lion: false, level: 1 }, fingerprint: 'x' };
    expect(afterChange(camp, conceded)).toBe('save');
  });

  it('the start copy (for Restart bout) is only kept in round 1', () => {
    let st = bout(1, 23);
    const start = structuredClone(st);
    expect(boutRecord('p1', sandbox(st), st, start).start).toBe(start);
    for (let n = 0; st.round === 1 && n < 500; n++) st = step(st, 1);
    expect(st.round).toBeGreaterThan(1);
    expect(boutRecord('p1', sandbox(st), st, start).start).toBeNull();
  });

  it('the campaign can never bank a bout twice: once banked, the hero has changed and the bout is not resumable', () => {
    const camp = newCampaign(newGladiator({ name: 'Rook', styleId: 'brute', raceId: 'human', seed: 11 }), 'gladiator', 5);
    // the hero as saved in the book and read back after a reload (JSON round trip)
    const fp = campaignFingerprint(camp);
    const reloaded = JSON.parse(JSON.stringify(camp));
    expect(campaignFingerprint(reloaded)).toBe(fp);
    const ctx = { kind: 'campaign' as const, slotId: 'hero-1', offer: camp.offers[0], fingerprint: fp };
    expect(campaignResumable(ctx, { 'hero-1': reloaded })).toBe(true);
    // banked: XP, gold, history change
    const banked = structuredClone(camp);
    applyBout(banked, camp.offers[0], true, []);
    expect(campaignResumable(ctx, { 'hero-1': banked })).toBe(false);
    // any other change to the hero (e.g. selling an item in the market) also blocks the resume
    const sold = structuredClone(camp);
    sold.gladiator.gold += 1;
    expect(campaignResumable(ctx, { 'hero-1': sold })).toBe(false);
    // the hero is gone
    expect(campaignResumable(ctx, {})).toBe(false);
  });

  it('the menu line names the kind, the arena and the round', () => {
    const st = bout(1, 31);
    expect(resumeLabel(boutRecord('p1', sandbox(st), st, null))).toBe('Sandbox · Arena 2: Medium Rare · round 1');
    const over = act(st, { type: 'concede' });
    const camp: BoutContext = { kind: 'campaign', slotId: 'h', offer: { npcIds: [], arenaId: 'tiny', lion: false, level: 1 }, fingerprint: 'x' };
    expect(resumeLabel(boutRecord('p1', camp, over, null))).toBe('Campaign bout · Arena 2: Medium Rare · finished');
  });
});
