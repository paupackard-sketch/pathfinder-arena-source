// The team bout of this browser tab, so a reload can go back into it (sessionStorage: it ends with the tab).
import { cleanEntry, cleanSetup, type Entry } from '../../net/teamBout';
import type { SavedTeamBout } from '../../net/team';
import type { BoutOffer } from '../../engine/campaign';

const KEY = 'pfarena.team';
/** Which hero fights, and the queue offer they brought (their rewards are for beating that one). */
export interface MyStake { playerId: string; slotId: string; offer: BoutOffer | null }
export interface TeamSave { code: string; host: boolean; playerId: string; slotId: string; bout: (SavedTeamBout & { stake: MyStake }) | null }

export function readTeam(): TeamSave | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as TeamSave | null;
    if (!s || typeof s.code !== 'string' || typeof s.slotId !== 'string') return null;
    if (s.bout) {
      const setup = cleanSetup(s.bout.setup), log = Array.isArray(s.bout.log) ? s.bout.log.map(cleanEntry) : [null];
      s.bout = setup && s.bout.stake && !log.includes(null) ? { ...s.bout, setup, log: log as Entry[] } : null;
    }
    return s;
  } catch { return null; }
}
export function writeTeam(s: TeamSave | null) {
  try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch { /* no storage */ }
}

/** What is left in the bag: things used in the bout are gone, things bought meanwhile stay. */
export function spendItems(now: string[] = [], before: string[] = [], left: string[] = []): string[] {
  const used = [...before];
  for (const i of left) { const k = used.indexOf(i); if (k >= 0) used.splice(k, 1); }
  const out = [...now];
  for (const i of used) { const k = out.indexOf(i); if (k >= 0) out.splice(k, 1); }
  return out;
}
