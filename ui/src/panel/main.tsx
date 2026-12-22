import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import '../shared/styles.css';
import { call, isFailure } from '../shared/api';
import { ReachMap, LEGEND } from '../shared/ReachMap';

const WHO: Record<string, string> = { I0: 'any engineer', I1: 'a different person from the author', I2: 'from outside the author\'s team', I3: 'from outside the author\'s department' };

type Impact = 'REVERIFY' | 'REVIEW' | 'NOT_AFFECTED';
interface Node { id: string; kind: string; key?: string; title?: string; asil?: string; visibility: 'SEEN' | 'HIDDEN_FROM_YOU' | 'NOT_YET_IN_GRAPH' | 'SCOPE_GAP'; hop: number }
interface Item { nodeId: string; impact: Impact; reason: string }
interface Req { key: string; status: 'OPEN' | 'APPROVED'; createdAt: string; pageIds: string[] }
interface Grant { request: string; approver: string; approverName?: string; at: string; nodeIds: string[] }
interface Trace {
  analysis: { changeKey: string; nodes: Node[]; edges: Array<{ from: string; to: string }>; items: Item[]; asilMax: string; independenceRequired: string; eligibleSigners: string[]; snapshotHash: string; tracedAt: string; coverage: { complete: boolean; seen: number; hiddenFromYou: number; scopeGaps: string[]; notYetInGraph: number } };
  state: 'UNSIGNED' | 'SIGNED' | 'STALE'; signature: { signedBy: string; signedAt: string; statement: string; snapshotHash: string; accessGrants?: Grant[] } | null;
  notes: string[]; words: { coverage: string; hidden: string }; banner: string | null; refusal: Record<string, string>;
  requests: Req[]; grants: Grant[];
}
interface Person { accountId: string; displayName: string }
type SignResult = { ok: true } | { ok: false; reasons: string[]; detail?: string };
const LABEL: Record<Impact, string> = { REVERIFY: 'Re-verify', REVIEW: 'Review', NOT_AFFECTED: 'Not affected' };
const day = (iso: string) => iso.slice(0, 10);

