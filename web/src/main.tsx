import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { motion, useReducedMotion } from 'framer-motion';
import { mergeCoverage, snapshotHash, buildTrace, DEFAULT_POLICY, type TraceNode, type TraceEdge, type NodeKind } from '@parc-ferme/engine';
import '@fontsource/instrument-serif';
import '@fontsource/geist/400.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist-mono/400.css';
import './site.css';
import facts from '../../docs/FACTS.json';
import recorded from './recorded.json';

const REPO = 'https://github.com/0xkinno/parc_ferme';
const HIDDEN_ID = 'page/3178501';
const INSTALL = 'https://developer.atlassian.com/console/install/917c9727-4e5e-4668-81e5-e76a0d993952?signature=AYABeCTPuVZR8JPmdMx08o0OzuUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIznCy6FzCARJXm6p1Wjran%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ%2BBJaUo6BeH8FMxlbADFABBwpKTrHyJKIDF6wpDanIvaDq7URyrffwdR8MKf81ggoN%2F8jlUNCbw2rK3sH7Mz9FPLg%3D&product=jira&product=confluence';
const INSTALL_READY = !INSTALL.startsWith('__');
type Who = 'owner' | 'second';
type Rec = { changeKey: string; recordedAt: string; nodes: Array<{ id: string; kind: NodeKind; key?: string; title?: string; asil?: TraceNode['asil']; hop: number }>; edges: Array<{ from: string; to: string; rel: string }> };
const rec = recorded as unknown as Rec;

/** The same engine the Forge app runs, on the recorded reach of a real change. */
function useReplay(who: Who, granted: boolean) {
  const out = useMemo(() => {
    const visible = (id: string) => who === 'owner' || granted || id !== HIDDEN_ID;
    const changeId = rec.nodes.find(n => n.key === rec.changeKey)!.id;
    const raw: TraceNode[] = rec.nodes.filter(n => visible(n.id)).map(n => ({ ...n, via: 'jira', visibility: 'SEEN' }));
    const ids = new Set(raw.map(n => n.id));
    const rawEdges: TraceEdge[] = rec.edges.filter(e => ids.has(e.from) && ids.has(e.to)).map(e => ({ ...e, via: 'jira' }));
    // Same steps as the app: trace the signer's view, reconcile with the app's reach, trace the result.
    const signer = buildTrace(changeId, { nodes: raw, edges: rawEdges }, DEFAULT_POLICY);
    const appReach = rec.nodes.filter(n => n.kind !== 'component').map(n => ({ id: n.id, kind: n.kind, key: n.key, title: n.title, asil: n.asil, hop: n.hop }));
    const appEdges: TraceEdge[] = rec.edges.map(e => ({ ...e, via: 'jira' }));
    const merged = mergeCoverage({ signerNodes: signer.nodes, signerEdges: signer.edges, appReach, appEdges, signerCanOpen: visible, kindsWithZeroFromGraph: new Set() });
    const traced = buildTrace(changeId, { nodes: merged.nodes, edges: merged.edges }, DEFAULT_POLICY);
    return { nodes: traced.nodes, edges: traced.edges, coverage: merged.coverage };
  }, [who, granted]);
  const [hash, setHash] = useState('');
  useEffect(() => { let on = true; snapshotHash({ changeKey: rec.changeKey, nodes: out.nodes, edges: out.edges, items: [], coverage: out.coverage }).then(h => on && setHash(h)); return () => { on = false; }; }, [out]);
  return { ...out, hash };
}

