# Timings

Measured 2026-12-21 against the deployed development app through the operations trigger, 5 runs each, wall clock from this machine in milliseconds. The Jira resolver limit is 25 s.

| Action | Median | Min | Max |
| --- | --- | --- | --- |
| Trace PFD-111 (27 items) | 2020 | 1938 | 2815 |
| Trace PFD-138 (63 items) | 2241 | 2115 | 2346 |
| Gate check PFD-111 | 1343 | 1330 | 1610 |

Run it again with `npm run timings`.
