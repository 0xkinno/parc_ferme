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
