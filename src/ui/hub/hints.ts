// People give hints (HUB_PLAN H7; asked for by the user: "like in old school RPGs and Breath of the Wild"). Everyone on
// the grounds mixes tips about their own corner of the colosseum in with their greetings: Fonjo about bouts, the drill
// master about feats and tactics, the goblin vendor about gear, the priestess about arenas and falling, the Oil brothers
// about saves, the sweepers and spectators gossip about what they saw in the arena. Some hints react to your hero: choices
// waiting in Training, gold to spend, a lost bout, the Title Bout open. The rules in the tips are PF1 (Core Rulebook,
// Combat chapter), as the engine plays them. Pure logic: no DOM.
import { pendingAbility, pendingFeats, titleBoutOpen, TITLE_BOUT, type CampaignState } from '../../engine/campaign';
import { isOpen, waitingChoices } from '../../engine/creation';

/** What the hints look at, taken from the campaign (kept small so tests can build one by hand). */
export interface HintState {
  bouts: number;
  level: number;
  gold: number;
  wins: number;
  /** Your last bout: true won, false lost, null draw, undefined none yet. */
  lastWon?: boolean | null;
  /** Level-up and open choices waiting in Training. */
  waiting: number;
  potions: number;
  titleOpen: boolean;
  champion: boolean;
  arenas: number;
  lion: boolean;
}

export function hintState(st: CampaignState): HintState {
  const g = st.gladiator, feats = pendingFeats(g);
  const levelUp = (feats > 0 && !isOpen(g, 'feats') ? 1 : 0) + (pendingAbility(g) ? 1 : 0);
  return {
    bouts: st.bouts, level: g.level, gold: g.gold, wins: g.record.wins, lastWon: st.history[0]?.won,
    waiting: levelUp + waitingChoices(g, feats).length,
    potions: (g.items ?? []).filter((i) => i.startsWith('potion')).length,
    titleOpen: titleBoutOpen(st), champion: !!st.champion, arenas: st.unlocked.arenas.length, lion: st.unlocked.lion,
  };
}

/** Hints marked so the talk window can show them as hints. */
export const HINT = '💡 ';

/** Tips that are always true, about each person's own corner (the rules ones are PF1, as the engine plays them). */
export const TIPS: Record<string, string[]> = {
  fonjo: [
    '"The queue shows who you can fight. A foe one level above you still pays the normal purse; the crowd likes a brave fool."',
    '"No stomach for a real bout today? Ask for a practice bout: no purse, no record, nothing to lose but your dignity."',
    '"Fighting several at once? Watch your back. Two foes on opposite sides of you flank you, and each gets +2 to hit."',
    `"Reach level ${TITLE_BOUT.level} with ${TITLE_BOUT.wins} wins and I will stamp your papers for the Title Bout. Not before."`,
  ],
  drill: [
    '"Losing the exchange? Fight defensively: −4 to hit, +2 to your armour class. Or go full total defence: +4, but no swinging."',
    '"A charge gives you +2 to hit, but −2 to your armour class until your next turn. Move at least ten feet in a straight line, or it is just a jog."',
    '"Stepping five feet does not provoke. Walking out of a foe\'s reach does, unless you withdraw. Learn the difference or bleed for it."',
    '"Power Attack: give up a little accuracy for a lot of damage. Against a slow, thick-skinned brute, it pays. Against a dodger, it does not."',
    '"Changed your mind about a feat? Retraining costs fifty gold per level. Cheaper than a funeral."',
  ],
  goblin: [
    '"Potions of cure light wounds, fifty gold! Drink one when it goes bad. Mind you, drinking in reach of a sword provokes."',
    '"What you drink or throw in a bout is gone. Your armour and blades come back polished. Arena rules. Lovely rules."',
    '"Better armour, harder to hit. Simple as that. Well, heavier too. Mostly simple."',
  ],
  priestess: [
    '"Each new arena is a new kind of fight: tight rooms, wide halls, the open sand. Read the ground before you choose your bout."',
    '"Casters, hear me: cast in a foe\'s reach and you provoke, unless you cast defensively. That takes concentration: fifteen plus twice the spell\'s level."',
    '"When a fighter falls below zero, they are dying, not dead. Athena does not hurry, and neither should you."',
  ],
  socket: [
    '"Your records live in this very browser and nowhere else. My brother will hand you a copy to keep: download one now and then."',
  ],
  gearing: [
    '"Several heroes? I keep a page for each. Switch hero at the booth, and your other heroes can face each other in a family bout."',
  ],
  sweeper1: [
    '"Saw a gladiator stand up from the sand right next to a sword. Big mistake. Standing up in reach provokes. Then I swept him up."',
    '"The Coach in the stands always knows a sensible move. Press its button when you are stuck. That is what I would do. I sweep."',
  ],
  sweeper2: [
    '"Before you strike, look at your chance to hit. Hover over the attack. If it is low, try something else. Or bribe someone."',
  ],
  fan1: [
    '"I always cheer for the one who goes first. Initiative wins half the fights, my uncle says. He has never won a fight."',
  ],
  fan2: [
    '"A wizard asleep in the third row woke up when the lion roared. They say a sleeping fighter can be finished with one blow. Coup de grace!"',
  ],
  fan3: [
    '"Archers love the wide arenas. In a cramped room, the swordsmen catch them fast. Pick your ground, gladiator!"',
  ],
  // H8: the people from the forum lore who give sidequests
  nettle: [
    '"Tiny is seven squares by six. Nowhere to run, nowhere to shoot from. Bring a blade."',
    '"Night or day, it is all the same inside the pockets. The clock out here only changes who is watching."',
  ],
  cleaner: [
    '"Every pocket is scrubbed after every bout: no oil, no glue, no smoke left over for the next one. You start clean, every time."',
    '"Tanglefoot bags! Reflex save or glued to the floor. Horrible to scrape off. Very effective."',
  ],
  aeogan: [
    '"A potion of mage armor lasts an hour. My patrons\' favourite gladiators drink one before the bout, as a pre-buff."',
    '"House rule of the Gallery: one may speak of what a gladiator has done, never of what they should do."',
  ],
};

