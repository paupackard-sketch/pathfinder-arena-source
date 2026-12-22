// Life on the colosseum grounds (HUB_PLAN H4): the time of day, which moves on with every bout you fight; goblins who
// sweep the paving (the feywild goblins keep the market, as the forum lore has it); spectators who stream in through
// the south gate to the stands before the bouts and out again in the evening; and the lights of the doors at night.
// Pure data and logic: no DOM, so tests and the bake tool can use it (tools/lpc-parts-list.ts lists the recipes).
import type { LpcItem, LpcRecipe } from '../lpcRecipe';
import type { Cell } from './groundsMap';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';
export const TIMES: TimeOfDay[] = ['morning', 'afternoon', 'evening', 'night'];
/** Each bout moves the day on: morning, afternoon, evening, night, then morning again. */
export const timeOfDay = (bouts: number): TimeOfDay => TIMES[((Math.floor(bouts) % 4) + 4) % 4];

/** How each time of day tints the grounds (a multiply wash over the picture) and what the hint line says. */
export const TIME_LOOK: Record<TimeOfDay, { tint?: string; opacity: number; lights: boolean; text: string }> = {
  morning: { tint: '#ffd8a8', opacity: 0.28, lights: false, text: 'Morning: the crowd is coming in for the day\'s bouts.' },
  afternoon: { opacity: 0, lights: false, text: 'Afternoon: the stands are filling up.' },
  evening: { tint: '#ff9050', opacity: 0.38, lights: true, text: 'Evening: the crowd is heading home.' },
  night: { tint: '#24306e', opacity: 0.68, lights: true, text: 'Night: only the sweepers are out, and the lion.' },
};

/** Warm light at the doors and lamps after dark: [x, y, radius] in squares. */
export const LIGHTS: [number, number, number][] = [
  [6, 3.7, 2.2], // your cell's red door
  [22, 3.7, 2.6], // the gladiator gate
  [23, 18.4, 2.2], // the tavern tent
  [31.5, 8.6, 2], [36, 8.6, 2], // the temple doorways
  [20.5, 23.6, 1.8], // the ticket booth
  [14, 25.5, 2.4], // the south gate
];

export type Facing = 'up' | 'left' | 'down' | 'right';
export interface WalkerDef {
  id: string;
  name: string;
  recipe: LpcRecipe;
  /** Turning points, joined by straight lines (each leg along a row or a column). */
  route: Cell[];
  /** Loops round its route (sweepers), or walks it once, vanishes at the end and comes back to the start (spectators). */
  loop: boolean;
  /** Stops to sweep at every turning point. */
  sweep?: boolean;
  /** Steps it waits out of sight before it first appears, and between trips. */
  delay?: number;
  /** When it is out (by time of day); reversed: walks its route backwards then (the crowd going home). */
  when: Partial<Record<TimeOfDay, 'on' | 'reversed'>>;
  lines: string[];
}

const skin = (body: 'male' | 'female', color: string, head?: string): LpcItem[] => [
  { item: 'body:Body Color', color },
  { item: 'head:' + (head ?? (body === 'female' ? 'Human Female' : 'Human Male')), color, color2: 'brown' },
  ...(head ? [] : [{ item: 'expression:Neutral', color, color2: 'brown' }]),
];
const recipe = (body: 'male' | 'female', color: string, hair: string, head: string, items: LpcItem[], small?: boolean): LpcRecipe =>
  ({ body, skin: color, hair, eyes: 'brown', head, items, small, attack: 'slash' });
const goblin = (clothes: string, extra: LpcItem[] = []): LpcRecipe => recipe('male', 'green', 'black', 'Goblin', [
  { item: 'body:Body Color', color: 'green' }, { item: 'head:Goblin', color: 'green' },
  { item: 'clothes:Longsleeve', color: clothes }, { item: 'legs:Pants', color: 'brown' }, { item: 'shoes:Basic Boots', color: 'brown' },
  { item: 'weapon:Simple staff', variant: 'simple' }, ...extra,
], true);

/** Where the crowd comes in (the south gate) and the stands' arches they go through. */
const GATE_IN: Cell[] = [[13, 27], [14, 27], [15, 27]];

