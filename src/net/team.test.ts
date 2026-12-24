import { afterEach, describe, expect, it } from 'vitest';
import { memoryTransport } from './rooms/transport';
import { createTeam, type Team, type TeamBout } from './team';
import { BUILD, advance, boutCheck, cleanCard, cleanEntry, cleanSetup, cleanSheet, deciding, heroPointsFor, makeSetup, rivalFrom, startRun, teamOffers, type Entry, type TeamCard } from './teamBout';
import { newCampaign, newGladiator, type CampaignState } from '../engine/campaign';
import { nextAiAction } from '../engine/ai';

const STYLES = ['sword_board', 'sword_board', 'sword_board', 'sword_board'];
const hero = (i: number, level = 1): CampaignState => {
  const st = newCampaign(newGladiator({ name: `Hero${i}`, styleId: STYLES[i], raceId: 'human', seed: 11 + i }), 'auto', 5 + i);
  st.gladiator.level = level;
  return st;
};
const id = (i: number) => `client${i}abcdef`;
const card = (i: number, extra: Partial<TeamCard> = {}): TeamCard => {
  const st = hero(i);
  return { id: id(i), build: BUILD, name: `P${i}`, sheet: st.gladiator, heroPoints: heroPointsFor(st), ready: 'team', rival: rivalFrom(st, teamOffers(st)[0]), arenaId: 'colosseum', doing: 'grounds', ...extra };
};
const rules = { cdgMaxDamage: false, humanRoundCap: 0 };
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
/** What a player might do: the computer's own choice (never a concede). */
const choice = (b: TeamBout): Entry => ({ act: JSON.parse(JSON.stringify(nextAiAction(structuredClone(b.run.st)))) });

describe('team bout rules', () => {
  it('two computers playing the same entries agree to the last hit point, for 2, 3 and 4 players', () => {
    for (const n of [2, 3, 4]) {
      const setup = makeSetup({ cards: [0, 1, 2, 3].slice(0, n).map((i) => card(i)), mode: 'team', arenaId: 'colosseum', seed: 99 + n, rules });
      const other = cleanSetup(JSON.parse(JSON.stringify(setup)))!;
      expect(other).toEqual(setup);
      let a = startRun(setup), b = startRun(other), k = 0;
      while (!a.st.over && k++ < 600) {
        expect(deciding(a)).toBeGreaterThanOrEqual(0);
        const e = cleanEntry(JSON.parse(JSON.stringify({ act: nextAiAction(structuredClone(a.st)) })))!;
        a = advance(a, e); b = advance(b, e);
        expect(boutCheck(b.st)).toBe(boutCheck(a.st));
      }
      expect(a.st.over).toBeTruthy();
      expect(Object.values(a.st.combatants).filter((c) => c.team === 'A' && !c.companionOf)).toHaveLength(n);
      expect(Object.values(a.st.combatants).filter((c) => c.team === 'B' && !c.companionOf)).toHaveLength(n);
    }
  }, 60000);

  it('a duel has no rivals and puts the players on two sides; small arenas are swapped for the Colosseum', () => {
    const setup = makeSetup({ cards: [0, 1, 2].map((i) => card(i)), mode: 'duel', arenaId: 'tiny', seed: 5, rules });
    expect(setup.arenaId).toBe('colosseum');
    expect(Object.values(startRun(setup).st.combatants).map((c) => c.team)).toEqual(['A', 'B', 'A']);
  });

  it('refuses broken or nasty data', () => {
    const good = card(0);
    expect(cleanCard(JSON.parse(JSON.stringify(good)))).toBeTruthy();
    for (const bad of [{ raceId: 'constructor' }, { classId: 'nope' }, { level: 99 }, { weapons: [{ id: 'toString' }] }, { feats: 'dodge' }, { name: { a: 1 } }, { items: ['zzz'] }, { baseAbilities: { str: 900 } }])
      expect(cleanSheet({ ...good.sheet, ...bad }), JSON.stringify(bad)).toBeNull();
    expect(cleanSheet(JSON.parse(`{"__proto__":{"x":1}}`))).toBeNull();
    for (const bad of [null, 3, { act: { type: 'concede' } }, { act: { type: 'move', path: [{ x: 'a', y: 1 }] } }, { p: 9, to: 'ai' }, { act: { type: 'say', text: 'x'.repeat(999) } }]) expect(cleanEntry(bad)).toBeNull();
    expect(cleanSetup({ ...makeSetup({ cards: [card(0), card(1)], mode: 'team', arenaId: 'colosseum', seed: 1, rules }), arenaId: 'nowhere' })).toBeNull();
  });
});

