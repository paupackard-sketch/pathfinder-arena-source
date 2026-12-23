import { arenaOf, current, enemiesOf, profileOf, reachableSquares, runSquares, runSpeed, movementBudget, type Action, type BattleState, type Combatant } from '../engine/combat';
import { parseSquare } from '../engine/data/arenas';
import { pathTo } from '../engine/grid';
import { castableSpells } from '../engine/magic';
import { CONSUMABLES } from '../engine/data/consumables';
import { DIRTY_TRICKS, type DirtyTrick, type ManeuverId } from '../engine/maneuvers';

export const HELP = [
  'Commands (or just type to speak in character):',
  '  /attack <foe> · /full <foe> · /charge <foe> · /trip <foe>',
  '  /move <square> · /step <square> · /withdraw <square> · /double <square> · /run <square>   e.g. /move H7',
  '  /draw <weapon> · /defend · /ready [spell] · /stand · /pa on|off · /ce on|off · /defensive on|off',
  '  /cast <spell> [on <creature> | at <square>] · /channel   e.g. /cast fireball at K8',
  '  /feint <foe> · /hide · /search · /use <item> [on <foe>]   e.g. /use tanglefoot on Brannoc',
  '  /bullrush /overrun /drag /steal <foe> · /disarm <foe> [shield] · /sunder <foe> [armor|shield]',
  '  /dirtytrick <foe> [blinded|dazzled|entangled|shaken|sickened] · /reposition <foe> to <square> · /twf <foe>',
  '  /end · /concede · /say <text> · /help',
];

function findFoe(st: BattleState, c: Combatant, name: string): Combatant | undefined {
  const n = name.trim().toLowerCase();
  const all = Object.values(st.combatants).filter((o) => o.id !== c.id);
  const foes = enemiesOf(st, c);
  return foes.find((f) => f.sb.name.toLowerCase().startsWith(n)) ?? all.find((f) => f.sb.name.toLowerCase().includes(n)) ?? (n === '' ? foes[0] : undefined);
}