/** Hints about your hero right now, most urgent first (empty when there is nothing to say). */
export function situationHints(id: string, h: HintState): string[] {
  const out: string[] = [];
  const lost = h.lastWon === false;
  switch (id) {
    case 'fonjo':
      if (h.champion) out.push('"Champion of the Colosseum. Even I am impressed, and I am never impressed. The Hall of Honor has your statue now, and harder modes are open."');
      else if (h.titleOpen) out.push('"Papers stamped: the Title Bout is open! It is in the queue. Win it and you are Champion of the Colosseum."');
      if (h.bouts === 0) out.push('"First bout? Through the lion door to the queue, pick a name and fight. Or ask for a practice bout to warm up."');
      else if (lost) out.push('"Lost the last one? Pick a foe at your level, not above. Or take a practice bout and learn the moves first."');
      break;
    case 'drill':
      if (h.waiting) out.push(`"You have ${h.waiting === 1 ? 'a choice' : `${h.waiting} choices`} waiting in Training. New feats, new strength: use them before your next bout. Can't decide? Let them choose for you."`);
      break;
    case 'goblin':
      if (h.gold >= 50 && h.potions === 0) out.push(`"${h.gold.toLocaleString()} gold and not one potion? Tsk. A potion of cure light wounds is fifty. It saves heroes."`);
      else if (h.gold >= 300) out.push(`"${h.gold.toLocaleString()} gold, jingling! Better armour, a finer blade? Come, look, touch. Not too much touching."`);
      break;
    case 'priestess':
      if (lost) out.push('"You fell, and Athena raised you here, as she promised. Every bout makes you stronger, win or lose."');
      if (h.lion) out.push('"The beast keepers say the arena lion is yours to face now. Fight it in a wide arena, where you can move."');
      else if (h.arenas > 1) out.push(`"${h.arenas} arenas are open to you now. Choose your ground before you choose your foe."`);
      break;
    case 'gearing':
      if (h.bouts >= 5) out.push('"Many bouts in my books now. Has your copy of the records been downloaded lately? I will make you one."');
      break;
  }
  return out;
}

/** Everything someone says, in turn: the hints about your hero first, then their own lines with tips in between. */
export function linesFor(id: string, own: string[], h: HintState | null): string[] {
  const tips = (TIPS[id] ?? []).map((t) => HINT + t);
  const mixed: string[] = [];
  for (let k = 0; k < Math.max(own.length, tips.length); k++) {
    if (own[k]) mixed.push(own[k]);
    if (tips[k]) mixed.push(tips[k]);
  }
  return [...(h ? situationHints(id, h).map((t) => HINT + t) : []), ...mixed];
}
