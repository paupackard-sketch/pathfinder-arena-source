// The people of the colosseum grounds (HUB_PLAN H2). Names and roles come from the forum's colosseum lore (Introduction
// thread 198067 and the narrative thread 197497): Fonjo the imp at the gladiator gate, Socket and Gearing (the "Oil
// brothers", two gnomes) at the ticket booth, the feywild goblins who keep the market, a drill master in the training
// yard and a priestess at Athena's temple (east of the colosseum since H3). Their look is our own: LPC figures built from generator parts like the
// fighters' (lpcRecipe.ts), baked with the other parts (tools/lpc-parts-list.ts lists these recipes too).
// Pure data: no DOM, so tests and the bake tool can use it.
import type { LpcItem, LpcRecipe } from '../lpcRecipe';
import type { Cell } from './groundsMap';

export interface Person {
  id: string;
  name: string;
  /** The place they belong to (its talk window shows them). */
  place: string;
  /** The square they stand on (solid: you walk around them). */
  at: Cell;
  face: 'up' | 'left' | 'down' | 'right';
  recipe: LpcRecipe;
  /** Greetings: one is shown each time you talk to them, in turn. */
  lines: string[];
  /** H8: sweeps where they stand (the forlorn goblin). */
  sweeps?: boolean;
}

const human = (body: 'male' | 'female', skin: string, head?: string): LpcItem[] => {
  const h = head ?? (body === 'female' ? 'Human Female' : 'Human Male');
  return [{ item: 'body:Body Color', color: skin }, { item: 'head:' + h, color: skin, color2: 'brown' }, ...(head ? [] : [{ item: 'expression:Neutral', color: skin, color2: 'brown' }])];
};
const recipe = (body: 'male' | 'female' | 'muscular', skin: string, hair: string, head: string, items: LpcItem[], small?: boolean): LpcRecipe =>
  ({ body, skin, hair, eyes: 'brown', head, items, small, attack: 'slash' });