/** Parses a typed command into an engine action. Returns an error string if it can't. */
export function parseCommand(st: BattleState, input: string): Action | string {
  const c = current(st);
  const text = input.trim();
  if (!text) return 'Type a command or some dialogue.';
  if (!text.startsWith('/')) return { type: 'say', text: text.replace(/^"|"$/g, '') };
  const [cmdRaw, ...rest] = text.slice(1).split(/\s+/);
  const cmd = cmdRaw.toLowerCase();
  const arg = rest.join(' ');
  const wield = profileOf(c, c.wielded) ?? c.sb.naturals[0];
  const square = () => parseSquare(arenaOf(st), arg);
  const onOff = () => !/^(off|no|0|false)$/i.test(arg || 'on');
  switch (cmd) {
    case 'help': case '?': return HELP.join('\n');
    case 'say': return { type: 'say', text: arg };
    case 'end': case 'endturn': case 'pass': return { type: 'endTurn' };
    case 'concede': case 'yield': case 'gg': return { type: 'concede' };
    case 'defend': case 'totaldefense': case 'td': return { type: 'totalDefense' };
    case 'ready': {
      if (!arg || /^(attack|a|hit|shot|shoot)$/i.test(arg)) return { type: 'ready', what: 'attack' };
      const k = castableSpells(c).find((x) => x.spell.name.toLowerCase().includes(arg.toLowerCase()) && x.left > 0);
      return k ? { type: 'ready', what: 'spell', spell: k.spell.id, level: k.level } : `No spell matching "${arg}" to ready.`;
    }
    case 'stand': case 'standup': return { type: 'standUp' };
    case 'pa': case 'powerattack': return { type: 'toggle', key: 'powerAttack', value: onOff() };
    case 'ce': case 'expertise': return { type: 'toggle', key: 'combatExpertise', value: onOff() };
    case 'defensive': case 'fd': return { type: 'toggle', key: 'fightingDefensively', value: onOff() };
    case 'draw': {
      const w = c.sb.weapons.find((x) => x.name.toLowerCase().includes(arg.toLowerCase()));
      return w ? { type: 'draw', weapon: w.key } : `No weapon matching "${arg}".`;
    }
    case 'attack': case 'a': case 'hit': case 'shoot':
    case 'full': case 'fullattack': case 'fa':
    case 'charge': case 'trip': {
      const foe = findFoe(st, c, arg);
      if (!foe) return `No opponent matching "${arg}".`;
      if (!wield) return 'You have no weapon in hand.';
      if (cmd === 'trip') return { type: 'trip', target: foe.id };
      if (cmd === 'charge') return { type: 'charge', target: foe.id, weapon: wield.key };
      if (cmd.startsWith('f')) return { type: 'fullAttack', target: foe.id, weapon: wield.key };
      return { type: 'attack', target: foe.id, weapon: wield.key };
    }
    case 'run': {
      const p = square();
      if (!p) return `"${arg}" is not a square on this map (e.g. H7).`;
      if (!runSquares(st, c).has(`${p.x},${p.y}`)) return `Can't run to ${arg.toUpperCase()} (straight line, up to ${runSpeed(c)} ft, nothing in the way).`;
      return { type: 'run', to: p };
    }
    case 'move': case 'm': case 'withdraw': case 'double': case 'doublemove': {
      const p = square();
      if (!p) return `"${arg}" is not a square on this map (e.g. H7).`;
      const withdraw = cmd === 'withdraw', double = cmd.startsWith('double');
      const budget = withdraw || double ? c.sb.speed * 2 : movementBudget(st, c);
      const path = pathTo(reachableSquares(st, c, budget, true, withdraw), p);
      if (!path) return `Can't reach ${arg.toUpperCase()} this turn.`;
      return withdraw ? { type: 'withdraw', path } : double ? { type: 'doubleMove', path } : { type: 'move', path };
    }
    case 'cast': case 'c': {
      // /cast <spell name> [on <foe>|at <square>]
      const m = arg.match(/^(.*?)(?:\s+(?:on|at)\s+(.+))?$/i)!;
      const name = m[1].trim().toLowerCase();
      const k = castableSpells(c).find((x) => x.spell.name.toLowerCase().startsWith(name) && x.left > 0) ?? castableSpells(c).find((x) => x.spell.name.toLowerCase().includes(name) && x.left > 0);
      if (!k) return `No prepared spell matching "${m[1]}" with slots left.`;
      const where = m[2]?.trim();
      const sq = where ? parseSquare(arenaOf(st), where) : null;
      if (sq) return { type: 'cast', spell: k.spell.id, level: k.level, point: sq };
      const who = where ? Object.values(st.combatants).find((o) => o.sb.name.toLowerCase().startsWith(where.toLowerCase())) : undefined;
      if (where && !who) return `No creature or square "${where}".`;
      const dflt = k.spell.who === 'enemy' ? enemiesOf(st, c)[0] : c;
      return { type: 'cast', spell: k.spell.id, level: k.level, target: (who ?? dflt)?.id, point: k.spell.area?.origin === 'point' ? (who ?? dflt)?.pos : undefined };
    }
    case 'channel': return { type: 'channel' };
    case 'feint': {
      const foe = findFoe(st, c, arg);
      return foe ? { type: 'feint', target: foe.id } : `No opponent matching "${arg}".`;
    }
    case 'bullrush': case 'disarm': case 'sunder': case 'overrun': case 'dirtytrick': case 'drag': case 'steal': case 'reposition': {
      // /disarm <foe> [shield] · /sunder <foe> [armor|shield] · /dirtytrick <foe> [blinded|dazzled|entangled|shaken|sickened]
      // /reposition <foe> to <square>
      const id = ({ bullrush: 'bullRush', dirtytrick: 'dirtyTrick' } as Record<string, ManeuverId>)[cmd] ?? (cmd as ManeuverId);
      const m = arg.match(/^(.*?)(?:\s+to\s+(\S+))?$/i)!;
      const words = m[1].trim().split(/\s+/);
      const opt = words.length > 1 ? words[words.length - 1].toLowerCase() : '';
      const known = ['shield', 'armor', 'weapon', ...DIRTY_TRICKS] as string[];
      const foe = findFoe(st, c, known.includes(opt) ? words.slice(0, -1).join(' ') : m[1]);
      if (!foe) return `No opponent matching "${m[1]}".`;
      const to = m[2] ? parseSquare(arenaOf(st), m[2]) : undefined;
      if (id === 'reposition' && !to) return 'Say where: /reposition <foe> to <square>.';
      return {
        type: 'maneuver', maneuver: id, target: foe.id, to: to ?? undefined,
        trick: (DIRTY_TRICKS as readonly string[]).includes(opt) ? (opt as DirtyTrick) : undefined,
        item: ['shield', 'armor', 'weapon'].includes(opt) ? (opt as 'shield' | 'armor' | 'weapon') : undefined,
      };
    }
    case 'twf': case 'twoweapon': {
      const foe = findFoe(st, c, arg);
      if (!foe || !wield) return `No opponent matching "${arg}".`;
      return { type: 'fullAttack', target: foe.id, weapon: wield.key, twf: true };
    }
    case 'hide': return { type: 'hide' };
    case 'search': return { type: 'search' };
    case 'use': case 'drink': case 'throw': {
      // /use <item> [on <foe>]
      const m = arg.match(/^(.*?)(?:\s+(?:on|at)\s+(.+))?$/i)!;
      const name = m[1].trim().toLowerCase();
      const id = (c.items ?? []).find((x) => CONSUMABLES[x]?.name.toLowerCase().includes(name));
      if (!id) return `You don't carry anything matching "${m[1]}".`;
      const foe = m[2] ? findFoe(st, c, m[2]) : enemiesOf(st, c)[0];
      return { type: 'useItem', item: id, target: CONSUMABLES[id].kind === 'thrown' ? foe?.id : undefined };
    }
    case 'step': {
      const p = square();
      return p ? { type: 'step', to: p } : `"${arg}" is not a square on this map.`;
    }
    default: return `Unknown command /${cmd}. Type /help.`;
  }
}
