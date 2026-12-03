// Original 16×16 pixel-art characters (NES-style), drawn in code — no image assets.
// Palette letters: B = body/tunic (team-tinted by hue), H = hair/helmet, S = skin, K = eyes/dark, M = metal,
// W = weapon blade, G = gold, L = legs, D = boots, R = robe trim, F = fur, X = extra accent.
import { memo } from 'react';

export const SPRITES: Record<string, string[]> = {
  fighter: [
    '.....MMMMMM.....', '....MMMMMMMM....', '....MKSSSSKM....', '....MSSSSSSM....', '.....SSSSSS..W..',
    '...MMBBBBBBMM.W.', '..MMBBBBBBBBMMW.', '..SMBBBBBBBBMGG.', '..S.BBBGGBBB..S.', '.MMM.BBBBBB.....',
    'MMMMM.BBBBB.....', 'MMGMM.LL..LL....', '.MMM..LL..LL....', '......LL..LL....', '.....DDD..DDD...', '................'],
  rogue: [
    '.....KKKKKK.....', '....KKKKKKKK....', '....KKSSSSKK....', '....KKKSSKKK....', '.....SSSSSS.....',
    '....KBBBBBBK....', '...KBBBBBBBBK...', '..SKBBBBBBBBKS..', '..W.BBBXXBBB.W..', '..W..BBBBBB..W..',
    '..G..BBBBBB..G..', '......LL..LL....', '......LL..LL....', '......LL..LL....', '.....DDD..DDD...', '................'],
  cleric: [
    '......HHHH......', '.....HHHHHH.....', '.....HSSSSH.....', '.....SKSSKS.....', '......SSSS...G..',
    '....RBBBBBBR.GMG', '...RBBBGBBBBR.M.', '..SRBBGGGBBBRSM.', '...RBBBGBBBBR.M.', '...RBBBBBBBBR...',
    '...RBBBBBBBBR...', '...RRRRRRRRRR...', '.....LL..LL.....', '.....LL..LL.....', '....DDD..DDD....', '................'],
  wizard: [
    '.......BB.......', '......BBBB......', '.....BBBBBB.....', '...BBBBBBBBBB...', '.....SKSSKS....G',
    '.....SSSSSS...GG', '......HHHH....W.', '....BBBBBBBB..W.', '...BBBBBBBBBB.W.', '..SBBBBGBBBBBSW.',
    '...BBBBBBBBBB.W.', '...BBBBBBBBBB.W.', '...BBBBBBBBBB...', '...BBBBBBBBBB...', '....DDD..DDD....', '................'],
  barbarian: [
    '....HHHHHHHH....', '...HHHHHHHHHH...', '...HHSSSSSSHH...', '...HSKSSSSKSH...', '....SSSSSSSS.MM.',
    '..SSFFSSSSFFSMMM', '.SSSFFFFFFFFSSW.', '.SS.SSSSSSSS.SW.', '.SS.SSSSSSSS..W.', '.S...BBBBBB...W.',
    '.....BBBBBB.....', '.....LL..LL.....', '.....SS..SS.....', '.....SS..SS.....', '....FFF..FFF....', '................'],
  alchemist: [
    '.....HHHHHH.....', '....HHHHHHHH....', '....HMSSSSMH....', '....HSKSSKSH....', '.....SSSSSS.....',
    '....RBBBBBBR..X.', '...RBGBGBGBBR.X.', '..SRBBBBBBBBRSX.', '..XRBBBBBBBBR...', '..XRBBBBBBBBR...',
    '...RBBBBBBBBR...', '...RRRRRRRRRR...', '.....LL..LL.....', '.....LL..LL.....', '....DDD..DDD....', '................'],
  // Bald brawler with a headband, bare chest and taped fists (W = hand wraps).
  brawler: [
    '................', '.....SSSSSS.....', '....SSSSSSSS....', '....HHHHHHHH....', '....SKSSSSKS....',
    '.....SSSSSS.....', '...SSSSSSSSSS...', '..SSSSSSSSSSSS..', '.SSS.SSSSSS.SSS.', '.WW..SSSSSS..WW.',
    '.WW..BBBBBB..WW.', '.....BBBBBB.....', '.....LL..LL.....', '.....LL..LL.....', '....DDD..DDD....', '................'],
  lion: [
    '................', '..FFFF..........', '.FFFFFF.........', 'FFSSSSFF........', 'FFSKSKSF........',
    'FFSSSSSFBBBBBBB.', '.FFSSFFBBBBBBBBB', '..FFFFBBBBBBBBBB', '....BBBBBBBBBBB.', '....BBBBBBBBBB..',
    '....BB.BB..BB.BB', '....BB.BB..BB.BB', '....KK.KK..KK.KK', '................', '................', '................'],
  beast: [
    '................', '................', '................', '.....BB....BB...', '....BBBB..BBBB..',
    '....BKBBBBBBKB..', '....BBBBBBBBBB..', '.....BBSSSSBB...', '...BBBBBBBBBBBB.', '..BBBBBBBBBBBBBB',
    '..BBBBBBBBBBBBB.', '...BB.BB..BB.BB.', '...BB.BB..BB.BB.', '...KK.KK..KK.KK.', '................', '................'],
};

