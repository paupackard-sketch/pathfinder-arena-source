// The hub's "Bout logs" panel (2026-12-17): the last bouts' full text logs, kept in this browser. Open one to read it,
// or download it as a file to send for review.
import { useMemo, useState } from 'react';
import { downloadLog, listLogs, type SavedLog } from './boutLog';
import { Pix } from './hubIcons';

export function BoutLogs({ playerId }: { playerId?: string | null }) {
  const logs = useMemo<SavedLog[]>(() => { try { return listLogs(localStorage, playerId ?? undefined); } catch { return []; } }, [playerId]);
  const [open, setOpen] = useState<string | null>(null);
  if (!logs.length) return null;
  return (
    <details className="panel fold bout-logs">
      <summary><Pix name="scroll" size={24} /><h3>Bout logs</h3><span className="small muted fold-hint">the last {logs.length} bout{logs.length === 1 ? '' : 's'}, every roll</span></summary>
      <p className="small muted">Kept in this browser (the newest 10). Download one to send it for review.</p>
      <ul className="bout-log-list">
        {logs.map((l) => (
          <li key={l.id}>
            <span>{new Date(l.at).toLocaleString()} · <b>{l.title}</b>{l.over ? '' : ' (unfinished)'}</span>{' '}
            <button className="ghost small" onClick={() => setOpen(open === l.id ? null : l.id)}>{open === l.id ? 'Hide' : 'Read'}</button>{' '}
            <button className="ghost small" onClick={() => downloadLog(l)}>Download</button>
            {open === l.id && <pre className="bout-log-text">{l.text}</pre>}
          </li>
        ))}
      </ul>
    </details>
  );
}