function Replay() {
  const [who, setWho] = useState<Who>('second');
  const [signed, setSigned] = useState(false);
  const [stage, setStage] = useState<'none' | 'asked' | 'granted'>('none');
  const r = useReplay(who, stage === 'granted');
  const counted = r.nodes.filter(n => n.kind !== 'change');
  const total = counted.length;
  const c = r.coverage;
  const reduce = useReducedMotion();
  useEffect(() => { setSigned(false); setStage('none'); }, [who]);
  return (
    <section className="card" id="try" aria-labelledby="try-h">
      <h2 id="try-h">Try it here</h2>
      <p className="note">Recorded run on {rec.recordedAt.slice(0, 10)}, real data. The engine below is the one the Jira app runs, bundled for the browser.</p>
      <div className="tabs" role="tablist" aria-label="Signer">
        <button role="tab" aria-selected={who === 'owner'} onClick={() => setWho('owner')}>Owner</button>
        <button role="tab" aria-selected={who === 'second'} onClick={() => setWho('second')}>Second member</button>
      </div>
      <p className="big" aria-live="polite">You can see {c.seen} of {total} connected items.</p>
      <ul className="dots" aria-label="Connected items">
        {counted.map(n => <motion.li key={n.id} layout={!reduce} title={n.visibility === 'SEEN' ? `${n.kind}: ${n.key ?? n.title ?? ''}` : `${n.kind}, hidden from you`} className={n.visibility === 'SEEN' ? 'seen' : 'hid'} />)}
      </ul>
      {c.complete ? <p className="ok">{stage === 'granted' ? 'Access granted by the vehicle maker\u2019s safety lead. All connected items are visible, and the grant is recorded.' : 'Everything is visible. The signer can decide each item and sign.'}</p>
        : <p className="warn">{c.hiddenFromYou} connected item is held by someone else ({Object.entries(c.hiddenByKind).map(([k, v]) => `${v} ${k}`).join(', ')}). This analysis cannot be signed yet.</p>}
      {!c.complete && stage === 'none' && <button className="ask" onClick={() => setStage('asked')}>Ask for access</button>}
      {!c.complete && stage === 'asked' && <p className="note" role="status">Request filed as a Jira work item: 1 Confluence page, no title shown. Waiting for the safety lead. <button className="ask" onClick={() => setStage('granted')}>Approve as safety lead</button></p>}
      <button className="sign" disabled={!c.complete || signed} onClick={() => setSigned(true)}>{signed ? 'Signed' : 'Sign this impact analysis'}</button>
      {signed && <p className="ok" role="status">Signed against snapshot <code>{r.hash.slice(0, 16)}</code>. Any change to what the signer saw changes this value.</p>}
      <p className="mono">snapshot hash {r.hash ? r.hash.slice(0, 32) : '...'} (SHA-256 of the canonical trace, computed in this browser)</p>
    </section>
  );
}

const Bar = ({ label, v, max, tone }: { label: string; v: number; max: number; tone: string }) => (
  <div className="bar"><span>{label}</span><div><i style={{ width: `${(v / max) * 100}%` }} className={tone} /></div><b>{v}</b></div>
);

const Reveal = ({ children }: { children: React.ReactNode }) => {
  const reduce = useReducedMotion();
  return <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>{children}</motion.div>;
};

function Glow({ title, text }: { title: string; text: string }) {
  return (
    <div className="glow" onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--x', `${e.clientX - r.left}px`); e.currentTarget.style.setProperty('--y', `${e.clientY - r.top}px`); }}>
      <h3>{title}</h3><p>{text}</p>
    </div>
  );
}

const Hero = () => (
  <svg className="heroart" viewBox="0 0 800 300" aria-hidden="true" focusable="false">
    <defs><radialGradient id="m" cx="50%" cy="50%" r="60%"><stop offset="40%" stopColor="#fff" stopOpacity="0" /><stop offset="100%" stopColor="#fff" stopOpacity="1" /></radialGradient>
      <mask id="mk"><rect width="800" height="300" fill="url(#m)" /></mask></defs>
    <g mask="url(#mk)" stroke="#1868DB" fill="none" strokeWidth="1">
      {rec.nodes.slice(0, 36).map((n, i) => { const a = (i / 36) * Math.PI * 2; const x = 400 + Math.cos(a) * (180 + (i % 5) * 28), y = 150 + Math.sin(a) * (70 + (i % 4) * 22); return <g key={n.id}><line x1="400" y1="150" x2={x} y2={y} opacity=".35" /><circle cx={x} cy={y} r="4" fill={n.id === HIDDEN_ID ? '#fff' : '#1868DB'} strokeDasharray={n.id === HIDDEN_ID ? '2 2' : undefined} /></g>; })}
      <circle cx="400" cy="150" r="8" fill="#0B1830" />
    </g>
  </svg>
);

