// The Workbench: review the game's art and assets one item at a time; choices and comments are saved for Claude.
// Dev tool only (workbench.html is not part of the production build). Keys: ←/→ item, ↑/↓ section, F comment,
// 1-4 status, B background, Esc leave the box, Ctrl+S save.
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SECTIONS, USE_FOR } from './items';
import { STATUS_LABEL, STORAGE_KEY, FEEDBACK_FILE, cleanEntries, isReviewed, mergeEntries, type Entry, type Status } from './feedback';

const BGS = ['dark', 'light', 'checker'] as const;
const ORDER: Status[] = ['keep', 'change', 'replace', 'undecided'];
const now = () => new Date().toISOString();

function loadLocal(): Record<string, Entry> {
  try {
    const list = cleanEntries(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')) ?? [];
    return Object.fromEntries(list.map((e) => [e.id, e]));
  } catch { return {}; }
}

class Boundary extends Component<{ children: ReactNode; k: string }, { err?: string }> {
  state: { err?: string } = {};
  static getDerivedStateFromError(e: unknown) { return { err: String(e) }; }
  componentDidUpdate(p: { k: string }) { if (p.k !== this.props.k && this.state.err) this.setState({ err: undefined }); }
  render() { return this.state.err ? <p className="wb-error">This item failed to draw: {this.state.err}</p> : this.props.children; }
}

export function Workbench() {
  const [entries, setEntries] = useState<Record<string, Entry>>(loadLocal);
  const [si, setSi] = useState(0);
  const [ii, setIi] = useState(0);
  const [bg, setBg] = useState<(typeof BGS)[number]>('dark');
  const [filter, setFilter] = useState<'all' | 'open'>('all');
  const [saveMsg, setSaveMsg] = useState('');
  const comment = useRef<HTMLTextAreaElement>(null);
  const dirty = useRef(false);

  // an item list per section (the "unreviewed" filter hides finished items)
  const visible = useMemo(() => SECTIONS.map((s) => (filter === 'open' ? s.items.filter((i) => !isReviewed(entries[i.id])) : s.items)), [filter, entries]);
  const section = SECTIONS[si];
  const items = visible[si];
  const item = items[Math.min(ii, items.length - 1)];
  const entry = item ? entries[item.id] : undefined;

  const update = useCallback((patch: Partial<Entry>) => {
    if (!item) return;
    dirty.current = true;
    setEntries((all) => {
      const old: Entry = all[item.id] ?? { id: item.id, section: section.title, title: item.title, status: 'undecided', comment: '', updated: '' };
      return { ...all, [item.id]: { ...old, section: section.title, title: item.title, ...patch, updated: now() } };
    });
  }, [item, section]);

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.values(entries))); }, [entries]);

  // dev: read the saved file at start, so replies Claude wrote there show up
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    fetch('/__workbench/feedback').then((r) => r.json()).then((d) => {
      const file = cleanEntries(d) ?? [];
      setEntries((cur) => Object.fromEntries(mergeEntries(Object.values(cur), file).map((e) => [e.id, e])));
    }).catch(() => setSaveMsg('Dev server not reachable: Export still works.'));
  }, []);

  const save = useCallback(async (quiet = false) => {
    if (!import.meta.env.DEV) return;
    try {
      const r = await fetch('/__workbench/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entries: Object.values(entries).filter(isReviewed) }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      dirty.current = false;
      setSaveMsg(`Saved ${d.saved} entries to ${FEEDBACK_FILE} at ${new Date().toLocaleTimeString()}`);
    } catch (e) { if (!quiet) setSaveMsg(`Save failed: ${e}`); }
  }, [entries]);
  // autosave shortly after each change
  useEffect(() => { if (!dirty.current) return; const t = setTimeout(() => save(true), 1200); return () => clearTimeout(t); }, [entries, save]);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: now(), entries: Object.values(entries).filter(isReviewed) }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'workbench-feedback.json'; a.click(); URL.revokeObjectURL(a.href);
  };
  const importJson = async (f?: File) => {
    if (!f) return;
    try {
      const list = cleanEntries(JSON.parse(await f.text()));
      if (!list) throw new Error('not a feedback file');
      dirty.current = true;
      setEntries((cur) => Object.fromEntries(mergeEntries(Object.values(cur), list).map((e) => [e.id, e])));
      setSaveMsg(`Imported ${list.length} entries`);
    } catch (e) { setSaveMsg(`Import failed: ${e}`); }
  };

  const go = (d: number) => setIi((i) => Math.max(0, Math.min(items.length - 1, Math.min(i, items.length - 1) + d)));
  const goSection = (d: number) => { setSi((s) => Math.max(0, Math.min(SECTIONS.length - 1, s + d))); setIi(0); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(TEXTAREA|INPUT|SELECT)$/.test((e.target as HTMLElement).tagName);
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); return; }
      if (e.key === 'Escape' && typing) { (e.target as HTMLElement).blur(); return; }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowDown') { e.preventDefault(); goSection(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); goSection(-1); }
      else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); comment.current?.focus(); }
      else if (e.key === 'b' || e.key === 'B') setBg((b) => BGS[(BGS.indexOf(b) + 1) % BGS.length]);
      else if (/^[1-4]$/.test(e.key)) update({ status: ORDER[+e.key - 1] });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const reviewedIn = (si2: number) => SECTIONS[si2].items.filter((i) => isReviewed(entries[i.id])).length;
  const total = Object.values(entries).filter(isReviewed).length;
  const cur = item ? Math.min(ii, items.length - 1) + 1 : 0;

  return (
    <div className="wb">
      <header className="wb-top">
        <strong className="wb-brand">🔧 Workbench</strong>
        <span className="wb-counter">{section.title} — {cur}/{items.length}{filter === 'open' ? ` (unreviewed of ${section.items.length})` : ''} · {reviewedIn(si)} reviewed</span>
        <span className="spacer" />
        <label className="small"><input type="checkbox" checked={filter === 'open'} onChange={(e) => { setFilter(e.target.checked ? 'open' : 'all'); setIi(0); }} /> Unreviewed only</label>
        <button className="small" onClick={() => setBg(BGS[(BGS.indexOf(bg) + 1) % BGS.length])} title="B">Background: {bg}</button>
        {import.meta.env.DEV && <button className="small primary" onClick={() => save()} title="Ctrl+S">Save for Claude</button>}
        <button className="small" onClick={exportJson}>Export</button>
        <label className="small wb-import">Import<input type="file" accept="application/json" hidden onChange={(e) => importJson(e.target.files?.[0])} /></label>
        <a className="small" href="./">← Game</a>
      </header>
      {saveMsg && <div className="wb-msg small">{saveMsg} · {total} reviewed in all</div>}
      <div className="wb-body">
        <nav className="wb-nav" aria-label="Sections">
          {SECTIONS.map((s, k) => (
            <button key={s.id} className={k === si ? 'on' : ''} onClick={() => { setSi(k); setIi(0); }}>
              {s.title}<span className="muted small">{reviewedIn(k)}/{s.items.length}</span>
            </button>
          ))}
          <p className="muted small">← → item · ↑ ↓ section · F comment · 1 Keep · 2 Change · 3 Replace · 4 Undecided · B background · Ctrl+S save</p>
        </nav>
        <main className="wb-viewer">
          {item ? (
            <>
              <h2>{item.title}</h2>
              {item.note && <p className="muted small">{item.note}</p>}
              <Boundary k={item.id}>{item.render(bg)}</Boundary>
              {item.candidate && (
                <div className="wb-cand">
                  <p><strong>{item.candidate.service}</strong> · <span className="wb-stars">{item.candidate.rating || 'unrated'}</span> <span className="muted small">{item.candidate.file}</span></p>
                  {item.candidate.opinion && <p className="small">{item.candidate.opinion}</p>}
                  <details open><summary className="small muted">Prompt</summary><pre className="wb-prompt">{item.candidate.prompt}</pre></details>
                </div>
              )}
            </>
          ) : <p className="muted">{filter === 'open' ? 'Everything in this section is reviewed.' : 'No items.'}</p>}
          <div className="wb-pager">
            <button onClick={() => go(-1)} disabled={cur <= 1}>← Previous</button>
            <button onClick={() => go(1)} disabled={cur >= items.length}>Next →</button>
          </div>
        </main>
        <aside className="wb-feedback">
          {item && (
            <>
              <h3>Your feedback</h3>
              <div className="wb-status" role="radiogroup">
                {ORDER.map((s) => (
                  <button key={s} className={`${(entry?.status ?? 'undecided') === s ? 'on' : ''} st-${s}`} onClick={() => update({ status: s })}>{STATUS_LABEL[s]}</button>
                ))}
              </div>
              {item.candidate && (
                <>
                  <label className="wb-field">Use for
                    <select value={entry?.useFor ?? ''} onChange={(e) => update({ useFor: e.target.value })}>
                      <option value="">(not decided)</option>
                      {USE_FOR.map((u) => <option key={u}>{u}</option>)}
                    </select>
                  </label>
                  <label className="row"><span>Style reference ✓</span><input type="checkbox" checked={!!entry?.styleRef} onChange={(e) => update({ styleRef: e.target.checked })} /></label>
                </>
              )}
              <label className="wb-field">Comment (F)
                <textarea ref={comment} rows={7} value={entry?.comment ?? ''} placeholder="What should change? What did you like?" onChange={(e) => update({ comment: e.target.value })} />
              </label>
              {entry?.claudeReply && <div className="wb-reply small"><strong>Claude{entry.claudeStatus ? ` (${entry.claudeStatus})` : ''}:</strong> {entry.claudeReply}</div>}
              <p className="muted small">Saved in this browser at once{import.meta.env.DEV ? `, and to ${FEEDBACK_FILE} a moment later` : ''}.</p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
