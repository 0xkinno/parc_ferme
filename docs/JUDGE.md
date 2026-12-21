# Judge path

Everything below is on a Jira site with the app installed. Two accounts are used so the hidden-item moment is real: an owner who can open everything, and a second member who cannot open one safety-case page.

1. Open the demo project and open `PFD-111`. Below Linked work items there is the Parc Fermé panel.
2. As the second member the panel reads "You can see 26 of 27 connected items" and says one page is hidden. The Sign button is disabled and the refusal names the reason.
3. As the owner the panel reads 27 of 27 and the Sign button is enabled.
4. Assign `PFD-111` to Scrutineer. It posts one summary comment and routes the change to an eligible signer.
5. Sign as the owner, after deciding each item. The record shows who signed, what they saw, and the two hashes.
6. Open the release room from the Jira apps menu for the evidence bundle. `node scripts/verify-bundle.mjs <file>` recomputes it offline.

Without installing anything, https://parc-ferme-wheat.vercel.app has the story and the proof.
