import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import '../shared/styles.css';
import { call, isFailure } from '../shared/api';

type Impact = 'REVERIFY' | 'REVIEW' | 'NOT_AFFECTED';
interface Node { id: string; kind: string; key?: string; title?: string; asil?: string; visibility: 'SEEN' | 'HIDDEN_FROM_YOU' | 'NOT_YET_IN_GRAPH' | 'SCOPE_GAP'; hop: number }
interface Item { nodeId: string; impact: Impact; reason: string }
interface Trace {
  analysis: { changeKey: string; nodes: Node[]; items: Item[]; asilMax: string; independenceRequired: string; eligibleSigners: string[]; snapshotHash: string; tracedAt: string; coverage: { complete: boolean; hiddenFromYou: number; scopeGaps: string[]; notYetInGraph: number } };
  state: 'UNSIGNED' | 'SIGNED' | 'STALE'; signature: { signedBy: string; signedAt: string; statement: string } | null;
  notes: string[]; words: { coverage: string; hidden: string }; banner: string | null; refusal: Record<string, string>;
}
type SignResult = { ok: true } | { ok: false; reasons: string[]; detail?: string };
const LABEL: Record<Impact, string> = { REVERIFY: 'Re-verify', REVIEW: 'Review', NOT_AFFECTED: 'Not affected' };

function App() {
  const [key, setKey] = useState<string>();
  const [t, setT] = useState<Trace>();
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, Item>>({});
  const [refused, setRefused] = useState<string[]>([]);

  const load = useCallback(async (k: string) => {
    setBusy(true); setErr(undefined); setRefused([]);
    const r = await call<Trace>('trace', { key: k });
    if (isFailure(r)) setErr(r.message); else { setT(r); setDecisions(Object.fromEntries(r.analysis.items.map(i => [i.nodeId, i]))); }
    setBusy(false);
  }, []);
  useEffect(() => { view.getContext().then((c: any) => { const k = c?.extension?.issue?.key; if (k) { setKey(k); void load(k); } else setErr('Open this panel on a work item.'); }); }, [load]);

  const undecided = useMemo(() => t ? t.analysis.items.filter(i => { const d = decisions[i.nodeId]; return !d || !d.reason.trim(); }).length : 0, [t, decisions]);
  const sign = async () => {
    if (!t || !key) return; setBusy(true); setRefused([]);
    const r = await call<SignResult>('sign', { key, expectedHash: t.analysis.snapshotHash, decisions });
    if (isFailure(r)) setErr(r.message);
    else if (!r.ok) setRefused(r.reasons); else await load(key);
    setBusy(false);
  };

  if (err) return <div className="wrap"><div className="notice err" role="alert">{err}</div>{key && <button onClick={() => load(key)}>Trace again</button>}</div>;
  if (!t) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ width: '60%' }} /><div className="skeleton" /><div className="skeleton" style={{ width: '80%' }} /><p className="muted">Tracing what this change reaches.</p></div>;
  const a = t.analysis;
  const nodes = a.nodes.filter(n => n.kind !== 'change' && n.kind !== 'component');
  const canSign = t.state !== 'SIGNED' && a.coverage.complete && undecided === 0 && !busy;
  return (
    <div className="wrap">
      <h2>Impact analysis <span className="mono muted">{a.changeKey}</span></h2>
      {t.banner && <div className="notice" role="status">{t.banner}</div>}
      <p className="sentence">{t.words.coverage} <span className={`pill ${t.state === 'SIGNED' ? 'signed' : 'hold'}`}>{t.state === 'SIGNED' ? 'Signed' : t.state === 'STALE' ? 'Stale' : 'Not signed'}</span></p>
      {t.words.hidden && <div className="notice" role="status">{t.words.hidden}</div>}
      {t.state === 'STALE' && <div className="notice" role="status">{t.refusal.STALE}</div>}
      <p className="muted">Highest ASIL {a.asilMax}. Independence {a.independenceRequired} required. {a.eligibleSigners.length} eligible {a.eligibleSigners.length === 1 ? 'signer' : 'signers'}.</p>
      <table>
        <thead><tr><th>Item</th><th>Kind</th><th>View</th><th>State</th><th>Reason</th></tr></thead>
        <tbody>
          {nodes.length === 0 && <tr><td colSpan={5} className="muted">Nothing is connected to this change yet.</td></tr>}
          {nodes.map(n => {
            const d = decisions[n.id]; const hidden = n.visibility !== 'SEEN';
            return (
              <tr key={n.id} className={hidden ? 'hiddenRow' : undefined}>
                <td>{hidden ? 'Hidden item' : <><span className="mono">{n.key ?? ''}</span> {n.title}</>}{!hidden && n.asil && n.asil !== 'QM' && <> <span className="pill plain">ASIL {n.asil}</span></>}</td>
                <td>{n.kind}</td>
                <td>{n.visibility === 'SEEN' ? 'Seen' : n.visibility === 'HIDDEN_FROM_YOU' ? 'Hidden from you' : n.visibility === 'NOT_YET_IN_GRAPH' ? 'Not in graph yet' : 'Scope gap'}</td>
                <td>{d && !hidden && t.state !== 'SIGNED' ? (
                  <select aria-label={`State for ${n.key ?? n.id}`} value={d.impact} onChange={e => setDecisions({ ...decisions, [n.id]: { ...d, impact: e.target.value as Impact } })}>
                    {(Object.keys(LABEL) as Impact[]).map(k => <option key={k} value={k}>{LABEL[k]}</option>)}
                  </select>) : d ? LABEL[d.impact] : ''}</td>
                <td>{d && !hidden && t.state !== 'SIGNED' ? <input aria-label={`Reason for ${n.key ?? n.id}`} value={d.reason} onChange={e => setDecisions({ ...decisions, [n.id]: { ...d, reason: e.target.value } })} /> : d?.reason}</td>
              </tr>);
          })}
        </tbody>
      </table>
      <hr className="rule" />
      {t.state === 'SIGNED' && t.signature ? (
        <div className="notice ok" role="status">Signed by <span className="mono">{t.signature.signedBy}</span> on {t.signature.signedAt.slice(0, 10)}. {t.signature.statement}</div>
      ) : (<>
        {!a.coverage.complete && <div className="notice" role="status">{t.refusal.COVERAGE_INCOMPLETE}</div>}
        {a.coverage.complete && undecided > 0 && <div className="notice" role="status">{t.refusal.ITEMS_UNDECIDED} {undecided} left.</div>}
        {refused.map(r => <div key={r} className="notice err" role="alert">{t.refusal[r] ?? r}</div>)}
        <button className="primary" disabled={!canSign} onClick={sign}>{busy ? 'Working' : 'Sign this impact analysis'}</button>{' '}
        <button disabled={busy} onClick={() => key && load(key)}>Trace again</button>
      </>)}
      {t.notes.map(n => <p key={n} className="muted">{n}</p>)}
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
