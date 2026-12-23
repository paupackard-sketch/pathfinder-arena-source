// Portraits: pixel art when one exists for the character (portraitArt.ts), else the procedural glyph on a coloured disc.
import { portraitArtFor, type PortraitWho } from './portraitArt';
import { portraitMode } from './settings';
import { LPC_URL, lpcFigureFor } from './lpcFigures';
import { SHEET, useLpcFigure } from './lpcCompose';

/** Head and shoulders of the front-facing first walk frame of an LPC sheet (sheet px): x, y, size. */
export const BUST = { x: 14, y: 128 + 10, size: 36 };

/** The portrait drawn from the fighter's own map figure (without weapon and shield, which would cover the face);
 *  the class figure while it is being drawn. */
function FigurePortrait({ who, fig, hue, size, label, down }: { who: PortraitWho; fig: string; hue: number; size: number; label?: string; down?: boolean }) {
  const mine = useLpcFigure(who.raceId && who.classId ? { raceId: who.raceId, classId: who.classId, armorId: who.armor?.id, seed: who.id, body: who.figureBody } : null);
  const href = mine?.href ?? LPC_URL[fig];
  return (
    <svg width={size} height={size} viewBox={`${BUST.x} ${BUST.y} ${BUST.size} ${BUST.size}`} role="img" aria-label={label ?? 'portrait'} className="portrait-art portrait-figure"
      style={{ filter: down ? 'grayscale(1) brightness(0.6)' : undefined }}>
      <rect x={BUST.x} y={BUST.y} width={BUST.size} height={BUST.size} fill={`hsl(${hue} 30% 26%)`} />
      <image href={href} width={mine ? SHEET.w : 576} height={mine ? SHEET.h : 320} style={{ imageRendering: 'pixelated' }} />
    </svg>
  );
}
const GLYPHS: Record<string, string> = {
  sword: 'M50 14 L55 20 L55 62 L62 62 L62 67 L54 67 L54 80 L46 80 L46 67 L38 67 L38 62 L45 62 L45 20 Z',
  dagger: 'M50 22 L55 30 L54 58 L60 58 L60 63 L53 63 L53 76 L47 76 L47 63 L40 63 L40 58 L46 58 L45 30 Z',
  bow: 'M36 18 Q72 50 36 82 L39 84 Q78 50 39 16 Z M37 18 L37 82 L35 82 L35 18 Z',
  sun: 'M50 30 A20 20 0 1 1 49.9 30 Z M48 12 H52 V24 H48 Z M48 76 H52 V88 H48 Z M12 48 V52 H24 V48 Z M76 48 V52 H88 V48 Z M22 25 L25 22 L33 30 L30 33 Z M67 70 L70 67 L78 75 L75 78 Z M22 75 L30 67 L33 70 L25 78 Z M67 30 L75 22 L78 25 L70 33 Z',
  staff: 'M47 30 L53 30 L53 86 L47 86 Z M50 10 L60 22 L50 34 L40 22 Z',
  flask: 'M43 14 H57 V20 H54 V40 L72 76 Q74 84 66 84 H34 Q26 84 28 76 L46 40 V20 H43 Z M38 66 H62 L67 76 Q68 79 65 79 H35 Q32 79 33 76 Z',
  axe: 'M48 14 H53 V86 H48 Z M53 20 Q76 22 78 44 Q66 40 53 42 Z',
};

export function Portrait({ hue, glyph, size = 64, label, down, who }: { hue: number; glyph: string; size?: number; label?: string; down?: boolean; who?: PortraitWho }) {
  const fig = portraitMode === 'figure' && who ? lpcFigureFor(who.classId) : null;
  if (fig && who) return <FigurePortrait who={who} fig={fig} hue={hue} size={size} label={label} down={down} />;
  const art = portraitArtFor(who, size <= 48);
  if (art) return <img src={art} width={size} height={size} alt={label ?? 'portrait'} className="portrait-art" style={{ imageRendering: 'pixelated', filter: down ? 'grayscale(1) brightness(0.6)' : undefined }} />;
  const id = `g${hue}-${glyph}`;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={label ?? 'portrait'} style={{ filter: down ? 'grayscale(1) brightness(0.6)' : undefined }}>
      <defs>
        <radialGradient id={id} cx="40%" cy="35%" r="75%">
          <stop offset="0%" stopColor={`hsl(${hue} 55% 55%)`} />
          <stop offset="100%" stopColor={`hsl(${hue} 45% 18%)`} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill={`url(#${id})`} stroke="#d4a24c" strokeWidth="3" />
      {GLYPHS[glyph] ? (
        <path d={GLYPHS[glyph]} fill="#f3e6c8" opacity="0.92" />
      ) : (
        <text x="50" y="66" fontSize="48" textAnchor="middle">{glyph}</text>
      )}
    </svg>
  );
}
