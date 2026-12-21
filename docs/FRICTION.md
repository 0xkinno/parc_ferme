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
