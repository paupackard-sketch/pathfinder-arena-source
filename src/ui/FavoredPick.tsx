// Favored class bonus (PF1 Core p.31): each level in your favored class gives +1 hit point or +1 skill rank.
// Gladiators have one class, so it is always the favored class; the game takes the same choice at every level.

export function FavoredPick({ value, useful, onPick }: { value: 'hp' | 'skill'; useful: boolean; onPick: (v: 'hp' | 'skill') => void }) {
  return (
    <div className="favored-pick">
      <b>Favored class bonus</b> <span className="small muted">each level, in your class</span>
      <div className="pick-list">
        <button className={`pick ${value === 'hp' ? 'on' : ''}`} onClick={() => onPick('hp')}><b>+1 hit point</b><span className="small">per level</span></button>
        <button className={`pick ${value === 'skill' ? 'on' : ''}`} onClick={() => onPick('skill')} title={useful ? undefined : 'You already train every skill the arena uses'}>
          <b>+1 skill rank</b><span className="small">{useful ? 'train one more skill' : 'no use in the arena for you'}</span>
        </button>
      </div>
    </div>
  );
}
