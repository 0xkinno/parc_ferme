import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { motion, useReducedMotion } from 'framer-motion';
import { mergeCoverage, snapshotHash, buildTrace, DEFAULT_POLICY, type TraceNode, type TraceEdge, type NodeKind } from '@parc-ferme/engine';
import '@fontsource/instrument-serif';
import '@fontsource/geist/400.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist-mono/400.css';
import './site.css';
import { HeroCar } from './HeroCar';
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

const FILM = 'https://youtu.be/YlrNRFYjaU8';
const FILM_READY = !FILM.startsWith('__');
const KIND_COLOR: Record<string, string> = { requirement: '#2F6FED', verification: '#1F9D63', code: '#6B7280', page: '#0E9AA7', decision: '#8B5CF6', component: '#A78B5F' };
const KIND_NAME: Record<string, string> = { requirement: 'Requirement', verification: 'Test', code: 'Code', page: 'Page' };

/** The reach map the Jira panel draws: the change in the centre, hops as rings, held items as hollow amber rings. */
function Map({ nodes, edges }: { nodes: TraceNode[]; edges: TraceEdge[] }) {
  const reduce = useReducedMotion();
  const pos = useMemo(() => {
    const R = [0, 70, 122, 168];
    const m = new globalThis.Map<string, { x: number; y: number; n: TraceNode; i: number }>();
    const by = new globalThis.Map<number, TraceNode[]>();
    for (const n of nodes) if (n.kind !== 'change' && n.kind !== 'component') { const r = Math.min(3, Math.max(1, n.hop)); by.set(r, [...(by.get(r) ?? []), n]); }
    let i = 0;
    for (const [ring, list] of by) {
      list.sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
      list.forEach((n, k) => { const a = (k / list.length) * Math.PI * 2 - Math.PI / 2 + ring * 0.37; m.set(n.id, { x: 200 + Math.cos(a) * R[ring]!, y: 200 + Math.sin(a) * R[ring]!, n, i: i++ }); });
    }
    const c = nodes.find(n => n.kind === 'change'); if (c) m.set(c.id, { x: 200, y: 200, n: c, i: 0 });
    return m;
  }, [nodes]);
  const lines = edges.filter(e => pos.has(e.from) && pos.has(e.to));
  return (
    <svg className="map" viewBox="0 0 400 400" role="img" aria-label="Map of the items the change reaches">
      {[70, 122, 168].map(r => <circle key={r} cx={200} cy={200} r={r} className="ring" />)}
      {lines.map((e, k) => { const a = pos.get(e.from)!, b = pos.get(e.to)!; return <motion.line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="edge" initial={reduce ? false : ({ pathLength: 0 } as never)} whileInView={{ pathLength: 1 } as never} viewport={{ once: true }} transition={{ duration: 0.6, delay: k * 0.008 }} />; })}
      {[...pos.values()].filter(p => p.n.kind !== 'change').map(({ x, y, n, i }) => (
        <motion.circle key={n.id} cx={x} cy={y} r={n.visibility === 'HIDDEN_FROM_YOU' ? 9 : n.kind === 'requirement' ? 7.5 : 6}
          className={n.visibility === 'HIDDEN_FROM_YOU' ? 'held' : 'node'} fill={n.visibility === 'HIDDEN_FROM_YOU' ? 'none' : KIND_COLOR[n.kind] ?? '#6B7280'}
          initial={reduce ? false : { scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ delay: 0.3 + i * 0.015, type: 'spring', stiffness: 300, damping: 16 }} style={{ transformOrigin: `${x}px ${y}px` }}>
          <title>{n.visibility === 'HIDDEN_FROM_YOU' ? 'Held by someone else. Ask for access.' : `${n.kind}: ${n.key ?? n.title ?? ''}`}</title>
        </motion.circle>
      ))}
      <circle cx={200} cy={200} r={22} className="halo" />
      <circle cx={200} cy={200} r={10} className="core" />
      <text x={200} y={234} textAnchor="middle" className="maplabel">{rec.changeKey}</text>
    </svg>
  );
}

