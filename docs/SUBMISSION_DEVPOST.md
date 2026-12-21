# Devpost submission text

**Name:** Parc Fermé

**Tagline:** A safety signer sees what a change reaches, and what they cannot see.

**Category:** Apps for Specialized Industries (automotive). Bonus: Best Teamwork Graph integration, Best Agents, Best app with Atlassian MCP.

**Inspiration:** Under ISO 26262 a change impact analysis is signed by a person. If the tool hides items that person cannot open, the signature covers a picture with holes and nobody knows.

**What it does:** Assign a change to Scrutineer. It traces what the change touches, drafts the analysis and routes it. The signer sees every connected item marked SEEN or HIDDEN FROM YOU. Signing is refused while anything is hidden. A Jira workflow validator holds the transition until a current signature exists.

**How we built it:** Forge for Jira and Confluence, Custom UI panel and release room, a workflow validator, Forge storage as the ledger, Teamwork Graph reads as the signer, and Scrutineer as an A2A 1.0 remote on Vercel. A pure TypeScript engine decides every verdict.

**Challenges:** The graph is user-only, issue-link rows were empty on a fresh site, and persisted queries need a browser session to register. See docs/FRICTION.md.

**Accomplishments:** Pre-registered measurement on 1,592 real commits, reported in both directions including the weak one. A restricted page that the app reaches and the second signer cannot, observed live.

**What is next:** Connector push of signed decisions, production install from the sharing link.

**Links:** repository, film, https://parc-ferme-wheat.vercel.app
