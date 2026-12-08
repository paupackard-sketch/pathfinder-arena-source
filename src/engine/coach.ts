// The Coach: suggests a good move for the player in plain words (for new and young players) and teaches one idea
// at a time. The suggestion comes from the same AI the opponents use ("tactician"), so it always follows the rules.
import {
  attackContext, attackOdds, current, enemiesOf, has, isConscious, profileOf, threateners, type Action, type BattleState, type Combatant,
} from './combat';
import { nextAiAction } from './ai';
import { arenaOf } from './combat';
import { squareLabel } from './data/arenas';
import { SPELLS } from './data/spells';
import { SUGGESTIONS } from './data/bard';
import { CONSUMABLES } from './data/consumables';
import { MANEUVERS } from './maneuvers';
import { diceAvg } from './dice';
import { flurryOffsets } from './monk';
import { featName } from './data/feats';
import { distanceFt, pathTo } from './grid';
import { zonesAt, zonesOn } from './zones';
import { movementBudget, reachableSquares } from './combat';

/** The closest conscious foe's name (for "declare first" abilities that have no target yet). */
function foeName(st: BattleState, c: Combatant): string {
  const foes = enemiesOf(st, c).filter(isConscious).sort((a, b) => Math.hypot(a.pos.x - c.pos.x, a.pos.y - c.pos.y) - Math.hypot(b.pos.x - c.pos.x, b.pos.y - c.pos.y));
  return foes[0]?.sb.name ?? 'your foe';
}

export interface Advice { action: Action; say: string; tip: string }

const pct = (x: number) => `${Math.round(x * 100)}%`;
const lower = (s: string) => s.toLowerCase();

/** The coach's suggestion for whoever's turn it is (call only on a human turn). */
export function coach(st: BattleState): Advice | null {
  const c = current(st);
  if (!isConscious(c) || st.over) return null;
  const saved = c.ai;
  c.ai = 'tactician';
  let action: Action;
  try { action = nextAiAction(st); } finally { c.ai = saved; }
  if (action.type === 'endTurn') {
    const alt = stalemateAdvice(st, c);
    if (alt) return { action: alt.action, say: alt.say, tip: tipFor(st, c, alt.action) };
  }
  return { action, say: explain(st, c, action), tip: tipFor(st, c, action) };
}

/**
 * The AI had nothing to do (no foe can be seen or targeted, e.g. in fog) but the turn isn't used up: suggest, in order,
 * stepping out of the mist, walking toward the nearest foe's last known square, or total defense. Null = really end the turn.
 */
export function stalemateAdvice(st: BattleState, c: Combatant): { action: Action; say: string } | null {
  const t = st.turn;
  const foes = enemiesOf(st, c).filter(isConscious);
  if (!foes.length || (!t.move && !t.standard)) return null;
  const nearest = (p: { x: number; y: number }) => Math.min(...foes.map((f) => distanceFt(p, c.sb.size, f.pos, f.sb.size)));
  const sq = (p: { x: number; y: number }) => squareLabel(arenaOf(st), p);
  const free = !has(c, 'prone') && !c.grapple && !c.effects.some((e) => e.flags?.stuck);
  if (t.move && free) {
    const map = reachableSquares(st, c, movementBudget(st, c), true);
    const here = nearest(c.pos);
    const pick = (ok: (x: number, y: number) => boolean, better: (d: number) => boolean) => {
      let best: { pos: { x: number; y: number }; d: number } | null = null;
      for (const [k, r] of map) {
        const [x, y] = k.split(',').map(Number);
        if (r.provokes || (x === c.pos.x && y === c.pos.y) || !ok(x, y)) continue;
        const d = nearest({ x, y });
        if (better(d) && (!best || d < best.d)) best = { pos: { x, y }, d };
      }
      const path = best ? pathTo(map, best.pos) : null;
      return best && path && path.length > 1 ? { path, to: best.pos } : null;
    };
    if (zonesOn(st, c).length) {
      const out = pick((x, y) => !zonesAt(st, { x, y }).length, () => true);
      if (out) return { action: { type: 'move', path: out.path }, say: `You can't see anyone: step out of the mist to ${sq(out.to)} so you can aim at your foes again.` };
    }
    const toward = pick(() => true, (d) => d < here);
    if (toward) return { action: { type: 'move', path: toward.path }, say: `You can't see anyone to attack: walk toward where your foe was last seen (${sq(toward.to)}).` };
  }
  if (t.standard && !c.grapple) return { action: { type: 'totalDefense' }, say: "You can't see anyone to attack, so hold your ground: total defense gives +4 to your Armor Class until your next turn." };
  return null;
}

