// The living league: after each campaign bout, a few ladder NPCs fight each other with the real engine (AI vs AI),
// earn the forum's bout XP, level up, and eventually retire to the Hall of Honor while rookies join the ladder.
// Deterministic from the campaign seed and bout count, so the same save always plays out the same league.
//
// What it changes: each NPC's own league level, record and the League news. What it doesn't: the level your own
// bout opponents fight at, which stays set by the difficulty mode (so the difficulty floors keep holding); the queue
// just prefers rivals whose league level is close to that level.
import { boutRewards, effective, levelForXp, makeOffers, npcSheet, type CampaignState, type LadderNpc, type LeagueResult } from './campaign';
import { XP_FOR_LEVEL } from './data/classes';
import { FORUM_ROSTER } from './data/roster';
import { STYLE_LIST } from './generator';
import { playBout } from './simulate';
import { Rng } from './rng';

/** League bouts played after each of the player's bouts. */
export const LEAGUE_BOUTS_PER_ROUND = 4;
/** An NPC retires after earning this much XP past level 6 (two wins' worth of P6 experience and more). */
export const RETIRE_XP = XP_FOR_LEVEL[6] + 10000;
const NEWS_KEPT = 12;
const LEAGUE_ARENAS = ['colosseum', 'medium_rare', 'tiny', 'wide_enough', 'au_natural'];

const ROOKIE_NAMES = ['Cassia Rook', 'Bram Tallow', 'Ojo the Quiet', 'Neve Halloran', 'Turk Barrow', 'Isra Vey', 'Pell Garrick', 'Wren Ashdown', 'Dov Kettle', 'Mara Flint', 'Sabin Crow', 'Lio Marsh'];

/** Starting league XP: forum gladiators at their forum level, rivals by tier (tier 1 = level 1 … tier 4 = level 4). */
function startXp(n: LadderNpc): number {
  if (n.styleId.startsWith('forum:')) {
    const g = FORUM_ROSTER.find((r) => `forum:${r.id}` === n.styleId);
    return XP_FOR_LEVEL[Math.max(1, Math.min(6, g?.level ?? n.tier))];
  }
  return XP_FOR_LEVEL[Math.max(1, Math.min(4, n.tier))];
}

/** The NPC's league record (filled in for NPCs from saves made before the league). */
export function leagueOf(n: LadderNpc): { xp: number; wins: number; losses: number } {
  if (!n.league) n.league = { xp: startXp(n), wins: 0, losses: 0 };
  return n.league;
}
export const leagueLevel = (n: LadderNpc) => levelForXp(n.league?.xp ?? startXp(n));

/** Pairs NPCs of close league level, avoiding the ones who just fought the player. */
function pairings(npcs: LadderNpc[], rng: Rng, count: number): [LadderNpc, LadderNpc][] {
  const pool = [...npcs];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const out: [LadderNpc, LadderNpc][] = [];
  while (out.length < count && pool.length >= 2) {
    const a = pool.shift()!;
    let best = 0;
    for (let k = 1; k < pool.length; k++) if (Math.abs(leagueLevel(pool[k]) - leagueLevel(a)) < Math.abs(leagueLevel(pool[best]) - leagueLevel(a))) best = k;
    out.push([a, pool.splice(best, 1)[0]]);
  }
  return out;
}

/**
 * Plays one league round. `skip` = NPC ids that just fought the player (they rest this round).
 * Returns the round's results (also stored, newest first, in `st.news`).
 */
