import type { Pos } from '../types';

export type Terrain = 'floor' | 'wall' | 'stairs' | 'difficult' | 'pit';

export interface ArenaDef {
  id: string;
  number: number; // forum arena number
  name: string;
  width: number;
  height: number;
  /** Labels: column letter of x=0, row number of y=0 (forum maps start at different letters/rows). */
  colOffset: number;
  rowOffset: number;
  cells: Terrain[][]; // [y][x]
  starts: { A: Pos[]; B: Pos[]; beast: Pos[] };
  lighting: string;
  description: string;
  rules: string[];
  beast?: 'lion';
  style: 'sand' | 'stone';
  approximate: boolean; // original forum map image is lost; layout rebuilt from the description
}

// Legend: '#' wall, '.' floor, '^' stairs (high ground, no charge/run through),
// ':' difficult terrain, 'O' bottomless pit, 'a'/'b' start zones, 'L' beast start.
function parse(rows: string[]): { cells: Terrain[][]; starts: ArenaDef['starts'] } {
  const starts: ArenaDef['starts'] = { A: [], B: [], beast: [] };
  const cells = rows.map((row, y) =>
    [...row].map((ch, x): Terrain => {
      if (ch === 'a') starts.A.push({ x, y });
      if (ch === 'b') starts.B.push({ x, y });
      if (ch === 'L') starts.beast.push({ x, y });
      switch (ch) {
        case '#': return 'wall';
        case '^': return 'stairs';
        case ':': return 'difficult';
        case 'O': return 'pit';
        default: return 'floor';
      }
    }),
  );
  return { cells, starts };
}

function colosseumRows(): string[] {
  // Forum Arena 15: oval, columns A–U, entrances at A9 and U9, lion at K/L-15/16.
  const W = 21, H = 17, rows: string[] = [];
  for (let y = 0; y < H; y++) {
    let r = '';
    for (let x = 0; x < W; x++) {
      const inside = ((x - 10) / 10.6) ** 2 + ((y - 8) / 8.6) ** 2 <= 1;
      let ch = inside ? '.' : '#';
      if (inside && x <= 2 && y >= 7 && y <= 9) ch = 'a';
      if (inside && x >= 18 && y >= 7 && y <= 9) ch = 'b';
      if (x === 10 && y === 14) ch = 'L';
      r += ch;
    }
    rows.push(r);
  }
  return rows;
}

const colosseum = parse(colosseumRows());

// Arena 1 "Tiny": a caged room at the bottom of a tower, reached by stairs that give high ground.
// Forum posts reference squares from B-2 (on the stairs) to G2, so rows run from -2 to 3.
const tiny = parse([
  '^^^####',
  '^^b####',
  '.......',
  '.....a.',
  '.......',
  '..a....',
]);

// Arena 2 "Medium Rare": walls along columns B and Q and rows 0 and 7, open stone floor between.
const mediumRare = parse([
  '################',
  '#..............#',
  '#a............b#',
  '#a............b#',
  '#a............b#',
  '#a............b#',
  '#..............#',
  '################',
]);

// Arena 3 "Wide enough for you?": like Medium Rare but wider, walls along columns B and T and rows 0 and 9.
// (The opening post says "b and I"; the entrances A9 and U9 and the posted squares put the east wall at T. See RULES_REVIEW 10.)
const wideEnough = parse([
  '###################',
  '#.................#',
  '#.................#',
  '#a...............b#',
  '#a...............b#',
  '#a...............b#',
  '#a...............b#',
  '#.................#',
  '#.................#',
  '###################',
]);

// Arena 4 "Au Natural": open-air ruins, columns A–X and rows 1–24, fighters starting in the north-west (A1/A2) and
// south-east (X23/X24) corners. The forum's map picture (warrens-dnd.net Attala-8.jpg) is lost: the site is gone and
// the Internet Archive never saved it (checked 2026-12-23). Rebuilt from the opening post and the squares players named:
// the ruined building's 10' wall along F11/F12 with broken ruins west of it, the wall at P8, the walls by L15 and O14,
// the great pillar at S13-T14, the ruined ballista at K19-L21, the round structure at W19. The rest (boulders, columns,
// logs) follows the opening post's description, not the picture. No heights yet: tall pieces block like walls.
const auNatural = parse([
  'aa......................',
  'aa......................',
  '........................',
  '.........#:::...........',
  '...##...............#...',
  '...##..........#........',
  '...........#...#........',
  '......:........#........',
  '......:.............#...',
  '.............#..........',
  '...:....................',
  '....:####...............',
  '....:...#...###...##....',
  '....:...#...#.....##....',
  '.....::.....#...........',
  '..#..............#......',
  '.......#................',
  '..............::.....:##',
  '......#...##.........:##',
  '..........##....##...:::',
  '..::......##....##......',
  '...................:::..',
  '..............#.......bb',
  '......................bb',
]);

