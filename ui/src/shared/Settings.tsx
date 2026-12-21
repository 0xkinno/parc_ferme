import { useEffect, useState } from 'react';
import { call, isFailure } from './api';

interface Check { name: string; ok: boolean; detail: string; why: string; manual?: boolean }
interface Policy { asilToIndependence: Record<string, string>; hopLimit: number; nodeLimit: number; reverifyAsil: string[]; reverifyMaxHops: number; componentTags: Record<string, string[]>; teamToDepartment: Record<string, string> }

export function Settings() {
  const [checks, setChecks] = useState<Check[]>(); const [policy, setPolicy] = useState<Policy>(); const [msg, setMsg] = useState<{ ok: boolean; text: string }>(); const [busy, setBusy] = useState('');
  const refresh = () => { call<{ checks: Check[] }>('setup.check').then(r => isFailure(r) ? setMsg({ ok: false, text: r.message }) : setChecks(r.checks)); };
  useEffect(() => { refresh(); call<Policy>('policy.get').then(r => { if (!isFailure(r)) setPolicy(r); }); }, []);
  const run = async (name: 'demo.load' | 'demo.reset', label: string) => {
    setBusy(name); setMsg(undefined);
    const r = await call<unknown>(name, name === 'demo.load' ? { project: 'PFD' } : {});
    if (isFailure(r)) { setMsg({ ok: false, text: r.message }); setBusy(''); return; }
    if (name === 'demo.load') {
      for (let i = 0; i < 400; i++) {
        await new Promise(res => setTimeout(res, 3000));
        const pr = await call<{ step: string; done: number; total: number; finishedAt?: string; ok?: boolean; notes: string[] } | null>('demo.progress');
        if (isFailure(pr) || !pr) continue;
        setMsg({ ok: true, text: `${pr.step} (${pr.done} of ${pr.total})` });
        if (pr.finishedAt) { setMsg(pr.ok === false ? { ok: false, text: pr.notes.join(' ') || 'The load failed.' } : { ok: true, text: `${label} finished.` }); break; }
      }
    } else setMsg({ ok: true, text: `${label} finished.` });
    setBusy(''); refresh();
  };
  const save = async () => { if (!policy) return; setBusy('policy'); const r = await call('policy.set', { policy }); setMsg(isFailure(r) ? { ok: false, text: r.message } : { ok: true, text: 'Policy saved.' }); setBusy(''); };
  return (
    <div>
      <h2>Setup and settings</h2>
      {msg && <div className={`notice ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</div>}
      <h2>Setup checklist</h2>
      <p className="muted">Ticks itself when the app sees the step done. Two steps cannot be seen from here, so they stay open until you have done them.</p>
      {!checks ? <div className="skeleton" aria-busy="true" /> : <ul className="steps">
        {checks.map(c => <li key={c.name}><span className={`tick ${c.ok ? 'on' : ''}`} aria-hidden="true">{c.ok ? '\u2713' : ''}</span>
          <div><strong>{c.name}</strong> <span className="sr">{c.ok ? 'done' : c.manual ? 'do this yourself' : 'needs attention'}</span><div className="muted">{c.why}</div>{!c.ok && <div>{c.detail}</div>}</div></li>)}
      </ul>}
      <p><button disabled={!!busy} onClick={refresh}>Check again</button></p>
      <hr className="rule" />
      <h2>Independence policy</h2>
      {!policy ? <div className="skeleton" /> : <>
        <table><thead><tr><th>ASIL</th><th>Independence required</th></tr></thead><tbody>
          {Object.entries(policy.asilToIndependence).map(([k, v]) => <tr key={k}><td>{k}</td><td><select aria-label={`Independence for ASIL ${k}`} value={v} onChange={e => setPolicy({ ...policy, asilToIndependence: { ...policy.asilToIndependence, [k]: e.target.value } })}>{['I0', 'I1', 'I2', 'I3'].map(i => <option key={i}>{i}</option>)}</select></td></tr>)}
        </tbody></table>
        <p><label>Hop limit <input type="number" min={1} max={6} value={policy.hopLimit} onChange={e => setPolicy({ ...policy, hopLimit: Math.min(6, Math.max(1, Number(e.target.value) || 1)) })} /></label></p>
        <button className="primary" disabled={busy === 'policy'} onClick={save}>Save policy</button>
      </>}
      <hr className="rule" />
      <h2>Demo data</h2>
      <p className="muted">Loads real, public commit history into a demo project so a full trace can be shown. Reset removes only what the loader created.</p>
      <button className="primary" disabled={!!busy} onClick={() => run('demo.load', 'Demo load')}>{busy === 'demo.load' ? 'Loading' : 'Load demo project'}</button>{' '}
      <button disabled={!!busy} onClick={() => run('demo.reset', 'Reset')}>{busy === 'demo.reset' ? 'Resetting' : 'Reset demo data'}</button>
    </div>);
}