export function leagueRound(st: CampaignState, skip: string[] = [], bouts = LEAGUE_BOUTS_PER_ROUND): LeagueResult[] {
  const rng = new Rng((st.seed ^ Math.imul(st.bouts + 1, 2654435761)) | 0);
  const diff = effective(st);
  for (const n of st.ladder) leagueOf(n);
  const results: LeagueResult[] = [];
  for (const [a, b] of pairings(st.ladder.filter((n) => !skip.includes(n.id)), rng, bouts)) {
    const la = leagueLevel(a), lb = leagueLevel(b);
    const arenaId = LEAGUE_ARENAS[Math.floor(rng.next() * LEAGUE_ARENAS.length)];
    const seed = Math.floor(rng.next() * 1e9);
    let winner: 'a' | 'b' | null = null;
    let rounds = 0;
    try {
      const end = playBout({ arenaId, lion: false, fighters: [
        { sheet: npcSheet(a, la, diff), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: npcSheet(b, lb, diff), team: 'B', controller: 'ai', ai: 'tactician' },
      ] }, seed);
      winner = end.over?.winner === 'A' ? 'a' : end.over?.winner === 'B' ? 'b' : null;
      rounds = end.round;
    } catch { continue; } // a sheet the engine can't run yet: skip the bout rather than break the campaign
    const notes: string[] = [];
    for (const [n, won, lvl] of [[a, winner === 'a', la], [b, winner === 'b', lb]] as const) {
      const lg = leagueOf(n);
      const r = boutRewards(winner === null ? null : won, lvl);
      lg.xp += r.xp;
      if (winner !== null) { if (won) lg.wins++; else lg.losses++; }
      if (leagueLevel(n) > lvl) notes.push(`${n.name} reached level ${leagueLevel(n)}.`);
    }
    results.push({ round: st.bouts, a: a.name, b: b.name, winner, arenaId, levels: [la, lb], rounds, note: notes.join(' ') || undefined });
  }
  // Retirement: veterans well past level 6 leave for the Hall of Honor; a rookie takes the empty place.
  for (const n of [...st.ladder]) {
    const lg = leagueOf(n);
    if (lg.xp < RETIRE_XP || skip.includes(n.id)) continue;
    st.hall = [{ name: n.name, level: 6, wins: lg.wins, losses: lg.losses, round: st.bouts }, ...(st.hall ?? [])];
    const k = st.rookies = (st.rookies ?? 0) + 1;
    const style = STYLE_LIST[Math.floor(rng.next() * STYLE_LIST.length)];
    const base = ROOKIE_NAMES[(k - 1) % ROOKIE_NAMES.length];
    const rookie: LadderNpc = { id: `rookie${k}`, name: k > ROOKIE_NAMES.length ? `${base} ${Math.ceil(k / ROOKIE_NAMES.length)}` : base, styleId: style.id, raceId: '', seed: Math.floor(rng.next() * 1e9), tier: 1, wins: 0, losses: 0, league: { xp: 0, wins: 0, losses: 0 } };
    st.ladder[st.ladder.indexOf(n)] = rookie;
    results.push({ round: st.bouts, a: n.name, b: rookie.name, winner: null, arenaId: 'colosseum', levels: [6, 1], rounds: 0, note: `${n.name} retires to the Hall of Honor (${lg.wins}–${lg.losses} in the league). ${rookie.name} joins the ladder.` });
  }
  st.news = [...results, ...(st.news ?? [])].slice(0, NEWS_KEPT);
  // Offers naming a retired NPC go; if none are left, the queue is drawn again.
  st.offers = st.offers.filter((o) => o.npcIds.every((id) => st.ladder.some((n) => n.id === id)));
  if (!st.offers.length) st.offers = makeOffers(st);
  return results;
}

/** One line of League news in plain words. */
export function newsLine(r: LeagueResult): string {
  if (r.rounds === 0 && r.note) return r.note;
  const where = { colosseum: 'the Colosseum', medium_rare: 'Medium Rare', tiny: 'the Tiny arena', wide_enough: 'Wide Enough', au_natural: 'Au Natural' }[r.arenaId] ?? r.arenaId;
  const head = r.winner === null
    ? `${r.a} (L${r.levels[0]}) and ${r.b} (L${r.levels[1]}) fought to a draw in ${where}`
    : `${r.winner === 'a' ? r.a : r.b} (L${r.levels[r.winner === 'a' ? 0 : 1]}) beat ${r.winner === 'a' ? r.b : r.a} (L${r.levels[r.winner === 'a' ? 1 : 0]}) in ${where}`;
  return `${head} after ${r.rounds} round${r.rounds === 1 ? '' : 's'}.${r.note ? ` ${r.note}` : ''}`;
}
