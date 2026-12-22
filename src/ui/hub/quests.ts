// Sidequests on the colosseum grounds (HUB_PLAN H8, asked for by the user on 2026-12-22): small tasks from the people
// there (win in a given arena, at a given time of day, with the lion out, against someone a level above you, or bring
// something from the Market), with small rewards inside the rules: gold, or PF1 consumables at their Core prices (no new
// items, no bonuses the rules don't have). Each person's tasks come one after another; a task counts only the bouts
// fought after you took it (ladder bouts; practice and family bouts don't count). Pure logic: no DOM.
// The people and their stories follow the forum's colosseum lore (planning/LORE.md): the forlorn goblin sweeping the
// main entrance (Introduction thread), the goblin cleaners who reset an arena after each bout ("The Cleaners" thread:
// "Cleanup in Arena 1!") and Aeogan Tessavia, the elf who keeps the Gallery ("The Stadium" thread).
import type { BoutRecord, CampaignState } from '../../engine/campaign';
import { CONSUMABLES } from '../../engine/data/consumables';
import { timeOfDay } from './life';

/** One task in the save: the bout count when you took it, and whether you have handed it in. */
export interface QuestRecord { taken: number; claimed?: boolean }
export type QuestBook = Record<string, QuestRecord>;
/** The save field (a new optional field of the campaign state; old saves have none). */
export type WithQuests = CampaignState & { quests?: QuestBook };

export interface QuestReward { goldPerLevel?: number; gold?: number; items?: string[] }
export interface QuestDef {
  id: string;
  /** Who gives it (a person's id, people.ts). */
  giver: string;
  title: string;
  /** What they say when they offer it. */
  ask: string;
  /** The goal, short, for the quest log. */
  goal: string;
  /** What they say when you hand it in. */
  thanks: string;
  /** Can it be offered now (an arena or the lion unlocked, a level)? */
  ready?: (st: CampaignState) => boolean;
  /** The bouts since you took it are enough. */
  won?: (bouts: BoutRecord[]) => boolean;
  /** Bring this consumable (it is handed over when you hand the task in). */
  bring?: string;
  reward: QuestReward;
}

const wins = (b: BoutRecord[]) => b.filter((h) => h.won);
const winIn = (arenaId: string) => (b: BoutRecord[]) => wins(b).some((h) => h.arenaId === arenaId);
/** The time of day a bout was fought at: the grounds' clock moves on after each bout (life.ts). */
export const boutTime = (h: BoutRecord) => timeOfDay(h.round - 1);
const hasArena = (id: string) => (st: CampaignState) => st.unlocked.arenas.includes(id);

