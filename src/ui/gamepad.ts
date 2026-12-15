import { useEffect } from 'react';

/**
 * Gamepad support for battles (D8 input map). A pad is turned into the keys the battle already understands,
 * so every pad action has a keyboard twin:
 *   D-pad / left stick  arrows (cursor square, or up/down through menus and cards)
 *   A                   press the focused button, otherwise Enter (act on the cursor / confirm)
 *   B                   Escape (back one step)
 *   X                   1 (Move)        Y  2 (Act)
 *   LB / RB             [ / ] (previous / next target while aiming, otherwise zoom out / in)    Back/Select  F (show sides)   Start  Space (back to you)
 *   Right stick click   Tab (look at the next figure)
 * Standard mapping only (https://w3c.github.io/gamepad/#remapping).
 */
export const PAD_KEYS: Record<number, string> = {
  0: 'A', 1: 'Escape', 2: '1', 3: '2', 4: '[', 5: ']', 8: 'f', 9: ' ', 11: 'Tab',
  12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight',
};
const REPEAT_FIRST = 320, REPEAT_NEXT = 120, DEAD = 0.55;

/** The keys a pad state stands for: buttons from PAD_KEYS, plus the left stick as arrows. Pure, for tests. */
export function padKeys(buttons: readonly { pressed: boolean }[], axes: readonly number[]): Set<string> {
  const out = new Set<string>();
  buttons.forEach((b, i) => { if (b?.pressed && PAD_KEYS[i]) out.add(PAD_KEYS[i]); });
  const [x = 0, y = 0] = axes;
  if (Math.abs(x) > DEAD || Math.abs(y) > DEAD) {
    if (Math.abs(x) > Math.abs(y)) out.add(x < 0 ? 'ArrowLeft' : 'ArrowRight');
    else out.add(y < 0 ? 'ArrowUp' : 'ArrowDown');
  }
  return out;
}

/** Which keys fire this frame: newly pressed keys at once, held arrows repeat (first after 320 ms, then every 120 ms). */
export function padFire(now: Set<string>, held: Map<string, number>, t: number): string[] {
  const fire: string[] = [];
  for (const k of [...held.keys()]) if (!now.has(k)) held.delete(k);
  for (const k of now) {
    const since = held.get(k);
    if (since === undefined) { held.set(k, t); fire.push(k); continue; }
    if (!k.startsWith('Arrow')) continue;
    const d = t - since;
    if (d >= REPEAT_FIRST && Math.floor((d - REPEAT_FIRST) / REPEAT_NEXT) !== Math.floor((d - REPEAT_FIRST - 16.7) / REPEAT_NEXT)) fire.push(k);
  }
  return fire;
}

function press(key: string) {
  const a = document.activeElement as HTMLElement | null;
  if (key === 'A') {
    if (a && a.tagName === 'BUTTON' && !(a as HTMLButtonElement).disabled && a !== document.body) { a.click(); return; }
    key = 'Enter';
  }
  window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

/** Poll connected pads while `on` (Settings → Gamepad) and press the matching keys. */
export function useGamepad(on: boolean) {
  useEffect(() => {
    if (!on || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    let raf = 0; const held = new Map<string, number>();
    const tick = (t: number) => {
      const pads = navigator.getGamepads();
      const now = new Set<string>();
      for (const p of pads) if (p && p.connected) for (const k of padKeys(p.buttons, p.axes)) now.add(k);
      for (const k of padFire(now, held, t)) press(k);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on]);
}
