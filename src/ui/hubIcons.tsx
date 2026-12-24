// Small pixel icons for the campaign screens (feedback of 2026-12-23: "more visuals, symbols, icons"), drawn in code: 12x12
// art pixels, shown at whole multiples. Also the two small pieces that use them: the fold-up panel and the "i" note.
import { memo, useState, type ReactNode } from 'react';

const COLOUR: Record<string, string> = {
  k: '#14121f', g: '#f2c14e', G: '#b8862f', y: '#ffe9a0', w: '#ffffff', s: '#c8cde0', S: '#7e86a0', r: '#e8503a', R: '#8e2e28',
  b: '#4f8ff7', B: '#2440a8', n: '#8a5a32', N: '#5a3820', t: '#e8cfa0', l: '#7fd860', L: '#3a8a40', p: '#f0b890',
};

export const PIX: Record<string, string[]> = {
  coin: ['...kkkkkk...', '..kyyyyggk..', '.kywgggggGk.', 'kywggGGgggGk', 'kyggGggGggGk', 'kyggGggggGGk', 'kyggGggGgGGk', 'kyggGGGggGGk', 'kygggggggGGk', '.kggggggGGk.', '..kGGGGGGk..', '...kkkkkk...'],
  star: ['.....kk.....', '....kyyk....', '....kygk....', 'kkkkyggGkkkk', 'kyyyygggggGk', '.kygggggggk.', '..kggggggk..', '..kygggggk..', '.kyggGGggGk.', '.kygGkkGgGk.', '.kGkk..kkGk.', '..k......k..'],
  crown: ['............', '.....kk.....', 'kk..kyyk..kk', 'kyk.kygk.kgk', 'kygkyggGkgGk', 'kyggygggggGk', 'kyggggggggGk', 'kygrggbggrGk', 'kyggggggggGk', '.kGGGGGGGGk.', '.kkkkkkkkkk.', '............'],
  swords: ['kk........kk', 'kwk......kwk', '.kwk....kwk.', '..kwk..kwk..', '...kwkkwk...', '....kwwk....', '....kwwk....', '.k.kwkkwk.k.', 'kgkwk..kwkgk', '.kgk....kgk.', 'knkgk..kgknk', 'kk.k....k.kk'],
  up: ['.....kk.....', '....kyyk....', '...kyrrRk...', '..kyrrrrRk..', '.kyrrrrrrRk.', 'kyyyrrrrRRRk', 'kkkkyrrRkkkk', '...kyrrRk...', '...kyrrRk...', '...kyrrRk...', '...kRRRRk...', '...kkkkkk...'],
  lion: ['..kkkkkkkk..', '.kGGNGGNGGk.', 'kGGNGGGGNGGk', 'kGNggggggNGk', 'kNggggggggNk', 'kGgkgggkggGk', 'kGggggggggGk', 'kNgggkkgggNk', 'kGNgtkktgNGk', '.kGNtrrtNGk.', '..kGGNNGGk..', '...kkkkkk...'],
  people: ['............', '..kkk..kkk..', '.kppk..kppk.', '.kppk..kppk.', '..kkkkkkkk..', '.kbbbkkrrrk.', 'kbbbbkkrrrrk', 'kbbbbkkrrrrk', 'kbbbbkkrrrrk', '.kBBkkkkRRk.', '.kBBk..kRRk.', '.kkkk..kkkk.'],
  trophy: ['..kkkkkkkk..', 'kkkyyggggkkk', 'kGkyggggGkGk', 'kGkyggggGkGk', '.kkyggggGkk.', '...kyggGk...', '....kgGk....', '.....kk.....', '....kgGk....', '...kyggGk...', '..kGGGGGGk..', '..kkkkkkkk..'],
  gear: ['....kkkk....', '.kk.kssk.kk.', 'ksskkssskssk', 'ksssssssssSk', '.kssskkssSk.', 'kksskSSkssSk', 'kssskSSksssk', '.kssskkssSk.', 'ksssssssssSk', 'kSSkksskkSSk', '.kk.kSSk.kk.', '....kkkk....'],
  news: ['kkkkkkkkkk..', 'kttttttttk..', 'ktNNNNNNtkkk', 'kttttttttktk', 'ktrrrtNNtktk', 'ktrrrttttktk', 'ktrrrtNNtktk', 'kttttttttktk', 'ktNNNNNNtktk', 'kttttttttktk', 'ktNNNNNttttk', 'kkkkkkkkkkk.'],
  scroll: ['.kkkkkkkkk..', 'ktttttttttk.', 'kNkttttttttk', '.kkttttttttk', '..ktNNNNNttk', '..kttttttttk', '..ktNNNNtttk', '..kttttttttk', '..ktNNNNNttk', '.kkkkkkktttk', 'ktttttttkkNk', '.kkkkkkkkkk.'],
  hourglass: ['.kkkkkkkkkk.', '.knnnnnnnnk.', '..kswwwwsk..', '..ksggggsk..', '...ksggsk...', '....kgsk....', '....kgsk....', '...kswgsk...', '..kswggwsk..', '..ksggggsk..', '.knnnnnnnnk.', '.kkkkkkkkkk.'],
  target: ['...kkkkkk...', '..krrrrrrk..', '.krwwwwwwrk.', 'krwwrrrrwwrk', 'krwrwwwwrwrk', 'krwrwrrwrwrk', 'krwrwrrwrwrk', 'krwrwwwwrwrk', 'krwwrrrrwwrk', '.krwwwwwwrk.', '..krrrrrrk..', '...kkkkkk...'],
  map: ['............', 'kkk..kkk.kkk', 'ktlkkttlkttk', 'ktllktttkttk', 'kttlkrttktbk', 'ktttkttrkbbk', 'kttnkttrkbbk', 'ktnnktrtktbk', 'ktttkrttkttk', 'kttkkttlkktk', 'kkk..kkk.kkk', '............'],
  cards: ['...kkkkkkkk.', '..kbbbbbbbbk', '..kbBBBBBBbk', 'kkkkkkkkkBbk', 'kwwwwwwwkBbk', 'kwrrwwwwkBbk', 'kwrrwwwwkBbk', 'kwwwgwwwkBbk', 'kwwgggwwkbbk', 'kwwwgwwwkkk.', 'kwwwwwwwk...', 'kkkkkkkkk...'],
  bag: ['....kkkk....', '...kGnnGk...', '....kggk....', '...knnnnk...', '..knnnnnNk..', '.knnggggnNk.', '.knngGGnnNk.', 'knnnggggnnNk', 'knnnnnGgnnNk', 'knnnggggnNNk', '.kNnnnnnNNk.', '..kkkkkkkk..'],
  helmet: ['...rrrrrr...', '..rrRRRRrr..', '..kkkkkkkk..', '.kwsssssSSk.', 'kwsssssssSSk', 'kwskkkkkkSSk', 'kwskkksskkSk', 'kwssskssskSk', 'kwssskssskSk', '.ksskkkkkSk.', '.kSSk..kSSk.', '..kk....kk..'],
  book: ['............', '.kkkkkkkkkk.', 'kbbbbkkbbbbk', 'kwwwwwkwwwwk', 'kwSSSwkSSSwk', 'kwwwwwkwwwwk', 'kwSSSwkSSSwk', 'kwwwwwkwwwwk', 'kwSSSwkSSSwk', 'kwwwwwkwwwwk', '.kkkkkkkkkk.', '............'],
  save: ['kkkkkkkkkkk.', 'kbsssssssbBk', 'kbskksskkbBk', 'kbsssssssbBk', 'kbsssssssbBk', 'kbbbbbbbbbBk', 'kbbbbbbbbbBk', 'kbwwwwwwwbBk', 'kbwSSSSSwbBk', 'kbwwwwwwwbBk', 'kBwSSSSSwBBk', 'kkkkkkkkkkkk'],
  temple: ['.....kk.....', '...kkttkk...', '.kkttttttkk.', 'kttttttttttk', 'kkkkkkkkkkkk', '.ktk.ktk.kk.', '.ktk.ktktk..', '.ktk.ktktk..', '.ktk.ktktk..', '.ktk.ktktk..', 'kttttttttttk', 'kkkkkkkkkkkk'],
  skull: ['..kkkkkkkk..', '.kwwwwwwwsk.', 'kwwwwwwwwwsk', 'kwkkwwwkkwsk', 'kwkkwwwkkwsk', 'kwwwwkwwwwsk', '.kwwwkwwwsk.', '..kwwwwwsk..', '..kwkwkwsk..', '..kwkwkwsk..', '...kkkkkk...', '............'],
};
export type PixName = keyof typeof PIX;