/** The tasks, in each giver's order. */
export const QUESTS: QuestDef[] = [
  {
    id: 'fonjo_papers', giver: 'fonjo', title: 'Stamped and filed',
    ask: '"My ledger has a hole in it shaped like a win. Go and fill it. Any opponent, any arena. Then come back and I\'ll stamp it."',
    goal: 'Win a bout.', won: (b) => wins(b).length > 0,
    thanks: '"Stamped, filed, cross-filed. Here, a little something from the gate fund. Don\'t spend it all on knockers."',
    reward: { goldPerLevel: 50 },
  },
  {
    id: 'fonjo_lion', giver: 'fonjo', title: 'Mind the lion', ready: (st) => st.unlocked.lion,
    ask: '"The keepers bet me you\'d never win a bout with the lion out. I took the other side. Don\'t make me pay up."',
    goal: 'Win a bout in the Colosseum with the lion released.', won: (b) => wins(b).some((h) => h.lion),
    thanks: '"Ha! Pay up, keepers! And here is your cut, gladiator. The lion sends no regards."',
    reward: { goldPerLevel: 100 },
  },
  {
    id: 'drill_up', giver: 'drill', title: 'Punch up', ready: (st) => st.gladiator.level < 6,
    ask: '"Beating the easy ones teaches you nothing. Take a bout against someone a level above you, and win it."',
    goal: 'Win a bout against an opponent of a higher level than yours.', won: (b) => wins(b).some((h) => h.up),
    thanks: '"Better. Now you know you can. Take this; drink it before the next big one."',
    reward: { items: ['potion_bulls_strength'] },
  },
  {
    id: 'drill_streak', giver: 'drill', title: 'Three in a row',
    ask: '"One win is luck. Three in a row is training. Show me three wins, one after another, no losses between."',
    goal: 'Win three bouts in a row.', won: (b) => {
      let run = 0;
      for (const h of [...b].reverse()) { run = h.won ? run + 1 : 0; if (run >= 3) return true; }
      return false;
    },
    thanks: '"Three. Not bad. The yard\'s purse is small, but it\'s yours."',
    reward: { goldPerLevel: 75 },
  },
  {
    id: 'goblin_bag', giver: 'goblin', title: 'A sticky order',
    ask: '"Customer wants a tanglefoot bag, and Balthazaar sold the last one to a halfling. You buy one, you bring it, I pay double. Goblin honour!"',
    goal: 'Bring the goblin vendor a tanglefoot bag (from the Market).', bring: 'tanglefoot_bag',
    thanks: '"Sticky, smelly, perfect! Double, as promised. Don\'t tell Balthazaar."',
    reward: { gold: 100 },
  },
  {
    id: 'goblin_medium', giver: 'goblin', title: 'Deliveries to Medium Rare', ready: hasArena('medium_rare'),
    ask: '"Somebody left a crate of smokesticks in the Medium Rare pocket. Win a bout in there, and grab it on your way out. Half is yours."',
    goal: 'Win a bout in Medium Rare.', won: winIn('medium_rare'),
    thanks: '"The crate! Bit singed. Here, your half, and a flask of fire for your trouble."',
    reward: { items: ['smokestick', 'smokestick', 'alchemists_fire'] },
  },
  {
    id: 'priestess_offering', giver: 'priestess', title: 'An offering for Athena',
    ask: '"The temple heals the fallen, but its own stores run low. Bring a potion of cure light wounds as an offering, and Athena will remember."',
    goal: 'Bring the priestess a potion of cure light wounds (from the Market).', bring: 'potion_clw',
    thanks: '"Athena accepts. Take these in return, blessed at her altar: a shield of faith for each hand."',
    reward: { items: ['potion_shield_of_faith', 'potion_shield_of_faith'] },
  },
  {
    id: 'priestess_wide', giver: 'priestess', title: 'Wide enough for faith', ready: hasArena('wide_enough'),
    ask: '"The pocket called Wide Enough was the goddess\'s first gift. Win a bout there in her honour."',
    goal: 'Win a bout in "Wide enough for you?".', won: winIn('wide_enough'),
    thanks: '"She saw. Here, from the temple\'s stores: two potions, for the falls still to come."',
    reward: { items: ['potion_clw', 'potion_clw'] },
  },
  {
    id: 'nettle_night', giver: 'nettle', title: 'Cheers after dark',
    ask: '"I used to work the night bouts, you know. Lights, cages, the roar. Now nobody cheers at night. Would you win one after dark? Just so I can hear it."',
    goal: 'Win a bout fought at night (the grounds show the time of day).', won: (b) => wins(b).some((h) => boutTime(h) === 'night'),
    thanks: '"I heard it! All the way out here! My name is Nettle, by the way. Here, my tips jar. You earned it more than me."',
    reward: { goldPerLevel: 50 },
  },
  {
    id: 'nettle_tiny', giver: 'nettle', title: 'Back to Arena 1',
    ask: '"Arena 1, Tiny. That\'s where I lost my post: one lever pulled too early. Win a bout there, and maybe the keepers will remember I\'m good for something."',
    goal: 'Win a bout in Tiny.', won: winIn('tiny'),
    thanks: '"The keepers asked about me! Me! Take this, I found it under the stands. Still sealed."',
    reward: { items: ['potion_vanish'] },
  },
  {
    id: 'cleaner_two', giver: 'cleaner', title: 'Cleanup in two arenas',
    ask: '"Cleanup in Arena 2! Cleanup in Arena 1! A la cuisine! We get a bonus for every arena with a mess in it. Make a mess in two different arenas, would you? Winning, please."',
    goal: 'Win bouts in two different arenas.', won: (b) => new Set(wins(b).map((h) => h.arenaId)).size >= 2,
    thanks: '"Two arenas, two buckets, one bonus! Split it with you. A goblin shares."',
    reward: { goldPerLevel: 50 },
  },
  {
    id: 'aeogan_afternoon', giver: 'aeogan', title: 'A full Gallery',
    ask: '"The Gallery is fullest in the afternoon, and my patrons tip best after a fine victory. Would you win a bout for them in the afternoon? Do give them a show."',
    goal: 'Win a bout fought in the afternoon.', won: (b) => wins(b).some((h) => boutTime(h) === 'afternoon'),
    thanks: '"Splendid. The patrons were delighted, and so is the house. A token of the Gallery\'s gratitude."',
    reward: { items: ['potion_mage_armor', 'potion_mage_armor'] },
  },
];
export const QUEST: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]));

