/** The keys you can press right now, as short labels for the hint line under the map (T-H3). */
export function keyHints(s: {
  humanTurn: boolean;
  cmd: 'top' | 'move' | 'act';
  mode: 'none' | 'target' | 'square';
  aimed: boolean;
  canUndo: boolean;
  canAgain?: boolean;
  canRewind?: boolean;
  confirm?: boolean; // false = one click on a target acts (Settings → Confirm attacks)
}): string[] {
  if (!s.humanTurn) return [];
  if (s.cmd === 'top') {
    const out = ['1 Move', '2 Act', '3 / ⏎ End turn', '4 Status', 'Tab Look at figures', 'Space Back to you', 'F Show sides', 'V Flat view'];
    if (s.canAgain) out.push('R Same action again');
    if (s.canUndo) out.push('U Undo move');
    if (s.canRewind) out.push('T Rewind');
    return out;
  }
  if (s.mode === 'none') return ['1–9 Pick a card', 'Right-click / Esc Back', 'Tab Look at figures'];
  return [...pickHints(s), '←↑→↓ Cursor · ⏎ on it', ...(s.mode === 'target' ? ['[ ] Next target'] : [])];
}

function pickHints(s: { mode: 'none' | 'target' | 'square'; aimed: boolean; confirm?: boolean }): string[] {
  if (s.mode === 'target') {
    if (s.confirm === false) return ['Click a lit figure: act', 'Right-click / Esc Back'];
    return s.aimed ? ['Click again or ⏎: confirm', 'Right-click / Esc Un-aim'] : ['Click a lit figure: aim', 'Right-click / Esc Back'];
  }
  return s.aimed ? ['Click again or ⏎: cast', 'Right-click / Esc Un-aim'] : ['Click a lit square', 'Right-click / Esc Back'];
}

/** Legend swatches for the hint bar: which map colours mean what at this step (D8 phase 1, colour language). */
export type LegendKey = 'move' | 'far' | 'step' | 'provoke' | 'aooLine' | 'reachLine' | 'target' | 'aimed' | 'blocked' | 'range' | 'area' | 'threat';
export function legendFor(s: { humanTurn: boolean; mode: 'none' | 'target' | 'square'; squareKind?: 'move' | 'step' | 'area' | 'other'; far?: boolean; threat: boolean; range?: boolean; blocked?: boolean; lines?: { aoo: boolean; reach: boolean } }): LegendKey[] {
  const out: LegendKey[] = [];
  if (s.humanTurn && s.mode === 'square' && s.squareKind === 'move') out.push('move', ...(s.far ? ['far' as const] : []), 'provoke');
  if (s.humanTurn && s.mode === 'square' && s.squareKind === 'step') out.push('step');
  if (s.humanTurn && s.mode === 'square' && s.lines?.aoo) out.push('aooLine');
  if (s.humanTurn && s.mode === 'square' && s.lines?.reach) out.push('reachLine');
  if (s.humanTurn && s.mode === 'square' && s.squareKind === 'area') out.push('area');
  if (s.humanTurn && s.mode === 'target') out.push('target', 'aimed');
  if (s.humanTurn && s.mode === 'target' && s.blocked) out.push('blocked');
  if (s.humanTurn && s.mode === 'target' && s.range) out.push('range');
  if (s.threat) out.push('threat');
  return out;
}
export const LEGEND_TEXT: Record<LegendKey, string> = {
  move: 'you can move here', far: 'a double move reaches', step: '5-foot step (no attack of opportunity)', provoke: 'provokes an attack', aooLine: 'attacks you on the way', reachLine: 'can hit you there', target: 'can be targeted', aimed: 'aimed', blocked: 'not possible (point at it for why)', range: 'in range (bright: no penalty)', area: 'area of the spell', threat: 'foes threaten',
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
  if (s.provokePending) return 'That move provokes — Move anyway (Enter) or Cancel (Esc)';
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
