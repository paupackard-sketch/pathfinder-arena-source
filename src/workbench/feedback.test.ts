import { describe, expect, it } from 'vitest';
import { cleanEntries, fileContents, isReviewed, mergeEntries, type Entry } from './feedback';

const e = (id: string, updated: string, extra: Partial<Entry> = {}): Entry => ({ id, section: 's', title: id, status: 'undecided', comment: '', updated, ...extra });

describe('workbench feedback', () => {
  it('merges by id, newest wins, so a Claude reply written to the file survives', () => {
    const page = [e('a', '2026-01-01', { comment: 'old' }), e('b', '2026-01-02')];
    const file = [e('a', '2026-01-03', { comment: 'old', claudeStatus: 'done', claudeReply: 'fixed' })];
    const m = mergeEntries(page, file);
    expect(m).toHaveLength(2);
    expect(m.find((x) => x.id === 'a')?.claudeReply).toBe('fixed');
  });
  it('cleans junk and accepts the file wrapper', () => {
    expect(cleanEntries('x')).toBeNull();
    const c = cleanEntries({ entries: [{ id: 'a', status: 'bogus', comment: 5 }, { nope: 1 }] })!;
    expect(c).toHaveLength(1);
    expect(c[0].status).toBe('undecided');
    expect(c[0].comment).toBe('');
  });
  it('only writes reviewed entries', () => {
    const f = fileContents([e('a', '1'), e('b', '1', { status: 'keep' }), e('c', '1', { comment: 'hi' })]);
    expect(f.entries.map((x) => x.id)).toEqual(['b', 'c']);
    expect(isReviewed(e('z', '1'))).toBe(false);
  });
});
