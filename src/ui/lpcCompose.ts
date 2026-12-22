// VISUAL_PLAN P1: draws an LPC recipe (lpcRecipe.ts) into one 576x320 sheet in the browser, from the baked part images in
// assets/generated/sprites/lpc-parts/ (bake: art-samples/lpc-trial/bake-parts.cjs). Same layout as the class sheets
// (walk up/left/down/right + hurt), so LpcFrame draws either. Each finished sheet is cached by its recipe.
import { useEffect, useState } from 'react';
import manifest from '../../assets/generated/sprites/lpc-parts/manifest.json';
import { lpcRecipe, partKey, type AttackAnim, type FigureInput, type LpcRecipe } from './lpcRecipe';

/** Sheet layout of a built figure (bake-parts.cjs, P2): the 576x320 walk + hurt block (64 px frames) at the top, then
 *  the attack block: 128 px frames, two rows (facing left, facing right) per attack animation. */
export const SHEET = { w: 1024, h: 1344 };
export const ATTACK = { y: 320, size: 128, kinds: ['slash', 'thrust', 'shoot', 'spellcast'] as AttackAnim[], frames: { slash: 6, thrust: 8, shoot: 8, spellcast: 7 } as Record<AttackAnim, number> };
/** Top of the attack row for an animation and side. */
export const attackRowY = (kind: AttackAnim, right: boolean) => ATTACK.y + (ATTACK.kinds.indexOf(kind) * 2 + (right ? 1 : 0)) * ATTACK.size;

const files = import.meta.glob('../../assets/generated/sprites/lpc-parts/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const PART_URL: Record<string, string> = Object.fromEntries(Object.entries(files).map(([p, u]) => [p.replace(/^.*\//, '').replace(/\.png$/, ''), u]));
const PARTS = manifest as Record<string, { f: string; z: number }[]>;

/** The part images of a recipe in drawing order: by z, ties in recipe order, then layer order (like the generator). */
export function recipeLayers(r: LpcRecipe, urls: Record<string, string> = PART_URL): string[] {
  const list: { url: string; z: number; i: number }[] = [];
  r.items.forEach((it, n) => {
    for (const [k, p] of (PARTS[partKey(r, it)] ?? []).entries()) {
      const url = urls[p.f];
      if (url) list.push({ url, z: p.z, i: n * 10 + k });
    }
  });
  return list.sort((a, b) => a.z - b.z || a.i - b.i).map((x) => x.url);
}

/** Shield parts, drawn again on top in the rows where the shield is toward the viewer (facing down and right): LPC gives a
 *  layer one z for every direction, so the helmet (facing right) and the sword (facing down) would cover the shield. */
export function recipeFrontLayers(r: LpcRecipe, urls: Record<string, string> = PART_URL): string[] {
  return r.items.filter((it) => it.item.startsWith('shield:')).flatMap((it) => (PARTS[partKey(r, it)] ?? []).map((p) => urls[p.f]).filter(Boolean));
}
/** The rows where the shield faces the viewer: walking down and right, and every attack facing right (y and height, px). */
export const FRONT_ROWS = [{ y: 128, h: 64 }, { y: 192, h: 64 }, ...ATTACK.kinds.map((k) => ({ y: attackRowY(k, true), h: ATTACK.size }))];

/** B5: weapon parts with no cast drawing (the wizard's gnarled staff): their front layers (z 100 and up), so the figure
 *  can keep holding the weapon as it stands while walking, instead of it vanishing during a cast. */
export function recipeWeaponFrontLayers(r: LpcRecipe, urls: Record<string, string> = PART_URL): string[] {
  return r.items.filter((it) => it.item.startsWith('weapon:')).flatMap((it) => (PARTS[partKey(r, it)] ?? []).filter((p) => p.z >= 100).map((p) => urls[p.f]).filter(Boolean));
}
/** Copies the standing frame (walk frame 0, facing left and right) into each empty cast frame of one weapon layer. */
function holdThroughCast(g: CanvasRenderingContext2D, im: HTMLImageElement) {
  const probe = document.createElement('canvas'); probe.width = ATTACK.size * ATTACK.frames.spellcast; probe.height = ATTACK.size * 2;
  const pg = probe.getContext('2d'); if (!pg) return;
  pg.drawImage(im, 0, attackRowY('spellcast', false), probe.width, probe.height, 0, 0, probe.width, probe.height);
  const d = pg.getImageData(0, 0, probe.width, probe.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i]) return; // it has its own cast drawing
  for (const right of [false, true]) {
    const sy = right ? 192 : 64, ty = attackRowY('spellcast', right);
    for (let f = 0; f < ATTACK.frames.spellcast; f++) g.drawImage(im, 0, sy, 64, 64, f * ATTACK.size + 32, ty + 32, 64, 64);
  }
}

/** A recipe can be drawn when its body and head parts exist (other missing parts are just left out). */
export function recipeDrawable(r: LpcRecipe): boolean {
  return r.items.slice(0, 2).every((it) => (PARTS[partKey(r, it)] ?? []).length > 0);
}

const W = SHEET.w, H = SHEET.h;
const cache = new Map<string, Promise<string | null>>();
const images = new Map<string, Promise<HTMLImageElement>>();
function loadImage(url: string): Promise<HTMLImageElement> {
  let p = images.get(url);
  if (!p) {
    p = new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
    images.set(url, p);
  }
  return p;
}
export function composeRecipe(r: LpcRecipe): Promise<string | null> {
  const layers = recipeLayers(r), front = recipeFrontLayers(r), held = recipeWeaponFrontLayers(r), key = layers.join('\n');
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      if (typeof document === 'undefined') return null;
      const ims = await Promise.all(layers.map(loadImage));
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d'); if (!g) return null;
      g.imageSmoothingEnabled = false;
      for (const im of ims) g.drawImage(im, 0, 0);
      for (const im of await Promise.all(front.map(loadImage))) for (const row of FRONT_ROWS) g.drawImage(im, 0, row.y, W, row.h, 0, row.y, W, row.h);
      for (const im of await Promise.all(held.map(loadImage))) holdThroughCast(g, im);
      const blob = await new Promise<Blob | null>((res) => cv.toBlob(res));
      return blob ? URL.createObjectURL(blob) : cv.toDataURL();
    })().catch(() => null);
    cache.set(key, p);
  }
  return p;
}

/** The fighter's own figure: {href, small} once it is drawn, null while loading or when it has no recipe (use the class sheet). */
export interface OwnFigure { href: string; small: boolean; attack: AttackAnim }
export function useLpcFigure(input: FigureInput | null): OwnFigure | null {
  return useRecipeFigure(input ? lpcRecipe(input) : null);
}
/** Any recipe's figure (the fighters', or the people of the grounds, hub/people.ts): null while loading or not drawable. */
export function useRecipeFigure(r: LpcRecipe | null): OwnFigure | null {
  const ok = !!r && recipeDrawable(r);
  const sig = ok ? recipeLayers(r!).join('\n') : '';
  const [href, setHref] = useState<{ sig: string; url: string } | null>(null);
  useEffect(() => {
    if (!ok) return;
    let live = true;
    composeRecipe(r!).then((u) => { if (live && u) setHref({ sig, url: u }); });
    return () => { live = false; };
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return ok && href ? { href: href.url, small: !!r!.small, attack: r!.attack } : null;
}
