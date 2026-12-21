// T-S1: what the tile info box says about the square under the pointer. Pure; no DOM.
import { arenaOf, bodyOf, hostile, isActive, isConscious, isDead, threatens, type BattleState, type Combatant } from '../engine/combat';
import { squareLabel } from '../engine/data/arenas';
import { hasFlag } from '../engine/effects';
import { inside, rangedCover, terrainAt } from '../engine/grid';
import type { Pos } from '../engine/types';
import { ZONE_STYLE, zonesAt } from '../engine/zones';

export interface TileInfo { name: string; lines: string[] }

/** Never show an invisible or hidden foe (rule 11). */
const unseen = (c: Combatant, viewer: Combatant) =>
  hostile(viewer, c) && (c.controller !== 'human' && hasFlag(c.effects, 'invisible') || hasFlag(c.effects, 'hidden'));

/**
 * The terrain lines only say what the engine does:
 * difficult = double cost and no 5-foot step into it (combat.ts, grid.ts); stairs = +1 melee "high ground" for an
 * attacker standing on them against a foe who isn't, and they stop a charge's line (chargePlan);
 * pit = nobody can stand or move there; wall = blocks movement and sight, and gives ranged cover.
 */
export function tileInfo(st: BattleState, p: Pos, viewer: Combatant): TileInfo {
  const arena = arenaOf(st);
  const lines: string[] = [];
  switch (terrainAt(arena, p)) {
    case 'difficult': lines.push('Difficult terrain: each square costs double; no 5-foot step into it.'); break;
    case 'stairs': lines.push('Stairs: a melee attacker standing here gets +1 to hit a foe who is not on stairs. A charge can\'t run over stairs.'); break;
    case 'pit': lines.push('Bottomless pit: nobody can stand or move here.'); break;
    case 'wall': lines.push('Wall: blocks movement and sight, and gives cover.'); break;
    default: lines.push(arena.style === 'sand' ? 'Sand' : 'Stone floor'); break;
  }
  for (const z of zonesAt(st, p)) {
    const left = z.rounds === 1 ? '1 round left' : `${z.rounds} rounds left`;
    lines.push(`${ZONE_STYLE[z.kind].label[0].toUpperCase()}${ZONE_STYLE[z.kind].label.slice(1)} (${z.name}): ${left}.${z.kind === 'grease' || z.kind === 'web' ? ' Counts as difficult terrain.' : ''}`);
  }
  const here = Object.values(st.combatants).filter((c) => inside({ pos: c.pos, size: c.sb.size }, p) && !unseen(c, viewer));
  for (const c of here) {
    const tag = c.id === viewer.id ? 'You' : hostile(viewer, c) ? 'Foe' : 'Ally';
    lines.push(`${c.sb.name} · ${tag}`);
    // P4: cover against your ranged attacks (the same check the attack uses)
    if (tag === 'Foe') {
      const cv = rangedCover(arena, bodyOf(viewer), bodyOf(c), Object.values(st.combatants).filter((o) => !isDead(o)).map(bodyOf));
      if (cv.total) lines.push('Total cover from you: no ranged attacks.');
      else if (cv.cover) lines.push(cv.soft ? 'Soft cover from you (a creature in the way): +4 AC vs ranged.' : 'Cover from you (a wall in the way): +4 AC vs ranged.');
    }
  }
  const foes = Object.values(st.combatants).filter((f) =>
    hostile(f, viewer) && isActive(st, f) && isConscious(f) && !unseen(f, viewer) && threatens(f, viewer, p));
  if (foes.length) lines.push(`Threatened by ${foes.map((f) => f.sb.name).join(', ')}`);
  return { name: squareLabel(arena, p), lines };
}
