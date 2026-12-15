/** The keys you can press right now, as short labels for the hint line under the map (T-H3). */
export function keyHints(s: {
  humanTurn: boolean;
  cmd: 'top' | 'move' | 'act';
  mode: 'none' | 'target' | 'square';
  aimed: boolean;
  canUndo: boolean;
}): string[] {
  if (!s.humanTurn) return [];
  if (s.cmd === 'top') {
    const out = ['1 Move', '2 Act', '3 / ⏎ End turn', '4 Status', 'Tab Look at figures', 'Space Back to you', 'F Show sides'];
    if (s.canUndo) out.push('U Undo move');
    return out;
  }
  if (s.mode === 'none') return ['1–9 Pick a card', 'Esc Back', 'Tab Look at figures'];
  if (s.mode === 'target') {
    return s.aimed ? ['Click again or ⏎: confirm', 'Esc Un-aim'] : ['Click a lit figure: aim', 'Esc Back'];
  }
  return s.aimed ? ['Click again or ⏎: cast', 'Esc Un-aim'] : ['Click a lit square', 'Esc Back'];
}

/** Legend swatches for the hint bar: which map colours mean what at this step (D8 phase 1, colour language). */
export type LegendKey = 'move' | 'provoke' | 'target' | 'aimed' | 'blocked' | 'range' | 'area' | 'threat';
export function legendFor(s: { humanTurn: boolean; mode: 'none' | 'target' | 'square'; squareKind?: 'move' | 'area' | 'other'; threat: boolean; range?: boolean; blocked?: boolean }): LegendKey[] {
  const out: LegendKey[] = [];
  if (s.humanTurn && s.mode === 'square' && s.squareKind === 'move') out.push('move', 'provoke');
  if (s.humanTurn && s.mode === 'square' && s.squareKind === 'area') out.push('area');
  if (s.humanTurn && s.mode === 'target') out.push('target', 'aimed');
  if (s.humanTurn && s.mode === 'target' && s.blocked) out.push('blocked');
  if (s.humanTurn && s.mode === 'target' && s.range) out.push('range');
  if (s.threat) out.push('threat');
  return out;
}
export const LEGEND_TEXT: Record<LegendKey, string> = {
  move: 'you can move here', provoke: 'provokes an attack', target: 'can be targeted', aimed: 'aimed', blocked: 'not possible (point at it for why)', range: 'in range (bright: no penalty)', area: 'area of the spell', threat: 'foes threaten',
};

/** The one-line "what to do now" pill over the map (D8 phase 1, after FFT's prompt toast; our own words). */
export function promptText(s: {
  over?: string;
  humanTurn: boolean;
  actor: string;
  cmd: 'top' | 'move' | 'act';
  mode: 'none' | 'target' | 'square';
  label?: string;
  aimed?: string;           // name of the aimed figure, or 'square' for an aimed square
  targets?: number;         // how many lit targets
  ftLeft?: number;          // walking budget left for a move card
  provokePending?: boolean; // a move that provokes is waiting for "Move anyway"
}): string {
  if (s.over) return s.over;
  if (!s.humanTurn) return `${s.actor} is acting…`;
  if (s.provokePending) return 'That move provokes — choose Move anyway or Cancel';
  if (s.mode === 'target') {
    if (s.aimed) return `${s.aimed}: click again or press Enter`;
    return `${s.label}: pick a target${s.targets ? ` (${s.targets} lit)` : ''}`;
  }
  if (s.mode === 'square') {
    if (s.aimed) return 'Click the square again or press Enter';
    return `${s.label}: pick a square${s.ftLeft !== undefined ? ` · ${s.ftLeft} ft of movement` : ''}`;
  }
  if (s.cmd === 'move') return `${s.actor}: pick how to move`;
  if (s.cmd === 'act') return `${s.actor}: pick an action`;
  return `${s.actor}'s turn — choose what to do`;
}
