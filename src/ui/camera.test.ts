import { describe, expect, it } from 'vitest';
import { startZoom, zoomLevels } from './camera';

describe('battle map camera', () => {
  it('offers crisp zoom steps above the fitted size while 8+ squares stay in view', () => {
    expect(zoomLevels(26, 587, 480)).toEqual([26, 32]); // 480/64 < 8
    expect(zoomLevels(26, 600, 520)).toEqual([26, 32, 64]);
    expect(zoomLevels(64, 1400, 900)).toEqual([64, 96]); // 900/128 < 8
    expect(zoomLevels(40, 300, 300)).toEqual([40]); // nothing bigger fits
  });

  it('starts zoomed in only when the fitted squares are tiny, keeping about 12 squares across', () => {
    expect(startZoom([26, 32, 64], 587)).toBe(1); // 587/64 < 12
    expect(startZoom([20, 32, 64], 800)).toBe(2); // 800/64 = 12.5
    expect(startZoom([32, 64, 96], 1400)).toBe(0); // already big: show the whole arena
  });
});