const book = (st: CampaignState): QuestBook => (st as WithQuests).quests ?? {};
/** The ladder bouts fought since a task was taken, newest first (as the history is). */
export const boutsSince = (st: CampaignState, rec: QuestRecord) => st.history.filter((h) => h.round > rec.taken && !h.family);

export type QuestState = 'locked' | 'offered' | 'active' | 'complete' | 'claimed';
/** Where a task stands: not yet (an earlier task of the same giver open, or not ready), on offer, taken, done (hand it in), handed in. */
export function questState(st: CampaignState, q: QuestDef): QuestState {
  const rec = book(st)[q.id];
  if (rec?.claimed) return 'claimed';
  if (rec) {
    const ok = q.bring ? (st.gladiator.items ?? []).includes(q.bring) : !!q.won?.(boutsSince(st, rec));
    return ok ? 'complete' : 'active';
  }
  const before = QUESTS.filter((o) => o.giver === q.giver);
  const earlier = before.slice(0, before.indexOf(q));
  if (earlier.some((o) => !book(st)[o.id]?.claimed)) return 'locked';
  return !q.ready || q.ready(st) ? 'offered' : 'locked';
}

/** What a person has for you now: a task to hand in, or one to offer. */
export function questFor(st: CampaignState, giver: string): { q: QuestDef; state: 'offered' | 'active' | 'complete' } | null {
  for (const q of QUESTS) {
    if (q.giver !== giver) continue;
    const s = questState(st, q);
    if (s === 'offered' || s === 'active' || s === 'complete') return { q, state: s };
  }
  return null;
}

/** The reward in words. */
export function rewardText(r: QuestReward, level: number): string {
  const parts: string[] = [];
  const gold = (r.gold ?? 0) + (r.goldPerLevel ?? 0) * level;
  if (gold) parts.push(`${gold} gp`);
  const counts = new Map<string, number>();
  for (const id of r.items ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) parts.push(`${n > 1 ? n + ' × ' : ''}${CONSUMABLES[id]?.name ?? id}`);
  return parts.join(', ');
}

/** Takes a task (changes the state). */
export function takeQuest(st: CampaignState, id: string) {
  const q = QUEST[id];
  if (!q || questState(st, q) !== 'offered') throw new Error('That task is not on offer.');
  const s = st as WithQuests;
  s.quests = { ...(s.quests ?? {}), [id]: { taken: st.bouts } };
}

/** Hands a finished task in: the item you brought goes, the reward comes (changes the state). Returns the reward text. */
export function claimQuest(st: CampaignState, id: string): string {
  const q = QUEST[id];
  if (!q || questState(st, q) !== 'complete') throw new Error('That task is not finished yet.');
  const g = st.gladiator;
  if (q.bring) {
    const items = [...(g.items ?? [])];
    items.splice(items.indexOf(q.bring), 1);
    g.items = items;
  }
  const text = rewardText(q.reward, g.level);
  g.gold += (q.reward.gold ?? 0) + (q.reward.goldPerLevel ?? 0) * g.level;
  if (q.reward.items?.length) g.items = [...(g.items ?? []), ...q.reward.items];
  const s = st as WithQuests;
  s.quests = { ...(s.quests ?? {}), [id]: { ...s.quests![id], claimed: true } };
  return text;
}

/** The quest log: tasks taken (open first) and the ones handed in. */
export interface LogEntry { q: QuestDef; state: 'active' | 'complete' | 'claimed' }
export function questLog(st: CampaignState): LogEntry[] {
  const out: LogEntry[] = [];
  for (const q of QUESTS) {
    const s = questState(st, q);
    if (s === 'active' || s === 'complete' || s === 'claimed') out.push({ q, state: s });
  }
  const rank = { complete: 0, active: 1, claimed: 2 } as const;
  return out.sort((a, b) => rank[a.state] - rank[b.state]);
}
