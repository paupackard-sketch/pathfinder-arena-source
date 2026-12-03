// Small viewers for the Workbench: scaled strips on dark and light backgrounds, and a zoomable image.
import { useState, type ReactNode } from 'react';

export const PIXEL = { imageRendering: 'pixelated' } as const;

/** The same thing at several sizes, on a dark and a light background. `draw(size)` renders it. */
export function Strip({ sizes, draw, label }: { sizes: number[]; draw: (size: number) => ReactNode; label?: string }) {
  return (
    <div className="wb-strip-pair">
      {(['dark', 'light'] as const).map((bg) => (
        <div key={bg} className={`wb-strip bg-${bg}`}>
          {sizes.map((s) => (
            <figure key={s}>
              {draw(s)}
              <figcaption>{s}px{label ? ` ${label}` : ''}</figcaption>
            </figure>
          ))}
        </div>
      ))}
    </div>
  );
}

/** An image at real size and at 2×/4× with pixelated scaling (or fit to the panel), on a chosen background. */
export function ImageView({ src, bg }: { src: string; bg: string }) {
  const [nat, setNat] = useState<[number, number] | null>(null);
  const big = !!nat && Math.max(...nat) > 300;
  // automatic until the user picks one: big pictures fit the panel, small ones show at 1×, 2× and 4×
  const [pick, setZoom] = useState<'fit' | 1 | 2 | 4 | 'all' | null>(null);
  const zoom = pick ?? (big ? 'fit' : 'all');
  const z = zoom;
  const scales: (1 | 2 | 4)[] = z === 'all' ? [1, 2, 4] : z === 'fit' ? [] : [z];
  return (
    <div>
      <div className="wb-zoom">
        {(['fit', 1, 2, 4, 'all'] as const).map((k) => (
          <button key={k} className={`small ${zoom === k ? 'on' : ''}`} onClick={() => setZoom(k)}>{k === 'fit' ? 'Fit' : k === 'all' ? '1× 2× 4×' : `${k}×`}</button>
        ))}
        {nat && <span className="muted small">{nat[0]}×{nat[1]} px</span>}
      </div>
      <div className={`wb-images bg-${bg}`}>
        {z === 'fit' && <img src={src} alt="" className="wb-fit" onLoad={(e) => setNat([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])} />}
        {scales.map((k) => (
          <figure key={k}>
            <img src={src} alt="" style={{ ...PIXEL, width: nat ? nat[0] * k : undefined, maxWidth: 'none' }} onLoad={(e) => setNat([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])} />
            <figcaption>{k}×</figcaption>
          </figure>
        ))}
        {z !== 'fit' && !nat && <img src={src} alt="" onLoad={(e) => setNat([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])} />}
      </div>
      {nat && Math.max(...nat) > 150 && (
        <div className={`wb-thumbs bg-${bg}`}>
          <span className="muted small">Small-size check:</span>
          {[32, 64, 128].map((s) => <img key={s} src={src} alt="" width={s} style={PIXEL} />)}
        </div>
      )}
    </div>
  );
}
