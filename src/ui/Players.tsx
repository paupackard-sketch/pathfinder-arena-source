import { useState } from 'react';
import { OldSaves } from './OldSaves';
import { PLAYER_ICONS, addPlayer, hasLegacySaves, removePlayer, savePlayers, type PlayerList } from './saves';

/** "Who's playing?" — local players (no passwords). Each has their own heroes, save slots and unlocks. */
export function Players({ list, onChange, onPick }: { list: PlayerList; onChange: (l: PlayerList) => void; onPick: (l: PlayerList) => void }) {
  const [adding, setAdding] = useState(list.players.length === 0);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(PLAYER_ICONS[list.players.length % PLAYER_ICONS.length]);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const legacy = list.players.length === 0 && hasLegacySaves();

  const pick = (id: string) => { const l = { ...list, active: id }; savePlayers(l); onPick(l); };
  const create = () => {
    if (!name.trim()) return;
    const l = addPlayer(list, name, icon);
    setName(''); setAdding(false);
    onPick(l);
  };

  return (
    <main className="menu players">
      <section className="hero">
        <h1>Who's playing?</h1>
        <p className="lede">Each player has their own gladiators, save slots and unlocks on this computer.</p>
      </section>
      <div className="modes">
        {list.players.map((p) => (
          <div key={p.id} className="mode primary player-card">
            <button className="player-pick" onClick={() => pick(p.id)} aria-label={`Play as ${p.name}`}>
              <span className="player-icon">{p.icon}</span>
              <h2>{p.name}</h2>
            </button>
            {managing && (confirmDel === p.id ? (
              <div className="player-del">
                <p>Delete {p.name} and all their gladiators? This can't be undone.</p>
                <button className="danger" onClick={() => { onChange(removePlayer(list, p.id)); setConfirmDel(null); }}>Delete</button>
                <button className="ghost" onClick={() => setConfirmDel(null)}>Keep</button>
              </div>
            ) : (
              <button className="ghost small" onClick={() => setConfirmDel(p.id)}>Delete player…</button>
            ))}
          </div>
        ))}
        {adding ? (
          <div className="mode primary player-card">
            <h2>New player</h2>
            {legacy && <p>The gladiators already saved here will belong to this first player.</p>}
            <input autoFocus value={name} maxLength={20} placeholder="Name" onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') create(); }} aria-label="Player name" />
            <div className="player-icons" role="radiogroup" aria-label="Picture">
              {PLAYER_ICONS.map((i) => (
                <button key={i} role="radio" aria-checked={i === icon} className={i === icon ? 'on' : ''} onClick={() => setIcon(i)}>{i}</button>
              ))}
            </div>
            <div className="row">
              <button className="primary" disabled={!name.trim()} onClick={create}>Start playing</button>
              {list.players.length > 0 && <button className="ghost" onClick={() => setAdding(false)}>Cancel</button>}
            </div>
          </div>
        ) : (
          <button className="mode primary player-card player-add" onClick={() => setAdding(true)}>
            <span className="player-icon">＋</span>
            <h2>Add player</h2>
          </button>
        )}
      </div>
      {list.players.length > 0 && <OldSaves list={list} />}
      {list.players.length > 0 && (
        <p><button className="ghost small" onClick={() => { setManaging(!managing); setConfirmDel(null); }}>{managing ? 'Done' : 'Manage players'}</button></p>
      )}
    </main>
  );
}