function explain(st: BattleState, c: Combatant, a: Action): string {
  const name = (id?: string) => (id ? st.combatants[id]?.sb.name : undefined) ?? 'your foe';
  const sq = (p: { x: number; y: number }) => squareLabel(arenaOf(st), p);
  switch (a.type) {
    case 'attack': case 'fullAttack': {
      const p = profileOf(c, a.weapon);
      const t = st.combatants[a.target];
      if (!p || !t) return 'Attack!';
      const ctx = attackContext(st, c, t, p);
      const odds = ctx.ok ? attackOdds(ctx, p, c.sb.sneakDice) : null;
      const many = a.type === 'fullAttack' ? ' with all your attacks' : '';
      return `Attack ${t.sb.name} with your ${lower(p.name)}${many}! You need ${odds?.needed ?? '?'} or more on the 20-sided die — about a ${pct(odds?.pHit ?? 0)} chance. A hit does about ${Math.round(diceAvg(p.dmg))} damage.${ctx.sneak ? ' They can\'t dodge you right now, so you add your sneak attack!' : ''}`;
    }
    case 'charge': return `Charge! Run straight at ${name(a.target)} and attack with +2 to hit. (Until your next turn you're a little easier to hit.)`;
    case 'move': {
      const end = a.path[a.path.length - 1];
      const foes = enemiesOf(st, c).filter(isConscious);
      const closer = foes.some((f) => Math.hypot(end.x - f.pos.x, end.y - f.pos.y) < Math.hypot(c.pos.x - f.pos.x, c.pos.y - f.pos.y));
      return closer ? `Walk to ${sq(end)} to get closer to your foe.` : `Move to ${sq(end)} — stay out of reach so they can't hit you easily.`;
    }
    case 'withdraw': return `Back away to ${sq(a.path[a.path.length - 1])}. Withdrawing means the foe next to you doesn't get a free swing as you leave.`;
    case 'step': return `Take a small 5-foot step to ${sq(a.to)}. A 5-foot step is always safe: nobody gets a free attack.`;
    case 'cast': {
      const s = SPELLS[a.spell];
      return `Cast ${s.name}${a.target && a.target !== c.id ? ` on ${name(a.target)}` : a.point ? ` at ${sq(a.point)}` : ''}. ${s.desc}`;
    }
    case 'draw': return `Get your ${lower(profileOf(c, a.weapon)?.name ?? 'weapon')} ready. That uses your move action, but you can still attack this turn.`;
    case 'standUp': return 'Stand up! Lying on the ground makes you easy to hit.';
    case 'useItem': { const it = CONSUMABLES[a.item]; return it.kind === 'potion' ? `Drink your ${lower(it.name)} — ${lower(it.desc)}` : `Use your ${lower(it.name)}: ${it.desc}`; }
    case 'toggle': return a.key === 'powerAttack' ? `Turn ${a.value ? 'on' : 'off'} Power Attack: ${a.value ? 'you swing harder (more damage) but miss a bit more often.' : 'you\'ll hit more often.'}` : a.key === 'castDefensively' ? `Turn ${a.value ? 'on' : 'off'} "cast defensively" so casting next to a foe doesn't give them a free hit.` : `Turn ${a.value ? 'on' : 'off'} ${a.key}.`;
    case 'endTurn': return 'You\'ve done all you usefully can. End your turn.';
    case 'totalDefense': return 'Go on total defense: +4 to your Armor Class until your next turn. Good when you\'re hurt or can\'t reach anyone.';
    case 'trip': return `Trip ${name(a.target)}! If it works they fall down, and fighters on the ground are easier to hit.`;
    case 'grapple': return `Grab ${name(a.target)} and wrestle! Grappled foes can't move and spellcasters struggle to cast.`;
    case 'feint': return `Feint: fake an attack to fool ${name(a.target)}. If they fall for it, your next hit gets your sneak attack.`;
    case 'hide': return 'Hide! While nobody can see you, attacks against you often miss — and your next attack is a sneak attack.';
    case 'search': return 'Look around carefully to find the foe who is hiding.';
    case 'coupDeGrace': return `${name(a.target)} is helpless! Finish the fight with a coup de grace.`;
    case 'channel': return 'Channel energy: a wave of divine power that heals (or harms) everyone close to you.';
    case 'domainPower': return `Use your god's gift on ${name(a.target)} for a quick boost.`;
    case 'escape': return 'Try to wriggle free!';
    case 'grappleAction': return a.mode === 'pin' ? 'Pin them down so they can barely act.' : a.mode === 'damage' ? 'Squeeze! Deal damage while you hold them.' : 'Let go.';
    case 'maneuver': return `${MANEUVERS[a.maneuver].name} ${name(a.target)}: ${MANEUVERS[a.maneuver].desc}`;
    case 'wake': return `Shake ${name(a.target)} awake!`;
    case 'shakeOff': return 'Shake off that dirty trick so you can fight properly again.';
    case 'pickUp': return 'Pick your weapon back up!';
    case 'say': return 'Say something to the crowd.';
    case 'bomb': return a.variant === 'stink' ? `Throw a stink bomb at ${name(a.target)}! It explodes, and a smelly cloud makes foes too sick to attack well.`
      : a.variant === 'smoke' ? `Throw a smoke bomb at ${name(a.target)}: it explodes and fills the area with thick smoke that's hard to see through.`
      : a.variant === 'tanglefoot' ? `Throw a tanglefoot bomb at ${name(a.target)}! It explodes and the sticky goo can glue them to the floor.`
      : `Throw a bomb at ${name(a.target)}! You only need to hit their touch AC (armor doesn't help them), and even a miss splashes nearby.`;
    case 'arcaneEnhance': return 'Charge your weapon with your arcane pool: it hits more often and harder for the rest of the fight (a swift action — you can still act).';
    case 'spellCombat': return `Spell combat on ${name(a.target)}: cast ${SPELLS[a.spell]?.name ?? 'a spell'} with one hand and attack with the other in the same turn!${SPELLS[a.spell]?.attack === 'meleeTouch' ? ' The spell flows through your blade when you hit.' : ''}`;
    case 'spellRecall': return `Recall ${SPELLS[a.spell]?.name ?? 'a spell'} with your arcane pool so you can cast it again.`;
    case 'flurry': {
      const n = flurryOffsets(c, !!a.ki).length;
      return c.sheet?.classId === 'brawler'
        ? `Brawler's flurry on ${name(a.target)}: punch ${n} times this turn! Each punch is a little less accurate (−2), but every one hits with your full strength.`
        : `Flurry of blows on ${name(a.target)}: ${n} quick strikes this turn${a.ki ? ' (one extra, paid with a ki point)' : ''}! Each one is a little less accurate, but together they add up.`;
    }
    case 'channelSmite': return `Load your weapon with channel energy: if your next swing hits ${foeName(st, c)}, it also deals your channel damage (they can resist for half). It costs one channel use and your swift action; a miss wastes it.`;
    case 'stunningFist': return `Get ready for a Stunning Fist: if your next punch hits, ${foeName(st, c)} must resist or be stunned for a round — they can't act and are easier to hit. A miss wastes it, so use it when you're likely to hit.`;
    case 'kiDodge': return 'Spend a ki point to be extra hard to hit (+4 Armor Class) until your next turn. It only takes a swift action, so you can still attack.';
    case 'huntersBond': return `Mark ${name(a.target)} for your team: your friends nearby hit that foe a little harder for a few rounds.`;
    case 'preciseDouble': return 'Spend a panache point to make your next stab hit extra hard (double precise strike). Keep at least one point — it powers your precise strike and your parries.';
    case 'revelation': return 'Call up your armor of ice: +4 to your Armor Class, and it lasts the whole fight.';
    case 'knockout': return `Wind up your knockout punch! If your next hit lands, ${foeName(st, c)} must resist or fall asleep on the spot for a few rounds. You get one per fight, and a miss wastes it.`;
    case 'martialFlex': return `Martial flexibility: borrow the ${featName(a.feat)} technique for the next 10 rounds (it takes a move action). Brawlers can learn a new trick in the middle of a fight!`;
    case 'mutagen': return 'Drink your mutagen: it makes you stronger (or quicker, or tougher) and toughens your skin for the whole fight.';
    case 'rage': return a.on ? 'Rage! You get stronger and tougher, but a little easier to hit, and you can\'t cast spells. Afterwards you\'ll be tired.' : 'Stop raging (you\'ll be tired for a while).';
    case 'perform':
      return a.id === 'countersong' ? 'Sing a countersong: friends and foes near you can use your song instead of a saving throw against sound and word magic, if it is better.'
        : a.id === 'distraction' ? 'Perform a distraction: creatures near you who can see you can use your act instead of a saving throw against illusions of patterns and figments, if it is better.'
        : a.id === 'fascinate' ? `Fascinate ${a.target ? name(a.target) : 'a foe'}: if they fail the save they stand and stare at you instead of fighting. It only works on someone not yet in the fight, and any attack on them breaks the spell.`
        : a.id === 'inspire_competence' ? `Inspire competence in ${a.target ? name(a.target) : 'a friend'}: a bonus on one skill while they hear you (not on yourself).`
        : 'Sing to inspire your side: you and your friends hit a little more often and a little harder, and are braver against fear.';
    case 'suggest': return `Whisper a suggestion to the fascinated ${name(a.target)}: "${SUGGESTIONS[a.suggestion].name}". If they fail the save they stop fighting until someone hurts them.`;
    case 'luck': return a.on ? 'Call on your luck: for a while everything you try goes a little better (attacks, damage, saves and skills).' : 'Save the rest of your luck for later.';
    case 'endPerformance': return 'Stop your song to save it for later.';
    case 'sla': return 'Use your race\'s magic power.';
    case 'heroPoint': return 'Spend a hero point for a heroic effort.';
    default: return 'Do this.';
  }
}