const App = () => {
  const o = facts.opendbc;
  return (
    <>
      <header className="top">
        <span className="mark">Parc Fermé</span>
        <nav aria-label="Main"><a href="#how">How it works</a><a href="#proof">Proof</a><a href="#judges">For judges</a></nav>
        <span className="caps">{INSTALL_READY ? <a className="cap primary" href={INSTALL}>Install in Jira</a> : <a className="cap primary" href="#judges">Install in Jira</a>}</span>
      </header>
      <main>
        <section className="hero">
          <Hero />
          <p className="eyebrow">Jira and Confluence, ISO 26262</p>
          <h1>Every change to a car's software, traced before anyone signs.</h1>
          <p className="recalls">In 2025, a Volvo update meant to fix a camera broke the brakes on 11,469 cars, and an over-the-air update left more than 24,000 Jeep Wrangler 4xe without drive power. <a href="https://www.nhtsa.gov/press-releases/volvo-recall-urgent-brake-failure-warning-select-vehicles">NHTSA 25V-392</a> · <a href="https://www.wardsauto.com/news/fca-recalls-24k-jeep-wrangler-4xe-failed-software-update-nhtsa/805016">25V-710</a></p>
          <p className="lede">Parc Fermé gives automotive safety engineers the context to ship with confidence: it shows a signer every item a change reaches, says which ones they cannot see, and refuses the signature until that is settled.</p>
          <p className="caps">{INSTALL_READY ? <a className="cap primary" href={INSTALL}>Install in Jira</a> : <a className="cap primary" href="#judges">Install in Jira</a>} <a className="cap" href="#try">Try it in the browser</a></p>
        </section>
        <Reveal><section id="moment">
          <h2>The moment</h2>
          <p>A supplier's functional safety manager has an over-the-air release next week and a change request that touches the steering controller. Her tool lists the linked requirements, tests, code and pages she is allowed to open. It does not say how many it left out.</p>
          <div className="nums">
            <div><b>119</b><span>software recall campaigns in 2025, 8.19 million vehicles</span><a href="https://digitaldealer.com/news/recalls-were-up-in-2025-but-so-were-completed-repairs-state-of-recalls-report/170858/">Digital Dealer, citing Recall Masters</a></div>
            <div><b>6th</b><span>year in a row of record software recalls, as reported</span><a href="https://autotechinsight.spglobal.com/news/5285284/automotive-software-recalls-approach-record-for-6th-straight-year-report">S&amp;P Global Mobility</a></div>
          </div>
        </section></Reveal>
        <Reveal><section id="how">
          <h2>How it works</h2>
          <div className="trio">
            <Glow title="Assign" text="Give the change to the Scrutineer agent like a colleague. It drafts and routes. It never signs." />
            <Glow title="Trace" text="Every connected requirement, test, commit and page, marked SEEN or HIDDEN FROM YOU for this signer." />
            <Glow title="Sign" text="The gate holds the Jira transition until a person who can see everything signs, and until nothing has changed since." />
          </div>
          <p>Agents decide what to do. Deterministic code decides what is true: the trace, the coverage verdicts, the independence rule and the hashes.</p>
        </section></Reveal>
        <Reveal><Replay /></Reveal>
        <Reveal><section id="proof">
          <h2>Proof</h2>
          <p>{o.commitsInRange.toLocaleString('en-US')} commits of an open-source driving stack, pre-registered before the run. Test files the authors re-verified, found (percent):</p>
          <Bar label="Path filter" v={o.fileRecallPathFilterPct} max={100} tone="a" />
          <Bar label="Parc Fermé trace" v={o.fileRecallTracePct} max={100} tone="b" />
          <p>Files named per commit:</p>
          <Bar label="Path filter" v={o.filesPerCommitPathFilter} max={25} tone="a" />
          <Bar label="Parc Fermé trace" v={o.filesPerCommitTrace} max={25} tone="b" />
          <p>The trace names half as many files for slightly lower recall. As a commit-level alarm it is weaker ({o.commitPrecisionTracePct}% against {o.commitPrecisionPathFilterPct}%), and the report says so. {facts.tests.total} tests pass.</p>
          <a href={`${REPO}/blob/main/docs/PROOF.md`}>Read the proof</a>
        </section></Reveal>
        <Reveal><section>
          <h2>Built on Atlassian</h2>
          <ul className="prim">
            <li><b>Teamwork Graph.</b> Persisted queries read the trace as the signer; a connector writes signed decisions back. <a href={`${REPO}/blob/main/core/src/queries.ts`}>queries</a></li>
            <li><b>Forge remote agent.</b> Scrutineer is assignable in Jira over A2A. <a href={`${REPO}/blob/main/web/api/a2a.ts`}>a2a</a></li>
            <li><b>Rovo.</b> Steward, actions and a skill share one engine. <a href={`${REPO}/blob/main/app/manifest.yml`}>manifest</a></li>
            <li><b>MCP.</b> The same tools for outside coding agents. <a href={`${REPO}/blob/main/skills/parc-ferme/SKILL.md`}>skill</a></li>
            <li><b>Forge.</b> Panel, release room, workflow gate and ledger. <a href={`${REPO}/blob/main/app/src/service/gate.ts`}>gate</a></li>
          </ul>
        </section></Reveal>
        <section id="judges">
          <h2>For judges</h2>
          <ol className="steps">
            <li>Open the demo project and the change <code>PFD-111</code> as the owner: 27 of 27, Sign enabled.</li>
            <li>Open it as a second member: 26 of 27, one page held, Sign refused. Press Ask for access, then approve as the safety lead: 27 of 27.</li>
            <li>Assign it to Scrutineer and read its comment.</li>
          </ol>
          <p><a href={`${REPO}/blob/main/docs/JUDGE.md`}>Judge path</a>{INSTALL_READY && <> · <a href={INSTALL}>Install in Jira</a></>}</p>
        </section>
        <footer>Credits: commaai MIT material · <a href={`${REPO}/blob/main/docs/PRIVACY.md`}>Privacy</a> · <a href={`${REPO}/blob/main/docs/TERMS.md`}>Terms</a> · MIT licence · Built by 0xkinno · Scrutineer endpoint <code>/api/a2a</code></footer>
      </main>
    </>
  );
};
createRoot(document.getElementById('root')!).render(<App />);
