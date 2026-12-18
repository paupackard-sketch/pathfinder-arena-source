import { describe, expect, it } from 'vitest';
import { generateGladiator } from './generator';
import { playBout } from './simulate';
import { boutLogId, boutLogText, boutTitle } from './boutLog';
import { clip, keepLog, listLogs, localServer, LOGS_KEPT, LOGS_KEY } from '../ui/boutLog';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, m };
};

describe('bout log text', () => {
  const a = generateGladiator({ level: 2, seed: 11, name: 'Ana' });
  const b = generateGladiator({ level: 2, seed: 22, name: 'Bo' });
  const st = playBout({ arenaId: 'tiny', lion: false, fighters: [
    { sheet: a, team: 'A', controller: 'ai', ai: 'tactician' }, { sheet: b, team: 'B', controller: 'ai', ai: 'tactician' }] }, 7);
  const text = boutLogText(st, { kind: 'simulation', when: '2026-12-17T22:00:00.000Z', notes: ['test note'] });

  it('has a header, both fighters, every log line with its dice, and the end', () => {
    expect(text.startsWith('# Ana vs Bo')).toBe(true);
    expect(text).toContain('Arena: 1: Tiny');
    expect(text).toContain('- test note');
    expect(text).toContain('**Ana**');
    expect(text).toContain('**Bo**');
    for (const e of st.log.filter((x) => x.kind !== 'round')) expect(text).toContain(e.text);
    const mech = st.log.flatMap((e) => e.mech ?? [])[0];
    if (mech) expect(text).toContain(`    ${mech}`);
    expect(text).toContain(st.over ? 'Status: over' : 'in progress');
  });

  it('makes a file-safe id and a title', () => {
    expect(boutTitle(st)).toBe('Ana vs Bo');
    expect(boutLogId(st, new Date('2026-12-17T22:05:00Z'))).toBe(`2026-12-17-22-05_ana-vs-bo_${st.seed}`);
  });
});

describe('browser log book', () => {
  it('keeps the newest bouts first, replaces the same id, and drops the oldest past the limit', () => {
    const s = memory();
    for (let i = 0; i < LOGS_KEPT + 3; i++) keepLog(s, { id: `b${i}`, playerId: 'p', at: i, title: `t${i}`, text: `log ${i}`, over: true });
    keepLog(s, { id: `b${LOGS_KEPT + 2}`, playerId: 'p', at: 99, title: 'again', text: 'newer', over: true });
    const l = listLogs(s);
    expect(l.length).toBe(LOGS_KEPT);
    expect(l[0].text).toBe('newer');
    expect(l.some((x) => x.id === 'b0')).toBe(false);
    expect(listLogs(s, 'someone-else')).toEqual([]);
  });

  it('survives an unreadable book and clips very long logs', () => {
    const s = memory();
    s.setItem(LOGS_KEY, '{not json');
    expect(listLogs(s)).toEqual([]);
    const long = 'x'.repeat(1000);
    const c = clip(long, 200);
    expect(c.length).toBeLessThan(300);
    expect(c).toContain('characters cut');
  });

  it('drops old logs when storage is full', () => {
    const s = memory();
    keepLog(s, { id: 'old', playerId: 'p', at: 1, title: 'old', text: 'old', over: true });
    const real = s.setItem;
    let calls = 0;
    s.setItem = (k: string, v: string) => { calls++; if (JSON.parse(v).logs.length > 1) throw new Error('full'); real(k, v); };
    expect(keepLog(s, { id: 'new', playerId: 'p', at: 2, title: 'new', text: 'new', over: true })).toBe(true);
    expect(listLogs(s).map((x) => x.id)).toEqual(['new']);
    expect(calls).toBe(2);
  });

  it('sends live logs only when the game runs on this computer', () => {
    expect(localServer({ hostname: '127.0.0.1' })).toBe(true);
    expect(localServer({ hostname: 'localhost' })).toBe(true);
    expect(localServer({ hostname: 'packard-fun-games.lovable.app' })).toBe(false);
  });
});

describe('decidingBlow (B3)', () => {
  it('names the last action, and says when it was an attack of opportunity', async () => {
    const { decidingBlow } = await import('./boutLog');
    const st = { over: { winner: 'A', reason: 'x' }, log: [
      { id: 1, round: 1, actor: 'a', kind: 'narration', text: 'Bram charges.' },
      { id: 2, round: 2, actor: 'a', kind: 'narration', text: 'Bram skewers Kessa as she backs off.', mech: ['⚡ Attack of opportunity: Kessa left a square Bram threatens (10-ft reach, Large).'] },
      { id: 3, round: 2, kind: 'result', text: 'Kessa crumples to the sand!' },
      { id: 4, round: 2, kind: 'result', text: 'Bram wins!', sfx: 'victory' },
    ] } as never;
    const d = decidingBlow(st)!;
    expect(d.aoo).toContain('left a square Bram threatens');
    expect(d.line).toContain('skewers');
    expect(d.before).toEqual(['Bram charges.']);
    expect(d.after).toEqual(['Kessa crumples to the sand!']);
  });
});
