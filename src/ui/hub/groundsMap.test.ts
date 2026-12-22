import { describe, expect, it, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { GROUNDS, POS_KEY, isFree, loadPos, pathTo, pathToPlace, placeAt, placeClicked, solidGrid, type Cell } from './groundsMap';
import raw from './grounds.json';

const solid = solidGrid();

describe('walkable grounds (HUB_PLAN H1)', () => {
  it('has a ground row for every map row and a known tile for every square', () => {
    expect(GROUNDS.ground).toHaveLength(GROUNDS.rows);
    const legend = (raw as unknown as { legend: Record<string, string> }).legend;
    for (const row of GROUNDS.ground) { expect(row).toHaveLength(GROUNDS.cols); for (const ch of row) expect(legend[ch]).toBeDefined(); }
  });

  it('every prop uses a known sprite', () => {
    const sprites = (raw as unknown as { sprites: Record<string, unknown> }).sprites;
    for (const p of GROUNDS.props) expect(sprites[p.s], p.s).toBeDefined();
  });

  it('starts on a free square, and every place can be reached from there', () => {
    expect(isFree(solid, ...GROUNDS.start)).toBe(true);
    for (const p of GROUNDS.places) {
      const route = pathToPlace(solid, GROUNDS.start, p);
      const end = route.length ? route[route.length - 1] : GROUNDS.start;
      expect(placeAt(...end)?.id, p.id).toBe(p.id);
    }
  });

  it('paths step one square at a time and never cross a solid square', () => {
    const route = pathToPlace(solid, GROUNDS.start, GROUNDS.places.find((p) => p.id === 'bazaar')!);
    let at: Cell = GROUNDS.start;
    for (const c of route) {
      expect(Math.abs(c[0] - at[0]) + Math.abs(c[1] - at[1])).toBe(1);
      expect(isFree(solid, ...c)).toBe(true);
      at = c;
    }
    expect(pathTo(solid, GROUNDS.start, (x, y) => x === 0 && y === 0)).toEqual([]); // inside the facade: no way there
  });

  it('the facade is solid and the plaza is not', () => {
    expect(isFree(solid, 13, 2)).toBe(false);
    expect(isFree(solid, 13, 8)).toBe(true);
  });

  it('a click on a building picks its place; doors open the right screens', () => {
    expect(placeClicked(22, 8)?.id).toBe('bazaar');
    expect(placeClicked(13, 2)?.id).toBe('gate');
    const opens = Object.fromEntries(GROUNDS.places.map((p) => [p.id, (p.opens ?? []).map((o) => o.to)]));
    expect(opens.bazaar).toEqual(['shop']);
    expect(opens.yard).toEqual(['train']);
    expect(opens.cell).toEqual(['hero', 'deck']);
    expect(opens.gate).toContain('hub');
  });

  describe('saved position (pfarena.hubPos)', () => {
    beforeEach(() => {
      const mem = new Map<string, string>();
      (globalThis as { localStorage?: unknown }).localStorage = {
        getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
        removeItem: (k: string) => void mem.delete(k),
      };
    });
    it('comes back where it was, or at the start when that square is solid or missing', () => {
      expect(loadPos(solid)).toEqual(GROUNDS.start);
      localStorage.setItem(POS_KEY, JSON.stringify([13, 8]));
      expect(loadPos(solid)).toEqual([13, 8]);
      localStorage.setItem(POS_KEY, JSON.stringify([13, 2]));
      expect(loadPos(solid)).toEqual(GROUNDS.start);
    });
  });

  it('the baked pictures match the map size', () => {
    for (const f of ['grounds.png', 'grounds-front.png']) {
      const b = fs.readFileSync(path.join(__dirname, '../../../assets/generated/hub', f));
      expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([GROUNDS.cols * GROUNDS.tile, GROUNDS.rows * GROUNDS.tile]);
    }
  });
});