export const WALKERS: WalkerDef[] = [
  {
    id: 'sweeper1', name: 'Goblin sweeper', recipe: goblin('tan', [{ item: 'apron:Apron', variant: 'leather' }]),
    route: [[9, 16], [18, 16], [18, 23], [9, 23]], loop: true, sweep: true,
    when: { morning: 'on', afternoon: 'on', night: 'on' },
    lines: [
      '"Sand in the morning, sand at noon, sand at night. Where does it all come from? The arena. It is always the arena."',
      '"Mind the clean bit! No, that bit. No, the other... never mind."',
      '"Two silver a day and a broom. Balthazaar says it builds character."',
    ],
  },
  {
    id: 'sweeper2', name: 'Goblin sweeper', recipe: goblin('maroon'),
    route: [[29, 13], [39, 13], [39, 14], [29, 14]], loop: true, sweep: true,
    when: { afternoon: 'on', evening: 'on', night: 'on' },
    lines: [
      '"The priestess wants her steps spotless. Athena is watching, she says. Athena could pick up a broom."',
      '"You walk on it, I sweep it. That is the deal. Nobody asked me about the deal."',
    ],
  },
  {
    id: 'fan1', name: 'Spectator', delay: 2,
    recipe: recipe('male', 'light', 'chestnut', 'Human Male', [
      ...skin('male', 'light'), { item: 'clothes:Longsleeve', color: 'blue' }, { item: 'legs:Pants', color: 'charcoal' },
      { item: 'shoes:Basic Boots', color: 'brown' }, { item: 'hair:Parted', color: 'chestnut' },
    ]),
    route: [GATE_IN[0], [13, 20], [9, 20], [9, 5]], loop: false,
    when: { morning: 'on', afternoon: 'on', evening: 'reversed' },
    lines: [
      '"A gladiator! Out here, with us! Good luck today. I have two silver on you. Well, on someone."',
      '"Did you see the last bout? Neither did I, I was buying a pie."',
    ],
  },
  {
    id: 'fan2', name: 'Spectator', delay: 9,
    recipe: recipe('female', 'olive', 'black', 'Human Female', [
      ...skin('female', 'olive'), { item: 'clothes:Robe', variant: 'white' }, { item: 'hair:Long', color: 'black' },
    ]),
    route: [GATE_IN[2], [15, 8], [18, 8], [18, 5]], loop: false,
    when: { morning: 'on', evening: 'reversed' },
    lines: [
      '"I come for the spells. Fireballs, mostly. Do you do fireballs?"',
      '"They say the fallen rise again in Athena\'s temple. Still, try not to test it."',
    ],
  },
  {
    id: 'fan3', name: 'Spectator', delay: 16,
    recipe: recipe('male', 'bronze', 'black', 'Human Male', [
      ...skin('male', 'bronze'), { item: 'clothes:Longsleeve', color: 'white' }, { item: 'vest:Vest', variant: 'green striped' },
      { item: 'legs:Pants', color: 'brown' }, { item: 'shoes:Basic Boots', color: 'black' }, { item: 'hair:Buzzcut', color: 'black' },
    ]),
    route: [GATE_IN[1], [14, 15], [18, 15], [18, 7], [25, 7], [25, 5]], loop: false,
    when: { morning: 'on', afternoon: 'on', evening: 'reversed' },
    lines: [
      '"Front row seats! Well, eleventh row. The front is for nobles and people the lion likes."',
      '"My cousin fought here once. Lasted a whole round. We are very proud."',
    ],
  },
];

/** The walkers out at this time of day, with their routes turned round when they are going home. */
export function walkersFor(time: TimeOfDay, defs: WalkerDef[] = WALKERS): WalkerDef[] {
  return defs.filter((d) => d.when[time]).map((d) => (d.when[time] === 'reversed' ? { ...d, route: [...d.route].reverse() } : d));
}

