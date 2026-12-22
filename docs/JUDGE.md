# Judge path

Install: https://developer.atlassian.com/console/install/917c9727-4e5e-4668-81e5-e76a0d993952?signature=AYABeCTPuVZR8JPmdMx08o0OzuUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIznCy6FzCARJXm6p1Wjran%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ%2BBJaUo6BeH8FMxlbADFABBwpKTrHyJKIDF6wpDanIvaDq7URyrffwdR8MKf81ggoN%2F8jlUNCbw2rK3sH7Mz9FPLg%3D&product=jira&product=confluence

Film (2:53): https://youtu.be/YlrNRFYjaU8

One account is enough. The demo hides one safety-case page from everyone except the app, so you see the held-item moment alone, and you play the vehicle maker's safety lead when you approve.

1. Install on a Jira and Confluence site where you are admin. Open **Release room** from the Apps menu and press **Load the safety case**. About a minute. Nothing outside the new project is touched.
2. Open `PFD-111`. The Parc Fermé panel reads **26 of 27**. One page is held by the vehicle maker. Sign is refused and says why.
3. Press **Ask for access**. A work item is filed: one Confluence page, no title.
4. Release room, **Requests**, **Approve as safety lead**. Back on `PFD-111` the panel re-traces: **27 of 27**, the page marked "access granted".
5. Decide each item and sign. The record shows who signed, what they saw, both hashes and the grant.
6. Assign `PFD-111` to Scrutineer and read its comment. Ask Steward in Rovo chat to trace `PFD-111`.
7. Download the evidence bundle and run `node scripts/verify-bundle.mjs <file>`.

No install: https://parc-ferme-wheat.vercel.app/#try runs the same engine on a recorded run.
