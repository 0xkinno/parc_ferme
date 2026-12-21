import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/styles.css';
import { call, isFailure } from '../shared/api';
import { Settings } from '../shared/Settings';

interface Row { key: string; summary: string; state: 'SIGNED' | 'UNSIGNED' | 'STALE'; components: string[]; signedBy?: string; signedAt?: string }
interface Version { name: string; unsigned: number; changes: Row[]; effect: unknown }
interface View { versions: Version[]; total: number }
const WORD = { SIGNED: 'Signed', UNSIGNED: 'Not signed', STALE: 'Stale' } as const;

function download(name: string, text: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
function App() {
  const [v, setV] = useState<View>(); const [err, setErr] = useState<string>(); const [busy, setBusy] = useState('');
  useEffect(() => { call<View>('release').then(r => isFailure(r) ? setErr(r.message) : setV(r)); }, []);
  const bundle = async (name: string) => { setBusy(name); const r = await call<unknown>('bundle', { version: name }); if (isFailure(r)) setErr(r.message); else download(`parc-ferme-${name}.json`, JSON.stringify(r, null, 2)); setBusy(''); };
  if (err) return <div className="wrap"><div className="notice err" role="alert">{err}</div></div>;
  if (!v) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ width: '50%' }} /><div className="skeleton" /></div>;
  return (
    <div className="wrap">
      <h1>Release room</h1>
      <p className="sentence">{v.total === 0 ? 'No changes are tracked yet. Load the demo project in settings, or label a change pf-kind-change.' : `${v.total} tracked ${v.total === 1 ? 'change' : 'changes'}. A version leaves parc fermé when every change in it is signed and current.`}</p>
      {v.versions.map(ver => (
        <section className="card" key={ver.name} aria-label={`Version ${ver.name}`}>
          <h2>{ver.name} <span className={`pill ${ver.unsigned === 0 ? 'signed' : 'hold'}`}>{ver.unsigned === 0 ? 'Clear to release' : `${ver.unsigned} held`}</span></h2>
          <table><thead><tr><th>Change</th><th>State</th><th>Signed by</th><th>Components</th></tr></thead><tbody>
            {ver.changes.map(c => <tr key={c.key}><td><span className="mono">{c.key}</span> {c.summary}</td><td><span className={`pill ${c.state === 'SIGNED' ? 'signed' : 'hold'}`}>{WORD[c.state]}</span></td><td className="mono">{c.signedBy ?? ''}</td><td>{c.components.join(', ')}</td></tr>)}
          </tbody></table>
          <p><button disabled={busy === ver.name} onClick={() => bundle(ver.name)}>{busy === ver.name ? 'Preparing' : 'Download evidence bundle'}</button></p>
        </section>))}
      <hr className="rule" />
      <Settings />
    </div>);
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