function Replay() {
  const [who, setWho] = useState<Who>('second');
  const [signed, setSigned] = useState(false);
  const [stage, setStage] = useState<'none' | 'asked' | 'granted'>('none');
  const r = useReplay(who, stage === 'granted');
  const c = r.coverage;
  const total = c.seen + c.hiddenFromYou + c.notYetInGraph;
  useEffect(() => { setSigned(false); setStage('none'); }, [who]);
  return (
    <div className="replay">
      <div className="replay-map">
        <Map nodes={r.nodes} edges={r.edges} />
        <ul className="legend">{Object.entries(KIND_NAME).map(([k, v]) => <li key={k}><i style={{ background: KIND_COLOR[k] }} />{v}</li>)}<li><i className="ringdot" />Held by someone else</li></ul>
      </div>
      <div className="replay-side">
        <div className="seg" role="tablist" aria-label="Who is signing">
          <button role="tab" aria-selected={who === 'second'} onClick={() => setWho('second')}>Supplier engineer</button>
          <button role="tab" aria-selected={who === 'owner'} onClick={() => setWho('owner')}>Vehicle maker</button>
        </div>
        <div className={`meter ${c.complete ? 'done' : 'amber'}`} aria-live="polite">
          <div className="meter-num"><b>{c.seen}</b><span>of {total} connected items you can see</span></div>
          <div className="meter-bar"><i style={{ width: `${(c.seen / total) * 100}%` }} /></div>
        </div>
        {!c.complete ? (
          <div className="askbox">
            <p><b>{c.hiddenFromYou} connected item is held by someone else</b> ({Object.entries(c.hiddenByKind).map(([k, v]) => `${v} ${k}`).join(', ')}). This analysis cannot be signed yet.</p>
            {stage === 'none' && <button className="btn amber" onClick={() => setStage('asked')}>Ask for access</button>}
            {stage === 'asked' && <><p className="small" role="status"><span className="pill">Waiting</span> Request filed as a Jira work item: one Confluence page, title never shown.</p><button className="btn dark" onClick={() => setStage('granted')}>Approve as the maker's safety lead</button></>}
          </div>
        ) : (
          <p className="okbox">{stage === 'granted' ? 'Access granted by the safety lead. The grant is sealed into the signature.' : 'Everything is visible. Decide each item and sign.'}</p>
        )}
        <button className="btn primary wide" disabled={!c.complete || signed} onClick={() => setSigned(true)}>{signed ? 'Signed' : 'Sign this impact analysis'}</button>
        {signed && <p className="stamp" role="status"><span>SIGNED</span><code>{r.hash.slice(0, 16)}</code></p>}
        <p className="hash">snapshot <code>{r.hash ? r.hash.slice(0, 40) : '...'}</code><br />SHA-256 of what this signer could see, computed in your browser.</p>
      </div>
    </div>
  );
}

const Reveal = ({ children, className, id }: { children: React.ReactNode; className?: string; id?: string }) => {
  const reduce = useReducedMotion();
  return <motion.section id={id} className={className} initial={reduce ? false : { opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.55, ease: [0.3, 0.7, 0.2, 1] }}>{children}</motion.section>;
};

function Glow({ n, title, text, icon }: { n: string; title: string; text: string; icon: React.ReactNode }) {
  return (
    <div className="glow" onPointerMove={e => { const b = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--x', `${e.clientX - b.left}px`); e.currentTarget.style.setProperty('--y', `${e.clientY - b.top}px`); }}>
      <div className="glow-top"><span className="num">{n}</span>{icon}</div>
      <h3>{title}</h3><p>{text}</p>
    </div>
  );
}
const Icon = {
  assign: <svg viewBox="0 0 48 48" className="ico"><circle cx="17" cy="17" r="7" /><path d="M5 40c1-8 6-12 12-12s11 4 12 12" /><path d="M30 24h13m-5-5 5 5-5 5" /></svg>,
  trace: <svg viewBox="0 0 48 48" className="ico"><circle cx="24" cy="24" r="4" className="f" /><circle cx="24" cy="24" r="12" /><circle cx="24" cy="24" r="20" strokeDasharray="2 4" /><circle cx="36" cy="24" r="2.5" className="f" /><circle cx="12" cy="31" r="2.5" className="f" /></svg>,
  ask: <svg viewBox="0 0 48 48" className="ico"><circle cx="24" cy="24" r="10" className="amber" /><path d="M24 4v6M24 38v6M4 24h6M38 24h6" /></svg>,
  sign: <svg viewBox="0 0 48 48" className="ico"><rect x="8" y="10" width="32" height="28" rx="5" /><path d="m16 25 6 6 11-12" /></svg>,
};

const Bar = ({ label, v, max, tone, unit = '' }: { label: string; v: number; max: number; tone: 'a' | 'b'; unit?: string }) => (
  <div className="bar"><span>{label}</span><div><i style={{ width: `${(v / max) * 100}%` }} className={tone} /></div><b>{v}{unit}</b></div>
);

const App = () => {
  const o = facts.opendbc, f = facts.faults, nh = facts.nhtsa, src = facts.sourced;
  const install = INSTALL_READY ? INSTALL : '#judges';
  return (
    <>
      <header className="nav">
        <div className="nav-in">
          <a className="brand" href="#top" aria-label="Parc Fermé home">
            <svg viewBox="0 0 32 32" className="logo" aria-hidden="true"><path d="M6 27V9a3 3 0 0 1 3-3h4M26 27V9a3 3 0 0 0-3-3h-4" /><rect x="13" y="3.5" width="6" height="6" rx="1.2" /></svg>
            Parc Fermé
          </a>
          <nav aria-label="Main"><a href="#how">How it works</a><a href="#try">Try it</a><a href="#proof">Proof</a><a href="#judges">For judges</a></nav>
          <div className="nav-cta">{FILM_READY && <a className="btn ghost sm" href={FILM}>Watch the film</a>}<a className="btn primary sm" href={install}>Install in Jira</a></div>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-veil" aria-hidden="true" />
          <div className="hero-copy">
            <p className="kicker">01 / Automotive functional safety, in Jira</p>
            <h1>Every change to a car's software, traced before anyone signs.</h1>
            <p className="sub">Parc Fermé gives automotive safety engineers the context to ship with confidence: assign a change to Scrutineer in Jira, and the signer sees everything it reaches, with a count of what is hidden from them, before the change can leave parc fermé.</p>
            <div className="ctas"><a className="btn primary" href={install}>Install in Jira</a><a className="btn ghost" href="#try">Try it in your browser</a></div>
          </div>
          <div className="hero-art"><HeroCar /></div>
        </section>

        <section className="band paper">
          <div className="wrap moment">
            <div>
              <p className="kicker">02 / The moment</p>
              <h2>A camera fix that reached the brakes.</h2>
              <p className="story">In June 2025 a software update meant to fix a Volvo's rearview camera left some cars with a brake defect, and NHTSA told owners to install a second update right away. A change to one system reached a safety function in another.</p>
              <p className="story">Under ISO 26262 a person signs that each change was checked against everything it touches. Their tool lists the requirements, tests, code and pages they are allowed to open. It never says how many it left out.</p>
            </div>
            <div className="figs">
              <a className="fig" href="https://www.nhtsa.gov/press-releases/volvo-recall-urgent-brake-failure-warning-select-vehicles"><b>{src.volvoRecall25V392Vehicles.toLocaleString('en-US')}</b><span>cars recalled after a camera update caused a brake defect</span><em>NHTSA 25V-392</em></a>
              <a className="fig" href="https://www.wardsauto.com/news/fca-recalls-24k-jeep-wrangler-4xe-failed-software-update-nhtsa/805016"><b>{src.jeepRecall25V710VehiclesOver.toLocaleString('en-US')}+</b><span>vehicles recalled after an over-the-air update could cut drive power</span><em>NHTSA 25V-710</em></a>
              <a className="fig" href={`${REPO}/blob/main/measure/out/nhtsa.json`}><b>{nh.overTheAirRemedy} <small>of {nh.vehicleRecalls2025}</small></b><span>US vehicle recalls in 2025 fixed over the air, counted by our script</span><em>measure/nhtsa.mjs</em></a>
            </div>
          </div>
        </section>

        <section className="band ink">
          <div className="wrap">
            <p className="kicker light">03 / The guarantee, measured live</p>
            <h2>When something is hidden from the signer, Parc Fermé says so. Every time.</h2>
            <div className="guarantee">
              <div><b>{f.hiddenCaught} <small>of {f.hiddenInjected}</small></b><span>hidden items injected on a live Jira and Confluence site, all caught</span></div>
              <div><b>{f.signingRefusedOnFaults} <small>of {f.faultRuns}</small></b><span>fault runs where signing was refused</span></div>
              <div><b>{f.falseAlarms} <small>of {f.cleanRuns}</small></b><span>clean runs with a false alarm</span></div>
            </div>
            <p className="fine">Run by <code>scripts/faults.mjs</code> on {f.at}. Each run hid one to three connected items from the signer, traced, and restored them.</p>
          </div>
        </section>

        <Reveal className="band paper" id="how">
          <div className="wrap">
            <p className="kicker">04 / How it works</p>
            <h2>Four steps, one person signs.</h2>
            <div className="quad">
              <Glow n="01" icon={Icon.assign} title="Assign" text="Assign the change to Scrutineer in Jira, like a colleague. It traces, drafts the analysis and routes it to someone allowed to sign. It never signs." />
              <Glow n="02" icon={Icon.trace} title="Trace, as you" text="The change is read as the signer: Teamwork Graph is asked first, and Jira when it returns no links. The app reads its own reach separately. Every item is marked seen, hidden from you, or not yet in the graph." />
              <Glow n="03" icon={Icon.ask} title="Ask for access" text="A held item gets a way forward: ask its owner for access, or ask someone who can see it to co-sign. Approval is recorded and sealed." />
              <Glow n="04" icon={Icon.sign} title="Sign, then the gate" text="Sign against a SHA-256 of what you saw. Re-verification tasks are filed. The workflow gate holds the change if anything moves after." />
            </div>
            <p className="principle">Agents decide what to do. Deterministic code decides what is true.</p>
          </div>
        </Reveal>

        <Reveal className="band tint" id="try">
          <div className="wrap">
            <p className="kicker">05 / Try it here</p>
            <h2>Be the supplier engineer who cannot see one page.</h2>
            <p className="note">A recorded run of PFD-111 from {rec.recordedAt.slice(0, 10)}, real data. The engine below is the one the Jira app runs, bundled for your browser.</p>
            <Replay />
          </div>
        </Reveal>

        <Reveal className="band paper" id="proof">
          <div className="wrap proof">
            <div>
              <p className="kicker">06 / Proof</p>
              <h2>Tested on {o.commitsInRange.toLocaleString('en-US')} real commits.</h2>
              <p>Pre-registered before the run, on the history of a public driving stack. As a test selector for the change a person signs, the trace names half the tests at twice the precision, and finds {o.onlyTraceFinds} changes a path filter cannot see.</p>
              <p className="small">As an alarm over every commit it is weaker: file recall {o.fileRecallTracePct}% against {o.fileRecallPathFilterPct}%. It traces a change when a person assigns it; it is not a smoke alarm. <a href={`${REPO}/blob/main/docs/FINDINGS.md`}>Both directions are in the findings.</a></p>
            </div>
            <div className="chart">
              <h3>Tests named per change</h3>
              <Bar label="Path filter" v={o.filesPerCommitPathFilter} max={24} tone="a" />
              <Bar label="Parc Fermé" v={o.filesPerCommitTrace} max={24} tone="b" />
              <h3>Precision of the tests named</h3>
              <Bar label="Path filter" v={o.filePrecisionPathFilterPct} max={16} tone="a" unit="%" />
              <Bar label="Parc Fermé" v={o.filePrecisionTracePct} max={16} tone="b" unit="%" />
              <p className="small">A trace answers in about two seconds. Batching took a walk from {facts.batching.sequentialSeconds} s to {facts.batching.batchedSeconds} s. {facts.tests.total} tests pass.</p>
            </div>
          </div>
        </Reveal>

        <Reveal className="band paper" id="built">
          <div className="wrap">
            <p className="kicker">07 / Built on Atlassian</p>
            <h2>The graph answers as the person. That is the point.</h2>
            <div className="prims">
              <a href={`${REPO}/blob/main/core/src/queries.ts`}><b>Teamwork Graph</b><span>Read as the signer: the teams that decide who may sign. A connector writes signed decisions back.</span></a>
              <a href={`${REPO}/blob/main/web/api/a2a.ts`}><b>Forge remote agent</b><span>Scrutineer, assignable in Jira over A2A, served from Vercel.</span></a>
              <a href={`${REPO}/blob/main/app/manifest.yml`}><b>Rovo</b><span>Steward with {facts.forge.rovoActions} actions and a skill, on the same engine.</span></a>
              <a href={`${REPO}/blob/main/docs/MCP.md`}><b>MCP</b><span>The same tools for coding agents outside Jira.</span></a>
              <a href={`${REPO}/blob/main/app/src/service/gate.ts`}><b>Forge</b><span>Panel, release room, workflow gate, ledger. {facts.forge.modulesDeclared} modules.</span></a>
            </div>
          </div>
        </Reveal>

        <section className="band ink" id="judges">
          <div className="wrap judges">
            <div>
              <p className="kicker light">08 / For judges</p>
              <h2>Two minutes, one account.</h2>
              <ol>
                <li>Install, open <b>Apps, Parc Fermé</b>, press <b>Load the safety case</b>.</li>
                <li>Open <code>PFD-111</code>: 26 of 27, one page held by the vehicle maker, Sign refused.</li>
                <li>Press <b>Ask for access</b>. In the release room, <b>Requests</b>, approve as the safety lead.</li>
                <li>Back on the change: 27 of 27. Sign. The gate lets it through.</li>
              </ol>
            </div>
            <div className="judge-cta">
              <a className="btn primary" href={install}>Install in Jira</a>
              {FILM_READY && <a className="btn ghost light" href={FILM}>Watch the film</a>}
              <a className="btn ghost light" href={`${REPO}/blob/main/docs/JUDGE.md`}>Full judge path</a>
              <a className="btn ghost light" href={REPO}>Source code</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap foot-in">
          <span>Parc Fermé · Built by 0xkinno · MIT licence</span>
          <span>Change history from commaai under MIT · <a href={`${REPO}/blob/main/docs/PRIVACY.md`}>Privacy</a> · <a href={`${REPO}/blob/main/docs/TERMS.md`}>Terms</a> · Scrutineer endpoint <code>/api/a2a</code></span>
        </div>
      </footer>
    </>
  );
};
createRoot(document.getElementById('root')!).render(<App />);
