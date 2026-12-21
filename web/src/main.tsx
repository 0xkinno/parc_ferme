import { createRoot } from 'react-dom/client';
import '@fontsource/instrument-serif';
import '@fontsource/geist/400.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist-mono/400.css';
import './site.css';

const App = () => (
  <main>
    <p className="eyebrow">Parc Fermé</p>
    <h1>The signer sees what the change reaches, and what they cannot see.</h1>
    <p className="lede">
      A change to a safety-relevant item reaches requirements, tests, code and safety-case pages. Some of those the signer may not be allowed to open.
      Parc Fermé lists all of them, marks each one SEEN or HIDDEN FROM YOU, and holds the signature until nothing is hidden.
    </p>
    <ol className="steps">
      <li><b>Assign.</b> Give the change to the Scrutineer agent like a colleague. It drafts and routes. It never signs.</li>
      <li><b>See the reach.</b> The graph of connected items, and how much of it the signer can open.</li>
      <li><b>Sign.</b> The gate holds the transition until a person who can see everything signs.</li>
    </ol>
    <section className="proof">
      <h2>Measured on real history</h2>
      <p>1,592 commits of an open-source driving stack, pre-registered before the run. File recall 74.49% at 10.03 files per commit, against a path filter at 79.42% and 21.85 files per commit. Commit-level precision is lower than the filter, and the report says so.</p>
      <a href="https://github.com/0xkinno/parc_ferme/blob/main/docs/PROOF.md">Read the proof</a>
    </section>
    <footer>Scrutineer agent endpoint: <code>/api/a2a</code></footer>
  </main>
);
createRoot(document.getElementById('root')!).render(<App />);
