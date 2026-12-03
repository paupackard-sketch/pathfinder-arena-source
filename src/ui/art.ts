// Generated card art (Perplexity, project "Pau Temporary Varied Questions"): assets/generated/<category>/<key>.webp,
// with <key>.prompt.txt beside each image. The file name is the key: "rule-attack", "maneuver-trip", "weapon-longsword"…
// (a card id with ':' turned into '-'). Cards without art keep their Kenney pixel icon.
const files = import.meta.glob('../../assets/generated/**/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const ART: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) ART[path.split('/').pop()!.replace(/\.webp$/, '')] = url;

/** Cards that share another card's picture. */
const ALIAS: Record<string, string> = {
  'rule-grapple': 'maneuver-grapple', 'rule-maneuvers': 'maneuver-trip', 'feat-improved_trip': 'maneuver-trip',
  'feat-improved_grapple': 'maneuver-grapple', 'feat-improved_bull_rush': 'maneuver-bull_rush', 'feat-improved_disarm': 'maneuver-disarm',
  'feat-improved_sunder': 'maneuver-sunder', 'feat-improved_feint': 'maneuver-feint', 'feat-improved_dirty_trick': 'maneuver-dirty_trick',
  'feat-improved_overrun': 'maneuver-overrun', 'feat-improved_drag': 'maneuver-drag', 'feat-improved_reposition': 'maneuver-reposition',
  'feat-improved_steal': 'maneuver-steal', 'feat-combat_expertise': 'rule-defensive', 'feat-combat_reflexes': 'rule-aoo',
};

/** Art for a card id ("rule:attack") or an art key ("maneuver-trip"), if one was made. */
export function artFor(idOrKey: string): string | undefined {
  const k = idOrKey.replace(/:/g, '-');
  return ART[k] ?? (ALIAS[k] ? ART[ALIAS[k]] : undefined);
}

/** Battle menu ids → art keys (the action deck shows the art on its cards). */
const ACTION_ART: [RegExp, string][] = [
  [/^attack/, 'rule-attack'], [/^full/, 'rule-full_attack'], [/^charge/, 'rule-charge'], [/^cdg/, 'rule-cdg'],
  [/^step/, 'rule-five_foot'], [/^(move|withdraw)/, 'action-move'], [/^totalDefense/, 'action-total_defense'],
  [/^grapple|^escape/, 'maneuver-grapple'], [/^trip/, 'maneuver-trip'], [/^feint/, 'maneuver-feint'],
  [/^mnv:bullRush/, 'maneuver-bull_rush'], [/^mnv:dirtyTrick/, 'maneuver-dirty_trick'], [/^mnv:([a-z_]+)/, 'maneuver-$1'], [/^cast/, 'action-cast'], [/^channel/, 'action-channel'], [/^hex/, 'action-hex'],
  [/^bomb/, 'action-bomb'], [/^item/, 'action-item'],
];
export function actionArt(menuId: string): string | undefined {
  for (const [re, key] of ACTION_ART) {
    const m = menuId.match(re);
    if (m) { const a = artFor(key.replace('$1', m[1] ?? '')); if (a) return a; }
  }
  return undefined;
}

export const artCount = () => Object.keys(ART).length;
