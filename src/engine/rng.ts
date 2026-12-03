// Deterministic, serializable RNG (mulberry32). The whole battle is replayable
// from seed + action list, which is what online multiplayer will rely on.
export class Rng {
  constructor(public state: number) {}

  next(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform integer in [1, sides]. */
  die(sides: number): number {
    return Math.floor(this.next() * sides) + 1;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

export function newSeed(): number {
  return (Math.random() * 2 ** 31) | 0;
}
