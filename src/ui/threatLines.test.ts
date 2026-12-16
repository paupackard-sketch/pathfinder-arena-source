import { describe, expect, it } from 'vitest';
import { threatLines } from './threatLines';

const P = (x: number, y: number) => ({ x, y });
// foe F threatens (1,0) and (2,0); foe G threatens (3,0)
const threat = (p: { x: number; y: number }) => [...(p.x === 1 || p.x === 2 ? ['F'] : []), ...(p.x === 3 ? ['G'] : [])];

describe('threat lines', () => {
  it('a foe whose square you leave gets an AoO line, once', () => {
    expect(threatLines([P(0, 0), P(1, 0), P(2, 0), P(3, 0)], threat, threat)).toEqual([{ id: 'F', kind: 'aoo' }, { id: 'G', kind: 'reach' }]);
  });
  it('the start square does not count for a withdraw', () => {
    expect(threatLines([P(1, 0), P(0, 0)], threat, threat, true)).toEqual([]);
    expect(threatLines([P(1, 0), P(0, 0)], threat, threat, false)).toEqual([{ id: 'F', kind: 'aoo' }]);
  });
  it('a foe who already gets an AoO is not repeated as reach', () => {
    expect(threatLines([P(1, 0), P(2, 0)], threat, threat)).toEqual([{ id: 'F', kind: 'aoo' }]);
  });
});
