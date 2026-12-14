// "Old heroes found in this browser" (F10): lists heroes no player can reach and adds one to a player on request.
// Reading is free; adding backs up the player's book first and never deletes where the hero was found.
import { useMemo, useState } from 'react';
import { CLASSES } from '../engine/data/classes';
import { RACES } from '../engine/data/races';
import { adoptHero, findOldSaves, heroSig, type FoundHero } from './saveRescue';
import type { PlayerList } from './saves';

export function OldSaves({ list, onAdopted }: { list: PlayerList; onAdopted?: (playerId: string) => void }) {
  const [tick, setTick] = useState(0);
  const found = useMemo(() => { try { return findOldSaves(localStorage, list); } catch { return []; } }, [list, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const [to, setTo] = useState(list.active ?? list.players[0]?.id ?? '');
  const [done, setDone] = useState<string | null>(null);
  if (!found.length && !done) return null;
  const add = (f: FoundHero) => {
    if (!to) return;
    adoptHero(localStorage, to, f);
    setDone(`${f.state.gladiator.name} now belongs to ${list.players.find((p) => p.id === to)?.name}. The original save was left where it was.`);
    setTick((n) => n + 1);
    onAdopted?.(to);
  };
  return (
    <section className="panel old-saves" aria-label="Old heroes found">
      <h3>🔎 Old heroes found in this browser</h3>
      <p className="small">These gladiators are saved here but no player can reach them (saves from an older version, or from a player who was removed). Nothing is deleted.</p>
      {done && <p className="small good">✔ {done}</p>}
      {found.length > 0 && list.players.length > 1 && (
        <label className="small">Add to <select value={to} onChange={(e) => setTo(e.target.value)}>
          {list.players.map((p) => <option key={p.id} value={p.id}>{p.icon} {p.name}</option>)}
        </select></label>
      )}
      <ul className="old-saves-list">
        {found.map((f) => {
          const g = f.state.gladiator;
          return (
            <li key={heroSig(f.state) + f.key}>
              <b>{g.name}</b> — level {g.level} {RACES[g.raceId]?.name} {CLASSES[g.classId]?.name}, {g.record.wins} wins / {g.record.losses} losses
              <span className="small muted"> · {f.where}</span>{' '}
              <button className="small" disabled={!to} onClick={() => add(f)}>Add to {list.players.find((p) => p.id === to)?.name ?? 'a player'}</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** True when the scan finds something (for the menu's link). */
export function hasOldSaves(list: PlayerList): boolean {
  try { return list.players.length > 0 && findOldSaves(localStorage, list).length > 0; } catch { return false; }
}
