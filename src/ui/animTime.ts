// How fast the battle's animations play (feedback of 2026-12-23: "make the attack animations a bit slower so we can see
// what is happening"). Settings → Animation speed; holding "speed up" plays them at their base speed.
let scale = 1;
export const setAnimScale = (s: number) => { scale = s; };
export const animScale = () => scale;
/** Milliseconds of a base time at the speed in use. */
export const animMs = (base: number) => Math.round(base * scale);
/** When a swing lands, after it starts (base ms): the flinch, the spark and the numbers wait for it. */
export const IMPACT = 280;
/** How long the computer waits after an attack before its next action, so each one can be seen (base ms). */
export const BEAT = 1000;
/** How long a figure takes to walk `squares` squares (base ms). */
export const walkMs = (squares: number) => Math.min(620, Math.max(170, squares * 65));
