// Battle result pop-ups: maps the engine's short result messages (Pop entries) to the retro wording the user
// approved (see "Things to fix Pathfinder Arena", battle-message table). Pure, so it is unit-tested.
import type { Pop } from '../engine/combat';

export type PopTone = 'dmg' | 'hits' | 'crit' | 'miss' | 'heal' | 'save' | 'fail' | 'status' | 'ineffective' | 'down' | 'info' | 'action' | 'aoo';
export interface PopWord { text: string; tone: PopTone }

const dmgOf = (text: string): number => { const m = /^(\d+)\s*DMG/i.exec(text.trim()); return m ? +m[1] : 0; };

/** The wording and colour tone of one result. */
export function popWord(p: Pick<Pop, 'text' | 'kind'>): PopWord {
  const t = p.text.trim();
  if (p.kind === 'action') return { text: t, tone: 'action' };
  if (p.kind === 'aoo') return { text: '⚡ Attack of opportunity!', tone: 'aoo' };
  const heal = /^\+(\d+)\s*HP up!?$/i.exec(t);
  if (heal) return { text: `HP up! +${heal[1]}`, tone: 'heal' };
  if (/^\d+\s*DMG/i.test(t)) return { text: t, tone: 'dmg' };
  if (/^Critical hit/i.test(t) || p.kind === 'crit') return { text: 'Critical hit!!', tone: 'crit' };
  if (/^(Resisted|Saved)!?$/i.test(t)) return { text: 'Saved!', tone: 'save' };
  if (/^(Failed|Failed save)!?$/i.test(t)) return { text: 'Failed', tone: 'fail' };
  if (/^(Ineffective|No effect|Immune)$/i.test(t)) return { text: 'Ineffective', tone: 'ineffective' };
  if (/^Terminated/i.test(t)) return { text: 'Terminated', tone: 'down' };
  if (/^Missed/i.test(t)) return { text: 'Missed!', tone: 'miss' };
  const tone: PopTone = p.kind === 'miss' ? 'miss' : p.kind === 'heal' ? 'heal' : p.kind === 'down' ? 'down' : p.kind === 'status' ? 'status' : p.kind === 'dmg' ? 'dmg' : 'info';
  return { text: t, tone };
}

/** One floating pop-up as drawn: the original pop (target, id) plus the final wording. */
export interface PopView { id: number; target: string; by?: string; text: string; tone: PopTone }

/**
 * Turns a batch of engine pops into the pop-ups to draw. Several damage hits on the same target by the same
 * attacker become "Hits! ×N" followed by the total "T DMG". Everything else is mapped one to one.
 */
export function popViews(pops: Pop[]): PopView[] {
  const out: PopView[] = [];
  const done = new Set<number>();
  for (const p of pops) {
    if (done.has(p.id)) continue;
    const w = popWord(p);
    if (w.tone === 'dmg') {
      const same = pops.filter((q) => q.target === p.target && q.by === p.by && popWord(q).tone === 'dmg');
      same.forEach((q) => done.add(q.id));
      if (same.length > 1) {
        const total = same.reduce((s, q) => s + dmgOf(q.text), 0);
        out.push({ id: p.id, target: p.target, by: p.by, text: `Hits! ×${same.length}`, tone: 'hits' });
        out.push({ id: same[same.length - 1].id, target: p.target, by: p.by, text: `${total} DMG`, tone: 'dmg' });
        continue;
      }
    }
    done.add(p.id);
    out.push({ id: p.id, target: p.target, by: p.by, text: w.text, tone: w.tone });
  }
  return out;
}

/** How long a batch stays on the map (ms): shorter while the player holds "speed up". */
export const popHold = (fast: boolean) => (fast ? 450 : 2400);

/** The lines for the message window: one target's results, hits folded into one sentence. */
export function summarizeTarget(list: Pop[]): { text: string; tone: PopTone }[] {
  const views = popViews(list);
  const hits = views.find((v) => v.tone === 'hits');
  if (hits) {
    const total = views.find((v) => v.tone === 'dmg');
    return [{ text: `${hits.text} · ${total?.text ?? ''}`.trim(), tone: 'dmg' }, ...views.filter((v) => v !== hits && v !== total)];
  }
  return views.map((v) => ({ text: v.text, tone: v.tone }));
}
