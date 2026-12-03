import { readFileSync, readdirSync } from 'node:fs';
import { Midi } from '@tonejs/midi';
import { repairMidi } from './midiRepair';

it('every track in "RPG music" parses after repair', () => {
  const dir = 'RPG music';
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.mid'))) {
    const m = new Midi(repairMidi(new Uint8Array(readFileSync(`${dir}/${f}`))));
    expect(m.tracks.some((t) => t.notes.length > 0), f).toBe(true);
    expect(m.duration, f).toBeGreaterThan(5);
  }
});

it('battle.mid gets its lost bytes back: trumpet and trombone parse cleanly and the song is ~80 s', () => {
  const m = new Midi(repairMidi(new Uint8Array(readFileSync('RPG music/battle.mid'))));
  const counts = m.tracks.map((t) => t.notes.length);
  expect(counts).toContain(319); // trumpet
  expect(counts).toContain(435); // trombone
  expect(m.duration).toBeGreaterThan(75);
  expect(m.duration).toBeLessThan(85);
  // every note starts on a 1/8-beat grid (garbled data doesn't)
  for (const t of m.tracks) for (const n of t.notes) expect(n.ticks % 60).toBe(0);
});