function App() {
  const [key, setKey] = useState<string>();
  const [t, setT] = useState<Trace>();
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, Item>>({});
  const [refused, setRefused] = useState<string[]>([]);
  const [info, setInfo] = useState<string>();
  const [people, setPeople] = useState<{ people: Person[]; note: string }>();
  const [picked, setPicked] = useState<string[]>([]);
  const decRef = useRef(decisions); decRef.current = decisions;

  const load = useCallback(async (k: string, quiet = false) => {
    if (!quiet) { setBusy(true); setErr(undefined); setRefused([]); }
    const r = await call<Trace>('trace', { key: k });
    if (isFailure(r)) { if (!quiet) setErr(r.message); }
    else {
      setT(r);
      // Keep what the person has typed, add rows that are new.
      setDecisions(prev => Object.fromEntries(r.analysis.items.map(i => [i.nodeId, quiet && prev[i.nodeId]?.reason ? prev[i.nodeId]! : i])));
    }
    if (!quiet) setBusy(false);
  }, []);
  useEffect(() => { view.theme?.enable?.(); view.getContext().then((c: any) => { const k = c?.extension?.issue?.key; if (k) { setKey(k); void load(k); } else setErr('Open this panel on a work item.'); }); }, [load]);

  // While a request is open and something is still held, look again every few seconds so a grant shows up without a click.
  const waiting = !!t && t.analysis.coverage.hiddenFromYou > 0 && t.requests.some(r => r.status === 'OPEN');
  useEffect(() => { if (!waiting || !key) return; const id = setInterval(() => void load(key, true), 6000); return () => clearInterval(id); }, [waiting, key, load]);

  const undecided = useMemo(() => t ? t.analysis.items.filter(i => { const d = decisions[i.nodeId]; return !d || !d.reason.trim(); }).length : 0, [t, decisions]);
  const sign = async () => {
    if (!t || !key) return; setBusy(true); setRefused([]);
    const r = await call<SignResult>('sign', { key, expectedHash: t.analysis.snapshotHash, decisions });
    if (isFailure(r)) setErr(r.message);
    else if (!r.ok) setRefused(r.reasons); else await load(key);
    setBusy(false);
  };
  const askAccess = async () => {
    if (!key) return; setBusy(true); setInfo(undefined);
    const r = await call<{ key: string; existing?: boolean }>('access.request', { key });
    if (isFailure(r)) setInfo(r.message); else { setInfo(undefined); await load(key, true); }
    setBusy(false);
  };
  const openCosign = async () => { if (!key) return; setBusy(true); const r = await call<{ people: Person[]; note: string }>('access.cosign.list', { key }); if (isFailure(r)) setInfo(r.message); else { setPeople(r); setPicked([]); } setBusy(false); };
  const askCosign = async () => {
    if (!key) return; setBusy(true);
    const r = await call<{ ok: boolean; asked: string[] }>('access.cosign.ask', { key, accountIds: picked });
    setInfo(isFailure(r) ? r.message : r.ok ? `Asked ${r.asked.join(', ')} on the work item.` : 'The comment could not be posted.'); setPeople(undefined); setBusy(false);
  };

  if (err) return <div className="wrap"><div className="notice err" role="alert">{err}</div>{key && <button onClick={() => load(key)}>Trace again</button>}</div>;
  if (!t) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ width: '60%' }} /><div className="skeleton" /><div className="skeleton" style={{ width: '80%' }} /><p className="muted">Tracing what this change reaches.</p></div>;
  const a = t.analysis;
  const counted = a.nodes.filter(n => n.kind !== 'change' && n.kind !== 'component' && n.kind !== 'person' && n.kind !== 'team');
  const cv = a.coverage; const total = cv.seen + cv.hiddenFromYou + cv.notYetInGraph; const seen = cv.seen; const held = cv.hiddenFromYou;
  const rows = counted.filter(n => n.kind !== 'decision');
  const decided = counted.filter(n => n.kind === 'decision');
  const grantFor = (id: string) => t.grants.find(g => g.nodeIds.includes(id));
  const canSign = t.state !== 'SIGNED' && a.coverage.complete && undecided === 0 && !busy;
  const openReq = t.requests.find(r => r.status === 'OPEN');
  return (
    <div className="wrap">
      <div className="head"><h2>Impact analysis <span className="mono muted">{a.changeKey}</span></h2>
        <span className={`pill ${t.state === 'SIGNED' ? 'signed' : 'hold'}`}>{t.state === 'SIGNED' ? 'Signed' : t.state === 'STALE' ? 'Stale' : 'Not signed'}</span></div>
      {t.banner && <div className="notice" role="status">{t.banner}</div>}

      <section className="card" aria-label="Coverage">
        <div className="meter">
          <div className="big" aria-live="polite">{seen}<small>of {total} you can see</small></div>
          <div className="bar" role="img" aria-label={`${seen} seen, ${held} held`}><i className="s" style={{ width: `${total ? (seen / total) * 100 : 100}%` }} /><i className="h" style={{ width: `${total ? (held / total) * 100 : 0}%` }} /></div>
          <p className="say">{t.words.coverage}</p>
        </div>
      </section>

      <div className="grid2">
        <div>
          <ReachMap nodes={a.nodes} edges={a.edges} changeKey={a.changeKey} />
          <div className="legend" aria-hidden="true">
            {LEGEND.map(([k, label]) => <span key={k}><i className="dot" style={{ background: ({ requirement: '#2F6FED', verification: '#1F9D63', code: '#6B7280', page: '#0E9AA7', decision: '#8B5CF6' } as Record<string, string>)[k] }} />{label}</span>)}
            <span><i className="dot hollow" />Held by someone else</span>
          </div>
        </div>
        <div>
          <p className="muted">Highest safety level ASIL {a.asilMax}{a.asilMax === 'D' ? ', the strictest' : ''}. The signer must be {WHO[a.independenceRequired] ?? 'independent'} ({a.independenceRequired}): {a.eligibleSigners.length} eligible {a.eligibleSigners.length === 1 ? 'person' : 'people'}.</p>
          {t.state === 'STALE' && <div className="notice" role="status">{t.refusal.STALE}</div>}
          {a.coverage.hiddenFromYou > 0 && t.state !== 'SIGNED' && (
            <div className="ask" role="region" aria-label="Held items">
              <h3>{t.words.hidden || `${a.coverage.hiddenFromYou} connected items are held by someone else.`}</h3>
              <p className="muted">Held by someone else. You cannot sign until you have seen it.</p>
              {openReq && <p><span className="pill hold">Waiting</span> You asked on {day(openReq.createdAt)}: <span className="mono">{openReq.key}</span>. This page refreshes when it is approved.</p>}
              <div className="row">
                {!openReq && <button className="primary" disabled={busy} onClick={askAccess}>Ask for access</button>}
                {!people && <button disabled={busy} onClick={openCosign}>Ask someone who can see it to co-sign</button>}
              </div>
              {people && (<div>
                {people.people.length === 0 ? <p className="muted">{people.note}</p> : <>
                  <ul className="people">{people.people.map(p => <li key={p.accountId}><label><input type="checkbox" checked={picked.includes(p.accountId)} onChange={e => setPicked(e.target.checked ? [...picked, p.accountId] : picked.filter(x => x !== p.accountId))} /> {p.displayName}</label></li>)}</ul>
                  <button className="primary" disabled={busy || picked.length === 0} onClick={askCosign}>Mention them on the work item</button></>}
              </div>)}
              {info && <p role="status">{info}</p>}
            </div>)}
          {t.state === 'SIGNED' && t.signature && (<div className="sigcard" role="status">
            <div className="stamp">Signed <span className="mono">{t.signature.snapshotHash.slice(0, 12)}</span></div>
            <p>By <b>{t.signature.signedBy}</b> on {day(t.signature.signedAt)}. {t.signature.statement}</p>
            {t.signature.accessGrants?.length ? <p className="muted">Cites {t.signature.accessGrants.length} access {t.signature.accessGrants.length === 1 ? 'grant' : 'grants'}: {t.signature.accessGrants.map(g => g.request).join(', ')}. Sealed to this analysis.</p> : null}
            <p className="muted">Snapshot <span className="mono">{t.signature.snapshotHash.slice(0, 32)}</span></p>
          </div>)}
          {a.coverage.hiddenFromYou === 0 && t.grants.length > 0 && t.state !== 'SIGNED' && <div className="notice ok" role="status">Access granted by {t.grants[t.grants.length - 1]!.approverName ?? 'the item owner'}, {day(t.grants[t.grants.length - 1]!.at)}. You can now see all {total}.</div>}
        </div>
      </div>

      {decided.length > 0 && (<section className="card" aria-label="Decided before">
        <h3>Decided before</h3>
        <ul className="people">{decided.map(n => <li key={n.id}><span className="mono">{n.key}</span> {n.title}</li>)}</ul>
        <p className="muted">Earlier signed analyses that touch the same component, kept in the Parc Fermé ledger and written to Teamwork Graph when the connector is on.</p>
      </section>)}

      <table>
        <thead><tr><th>Item</th><th>Kind</th><th>View</th><th>State</th><th>Reason</th></tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={5} className="muted">Nothing is connected to this change yet.</td></tr>}
          {rows.map(n => {
            const d = decisions[n.id]; const hidden = n.visibility === 'HIDDEN_FROM_YOU' || n.visibility === 'SCOPE_GAP'; const g = grantFor(n.id);
            return (
              <tr key={n.id} className={hidden ? 'hiddenRow' : undefined}>
                <td>{hidden ? 'Held by someone else' : <><span className="mono">{n.key ?? ''}</span> {n.title}</>}{!hidden && n.asil && n.asil !== 'QM' && <> <span className="pill plain">ASIL {n.asil}</span></>}</td>
                <td>{n.kind}</td>
                <td>{n.visibility === 'SEEN' ? <>Seen{g && <div className="seenAt">Access granted by {g.approverName ?? 'the owner'}, {day(g.at)}</div>}</> : n.visibility === 'HIDDEN_FROM_YOU' ? 'Hidden from you' : n.visibility === 'NOT_YET_IN_GRAPH' ? 'Not in graph yet' : 'Scope gap'}</td>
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
      {t.state === 'SIGNED' && t.signature ? null : (<>
        {a.coverage.hiddenFromYou > 0 && <div className="notice" role="status">{t.refusal.COVERAGE_INCOMPLETE}</div>}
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