export const ARENAS: Record<string, ArenaDef> = {
  colosseum: {
    id: 'colosseum', number: 15, name: 'The Colosseum', width: 21, height: 17, colOffset: 0, rowOffset: 1,
    ...colosseum, lighting: 'Normal natural light', style: 'sand', beast: 'lion', approximate: true,
    description: 'The great oval of sand under the roaring stands. 15-ft walls ring the floor; leaving the oval means disqualification and death.',
    rules: [
      'Walls are 15 ft high (Climb DC 20). Squares outside the oval are out of bounds.',
      'Start adjacent to your entrance (A9 or U9), opponents on opposite sides.',
      'Optional lion (initiative 17): pounces on the closest visible gladiator, switches to whoever attacks it. Scales +2 BAB, +1 dmg, +10 HP per level above 3.',
    ],
  },
  tiny: {
    id: 'tiny', number: 1, name: 'Tiny', width: 7, height: 6, colOffset: 0, rowOffset: -2,
    ...tiny, lighting: 'Normal (torches outside the cage)', style: 'stone', approximate: true,
    description: 'A caged room at the bottom of a tower. Our smallest arena, "to contain runners".',
    rules: [
      'Characters on the stairs have high ground (+1 melee).',
      'You cannot charge or run through stair squares.',
      'The cage is 10 ft high; climbing it is DC 10 (climbing arrives in a later phase).',
    ],
  },
  medium_rare: {
    id: 'medium_rare', number: 2, name: 'Medium Rare', width: 16, height: 8, colOffset: 1, rowOffset: 0,
    ...mediumRare, lighting: 'Normal magical ambient light', style: 'stone', approximate: true,
    description: 'An indoor worked-stone hall, 40 ft ceiling. The most popular arena on the forum.',
    rules: [
      'Walls along columns B and Q and rows 0 and 7 are 25 ft high, with a 3-ft ledge on top (ledges arrive with climbing).',
      'Walls: Climb DC 20.',
    ],
  },
  au_natural: {
    id: 'au_natural', number: 4, name: 'Au Natural', width: 24, height: 24, colOffset: 0, rowOffset: 1,
    ...auNatural, lighting: 'Daylight: bright light (the default when no time of day is agreed)', style: 'sand', approximate: true,
    description: 'An open-air arena of ruins: boulders, broken walls, columns, a toppled ballista and a great pillar, with lots of hiding places.',
    rules: [
      'Boulders, 10-ft walls, columns, the pillar and the ruined ballista block movement and sight (climbing and heights come later).',
      'Logs, broken pillars, ruins and broken 3-ft walls are difficult terrain.',
      'Cover and stealth apply as usual. Open sky: flight up to 120 ft (when flight arrives).',
      'The forum\'s map picture is lost; this layout is rebuilt from the opening post and the squares players named.',
    ],
  },
  wide_enough: {
    id: 'wide_enough', number: 3, name: 'Wide enough for you?', width: 19, height: 10, colOffset: 1, rowOffset: 0,
    ...wideEnough, lighting: 'Normal magical ambient light', style: 'stone', approximate: true,
    description: 'An indoor worked-stone hall, wider than Medium Rare, with a 50 ft ceiling.',
    rules: [
      'Walls along columns B and T and rows 0 and 9 are 25 ft high, with a 3-ft ledge on top (ledges arrive with climbing).',
      'Walls: Climb DC 20. Ceiling 50 ft for creatures above Medium and flyers.',
    ],
  },
};

export function colLabel(a: ArenaDef, x: number): string {
  const n = x + a.colOffset;
  return n < 26 ? String.fromCharCode(65 + n) : String.fromCharCode(64 + Math.floor(n / 26)) + String.fromCharCode(65 + (n % 26));
}
export function rowLabel(a: ArenaDef, y: number): string {
  return String(y + a.rowOffset);
}
/**
 * The arena edge (forum rule): a death-ward cage. These are the outer wall squares — walls connected to the map border —
 * as opposed to pillars and inner walls. Pushed into it = a solid wall; crossing it on purpose is deadly (see combat).
 */
const CAGE_CACHE = new Map<string, Set<string>>();
export function cageSquares(a: ArenaDef): Set<string> {
  const hit = CAGE_CACHE.get(a.id);
  if (hit) return hit;
  const out = new Set<string>();
  const queue: Pos[] = [];
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    if ((x === 0 || y === 0 || x === a.width - 1 || y === a.height - 1) && a.cells[y][x] === 'wall') { out.add(`${x},${y}`); queue.push({ x, y }); }
  }
  while (queue.length) {
    const p = queue.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = { x: p.x + dx, y: p.y + dy };
      const k = `${q.x},${q.y}`;
      if (q.x < 0 || q.y < 0 || q.x >= a.width || q.y >= a.height || out.has(k) || a.cells[q.y][q.x] !== 'wall') continue;
      out.add(k); queue.push(q);
    }
  }
  CAGE_CACHE.set(a.id, out);
  return out;
}

export function squareLabel(a: ArenaDef, p: Pos): string {
  return `${colLabel(a, p.x)}${rowLabel(a, p.y)}`;
}
export function parseSquare(a: ArenaDef, s: string): Pos | null {
  const m = s.trim().toUpperCase().match(/^([A-Z]{1,2})\s*(-?\d+)$/);
  if (!m) return null;
  let n = 0;
  for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
  const x = n - 1 - a.colOffset;
  const y = +m[2] - a.rowOffset;
  if (x < 0 || y < 0 || x >= a.width || y >= a.height) return null;
  return { x, y };
}
