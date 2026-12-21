// Battle map camera: zoom steps for big arenas (used by MapView).

/** Camera zoom steps (square size in px): the fitted size, then whole multiples of the 32 px art (VISUAL_PLAN P3: no
 *  1.5x or 2.5x steps, they blur the pixels), while at least 8 squares stay in view. */
export function zoomLevels(fitCell: number, cw: number, ch: number): number[] {
  const out = [fitCell];
  for (const c of [32, 64, 96, 128]) if (c > fitCell * 1.15 && Math.min(cw, ch) / c >= 8) out.push(c);
  return out;
}

/** Start zoomed in only on big arenas whose fitted squares are tiny: about 12 squares across. */
export function startZoom(levels: number[], cw: number): number {
  if (levels[0] >= 32) return 0;
  let best = 0;
  levels.forEach((c, i) => { if (cw / c >= 12) best = i; });
  return best;
}
