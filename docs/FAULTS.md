# Live fault injection

Each row was run against the development site. The operator trigger runs the same code the Jira workflow validator runs.

| Fault | Expected | Observed |
|---|---|---|
| A page the signer cannot open | Signing refused, count and kind shown | Second member saw 26 of 27, one page hidden, Sign disabled |
| Gate on an unsigned change | Refuse | Refused with the unsigned message |
| Gate on a signed change | Pass | Passed |
| A new item linked after signing | Refuse as changed | The first check right after linking still passed (issue reads lag by about a second), the next refused |
| The item unlinked again | Pass, state back to SIGNED | Passed, state restored |
| Signer in the same department as the author | Refuse | Refused until site-wide access groups were excluded from the comparison, then eligible |
| Re-verification tasks filed on signing | Signature stays current | They changed the reach and made the signature stale. They are now excluded from it |
| Edited evidence bundle | Verification fails | Failed after the verifier also checked the highest ASIL |
| Forged or missing Forge token at the agent | 401 | 401 |
