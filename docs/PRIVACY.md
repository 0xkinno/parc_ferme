# Privacy

Parc Fermé stores signed analyses in Forge storage and on the work item. It stores account IDs and display names of signers. It does not copy content from restricted items: hidden items are recorded by count and kind only.

Scrutineer runs on Vercel, keeps no database, and holds task records on the work item. It receives a Forge token per request and writes comments with that token.

No data is sent to any model provider by the app.
