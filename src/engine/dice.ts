import type { Rng } from './rng';

export interface DiceTerm { count: number; sides: number }
export interface Dice { terms: DiceTerm[]; bonus: number }

/** Parses "2d6+3", "1d8", "1d6+1d6-1", "5". */
export function parseDice(src: string): Dice {
  const s = src.replace(/\s+/g, '');
  const out: Dice = { terms: [], bonus: 0 };
  const re = /([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m[3]) {
      const sign = m[1] === '-' ? -1 : 1;
      out.terms.push({ count: sign * (m[2] ? +m[2] : 1), sides: +m[3] });
    } else if (m[5]) {
      out.bonus += (m[4] === '-' ? -1 : 1) * +m[5];
    }
  }
  return out;
}

export function addBonus(d: Dice, n: number): Dice {
  return { terms: d.terms.map((t) => ({ ...t })), bonus: d.bonus + n };
}

export function diceAvg(d: Dice): number {
  return d.terms.reduce((a, t) => a + (t.count * (t.sides + 1)) / 2, 0) + d.bonus;
}
export function diceMin(d: Dice): number {
  return d.terms.reduce((a, t) => a + (t.count > 0 ? t.count : t.count * t.sides), 0) + d.bonus;
}
export function diceMax(d: Dice): number {
  return d.terms.reduce((a, t) => a + (t.count > 0 ? t.count * t.sides : t.count), 0) + d.bonus;
}

export function fmtDice(d: Dice): string {
  const parts = d.terms.map((t, i) => `${i > 0 && t.count > 0 ? '+' : ''}${t.count}d${t.sides}`);
  let s = parts.join('');
  if (d.bonus) s += (d.bonus > 0 && s ? '+' : '') + d.bonus;
  return s || '0';
}

export interface DiceRoll { total: number; rolls: number[]; text: string }

/** Rolls dice; text mirrors the forum dice-roller format: "1d8+4 → (6)+4 = 10". */
export function rollDice(d: Dice, rng: Rng): DiceRoll {
  const rolls: number[] = [];
  let total = d.bonus;
  for (const t of d.terms) {
    const n = Math.abs(t.count);
    for (let i = 0; i < n; i++) {
      const r = rng.die(t.sides);
      rolls.push(r);
      total += Math.sign(t.count) * r;
    }
  }
  const bonus = d.bonus ? (d.bonus > 0 ? `+${d.bonus}` : `${d.bonus}`) : '';
  return { total, rolls, text: `${fmtDice(d)} → (${rolls.join(', ')})${bonus} = ${total}` };
}

// Weapon damage by size (PF1 Core Table 6-5), keyed by Medium damage.
const SIZE_STEPS: Record<string, { small: string; large: string }> = {
  '1d2': { small: '1', large: '1d3' },
  '1d3': { small: '1d2', large: '1d4' },
  '1d4': { small: '1d3', large: '1d6' },
  '1d6': { small: '1d4', large: '1d8' },
  '1d8': { small: '1d6', large: '2d6' },
  '1d10': { small: '1d8', large: '2d8' },
  '1d12': { small: '1d10', large: '3d6' },
  '2d4': { small: '1d6', large: '2d6' },
  '2d6': { small: '1d10', large: '3d6' },
  '2d8': { small: '2d6', large: '3d8' },
};

export function scaleWeaponDice(medium: string, size: 'tiny' | 'small' | 'medium' | 'large'): string {
  if (size === 'medium') return medium;
  if (size === 'tiny') { const s = SIZE_STEPS[medium]?.small ?? medium; return SIZE_STEPS[s]?.small ?? s; }
  return SIZE_STEPS[medium]?.[size] ?? medium;
}
