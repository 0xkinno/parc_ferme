# Evidence

An evidence bundle is one JSON file per release: the signed analyses, what each signer could see, the two hashes, and a digest over all of it.

`node scripts/verify-bundle.mjs <bundle.json>` recomputes every hash and the digest without calling Jira, Forge or any model. A changed byte fails it.

Numbers in the README and proof come from `docs/FACTS.json` and `measure/out/opendbc.json`, never typed by hand.