export function spriteFor(classId?: string, monsterId?: string): string {
  if (monsterId?.includes('lion')) return 'lion';
  if (monsterId) return 'beast';
  if (classId === 'magus' || classId === 'witch') return 'wizard';
  if (classId === 'oracle') return 'cleric';
  if (classId === 'swashbuckler') return 'rogue';
  if (classId === 'ranger') return 'rogue';
  if (classId === 'monk') return 'rogue';
  if (classId === 'warrior') return 'fighter';
  if (classId === 'commoner') return 'rogue';
  return classId && SPRITES[classId] ? classId : 'fighter';
}

export function palette(hue: number, team: string): Record<string, string> {
  const teamCol = team === 'A' ? `hsl(${210 + (hue % 30) - 15} 70% 48%)` : team === 'B' ? `hsl(${(hue % 30) - 5 + 360} 70% 46%)` : `hsl(${hue} 55% 45%)`;
  return {
    B: teamCol, H: `hsl(${hue} 45% 30%)`, S: '#fcb8a0', K: '#202020', M: '#bcbcbc', W: '#e8e8e8', G: '#f8b800',
    L: '#3c3020', D: '#6c3c10', R: '#fcfcfc', F: '#a86c2c', X: '#58f898',
  };
}

/** Pixel sprite as SVG rects, placed with its top-left at (x, y) and `size` px wide. Memoized: tokens re-render often. */
export const PixelSprite = memo(function PixelSprite({ kind, hue, team, x, y, size, flip, down }: { kind: string; hue: number; team: string; x: number; y: number; size: number; flip?: boolean; down?: boolean }) {
  const rows = SPRITES[kind] ?? SPRITES.fighter;
  const pal = palette(hue, team);
  const p = size / 16;
  const rects = [];
  for (let r = 0; r < 16; r++) {
    // run-length encode each row to keep the SVG small
    let c = 0;
    while (c < 16) {
      const ch = rows[r][c];
      if (ch === '.') { c++; continue; }
      let e = c + 1;
      while (e < 16 && rows[r][e] === ch) e++;
      const cx = flip ? 16 - e : c;
      rects.push(<rect key={`${r}-${c}`} x={x + cx * p} y={y + r * p} width={(e - c) * p + 0.05} height={p + 0.05} fill={pal[ch] ?? '#fff'} />);
      c = e;
    }
  }
  return <g shapeRendering="crispEdges" opacity={down ? 0.55 : 1} transform={down ? `rotate(90 ${x + size / 2} ${y + size / 2})` : undefined}>{rects}</g>;
});
