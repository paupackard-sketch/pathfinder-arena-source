import { describe, expect, it, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { GROUNDS, POS_KEY, greeting, isFree, loadPos, pathTo, pathToPlace, personAt, placeAt, placeClicked, solidGrid, type Cell } from './groundsMap';
import { PEOPLE } from './people';
import { partKey } from '../lpcRecipe';
import manifest from '../../../assets/generated/sprites/lpc-parts/manifest.json';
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

  it('H3: the temple of Athena stands east of the colosseum, the south gate has a way through, casters have their corner', () => {
    expect([GROUNDS.cols, GROUNDS.rows]).toEqual([40, 28]);
    expect(placeClicked(33, 3)?.id).toBe('temple');
    expect(isFree(solid, 33, 5)).toBe(false); // inside the temple
    expect(placeAt(34, 11)?.id).toBe('temple');
    expect(isFree(solid, 11, 26)).toBe(false); // the gate's columns
    expect(isFree(solid, 17, 26)).toBe(false);
    for (let x = 12; x <= 15; x++) expect(isFree(solid, x, 26), 'gate ' + x).toBe(true);
    expect(placeAt(13, 27)?.id).toBe('exit');
    expect(GROUNDS.places.find((p) => p.id === 'corner')?.opens?.map((o) => o.to)).toEqual(['train']);
    expect(placeAt(20, 25)?.id).toBe('booth');
  });

  describe('people (H2)', () => {
    it('each stands on a square that is free without them, belongs to a known place and blocks the way', () => {
      const bare = solidGrid(GROUNDS, []);
      for (const p of PEOPLE) {
        expect(isFree(bare, ...p.at), p.id).toBe(true);
        expect(GROUNDS.places.some((q) => q.id === p.place) || p.place === 'self:' + p.id, p.id).toBe(true); // H8: a place of their own
        expect(isFree(solid, ...p.at), p.id).toBe(false);
        expect(personAt(...p.at)?.id).toBe(p.id);
      }
      expect(new Set(PEOPLE.map((p) => p.at.join(','))).size).toBe(PEOPLE.length);
    });

    it('you can walk up to every person, and a click on them picks their place', () => {
      for (const p of PEOPLE) {
        const next = (x: number, y: number) => Math.abs(x - p.at[0]) + Math.abs(y - p.at[1]) === 1;
        const route = pathTo(solid, GROUNDS.start, next);
        const end = route.length ? route[route.length - 1] : GROUNDS.start;
        expect(next(...end), p.id).toBe(true);
        expect(placeClicked(...p.at)?.id, p.id).toBe(p.place);
      }
    });

    it('greets in turn: people at a place take turns, each going through their lines', () => {
      const booth = PEOPLE.filter((p) => p.place === 'booth');
      expect(booth.length).toBe(2);
      expect(greeting('booth', 0)?.person.id).toBe(booth[0].id);
      expect(greeting('booth', 1)?.person.id).toBe(booth[1].id);
      expect(greeting('booth', 2)?.line).toBe(booth[0].lines[1]);
      const fonjo = PEOPLE.find((p) => p.id === 'fonjo')!;
      expect(greeting('gate', fonjo.lines.length)?.line).toBe(fonjo.lines[0]);
      expect(greeting('cell', 0)).toBeNull();
      for (const p of PEOPLE) expect(p.lines.length, p.id).toBeGreaterThan(0);
    });

    it('every part of their figures is baked', () => {
      const parts = manifest as Record<string, unknown[]>;
      for (const p of PEOPLE) for (const it of p.recipe.items) expect(parts[partKey(p.recipe, it)]?.length, p.id + ' ' + it.item).toBeGreaterThan(0);
    });
  });

  it('the baked pictures match the map size', () => {
    for (const f of ['grounds.png', 'grounds-front.png']) {
      const b = fs.readFileSync(path.join(__dirname, '../../../assets/generated/hub', f));
      expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([GROUNDS.cols * GROUNDS.tile, GROUNDS.rows * GROUNDS.tile]);
    }
  });
});