/** One icon. `size` is on-screen px: use 12, 24, 36 or 48 so every art pixel stays square. */
export const Pix = memo(function Pix({ name, size = 24, label, className = '' }: { name: string; size?: number; label?: string; className?: string }) {
  const rows = PIX[name] ?? [];
  return (
    <svg className={`pix ${className}`} width={size} height={size} viewBox="0 0 12 12" shapeRendering="crispEdges" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {label && <title>{label}</title>}
      {rows.flatMap((row, y) => [...row.matchAll(/([a-zA-Z])\1*/g)].map((m) => <rect key={`${m.index},${y}`} x={m.index} y={y} width={m[0].length} height={1} fill={COLOUR[m[1]]} />))}
    </svg>
  );
});

/** A small round "i" that shows or hides a note under its row (a real button, so Enter and Space work). Put it in a
 *  wrapping flex row: the note takes a line of its own. */
export function InfoDot({ about, children }: { about: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="info-dot" aria-expanded={open} aria-label={`About ${about}`} title={open ? 'Hide' : `About ${about}`} onClick={() => setOpen(!open)}>i</button>
      {open && <div className="info-note" role="note">{children}</div>}
    </>
  );
}

/** A section heading with its icon and, behind the "i", its longer text. */
export function Head({ icon, title, info }: { icon: string; title: string; info?: ReactNode }) {
  return <div className="ah-head"><Pix name={icon} size={24} /><h3>{title}</h3>{info && <InfoDot about={title}>{info}</InfoDot>}</div>;
}

/** A panel that folds up under its icon heading. The heading stays in the page, so the walkable grounds can find and open it. */
export function Fold({ icon, title, hint, className = '', children }: { icon: string; title: string; hint?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <details className={`panel fold ${className}`}>
      <summary><Pix name={icon} size={24} /><h3>{title}</h3>{hint && <span className="small muted fold-hint">{hint}</span>}</summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
