# Steps that need a person

Three things cannot be done with an API token: connecting the Teamwork Graph connector, switching on the MCP tools, and generating the installation link. Site `one-atlas-a7p5p.atlassian.net`, app Parc Fermé, App ID `917c9727-4e5e-4668-81e5-e76a0d993952`. Labels below follow Atlassian's documentation; if a label differs on screen, pick the nearest one.

## 1. Connect the "Parc Fermé decisions" connector

1. Open https://admin.atlassian.com as an organisation admin.
2. Apps, then the site `one-atlas-a7p5p`, then **Connected apps**.
3. Open **Parc Fermé**, then **View app details**.
4. Open the **Connections** tab. Under Teamwork Graph connectors, choose **Connect** for "Parc Fermé decisions".
5. The form has one optional field, a note. Leave it or type anything, then **Connect**. No external credential is needed.
6. In Jira, open a change you can sign (PFD-111) and sign it. The decision is pushed as an object in Teamwork Graph.

Check: the panel's Evidence tab shows the connector state (`PUSHED`, or `NO_CONNECTION` before step 4). Save a screenshot for the evidence file.

## 2. Switch on the MCP tools

1. Same page: Connected apps, Parc Fermé, **View app details**.
2. Find the setting to expose the app's tools to MCP-compatible apps and turn it on for the five tools (trace, find, explain, signers, release).
3. The endpoint is `https://mcp.atlassian.com/forge/917c9727-4e5e-4668-81e5-e76a0d993952`.
4. From any MCP client (Claude Desktop, Cursor), add that URL, finish the OAuth consent, and ask: "Trace PFD-111 with Parc Fermé". Save the transcript as `docs/MCP_TRANSCRIPT.md`.

## 3. Installation link for a second site

The app is already deployed to production. Open the distribution page:

https://developer.atlassian.com/console/myapps/917c9727-4e5e-4668-81e5-e76a0d993952/manage/distribution

1. Under Distribution, fill any required fields (privacy policy: `docs/PRIVACY.md`, terms: `docs/TERMS.md`, support contact) and save.
2. Enable sharing and copy the **installation link**.
3. Open the link while signed in to a different Atlassian site where you are admin, choose Jira, and install.
4. On that site, open an empty project and use "Load the safety case". This is the evidence for "install from a link on a second site".

The repository link goes public only at submission, and only with your approval.
