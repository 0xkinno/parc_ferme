import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { motion } from 'framer-motion';
import '@fontsource/instrument-serif';
import '@fontsource/geist/400.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist-mono/400.css';
import './site.css';
import facts from '../../docs/FACTS.json';

type Who = 'owner' | 'second';
const ITEMS = [
  { k: 'requirement', n: 12 }, { k: 'verification', n: 5 }, { k: 'code', n: 5 }, { k: 'page', n: 3 }, { k: 'decision', n: 1 }, { k: 'component', n: 2 },
];

function ReachDemo() {
  const [who, setWho] = useState<Who>('second');
  const hidden = who === 'second' ? 1 : 0;
  const total = 27;
  return (
    <section className="card" aria-labelledby="demo-h">
      <h2 id="demo-h">The same change, two signers</h2>
      <div className="tabs" role="tablist" aria-label="Signer">
        <button role="tab" aria-selected={who === 'owner'} onClick={() => setWho('owner')}>Owner</button>
        <button role="tab" aria-selected={who === 'second'} onClick={() => setWho('second')}>Second member</button>
      </div>
      <p className="big" aria-live="polite">You can see {total - hidden} of {total} connected items.</p>
      <ul className="dots" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => <motion.li key={i} layout className={i === 14 && hidden ? 'hid' : 'seen'} />)}
      </ul>
      {hidden ? <p className="warn">1 connected item is hidden from you (1 page). This analysis cannot be signed yet.</p> : <p className="ok">Everything is visible. The signer can decide each item and sign.</p>}
      <button className="sign" disabled={!!hidden}>Sign this impact analysis</button>
      <p className="note">Recorded from the live app on change PFD-111. The page is a Confluence page restricted to the owner and the app.</p>
    </section>
  );
}

const Bar = ({ label, v, max, tone }: { label: string; v: number; max: number; tone: string }) => (
  <div className="bar"><span>{label}</span><div><i style={{ width: `${(v / max) * 100}%` }} className={tone} /></div><b>{v}</b></div>
);

const App = () => {
  const o = facts.opendbc;
  return (
    <>
      <header className="top"><span className="mark">Parc Fermé</span><nav><a href="#how">How</a><a href="#proof">Proof</a><a href="https://github.com/0xkinno/parc_ferme">Source</a></nav></header>
      <main>
        <p className="eyebrow">Jira and Confluence, ISO 26262</p>
        <h1>The signer sees what the change reaches, and what they cannot see.</h1>
        <p className="lede">A change to a safety-relevant item reaches requirements, tests, code and safety-case pages. Some of those the signer may not be allowed to open. Parc Fermé lists all of them, marks each SEEN or HIDDEN FROM YOU, and holds the signature until nothing is hidden.</p>
        <ReachDemo />
        <section id="how">
          <h2>How it works</h2>
          <ol className="steps">
            <li><b>Assign.</b> Give the change to the Scrutineer agent like a colleague. It drafts and routes. It never signs.</li>
            <li><b>See the reach.</b> The graph of connected items, and how much of it the signer can open.</li>
            <li><b>Sign.</b> The gate holds the Jira transition until a person who can see everything signs.</li>
          </ol>
          <p>Agents decide what to do. Deterministic code decides what is true: the trace, the coverage verdicts, the independence rule and the hashes.</p>
          <ul className="legend"><li>{ITEMS.map(i => `${i.n} ${i.k}`).join(', ')} on the recorded change.</li></ul>
        </section>
        <section id="proof">
          <h2>Measured on real history</h2>
          <p>{o.commitsInRange.toLocaleString('en-US')} commits of an open-source driving stack, pre-registered before the run. Test files the authors re-verified, found:</p>
          <Bar label="Path filter" v={o.fileRecallPathFilterPct} max={100} tone="a" />
          <Bar label="Parc Fermé trace" v={o.fileRecallTracePct} max={100} tone="b" />
          <p>Files named per commit:</p>
          <Bar label="Path filter" v={o.filesPerCommitPathFilter} max={25} tone="a" />
          <Bar label="Parc Fermé trace" v={o.filesPerCommitTrace} max={25} tone="b" />
          <p>The trace names half as many files for slightly lower recall. As a commit-level alarm it is weaker ({o.commitPrecisionTracePct}% against {o.commitPrecisionPathFilterPct}%), and the report says so.</p>
          <a href="https://github.com/0xkinno/parc_ferme/blob/main/docs/PROOF.md">Read the proof</a>
        </section>
        <footer>Scrutineer agent endpoint: <code>/api/a2a</code> · MIT licence · Author 0xkinno</footer>
      </main>
    </>
  );
};
createRoot(document.getElementById('root')!).render(<App />);
