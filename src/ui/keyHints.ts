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