/** Every square of a route, turning point to turning point (a loop closes back to its first square). */
export function routeCells(route: Cell[], loop: boolean): Cell[] {
  const pts = loop ? [...route, route[0]] : route;
  const out: Cell[] = [[pts[0][0], pts[0][1]]];
  for (let k = 1; k < pts.length; k++) {
    let [x, y] = out[out.length - 1];
    const [tx, ty] = pts[k];
    while (x !== tx || y !== ty) {
      if (x !== tx) x += Math.sign(tx - x); else y += Math.sign(ty - y);
      out.push([x, y]);
    }
  }
  if (loop) out.pop(); // the closing square is the first one
  return out;
}

export interface WalkerState {
  id: string;
  /** Index into its route's squares. */
  i: number;
  /** Steps left to wait (sweeping, or out of sight). */
  wait: number;
  hidden: boolean;
  sweeping: boolean;
  facing: Facing;
  /** Moved on the last step (for the walk animation). */
  moving: boolean;
  /** Steps it has been held up by someone in its way. */
  stuck: number;
}
export const SWEEP_STEPS = 6;
/** After this many steps held up by another walker, it walks through (so two walkers never stand nose to nose forever). */
export const STUCK_STEPS = 3;

const cellsOf = new WeakMap<WalkerDef, Cell[]>();
export const cells = (d: WalkerDef) => {
  if (!cellsOf.has(d)) cellsOf.set(d, routeCells(d.route, d.loop));
  return cellsOf.get(d)!;
};
export const walkerCell = (d: WalkerDef, s: WalkerState): Cell => cells(d)[s.i];

export function initWalkers(defs: WalkerDef[]): WalkerState[] {
  return defs.map((d) => ({
    id: d.id, i: 0, wait: d.loop ? 0 : d.delay ?? 0, hidden: !d.loop, sweeping: false,
    facing: 'down', moving: false, stuck: 0,
  }));
}

const dirTo = (a: Cell, b: Cell): Facing => (b[0] > a[0] ? 'right' : b[0] < a[0] ? 'left' : b[1] > a[1] ? 'down' : 'up');

/** One step of everyone's walk. `player` is where you stand (nobody walks into you); `frozen` is the walker you talk to. */
export function stepWalkers(defs: WalkerDef[], states: WalkerState[], player: Cell, frozen?: string): WalkerState[] {
  const next = states.map((s) => ({ ...s }));
  const taken = (x: number, y: number, self: number) =>
    next.some((o, k) => k !== self && !o.hidden && walkerCell(defs[k], o)[0] === x && walkerCell(defs[k], o)[1] === y);
  next.forEach((s, k) => {
    const d = defs[k], cs = cells(d);
    s.moving = false;
    if (d.id === frozen) return;
    if (s.hidden) {
      if (s.wait > 0) { s.wait--; return; }
      const [x, y] = cs[0];
      if ((player[0] === x && player[1] === y) || taken(x, y, k)) return;
      Object.assign(s, { hidden: false, i: 0, facing: cs.length > 1 ? dirTo(cs[0], cs[1]) : 'down' });
      return;
    }
    if (s.wait > 0) {
      s.wait--;
      if (s.sweeping) s.facing = s.facing === 'left' ? 'right' : 'left';
      if (!s.wait) s.sweeping = false;
      return;
    }
    if (!d.loop && s.i === cs.length - 1) { Object.assign(s, { hidden: true, wait: d.delay ?? 8 }); return; }
    const ni = (s.i + 1) % cs.length, [nx, ny] = cs[ni];
    if (player[0] === nx && player[1] === ny) return;
    if (taken(nx, ny, k) && s.stuck < STUCK_STEPS) { s.stuck++; return; }
    s.stuck = 0;
    s.facing = dirTo(cs[s.i], cs[ni]);
    s.i = ni; s.moving = true;
    if (d.sweep && d.route.some(([x, y]) => x === nx && y === ny)) { s.sweeping = true; s.wait = SWEEP_STEPS; }
  });
  return next;
}

/** The walker standing on a square (out of sight ones don't count). */
export function walkerAt(defs: WalkerDef[], states: WalkerState[], x: number, y: number): WalkerDef | undefined {
  const k = states.findIndex((s, j) => !s.hidden && walkerCell(defs[j], s)[0] === x && walkerCell(defs[j], s)[1] === y);
  return k >= 0 ? defs[k] : undefined;
}
