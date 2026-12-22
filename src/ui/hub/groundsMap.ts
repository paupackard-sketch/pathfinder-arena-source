// The walkable colosseum grounds (HUB_PLAN H1), logic only: the map data from grounds.json (also read by tools/make-hub-map.cjs,
// which bakes the picture), which squares are solid, the places you can walk up to, and paths between squares.
import data from './grounds.json';
import { PEOPLE, type Person } from './people';
import { PLINTHS } from './touches';

export type Cell = [number, number];
/** What a place opens: a campaign view (with a heading to scroll to), or a special action. */
export interface PlaceOpen { label: string; to: 'hub' | 'hero' | 'deck' | 'shop' | 'train' | 'switch' | 'download' | 'exit'; heading?: string }
export interface Place {
  id: string; name: string;
  /** Squares you stand on to use it: [x, y, w, h]. */
  zone: [number, number, number, number];
  /** Squares that pick it when clicked (the building and its zone): [x, y, w, h]. */
  area?: [number, number, number, number];
  face?: 'up' | 'down';
  say?: string;
  opens?: PlaceOpen[];
}
export interface GroundsMap {
  cols: number; rows: number; tile: number; start: Cell;
  ground: string[]; solidGround: string[];
  props: { s: string; x: number; y: number; solid?: number[] }[];
  places: Place[];
}

export const GROUNDS = data as unknown as GroundsMap;

const inRect = (r: readonly number[], x: number, y: number) => x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3];

/** solid[y][x]: true where nobody can stand (dark facade, buildings, props' footprints, the people (H2), the Hall of Honor
 *  plinths (H5), off the map). */
export function solidGrid(m: GroundsMap = GROUNDS, people: Person[] = PEOPLE): boolean[][] {
  const g = m.ground.map((row) => [...row].map((ch) => m.solidGround.includes(ch)));
  for (const p of m.props) if (p.solid) for (let y = p.solid[1]; y < p.solid[1] + p.solid[3]; y++) for (let x = p.solid[0]; x < p.solid[0] + p.solid[2]; x++) if (g[y]?.[x] !== undefined) g[y][x] = true;
  for (const p of people) if (g[p.at[1]]?.[p.at[0]] !== undefined) g[p.at[1]][p.at[0]] = true;
  for (const [x, y] of PLINTHS) if (g[y]?.[x] !== undefined) g[y][x] = true;
  return g;
}

/** The person standing on a square. */
export function personAt(x: number, y: number, people: Person[] = PEOPLE): Person | undefined {
  return people.find((p) => p.at[0] === x && p.at[1] === y);
}

/** A person's place: the grounds place they belong to, or (H8, place 'self:' + id) a place of their own around them. */
export function personPlace(p: Person, m: GroundsMap = GROUNDS): Place {
  return m.places.find((q) => q.id === p.place) ?? { id: p.place, name: p.name, zone: [p.at[0] - 1, p.at[1] - 1, 3, 3], area: [p.at[0], p.at[1] - 1, 1, 2] };
}

/** What someone says the n-th time you talk at a place: its people take turns, each going through their lines. */
export function greeting(placeId: string, n: number, people: Person[] = PEOPLE): { person: Person; line: string } | null {
  const here = people.filter((p) => p.place === placeId);
  if (!here.length) return null;
  const person = here[n % here.length];
  return { person, line: person.lines[Math.floor(n / here.length) % person.lines.length] };
}

export function isFree(solid: boolean[][], x: number, y: number): boolean {
  return y >= 0 && x >= 0 && y < solid.length && x < solid[0].length && !solid[y][x];
}

/** The place whose standing zone holds this square. */
export function placeAt(x: number, y: number, m: GroundsMap = GROUNDS): Place | undefined {
  return m.places.find((p) => inRect(p.zone, x, y));
}
/** The place a click on this square means: its zone first, then a person standing there, then its area. */
export function placeClicked(x: number, y: number, m: GroundsMap = GROUNDS): Place | undefined {
  const who = personAt(x, y);
  return placeAt(x, y, m) ?? (who && personPlace(who, m)) ?? m.places.find((p) => p.area && inRect(p.area, x, y));
}

const STEPS: Cell[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** Shortest 4-way path from `from` to the nearest square that `goal` accepts (excluding `from`); [] if already there or none. */
export function pathTo(solid: boolean[][], from: Cell, goal: (x: number, y: number) => boolean): Cell[] {
  if (goal(from[0], from[1])) return [];
  const key = (x: number, y: number) => y * 1000 + x;
  const prev = new Map<number, number>([[key(...from), -1]]);
  const queue: Cell[] = [from];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (prev.has(k) || !isFree(solid, nx, ny)) continue;
      prev.set(k, key(x, y));
      if (goal(nx, ny)) {
        const out: Cell[] = [];
        for (let c = k; c !== key(...from); c = prev.get(c)!) out.unshift([c % 1000, Math.floor(c / 1000)]);
        return out;
      }
      queue.push([nx, ny]);
    }
  }
  return [];
}

/** Path to a place's zone (the nearest free square of it). */
export function pathToPlace(solid: boolean[][], from: Cell, p: Place): Cell[] {
  return pathTo(solid, from, (x, y) => inRect(p.zone, x, y));
}

/** Where the walker stood last time (pfarena.hubPos, a new key), if it is still a free square. */
export const POS_KEY = 'pfarena.hubPos';
export function loadPos(solid: boolean[][] = solidGrid()): Cell {
  try {
    const p = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null');
    if (Array.isArray(p) && isFree(solid, p[0], p[1])) return [p[0], p[1]];
  } catch { /* no storage */ }
  return GROUNDS.start;
}
export function savePos(c: Cell) {
  try { localStorage.setItem(POS_KEY, JSON.stringify(c)); } catch { /* no storage */ }
}