/** One small lesson, chosen for the situation (rotates so the player learns a bit each turn). */
function tipFor(st: BattleState, c: Combatant, a: Action): string {
  const tips: string[] = [];
  if ((c.heroPoints ?? 0) > 0 && (a.type === 'attack' || a.type === 'fullAttack' || a.type === 'charge')) {
    const p = profileOf(c, a.weapon);
    const tgt = st.combatants[a.target];
    const ctx = p && tgt ? attackContext(st, c, tgt, p) : null;
    const hit = ctx?.ok && p ? attackOdds(ctx, p, 0).pHit : 1;
    if (hit < 0.55 && !c.effects.some((e) => e.id === 'hero_bonus')) tips.push(`You have ${c.heroPoints} hero point${c.heroPoints === 1 ? '' : 's'} ⭐ — press "+8 next roll" first to make this attack much more likely to hit (about ${pct(Math.min(0.95, hit + 0.4))}).`);
  }
  if (st.round === 1) tips.push('You are the blue circle. Red circles are your opponents. Win by knocking them out — get their hit points (HP) below zero!');
  if (c.hp < c.sb.hpMax / 3) tips.push('Your HP is low. If it drops below 0 you\'re knocked out. Healing potions and total defense can save you.');
  if (a.type === 'attack' || a.type === 'fullAttack') tips.push('Every attack rolls a 20-sided die (d20) and adds your attack bonus. If the total reaches the foe\'s Armor Class (AC), you hit. A natural 20 always hits!');
  if (a.type === 'flurry') tips.push('A flurry uses your whole turn, like a full attack. You can still take a 5-foot step first.');
  if (a.type === 'stunningFist' || a.type === 'knockout') tips.push('Declaring this is free — it doesn\'t use up your attack. Attack right after!');
  if (a.type === 'martialFlex') tips.push('Borrowed feats last 1 minute (10 rounds). You can borrow a few times per fight, so pick the one that fits this foe.');
  if (a.type === 'charge') tips.push('A charge needs a straight, clear line and at least 10 feet of running.');
  if (a.type === 'move' && threateners(st, c, c.pos, false).length) tips.push('Careful: walking away from a foe who is next to you gives them a free swing (an "attack of opportunity"). A 5-foot step avoids it.');
  if (a.type === 'cast') tips.push('Spells are limited: each one you prepared can be cast once per bout (cantrips can be cast again and again).');
  if (enemiesOf(st, c).some((f) => has(f, 'prone'))) tips.push('A foe lying on the ground (prone) is easier to hit with swords and axes — but harder to hit with arrows.');
  const general = [
    'Each turn you get one standard action (like an attack) and one move action (like walking). A full attack uses both.',
    'Armor Class (AC) is how hard you are to hit. Armor, shields and a high Dexterity raise it.',
    'If you and a friend stand on opposite sides of a foe, you are "flanking": both of you get +2 to hit.',
    'Losing a bout is OK! You still earn experience (XP) and gold, and you get stronger every level.',
    'The numbers in the log show every dice roll, so you can see exactly what happened.',
  ];
  // The situation comes first (the round-1 welcome, low HP, the action at hand); otherwise a rotating lesson.
  return tips.length ? tips[0] : general[st.round % general.length];
}
