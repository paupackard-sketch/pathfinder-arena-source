import { describe, expect, it } from 'vitest';
import { SPRITES, palette } from './sprites';

describe('pixel sprites', () => {
  it('every sprite is 16×16 and uses only palette letters', () => {
    const pal = palette(200, 'A');
    for (const [k, rows] of Object.entries(SPRITES)) {
      expect(rows.length, k).toBe(16);
      for (const r of rows) {
        expect(r.length, `${k}: "${r}"`).toBe(16);
        for (const ch of r) if (ch !== '.') expect(pal[ch], `${k} uses ${ch}`).toBeTruthy();
      }
    }
  });
});
