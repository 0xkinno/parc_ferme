import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import '../shared/styles.css';
import { call, isFailure } from '../shared/api';
import { Settings } from '../shared/Settings';

interface Row { key: string; summary: string; state: 'SIGNED' | 'UNSIGNED' | 'STALE'; components: string[]; signedBy?: string; signedAt?: string }
interface Version { name: string; unsigned: number; changes: Row[]; effect: unknown }
interface View { versions: Version[]; total: number; hero?: string }
interface Req { key: string; changeKey: string; requesterName?: string; pageIds: string[]; status: 'OPEN' | 'APPROVED'; createdAt: string; approvedAt?: string }
const WORD = { SIGNED: 'Signed', UNSIGNED: 'Not signed', STALE: 'Stale' } as const;
type Tab = 'release' | 'requests' | 'setup';

function download(name: string, text: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

function Requests() {
  const [data, setData] = useState<{ requests: Req[]; canApprove: boolean }>(); const [err, setErr] = useState<string>(); const [busy, setBusy] = useState('');
  const load = useCallback(() => { call<{ requests: Req[]; canApprove: boolean }>('requests.list').then(r => isFailure(r) ? setErr(r.message) : setData(r)); }, []);
  useEffect(load, [load]);
  const approve = async (k: string) => { setBusy(k); setErr(undefined); const r = await call<unknown>('requests.approve', { key: k }); if (isFailure(r)) setErr(r.message); setBusy(''); load(); };
  if (!data) return <div className="skeleton" aria-busy="true" />;
  return (<div>
    <p className="sentence">{data.requests.length === 0 ? 'No one has asked for access yet. When a signer cannot open an item a change reaches, their request appears here.' : 'Approving opens the held items to that signer only, and records who approved and when. The signature later cites the grant.'}</p>
    {err && <div className="notice err" role="alert">{err}</div>}
    {data.requests.length > 0 && <table><thead><tr><th>Request</th><th>Change</th><th>Asked by</th><th>Items</th><th>State</th><th /></tr></thead><tbody>
      {data.requests.map(r => <tr key={r.key}><td className="mono">{r.key}</td><td className="mono">{r.changeKey}</td><td>{r.requesterName ?? 'A signer'}</td><td>{r.pageIds.length}</td>
        <td><span className={`pill ${r.status === 'APPROVED' ? 'signed' : 'hold'}`}>{r.status === 'APPROVED' ? `Approved ${r.approvedAt?.slice(0, 10) ?? ''}` : 'Open'}</span></td>
        <td>{r.status === 'OPEN' && <button className="primary" disabled={!data.canApprove || busy === r.key} onClick={() => approve(r.key)} title={data.canApprove ? '' : 'Only a site admin can approve in this demo'}>{busy === r.key ? 'Approving' : 'Approve as safety lead'}</button>}</td></tr>)}
    </tbody></table>}
    {!data.canApprove && data.requests.some(r => r.status === 'OPEN') && <p className="muted">In this demo a site admin approves, acting as the vehicle maker's safety lead.</p>}
  </div>);
}

function Release() {
  const [v, setV] = useState<View>(); const [err, setErr] = useState<string>(); const [busy, setBusy] = useState(''); const [hero, setHero] = useState<string>();
  const refresh = useCallback(() => { call<View>('release').then(r => isFailure(r) ? setErr(r.message) : setV(r)); }, []);
  useEffect(refresh, [refresh]);
  const loaded = (key?: string) => { setHero(key); refresh(); };
  const bundle = async (name: string) => { setBusy(name); const r = await call<unknown>('bundle', { version: name }); if (isFailure(r)) setErr(r.message); else download(`parc-ferme-${name}.json`, JSON.stringify(r, null, 2)); setBusy(''); };
  if (err) return <div className="notice err" role="alert">{err}</div>;
  if (!v) return <div aria-busy="true"><div className="skeleton" style={{ width: '50%' }} /><div className="skeleton" /></div>;
  if (v.total === 0) return (<div className="empty"><h2>Nothing in parc fermé yet</h2><p>Load the safety case: real changes from a public driver-assistance codebase, about a minute. Nothing outside the new project is touched.</p><LoadButton onDone={loaded} /></div>);
  return (<div>
    {(hero ?? v.hero) && <p className="muted" role="status">{hero ? 'Loaded. ' : ''}Start with <span className="mono">{hero ?? v.hero}</span>: open it in the project and use the Parc Fermé panel.</p>}
    <p className="sentence">{`${v.total} tracked ${v.total === 1 ? 'change' : 'changes'}. A version leaves parc fermé when every change in it is signed and current.`}</p>
    {v.versions.map(ver => (
      <section className="card" key={ver.name} aria-label={`Version ${ver.name}`}>
        <h2>{ver.name} <span className={`pill ${ver.unsigned === 0 ? 'signed' : 'hold'}`}>{ver.unsigned === 0 ? 'Clear to release' : `${ver.unsigned} held`}</span></h2>
        <table><thead><tr><th>Change</th><th>State</th><th>Signed by</th><th>Components</th></tr></thead><tbody>
          {ver.changes.map(c => <tr key={c.key}><td><span className="mono">{c.key}</span> {c.summary}</td><td><span className={`pill ${c.state === 'SIGNED' ? 'signed' : 'hold'}`}>{WORD[c.state]}</span></td><td className="mono">{c.signedBy ?? ''}</td><td>{c.components.join(', ')}</td></tr>)}
        </tbody></table>
        <p><button disabled={busy === ver.name} onClick={() => bundle(ver.name)}>{busy === ver.name ? 'Preparing' : 'Download evidence bundle'}</button></p>
      </section>))}
  </div>);
}

function LoadButton({ onDone }: { onDone?: (heroKey?: string) => void }) {
  const [msg, setMsg] = useState<string>(); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); const r = await call<unknown>('demo.load', { project: 'PFD' });
    if (isFailure(r)) { setMsg(r.message); setBusy(false); return; }
    for (let i = 0; i < 400; i++) {
      await new Promise(res => setTimeout(res, 3000));
      const pr = await call<{ step: string; done: number; total: number; finishedAt?: string; ok?: boolean; notes: string[]; heroKey?: string } | null>('demo.progress');
      if (isFailure(pr) || !pr) continue;
      setMsg(`${pr.step} (${pr.done} of ${pr.total})`);
      if (pr.finishedAt) { setMsg(pr.ok === false ? pr.notes.join(' ') || 'The load failed.' : `Loaded. Open ${pr.heroKey ?? 'the first change'} from the project, then use the Parc Fermé panel.`); if (pr.ok !== false) onDone?.(pr.heroKey); break; }
    }
    setBusy(false);
  };
  return (<div><button className="primary" disabled={busy} onClick={go}>{busy ? 'Loading' : 'Load the safety case'}</button>{msg && <p role="status" className="muted">{msg}</p>}</div>);
}

function App() {
  const [tab, setTab] = useState<Tab>('release');
  useEffect(() => { view.theme?.enable?.(); }, []);
  const tabs: Array<[Tab, string]> = [['release', 'Release'], ['requests', 'Requests'], ['setup', 'Setup']];
  return (
    <div className="wrap">
      <h1>Release room</h1>
      <div className="tabs" role="tablist" aria-label="Release room">
        {tabs.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>)}
      </div>
      {tab === 'release' && <Release />}
      {tab === 'requests' && <Requests />}
      {tab === 'setup' && <Settings />}
    </div>);
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
