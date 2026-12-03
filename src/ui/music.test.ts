import { existsSync, readFileSync } from 'node:fs';
import { Midi } from '@tonejs/midi';
import { ARENA_TRACK, foldLoop } from './music';
import { repairMidi } from './midiRepair';

describe('recorded music', () => {
  const info = JSON.parse(readFileSync('assets/music/music.json', 'utf8')) as Record<string, { loop: number; length: number; notes: number }>;

  it('every track the game plays has a recording and loop info', () => {
    for (const name of [...Object.values(ARENA_TRACK), 'battle', 'menu', 'shop', 'victory', 'gameover']) {
      expect(existsSync(`assets/music/${name}.ogg`), name).toBe(true);
      expect(info[name]?.loop, name).toBeGreaterThan(5);
    }
  });

  it('recordings come from the original notes (same note count as the repaired MIDI)', () => {
    for (const [name, i] of Object.entries(info)) {
      const m = new Midi(repairMidi(new Uint8Array(readFileSync(`RPG music/${name}.mid`))));
      expect(m.tracks.reduce((n, t) => n + t.notes.length, 0), name).toBe(i.notes);
    }
  });

  it('folding the tail onto the start keeps the loop length and adds the tail', () => {
    const src = new Float32Array([1, 2, 3, 4, 5, 0.5, 0.25]);
    const [out] = foldLoop([src], 5);
    expect(Array.from(out)).toEqual([1.5, 2.25, 3, 4, 5]);
  });
});
