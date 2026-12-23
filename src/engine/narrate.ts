// Flavor text. Picks are keyed off the log index, never the battle RNG, so changing
// prose can never change dice outcomes (replays stay valid).
const pick = <T,>(arr: T[], n: number) => arr[Math.abs(n * 2654435761) % arr.length];

export const narr = {
  attack(a: string, t: string, weapon: string, r: { hit: boolean; crit: boolean; damage: number; dropped: boolean }, n: number, ranged = false) {
    const w = weapon.toLowerCase();
    // shots and throws get their own misses (bot playtest 2026-12-23: "steel rings on steel" for a javelin)
    if (!r.hit && ranged) return pick([
      `${a}'s ${w} goes wide of ${t}.`,
      `${t} twists aside and ${a}'s shot hisses past.`,
      `The crowd groans as ${a}'s ${w} goes wide.`,
      `${a}'s shot thuds into the sand beside ${t}.`,
    ], n);
    if (!r.hit) return pick([
      `${a}'s ${w} cuts only air as ${t} slips aside.`,
      `${t} turns ${a}'s ${w} with a grunt.`,
      `${a} lunges — and ${t} isn't there anymore.`,
      `Steel rings on steel; ${a}'s blow glances off ${t}.`,
      `The crowd groans as ${a}'s ${w} goes wide.`,
    ], n);
    if (r.crit) return pick([
      `A brutal critical! ${a}'s ${w} bites deep into ${t} — ${r.damage} damage!`,
      `The stands erupt: ${a} finds the gap in ${t}'s guard for ${r.damage}!`,
      `${a} drives the ${w} home with terrible precision — ${r.damage} damage!`,
    ], n);
    return pick([
      `${a}'s ${w} strikes ${t} for ${r.damage}.`,
      `${a} lands a solid blow on ${t} — ${r.damage} damage.`,
      `Blood on the sand: ${a} hits ${t} for ${r.damage}.`,
      `${t} winces as ${a}'s ${w} connects (${r.damage}).`,
    ], n);
  },
  fullAttack(a: string, t: string, count: number, anyHit: boolean, total: number, n: number) {
    if (!anyHit) return pick([`${a} unleashes ${count} blows, but ${t} weathers every one.`, `${a} presses the attack — ${count} swings, no blood.`], n);
    return pick([
      `${a} unleashes a storm of blows on ${t}: ${total} damage in all.`,
      `${a} rains blows on ${t} — ${total} damage!`,
      `${a} goes all in against ${t}, dealing ${total}.`,
    ], n);
  },
  aoo(a: string, t: string, why: string, hit: boolean, crit: boolean, n: number) {
    if (crit) return `${a} punishes ${t} for ${why} — a vicious opening!`;
    return hit
      ? pick([`${a} seizes the opening as ${t} is ${why}.`, `${t} pays for ${why}: ${a} strikes.`], n)
      : pick([`${a} swings at ${t} for ${why}, but misses.`, `${t} slips past ${a}'s opportunistic strike.`], n);
  },
  move(a: string, sq: string, withdraw: boolean, n: number) {
    if (withdraw) return `${a} falls back carefully toward ${sq}.`;
    return pick([`${a} moves to ${sq}.`, `${a} circles to ${sq}, eyes on the foe.`, `${a} crosses the sand to ${sq}.`], n);
  },
  step(a: string, n: number) {
    return pick([`${a} takes a measured step.`, `${a} shifts their footing.`, `${a} edges sideways.`], n);
  },
  charge(a: string, t: string, n: number) {
    return pick([`${a} roars and charges ${t}!`, `${a} thunders across the sand at ${t}!`, `With a battle cry, ${a} charges!`], n);
  },
  trip(a: string, t: string, ok: boolean, n: number) {
    return ok
      ? pick([`${a} sweeps ${t}'s legs — ${t} hits the sand!`, `${t} goes down hard under ${a}'s trip.`], n)
      : pick([`${a} hooks at ${t}'s ankle, but ${t} keeps their feet.`, `${t} hops over ${a}'s sweeping trip.`], n);
  },
  totalDefense(a: string, n: number) {
    return pick([`${a} raises their guard and gives no openings.`, `${a} turtles up, all defense.`], n);
  },
  down(t: string, n: number) {
    return pick([`${t} crumples to the sand!`, `${t} falls, blood pooling beneath them!`, `${t} collapses — the crowd is on its feet!`], n);
  },
  dead(t: string, n: number) {
    return pick([`${t} is slain! (Athena's pact will return them, eventually.)`, `${t} breathes their last on the arena floor.`], n);
  },
  victory(w: string, n: number) {
    return pick([`The Colosseum roars! Victory to ${w}!`, `${w} stand${w.includes('&') ? '' : 's'} triumphant as the crowd chants!`, `Petals and coins rain down: ${w} prevail${w.includes('&') ? '' : 's'}!`], n);
  },
};