export const PEOPLE: Person[] = [
  {
    id: 'fonjo', name: 'Fonjo the imp', place: 'gate', at: [15, 5], face: 'down',
    recipe: recipe('male', 'imp_red', 'black', 'Human Male Plump', [
      ...human('male', 'imp_red', 'Human Male Plump'),
      { item: 'ears:Long ears', color: 'imp_red' },
      { item: 'tail:Lizard tail', color: 'imp_red' },
      { item: 'wings:Transparent Pixie Wings', variant: 'pixie' },
      { item: 'legs:Pants', color: 'maroon' },
    ], true),
    lines: [
      '"Name and business? Ah, you again. The queue is through the lion door. Mind the ring, it bites."',
      '"Gear audited, intent declared, papers stamped. Off you go before I find a reason to send you somewhere hotter."',
      '"Another day, another hero who thinks the knocker is a toy. Go on, the crowd is waiting."',
      '"Fall in there and Athena brings you back. Annoy me and nobody does."',
    ],
  },
  {
    id: 'socket', name: 'Socket', place: 'booth', at: [21, 24], face: 'down',
    recipe: recipe('male', 'light', 'carrot', 'Human Male', [
      ...human('male', 'light'),
      { item: 'nose:Big nose', color: 'light' }, { item: 'ears:Big ears', color: 'light' },
      { item: 'clothes:Longsleeve', color: 'white' }, { item: 'vest:Vest', variant: 'green striped' },
      { item: 'legs:Pants', color: 'brown' }, { item: 'shoes:Basic Boots', color: 'brown' },
      { item: 'hair:Parted', color: 'carrot' }, { item: 'hat:Formal Bowler Hat', variant: 'base_brown' },
    ], true),
    lines: [
      '"Tickets, tickets! Oh, a gladiator. Your papers are with my brother."',
      '"Gladiators in, spectators out, coins in the box. It is a very simple system."',
      '"Switching heroes? Gearing will find the right page. He always does."',
    ],
  },
  {
    id: 'gearing', name: 'Gearing', place: 'booth', at: [22, 24], face: 'down',
    recipe: recipe('male', 'amber', 'gray', 'Human Male', [
      ...human('male', 'amber'),
      { item: 'nose:Big nose', color: 'amber' }, { item: 'ears:Big ears', color: 'amber' },
      { item: 'clothes:Longsleeve 2 Buttoned', color: 'navy' },
      { item: 'legs:Pants', color: 'charcoal' }, { item: 'shoes:Basic Boots', color: 'black' },
      { item: 'beard:Basic Beard', color: 'gray' }, { item: 'hair:Buzzcut', color: 'gray' },
    ], true),
    lines: [
      '"Registry and records. Every bout, every coin, every hero, in ink."',
      '"A copy of your records to take home? Certainly. Sign here, and here, and here."',
      '"The gladiator entrance is round the east side. Fonjo will see to you there."',
    ],
  },
  {
    id: 'goblin', name: 'Goblin vendor', place: 'bazaar', at: [19, 11], face: 'down',
    recipe: recipe('male', 'green', 'black', 'Goblin', [
      { item: 'body:Body Color', color: 'green' }, { item: 'head:Goblin', color: 'green' },
      { item: 'clothes:Longsleeve', color: 'tan' }, { item: 'apron:Apron', variant: 'leather' },
      { item: 'legs:Pants', color: 'brown' }, { item: 'shoes:Basic Boots', color: 'brown' },
    ], true),
    lines: [
      '"Steel, potions, oils! Fair prices, mostly."',
      '"Two silver a day and all the sweeping I can eat. Buy something, hero, make a goblin proud."',
      '"That blade? Barely used. The last owner only fell on it once."',
      '"Balthazaar says no haggling. Balthazaar is not here. Let us talk."',
    ],
  },
  {
    id: 'drill', name: 'Drill master', place: 'yard', at: [6, 14], face: 'left',
    recipe: recipe('male', 'bronze', 'gray', 'Human Male', [
      ...human('male', 'bronze'),
      { item: 'clothes:Longsleeve', color: 'maroon' }, { item: 'armour:Legion', color: 'bronze' },
      { item: 'legs:Pants', color: 'leather' }, { item: 'shoes:Basic Boots', color: 'brown' },
      { item: 'hair:Buzzcut', color: 'gray' }, { item: 'beard:Basic Beard', color: 'gray' },
      { item: 'weapon:Simple staff', variant: 'simple' },
    ]),
    lines: [
      '"Feet apart, shield up! Again! The crowd forgives a loss. I do not forgive sloppy footwork."',
      '"New feat, new spell, stronger arm: it all starts here, with sweat."',
      '"The spellcasters\' corner? They retrain spells; I retrain attitudes."',
    ],
  },
  {
    id: 'priestess', name: 'Priestess of Athena', place: 'temple', at: [32, 11], face: 'right',
    recipe: recipe('female', 'olive', 'black', 'Human Female', [
      ...human('female', 'olive'),
      { item: 'clothes:Robe', variant: 'white' },
      { item: 'hair:Long', color: 'black' }, { item: 'hat:Tiara', variant: 'tiara_gold' },
    ]),
    lines: [
      '"Athena watches every bout. Fight as if it were your last; she will see to the rest."',
      '"Fall in the arena and you rise again here. That is her bargain with the emperor."',
      '"Through her temple lie the arena pockets: ice, blades, treetops. Choose well, when the time comes."',
    ],
  },
  // H8: people from the forum lore who give sidequests (quests.ts). Each is a place of their own ('self:' + id).
  {
    id: 'nettle', name: 'Forlorn goblin', place: 'self:nettle', at: [18, 24], face: 'down', sweeps: true,
    recipe: recipe('male', 'green', 'black', 'Goblin', [
      { item: 'body:Body Color', color: 'green' }, { item: 'head:Goblin', color: 'green' },
      { item: 'clothes:Longsleeve', color: 'gray' }, { item: 'legs:Pants', color: 'brown' }, { item: 'shoes:Basic Boots', color: 'brown' },
      { item: 'weapon:Simple staff', variant: 'simple' },
    ], true),
    lines: [
      '"Sweep, sweep. The main entrance never stays clean. Nothing does."',
      '"Socket says I sweep the same square all day. It is a very dirty square."',
      '"I used to work the lights for the night bouts. Before the lever. Never mind."',
    ],
  },
  {
    id: 'cleaner', name: 'Goblin cleaner', place: 'self:cleaner', at: [19, 6], face: 'left',
    recipe: recipe('male', 'green', 'black', 'Goblin', [
      { item: 'body:Body Color', color: 'green' }, { item: 'head:Goblin', color: 'green' },
      { item: 'clothes:Longsleeve', color: 'white' }, { item: 'apron:Apron', variant: 'leather' },
      { item: 'legs:Pants', color: 'brown' }, { item: 'shoes:Basic Boots', color: 'brown' },
    ], true),
    lines: [
      '"Cleanup in Arena 1! A la cuisine! Oh, it\'s you. Win tidily, would you?"',
      '"We goblins reset every pocket between bouts. Walls up, sand raked, bits swept. Lots of bits."',
      '"Someone fell off the edge of Wide Enough again. Buckets!"',
    ],
  },
  {
    id: 'aeogan', name: 'Aeogan Tessavia', place: 'self:aeogan', at: [20, 19], face: 'right',
    recipe: recipe('male', 'light', 'blonde', 'Human Male', [
      ...human('male', 'light'),
      { item: 'ears:Elven ears', color: 'light' },
      { item: 'clothes:Longsleeve', color: 'white' }, { item: 'vest:Vest', variant: 'green striped' },
      { item: 'legs:Pants', color: 'black' }, { item: 'shoes:Basic Boots', color: 'black' },
      { item: 'hair:Parted', color: 'blonde' },
    ]),
    lines: [
      '"Welcome to the Gallery. Crimson curtains, soft chairs, and every bout on the screens, in excruciating detail."',
      '"My staff and I keep the Gallery night and day: the furniture free of dust, the patrons free of needs."',
      '"Have a favourite? Cheer them on. Have a rival? Watch their tricks, and take notes."',
    ],
  },
];

/** The people at a place, in the order they speak. */
export const peopleAt = (placeId: string) => PEOPLE.filter((p) => p.place === placeId);
