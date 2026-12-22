# Friction report

Things that slowed the build, for the platform team. Each was met on a live site.

1. Persisted graph queries cannot be registered with an API token, only from a browser session.
2. The registry error for undirected patterns does not say which pattern failed.
3. The app cannot read the Teamwork Graph as itself, so an agent running as the app cannot use it.
4. A fresh site returned no issue-link rows from the graph while remote links returned.
5. The `resolver` and `method` consumer form made `Queue.push` return a bare 400.
6. A remote key and a module key with the same name fail only at server-side validation.
7. The page restriction endpoint accepts a `POST` and silently does nothing.
8. The admin page URL for an app returned 404 on a new site.

## Connector ingestion: two constraints the documentation example does not show

Found on 21 Dec 2026 by pushing a real signed decision (`setObjects`) after connecting the connector. The first attempt was rejected with a 400 each time and the error text named the field:

1. `associations` needs its own `lastUpdatedAt`, even when the object has one at the top.
2. `atlassian:document` `type.category` is an upper-case enum (`DOCUMENT`), although the guide's example shows lower case words elsewhere.

After both fixes the object `pf-PFD-111` was accepted (`ari:third-party:...pf-decisions::document/pf-PFD-111`).

## Reading a decision back from Teamwork Graph

After the connector accepted `pf-PFD-111`, the Atlassian MCP `getGraphObject` could not resolve its ARI (no provider found for the URL). "Decided before" is therefore served from the Forge ledger, which the connector push mirrors. The push is observed, the read-back by id is not.

## MCP from an outside client

OAuth consent succeeds from a generic client, then tool listing fails with `ProtocolError`. See [MCP.md](MCP.md). The same tool runs inside Rovo.

## An app-only page restriction hides the page from site admins

Restricting a Confluence page to the app makes it return 404 for the owner too, which is what lets one reviewer see the held-item moment alone. It also means the admin cannot open the page to check it. The release room's Requests tab is the only way to grant read.

## Teamwork Graph and restricted pages

On 2026-12-22 the persisted page query returned a Confluence page restricted to the app as if the site owner could see it, while the owner's own REST read of the same page returned 404. For a tool whose purpose is to show a person what they cannot see, this is the one answer that must not be wrong. Parc Fermé now confirms every page the graph returns with the person's own read before counting it as seen. The same day, linked work items came back one hop deep and included the app's own filed tasks; we skip those and read deeper hops from Jira as the person. Both are written down in `docs/PLATFORM_PROBE.md` rows 14 and 15.

## MCP sign-in from a client we registered ourselves, 2026-12-22

The Forge MCP address answers an unauthenticated call with 401 and an OAuth pointer to an Atlassian authorization server, as it should. Our API key is refused (`invalid_token`), so every outside client must complete a browser consent. We registered a client through dynamic registration twice and walked the consent as the site owner:

1. Through the authorization server named for the Forge resource: the consent page opened, then refused with "Access to this domain is restricted" until the redirect domain was added under Administration, Connectors, Atlassian MCP server, Domains. After adding it, the same flow ended at `invalid_request: Incorrect request parameters`.
2. Through the MCP server's own endpoints (`/v1/register`, `/v1/authorize`): the client approval page and the site picker opened; choosing the site ended at "Something went wrong".

Inside Atlassian the same tools run: Steward's `pf-trace` answered on PFD-111 in Rovo chat. The outside path is reported here as it was seen.

## Linked work items: the graph returned zero rows, 2026-12-22

A live `pf-trace` on PFD-111, development app, 17:29 UTC and again at about 17:35 UTC, reported `linksOut 0, linksIn 0, remoteLinks 0, graphIssueNodes 0` from Teamwork Graph for a change that has linked work items, pages and commits in Jira. Every linked item was read from Jira and Confluence as the signer. The trace used to label that view `TWG`; it now says `Jira (graph returned no rows)`. Production was not measured: the production install is on a second site, where PFD-111 does not exist, and the graph can only be read by a signed-in person.
