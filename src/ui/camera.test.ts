import { describe, expect, it } from 'vitest';
import { startZoom, zoomLevels } from './camera';

describe('battle map camera', () => {
  it('offers crisp zoom steps above the fitted size while 8+ squares stay in view', () => {
    expect(zoomLevels(26, 587, 480)).toEqual([26, 32, 48]); // 480/64 < 8
    expect(zoomLevels(64, 1400, 900)).toEqual([64, 80, 96]);
    expect(zoomLevels(40, 300, 300)).toEqual([40]); // nothing bigger fits
  });

  it('starts zoomed in only when the fitted squares are tiny, keeping about 12 squares across', () => {
    expect(startZoom([26, 32, 48], 587)).toBe(2); // 587/48 ≈ 12.2
    expect(startZoom([26, 32, 48], 500)).toBe(1); // 500/48 < 12
    expect(startZoom([48, 64, 80], 1400)).toBe(0); // already big: show the whole arena
  });
});