describe('the team, over a pretend network', () => {
  let teams: Team[] = [];
  afterEach(() => { teams.forEach((t) => t.leave()); teams = []; });
  const make = (transport: ReturnType<typeof memoryTransport>, i: number, extra: Partial<TeamCard> = {}) => {
    const notes: string[] = [], bouts: TeamBout[] = [], my = card(i, extra), at = { x: 5 + i, y: 6, f: 'up' as const };
    const t = createTeam({ transport, clientId: id(i), myCard: () => my, place: () => at, newSeed: () => 1234, onNote: (n) => notes.push(n), onBout: (b) => bouts.push(b), beatMs: 60, room: { graceMs: 80 } });
    teams.push(t);
    return { t, notes, bouts, my, at };
  };
  const gather = async (n: number, extra: Record<number, Partial<TeamCard>> = {}) => {
    const net = memoryTransport(), all = Array.from({ length: n }, (_, i) => make(net, i, extra[i]));
    await all[0].t.host('Host');
    for (const p of all.slice(1)) { await p.t.join(all[0].t.code, 'Friend'); await wait(10); }
    await wait(40);
    return { net, all };
  };
  /** Everybody plays until it is over; stops early when `until` says so. */
  const play = async (ps: { t: Team }[], until: () => boolean = () => false) => {
    for (let k = 0; k < 900 && !until(); k++) {
      const b = ps[0].t.bout!;
      if (ps.every((p) => p.t.bout!.run.st.over)) return;
      const p = ps.find((x) => x.t.bout!.me >= 0 && deciding(x.t.bout!.run) === x.t.bout!.me && x.t.bout!.log.length >= b.log.length);
      if (p) p.t.act(choice(p.t.bout!));
      await wait(k % 10 ? 1 : 3);
    }
  };

  it('four players see each other, walk and wave', async () => {
    const { all } = await gather(4);
    for (const p of all) expect(p.t.members.map((m) => m.name).sort()).toEqual(['P0', 'P1', 'P2', 'P3'].filter((x) => x !== p.my.name));
    all[2].at.x = 17; all[2].t.walk(); all[3].t.wave('👋');
    await wait();
    for (const p of [all[0], all[1], all[3]]) expect(p.t.members.find((m) => m.id === id(2))!.at!.x).toBe(17);
    expect(all[1].t.members.find((m) => m.id === id(3))!.emote).toBe('👋');
  });

  it('only the ready ones fight, also without the host; the others are left alone', async () => {
    const { all } = await gather(4, { 0: { ready: null, doing: 'solo' }, 3: { ready: null } });
    all[1].t.start('team');
    await wait();
    expect(all[1].bouts).toHaveLength(1); expect(all[2].bouts).toHaveLength(1);
    expect(all[0].bouts).toHaveLength(0); expect(all[3].bouts).toHaveLength(0);
    expect(all[3].t.bout).toBeNull();
    await play([all[1], all[2]]);
    await wait(80);
    expect(all[1].t.bout!.run.st.over).toBeTruthy();
    expect(boutCheck(all[2].t.bout!.run.st)).toBe(boutCheck(all[1].t.bout!.run.st));
    expect(boutCheck(all[0].t.bout!.run.st)).toBe(boutCheck(all[1].t.bout!.run.st));
    expect([...all[1].notes, ...all[2].notes]).toEqual([]);
  }, 60000);

  it('somebody else’s gladiator can’t be played, and nobody starts alone', async () => {
    const { all } = await gather(2);
    all[0].t.start('team'); await wait();
    const b = all[0].t.bout!, who = deciding(b.run);
    expect(all[1 - who].t.act({ act: { type: 'endTurn' } })).toBe(false);
    expect(all[who].t.act({ act: { type: 'endTurn' } })).toBe(true);
    const lone = make(memoryTransport(), 0);
    await lone.t.host('x'); lone.t.start('team');
    expect(lone.t.bout).toBeNull(); expect(lone.notes[0]).toMatch(/At least two/);
  });

  it('the computer takes over for a player who drops out, and they get their gladiator back', async () => {
    const { net, all } = await gather(3);
    all[0].t.start('team'); await wait();
    all[2].t.leave(); await wait();
    const entry = (b: TeamBout) => b.log.filter((e) => 'to' in e);
    expect(entry(all[0].t.bout!)).toEqual([{ p: 2, to: 'ai' }]);
    expect(entry(all[1].t.bout!)).toEqual([{ p: 2, to: 'ai' }]);
    const back = make(net, 2);
    await back.t.join(all[0].t.code, 'Friend'); await wait(60);
    if (!all[0].t.bout!.run.st.over) expect(entry(all[0].t.bout!)).toHaveLength(2);
    expect(back.bouts.length).toBeGreaterThan(0);
    await play([all[0], all[1], back]); await wait(80);
    expect(boutCheck(back.t.bout!.run.st)).toBe(boutCheck(all[0].t.bout!.run.st));
  }, 60000);

  it('when the host leaves, the others each finish the bout alone', async () => {
    const { all } = await gather(3);
    all[1].t.start('team'); await wait();
    all[0].t.leave(); await wait();
    for (const p of [all[1], all[2]]) {
      const b = p.t.bout!;
      expect(b.alone).toBe(true);
      for (let k = 0; k < 600 && !b.run.st.over; k++) { expect(deciding(b.run)).toBe(b.me); p.t.act(choice(b)); }
      expect(b.run.st.over).toBeTruthy();
    }
  }, 60000);

  it('a lost message is put right, and a reload brings the bout back', async () => {
    const { net, all } = await gather(2);
    all[0].t.start('team'); await wait();
    await play(all, () => all[0].t.bout!.log.length >= 3);
    // the friend misses entries: the host's next beat makes them ask again
    const b = all[1].t.bout!; await wait();
    const saved = JSON.parse(JSON.stringify({ setup: b.setup, log: b.log, me: b.me }));
    all[1].t.leave();
    const again = make(net, 1);
    await again.t.join(all[0].t.code, 'Friend'); await wait(60);
    expect(again.t.bout!.log.slice(0, saved.log.length)).toEqual(saved.log);
    const lone = createTeam({ transport: null, clientId: id(1), myCard: () => again.my, newSeed: () => 1 });
    const r = lone.restore(saved);
    expect(r.alone).toBe(true); expect(r.me).toBe(1);
  }, 60000);
});
